# Arquitetura do sistema: web primeiro, pronto para virar app

_Rascunho de decisão, 13/12/2026._

## 1. Requisitos para rodar no Coolify

| Item | Mínimo oficial | Recomendado para este SaaS |
|---|---|---|
| SO | Linux (amd64 ou arm64), acesso SSH | Ubuntu 24.04 LTS |
| Servidor do Coolify | 2 vCPU, 2 GB RAM, 10 GB de disco | Um servidor só para o painel (2 vCPU, 4 GB) |
| Servidor de aplicação | — | 4 vCPU, 8 GB RAM, 80 GB NVMe para começar (ex.: Hetzner CPX31/CCX13) |
| Build | — | Imagens montadas no GitHub Actions e enviadas a um registry; o Coolify só faz o deploy. O build dentro do servidor consome a RAM de produção |
| Banco | — | Postgres 16 e Redis como recursos do Coolify, com **backup agendado para S3** (R2 ou Backblaze) |
| Arquivos e vídeo | — | **Nunca no disco da VPS.** Arquivos no S3/R2. Vídeo no Bunny Stream, Panda Video ou Mux (HLS, DRM e CDN) |
| DNS | — | Cloudflare (necessário para o wildcard e o domínio do cliente, ver seção 2) |

O Coolify cria os containers, o proxy (Traefik), o SSL do Let's Encrypt, os deploys por git ou imagem e os backups do Postgres. Ele **não resolve sozinho** o SSL automático para domínios arbitrários de clientes (seção 2).

## 2. Domínio próprio do cliente: compensa?

**Sim, mas em duas camadas e como recurso de plano.** A Cativa inclui "Domínio próprio" em todos os planos, então é uma expectativa do mercado. Mesmo assim, não precisa existir no primeiro dia.

| Camada | Exemplo | Como fazer no Coolify | Custo |
|---|---|---|---|
| 1. Subdomínio padrão (todo cliente) | `mentoria-joao.suaplataforma.com.br` | DNS wildcard `*.suaplataforma.com.br` + **certificado wildcard por DNS challenge** (Traefik com token da Cloudflare). O tenant é identificado pelo `Host` | Zero |
| 2. Domínio próprio (plano pago) | `app.mentoriajoao.com.br` | **Cloudflare for SaaS (Custom Hostnames)**: o cliente cria um CNAME para `clientes.suaplataforma.com.br`, você cadastra o hostname pela API da Cloudflare, ela emite e renova o SSL na borda e o tráfego chega à VPS com o `Host` do cliente | 100 hostnames grátis, depois US$ 0,10 por hostname por mês |

Por que não fazer só com o Coolify:

- O Traefik do Coolify emite certificado por domínio cadastrado manualmente. Não existe um "aceite qualquer domínio e emita sob demanda".
- A alternativa é trocar o proxy do Coolify para **Caddy com `on_demand_tls` + endpoint `ask`**. Funciona e não custa nada.
- Porém o suporte a Caddy no Coolify é documentado como **experimental**, e a troca de proxy reseta as rotas. Fica como plano B.

**Pontos a validar num teste técnico de 1 dia**, antes de vender o recurso:

- Um router "catch-all" no Traefik (label `HostRegexp` com prioridade baixa) recebendo os hostnames vindos da Cloudflare.
- O modo SSL entre Cloudflare e origem (Full com Origin Certificate).
- O fluxo de verificação do domínio na tela de configurações do cliente.

**Regra de ouro:** o código já nasce resolvendo o tenant pelo `Host` (tabela `domains` com hostname → tenant_id). Assim, subdomínio e domínio próprio usam o mesmo caminho e o domínio próprio vira só uma questão de infra.

## 3. Linguagem e stack recomendadas

**TypeScript de ponta a ponta.** O motivo decisivo é o app: com **React Native + Expo**, o app compartilha tipos, validações, cliente da API, regras de gamificação e tokens de tema com a web. Nenhuma outra escolha dá esse reaproveitamento.

