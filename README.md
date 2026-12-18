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

## Gamificação

- Pontos calculados na hora a partir da atividade real: aula concluída 10, curso concluído 50, post 5, comentário 2, reação recebida 1 (reagir ao próprio post não conta), melhor resposta a uma dúvida 15.
- Não há saldo guardado: apagar um post ou desmarcar uma aula tira os pontos. Não precisou de migração.
- 10 níveis (Iniciante → Lenda) e 10 conquistas automáticas, definidos em `packages/shared/src/gamification.ts`.
- Ranking em `/ranking` (semana, últimos 30 dias ou geral), só com alunos; a equipe vê os próprios pontos mas não entra.
- Rotas: `GET /gamification/me` e `GET /gamification/leaderboard?period=all|30d` (logado).
- Ainda não tem: pontos e níveis configuráveis por cliente, prêmios, notificação ao subir de nível. Com muitos alunos, o cálculo na hora deve virar um resumo guardado por usuário.

## Integrações (Hotmart e Kiwify)

- Painel em `/admin/integracoes`: endereço do webhook de cada plataforma, segredo (hottok da Hotmart ou token da Kiwify), vínculo "produto → curso ou turma" e histórico dos últimos avisos.
- Compra aprovada libera o curso ou a turma; reembolso e chargeback removem só o acesso que veio daquela plataforma (matrícula manual continua).
- Comprador ainda sem conta: o acesso fica pendente e é liberado quando ele se cadastra com o mesmo e-mail.
- Conferência de origem: chave longa na URL sempre; com segredo cadastrado, hottok no cabeçalho `X-HOTMART-HOTTOK` (Hotmart) ou assinatura HMAC-SHA1 do corpo em `?signature=` (Kiwify).
- Rotas: `POST /webhooks/:provider/:key` (pública) e `/admin/integrations…` (owner/admin). Migração `0004_integrations`.
- **Não validado com as plataformas reais.** A assinatura da Kiwify confere com o exemplo da documentação oficial; os nomes dos campos de produto e comprador (das duas) vêm do formato conhecido e precisam ser confirmados com o botão de teste de cada plataforma.
- Ainda não tem: confirmação de e-mail no cadastro (quem se cadastrar com o e-mail de um comprador recebe o acesso dele), cancelamento/atraso de assinatura, e-mail de boas-vindas ao comprador.

## Layout: a trilha

- Proposta aprovada em `docs/layout/proposta-layout-2.html` (a primeira, descartada, está em `proposta-layout.html`).
- **Etapa 1 (feita):** menu lateral para quem está logado (no celular vira barra de baixo), com o anel de nível; o início abre na **trilha** do curso (uma parada por aula, a próxima em destaque) quando o aluno já tem algum curso; a vitrine foi para `/cursos`; `/admin` virou a **visão geral** (onde os alunos param, alunos esfriando, atividade em 12 semanas), servida por `GET /admin/insights`.
- **Etapa 2 (feita):** na lateral da trilha, **dias seguidos** (aula concluída, post ou comentário contam o dia; recorde e a semana de segunda a domingo) e **missão de hoje** (concluir uma aula, comentar, publicar; mostra os pontos que cada passo já vale, sem bônus). `/ranking` abre na **liga da semana**: pontos desde segunda, linha do pódio depois do 3º, dias que faltam e pódio da semana passada. Rotas: `GET /gamification/today` e `GET /gamification/leaderboard?period=week`. Sem migração. Dias e semanas seguem o horário de Brasília, fixo no código.
- Ainda não tem na etapa 2: divisões da liga (subir de Prata para Ouro), bônus de pontos por completar a missão, "entrar na plataforma" como passo da missão, aviso quando a sequência está para cair.
- **Etapa 3 (feita):** na comunidade, cada post tem um **tipo** (conversa, vitória, dúvida, dica), escolhido ao escrever e usado como filtro (`/comunidade?tipo=`). **Reações** por tipo: aplausos e "me inspirou" na vitória, "me ajudou" na dica, curtir nos demais; uma reação por pessoa em cada post, e cada reação recebida vale 1 ponto. Em dúvidas, quem perguntou ou a equipe marca a **melhor resposta**: ela sobe para o topo, a dúvida aparece como resolvida e quem respondeu ganha 15 pontos (responder a própria dúvida não vale). Rotas: `kind` em `POST /community/groups/:id/posts` e em `GET /community/feed`, `reaction` em `PUT /community/posts/:id/like`, `PUT /community/comments/:id/best`. Migração `0006_post_kinds`.
- Ainda não tem na etapa 3: "salvar" post, lista de quem mais ajudou na semana, contagem de dúvidas sem resposta, trocar o tipo de um post já publicado, ligar a dúvida a uma aula.
- **Etapa 4 (feita):** abaixo do vídeo da aula, **momentos da turma**: o aluno marca um tempo do vídeo com uma anotação, e todos que têm acesso à aula veem a lista e os pontos na linha do tempo. Em vídeo por arquivo (`.mp4`/`.m3u8`) o tempo é lido do player e o clique pula direto; em YouTube e Vimeo o tempo é digitado e o clique recarrega o vídeo já no ponto; em Panda e Bunny o tempo é digitado e o salto é manual. Autor e equipe apagam; até 20 momentos por aluno em cada aula. Rotas: `GET`/`POST /lessons/:id/moments` e `DELETE /moments/:id`. Migração `0007_lesson_moments`.
- Ainda não tem na etapa 4: ler o tempo e pular sem recarregar em YouTube/Vimeo/Panda/Bunny, pontos por marcar momento, reações e respostas num momento, momentos na visão geral do painel.
- Títulos em Bricolage Grotesque nos sites dos clientes; o corpo segue a fonte escolhida na tela Marca.

