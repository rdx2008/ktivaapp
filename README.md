# Engaje.me

> Marca: logo e ícone em `docs/marca/final/` (cor `#FF5A3C`, fonte Poppins 700). O escopo interno dos pacotes continua `@plataforma/*`.

SaaS multi-tenant: cada cliente (mentor, educador, comunidade) tem a própria plataforma, com marca, endereço,
cursos, comunidade e gamificação. **Fase atual: só a web.** Os apps (Expo) vêm por último; a base já está preparada.

## Estrutura

```
apps/
  api/        NestJS: REST, multi-tenant, auth por sessão (cookie na web, Bearer no app)
  web/        Next.js 16: páginas de cada cliente + página de cadastro de novos clientes
packages/
  shared/     Zod schemas, tipos e tema (usados pela web, pela API e, no futuro, pelo app)
  db/         Drizzle ORM: schema, migrações (drizzle/), conexão Postgres ou PGlite
docs/         Análise de mercado e decisão de arquitetura
```

## Rodar localmente (sem Docker)

Requer Node 22.12+ (testado no 25).

```powershell
npm install
npm run dev
```

- Domínio raiz (cadastro de clientes): http://localhost:3000
- Cada cliente abre em `http://<slug>.localhost:3000` (Chrome/Edge resolvem `*.localhost` sozinhos)
- API: http://localhost:4000 (o banco local é um PGlite em `apps/api/.data`; apague a pasta para zerar)

## Como o multi-tenant funciona

1. O navegador acessa `cliente.suaplataforma.com.br` (ou, no futuro, o domínio próprio do cliente).
2. A web (Next) repassa o `Host` para a API em toda chamada (`/api/*` é um proxy de mesma origem).
3. A API procura o hostname na tabela `domains` para descobrir o tenant. O domínio raiz (`PLATFORM_DOMAIN`) é a área de cadastro.
4. Sessões são presas ao tenant: o token de um cliente não vale em outro.
5. **App (futuro):** manda `X-Tenant-Id` (embutido no build) + `Authorization: Bearer`. Faz login com `X-Auth-Mode: token` para receber o token no corpo.

## Endpoints atuais

| Método | Rota | Acesso |
|---|---|---|
| GET | `/health` | público |
| GET | `/tenant/current` | público, retorna tenant e tema pelo host |
| POST | `/platform/tenants` | só no domínio raiz: cria cliente + dono |
| POST | `/auth/signup`, `/auth/login` | no domínio do cliente |
| POST | `/auth/logout`, GET `/auth/me` | logado |
| PATCH | `/tenant/theme` | owner/admin |
| GET | `/courses`, `/courses/:id` | público (vitrine); o acesso é calculado por usuário |
| GET | `/lessons/:id` | quem tem acesso, ou aula de degustação |
| PUT | `/lessons/:id/progress` | logado com acesso |
| * | `/admin/courses…`, `/admin/modules/:id…`, `/admin/lessons/:id`, `/admin/enrollments/:id` | owner/admin |

## Cursos

- Curso → módulos → aulas, com ordem livre (inclusive mover aula entre módulos).
- **Rascunho/Publicado** e **acesso**: `restricted` (só matriculados) ou `open` (qualquer membro logado).
- **Aula de degustação**: liberada para quem ainda não tem acesso, inclusive visitantes.
- Vídeo por link: YouTube, Vimeo, Panda Video, Bunny Stream ou arquivo `.mp4`/`.m3u8` (HLS via hls.js).
  O link do vídeo **nunca** é enviado para quem não tem acesso.
- Matrícula manual por e-mail (o aluno precisa ter conta). Webhooks Hotmart/Kiwify entram depois.
- Progresso por aula, "continuar assistindo" e próxima aula.

## Turmas

- Uma turma reúne alunos e libera um conjunto de cursos para todos eles (`/admin/turmas`).
- O aluno tem acesso a um curso se: for da equipe, o curso for aberto, tiver matrícula direta **ou** estiver numa turma que inclui o curso.
- Trocar os cursos da turma ou remover o aluno muda o acesso na hora.
- Rotas: `/admin/cohorts…` e `/admin/cohort-members/:id` (owner/admin).

## Comunidade

- Grupos (`/admin/comunidade`): **abertos** a todo membro ou **fechados** para turmas escolhidas. Toda plataforma nasce com o grupo "Geral".
- Feed em `/comunidade` (só logado): posts de texto, curtidas, comentários, "carregar mais" e posts fixados pela equipe.
- O autor apaga o que é seu; a equipe apaga qualquer coisa e fixa posts.
- Quem não está na turma recebe 404 para tudo do grupo fechado (lista, posts, comentários, curtidas).
- Rotas: `/community/…` (membros) e `/admin/community/groups…` (owner/admin).
- Ainda não tem: imagens nos posts, menções, notificações e atualização em tempo real.

Testes ponta a ponta da API (39 verificações de cursos + 24 de turmas + 43 de comunidade, sempre contra uma API recém-iniciada):

```powershell
# terminal 1, dentro de apps/api (depois de npm run build)
$env:DATABASE_URL='pglite://memory'; $env:PORT='4100'; node dist/main.js
# terminal 2, na raiz
npm run test:e2e -w @plataforma/api
```

## Banco de dados

- Alterou `packages/db/src/schema.ts`? Rode `npm run db:generate` para criar a migração em `packages/db/drizzle/`.
- As migrações rodam sozinhas quando a API sobe.

## Deploy no Coolify

1. Suba o repositório para o GitHub.
2. No Coolify: **New Resource → Docker Compose**, apontando para `docker-compose.yml`.
3. Variáveis: `PLATFORM_DOMAIN`, `POSTGRES_PASSWORD` (veja `.env.example`).
4. Domínios do serviço **web**: o domínio raiz e o wildcard `*.PLATFORM_DOMAIN`.
   - O wildcard precisa de certificado por **DNS challenge** (Traefik + token da Cloudflare). Veja a doc do Coolify sobre wildcard certificates.
   - No DNS, crie `A` para `PLATFORM_DOMAIN` e `*.PLATFORM_DOMAIN` apontando para a VPS.
5. **Não** exponha a API publicamente por enquanto (a web fala com ela pela rede interna). Quando o app chegar, publique `api.PLATFORM_DOMAIN`.
6. Configure o backup agendado do Postgres no Coolify (destino S3/R2).

> Ainda não testado em Docker/Coolify: os Dockerfiles e o compose foram escritos, mas a máquina de desenvolvimento não tem Docker.

## Próximos passos (MVP web)

~~Cursos e vitrine~~ ✓ → ~~turmas e acessos~~ ✓ → ~~comunidade~~ ✓ (falta o que está listado em "Ainda não tem") → gamificação → webhooks Hotmart/Kiwify → Web Push → domínio próprio (Cloudflare for SaaS) → apps.