| Camada | Escolha | Por quê |
|---|---|---|
| Monorepo | **Turborepo + pnpm** | Web, API, worker e (depois) app no mesmo repositório |
| Web | **Next.js (App Router)** | SSR para a vitrine e a página de vendas do tenant (SEO), PWA como passo intermediário até o app |
| API | **NestJS** (REST + OpenAPI) | Módulos claros (cursos, comunidade, gamificação, pagamentos) e OpenAPI gera o cliente tipado para web e app |
| Jobs | **BullMQ + Redis** (container `worker` separado) | Push, e-mails, gamificação por eventos, webhooks de checkout |
| Banco | **PostgreSQL + Drizzle ORM** | Multi-tenant com `tenant_id` + Row Level Security |
| Auth | **Better Auth** | Sessão por cookie na web **e** token no app (tem plugin para Expo), organizações/tenants, login social |
| Validação | **Zod** (pacote compartilhado) | Os mesmos schemas no formulário web, na API e no app |
| Tempo real | WebSocket (Socket.IO no Nest) ou Supabase Realtime | Feed, chat, notificações in-app |
| App (fase 2) | **Expo + EAS Build** | Um código-base, um build por cliente (nome, ícone, cores, bundle ID por variável) |

Alternativa só se o time já for PHP: **Laravel + Inertia** roda muito bem no Coolify. Mas, na hora do app, nada é reaproveitado além da API.

## 4. O "pé pronto" para o app: decisões que precisam estar certas desde já

1. **API-first.** O Next.js consome a mesma API REST que o app vai consumir. Nada de lógica de negócio em Server Actions ligadas direto ao banco.
2. **O tenant não depende só do domínio.** Na web ele vem pelo `Host`. No app vem do build (`TENANT_ID` embutido) e é enviado no header `X-Tenant-Id`. A API aceita os dois.
3. **Auth com token.** O fluxo precisa funcionar sem cookie: access e refresh token, com cookie na web.
4. **Tema como dado, não como CSS.** Cores, logo, fontes e raio ficam num JSON do tenant (`theme`). A web converte em variáveis CSS e o app em StyleSheet. É o mesmo JSON que alimenta o `app.config.ts` do Expo (ícone, splash, nome).
5. **Push abstraído desde o início.** Tabela `devices` (tenant, usuário, plataforma, token) e um serviço `notify()` que hoje manda Web Push e e-mail e amanhã manda Expo Push/FCM/APNs.
6. **Vídeo em HLS de provedor externo.** O mesmo player funciona na web e no React Native.
7. **Venda fora do app.** Checkout na web e no app só login e consumo. Evita a obrigação de compra in-app da Apple em boa parte dos casos (confirmar as regras vigentes por região quando chegar a hora).
8. **Deep links.** Rotas da web espelhadas no app (`/curso/:id/aula/:id`). Com o domínio do tenant dá para ativar universal links depois.
9. **Conta de desenvolvedor do cliente.** Já no cadastro, guarde de qual conta Apple/Google o cliente é dono. A Apple rejeita apps-modelo publicados em massa pela mesma conta (diretriz 4.2.6).

## 5. Topologia no Coolify (fase web)

```
Cloudflare (DNS, wildcard, Custom Hostnames)
        │
   VPS app (Traefik do Coolify)
   ├── web      Next.js          *.suaplataforma.com.br + catch-all
   ├── api      NestJS           api.suaplataforma.com.br
   ├── worker   BullMQ
   ├── postgres (backup → R2)
   └── redis
VPS Coolify (painel)            Externos: R2/S3, Bunny/Panda (vídeo), Resend (e-mail), Asaas/Stripe + webhooks Hotmart/Kiwify
```

## 6. Ordem sugerida

1. Monorepo, autenticação, resolução de tenant por `Host`, tema por tenant e deploy no Coolify com wildcard
2. Cursos (vitrine, módulos, progresso)
3. Comunidade (feed e grupos por turma, com permissão)
4. Gamificação por eventos
5. Integração de checkout (webhooks Hotmart/Kiwify + assinatura própria)
6. Web Push / PWA
7. Teste técnico do domínio próprio (Cloudflare for SaaS)
8. App Expo com builds por tenant