## Segurança da base

- Login: 10 senhas erradas na mesma conta travam por 15 minutos (em memória, por instância da API). Sessões vencidas são apagadas no login.
- Cabeçalhos de segurança na API (`main.ts`) e na web (`next.config.ts`); verificação de saúde no container `web`.
- `.github/workflows/ci.yml` roda build, typecheck e os testes da API a cada push.

## Painel do dono da plataforma

- Fica em `/plataforma`, só no domínio principal. Login pelas variáveis `PLATFORM_ADMIN_EMAIL` e `PLATFORM_ADMIN_PASSWORD` (sem as duas, o painel fica desligado). Sessão de 12 horas; 10 senhas erradas travam o login por 15 minutos.
- Lista de clientes com dono, alunos, cursos, posts e situação.
- **Suspender / reativar**: o site do cliente mostra "Plataforma indisponível" e a API recusa tudo dele (inclusive webhooks).
- **Cadastro público aberto ou fechado**: fechado, só o dono da plataforma cria clientes (botão "+ Novo cliente").
- **Entrar como dono**: gera um link de uso único (60 s) que abre o painel do cliente, para suporte.
- Rotas: `/platform/admin/…` e `GET /auth/handoff`. Migração `0005_platform_admin`.
- Ainda não tem: vários administradores, registro de quem fez o quê, planos, cobrança e limites por cliente, excluir cliente.

Testes ponta a ponta da API (39 verificações de cursos + 24 de turmas + 43 de comunidade + 53 de gamificação + 43 de integrações + 42 do painel da plataforma + 12 de login + 17 da visão geral + 33 de tipos de post + 38 de momentos, sempre contra uma API recém-iniciada):

```powershell
# terminal 1, dentro de apps/api (depois de npm run build)
$env:DATABASE_URL='pglite://memory'; $env:PORT='4100'; $env:PLATFORM_ADMIN_EMAIL='dono@plataforma.test'; $env:PLATFORM_ADMIN_PASSWORD='senha-do-dono-123'; node dist/main.js
# terminal 2, na raiz
npm run test:e2e -w @plataforma/api
```

## Banco de dados

- Alterou `packages/db/src/schema.ts`? Rode `npm run db:generate` para criar a migração em `packages/db/drizzle/`.
- As migrações rodam sozinhas quando a API sobe.

## Deploy no Coolify

Passo a passo completo em [docs/deploy-coolify.md](docs/deploy-coolify.md): recurso do tipo **Docker Compose**, variáveis `PLATFORM_DOMAIN` e `POSTGRES_PASSWORD`, domínio `https://seu-dominio:3000` no serviço `web`.

> Os passos de build foram simulados fora do Docker e funcionaram, mas ainda não houve um deploy real no Coolify.

## Próximos passos (MVP web)

~~Cursos e vitrine~~ ✓ → ~~turmas e acessos~~ ✓ → ~~comunidade~~ ✓ (falta o que está listado em "Ainda não tem") → ~~gamificação~~ ✓ → ~~webhooks Hotmart/Kiwify~~ ✓ (falta validar com as plataformas reais) → Web Push → domínio próprio (Cloudflare for SaaS) → apps.
