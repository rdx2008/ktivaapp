# Deploy no Coolify

> Estado em 13/12/2026: os passos de build dos Dockerfiles foram simulados fora do Docker (instalação limpa, build, remoção das
> dependências de desenvolvimento e execução em modo produção) e funcionaram. **Ainda não houve um deploy real no Coolify.**
> O primeiro deploy pode pedir ajustes, principalmente na parte de domínios.

## O que sobe

O `docker-compose.yml` da raiz cria três serviços:

| Serviço | O que é | Porta interna | Exposto na internet |
|---|---|---|---|
| `web` | Site (Next.js) | 3000 | Sim |
| `api` | API (NestJS) | 4000 | Não (a web fala com ela pela rede interna) |
| `postgres` | Banco de dados | 5432 | Não |

## Antes de começar

- Servidor com Coolify instalado. Para compilar e rodar tudo na mesma máquina, use pelo menos 4 GB de RAM (o build do Next.js consome bastante memória).
- Um domínio com o DNS sob seu controle (ex.: `engaje.me`).
- No DNS, dois registros `A` apontando para o IP do servidor:
  - `engaje.me`
  - `*.engaje.me` (curinga, para os endereços dos clientes)

## Passo a passo

1. **Fonte.** No Coolify: *Projects → New Resource*. Se o repositório for público, escolha *Public Repository* e cole a URL. Se for privado, conecte a conta pelo *GitHub App*.
2. **Tipo de build.** Em *Build Pack*, escolha **Docker Compose** (não "Dockerfile" nem "Nixpacks"). Branch `main`, arquivo `/docker-compose.yml`.
3. **Variáveis de ambiente** (aba *Environment Variables*):

   | Variável | Valor |
   |---|---|
   | `PLATFORM_DOMAIN` | Seu domínio principal, sem `https://` (ex.: `engaje.me`) |
   | `POSTGRES_PASSWORD` | Uma senha forte, só com letras e números (ela entra numa URL de conexão) |

   | `PLATFORM_ADMIN_EMAIL` | Seu e-mail, para entrar no painel da plataforma em `/plataforma` |
   | `PLATFORM_ADMIN_PASSWORD` | Senha forte e exclusiva para esse painel (sem as duas, o painel fica desligado) |

   As demais (`POSTGRES_USER`, `POSTGRES_DB`, `PUBLIC_SCHEME`, `PUBLIC_PORT`) já têm padrão.
4. **Domínio do serviço `web`.** No campo *Domains* do serviço `web`, informe o domínio com a porta do container:
   `https://engaje.me:3000`
   Deixe `api` e `postgres` sem domínio.
5. **Deploy.** Clique em *Deploy* e acompanhe os logs. A API aplica as migrações do banco sozinha ao iniciar.
6. **Teste.** Abra `https://engaje.me`, crie uma plataforma e anote o endereço gerado (ex.: `teste.engaje.me`).

## Endereços dos clientes (subdomínios)

Cada cliente abre em `<endereço>.engaje.me`. Há dois jeitos de fazer o Coolify atender esses endereços:

**A) Manual, para começar hoje.** Acrescente cada subdomínio no campo *Domains* do serviço `web`, separados por vírgula:
`https://engaje.me:3000,https://teste.engaje.me:3000`
Cada um recebe o próprio certificado. Serve para validar o deploy e os primeiros clientes.

**B) Curinga, para operar de verdade.** Um certificado `*.engaje.me` e uma regra que aceita qualquer subdomínio. Exige:
- DNS em um provedor com API (ex.: Cloudflare) e o token configurado no proxy do Coolify (desafio DNS);
- rótulos do Traefik no serviço `web` para a regra curinga.

Siga a documentação oficial: <https://coolify.io/docs/knowledge-base/proxy/traefik/wildcard-certs>.
Esta parte **não foi testada** neste projeto.

## Teste com domínio temporário do Coolify (sslip.io)

Dá para testar sem domínio próprio, usando o endereço `algo.IP.sslip.io` que o Coolify gera. Esses endereços costumam ser servidos por **http**, então:

| Onde | Valor |
|---|---|
| `PLATFORM_DOMAIN` | o endereço completo, ex.: `abc123.1.2.3.4.sslip.io` |
| `PUBLIC_SCHEME` | `http` |
| `PUBLIC_PORT` | `80` |
| *Domains* do serviço `web` | `http://abc123.1.2.3.4.sslip.io:3000` |

Para abrir a plataforma de um cliente, acrescente o endereço dele em *Domains*, separado por vírgula, e refaça o deploy:
`http://abc123.1.2.3.4.sslip.io:3000,http://teste.abc123.1.2.3.4.sslip.io:3000`
O DNS do sslip.io já resolve qualquer prefixo para o mesmo IP.

Com `PUBLIC_SCHEME=http` o cookie de login deixa de ser marcado como seguro. Use isso **só para teste**; em produção mantenha `https`.

## Cuidados

- **HTTPS em produção.** Com `PUBLIC_SCHEME=https` (o padrão) o cookie de login é marcado como seguro; acessando por `http://` o login não se mantém.
- **`PLATFORM_DOMAIN` precisa ser igual ao domínio principal.** É por ele que o sistema distingue a página de cadastro dos sites dos clientes.
- **Backup.** Configure o backup agendado do Postgres no Coolify, com destino externo (S3, R2 ou Backblaze). Sem isso, perder o servidor é perder os dados.
- **Vídeos e imagens** não ficam no servidor: os cursos usam links (YouTube, Vimeo, Panda, Bunny).

## Se algo falhar

| Sintoma | Causa provável |
|---|---|
| Build morre sem erro claro ou com "Killed" | Falta de memória no build do Next.js. Use um servidor maior ou adicione swap |
| `defina PLATFORM_DOMAIN` / `defina POSTGRES_PASSWORD` | Variável obrigatória não preenchida |
| Página "Plataforma não encontrada" no domínio principal | `PLATFORM_DOMAIN` diferente do domínio acessado |
| "Instabilidade" na tela | A web não alcança a API: veja os logs do serviço `api` (banco fora do ar ou senha errada) |
| `/plataforma` diz "Painel desligado" | Faltam `PLATFORM_ADMIN_EMAIL` e `PLATFORM_ADMIN_PASSWORD`; preencha e faça Redeploy |
| Login volta para a tela de entrar | Acesso por `http://` em vez de `https://` |
| Subdomínio do cliente dá erro de certificado ou 404 do proxy | O subdomínio não foi adicionado em *Domains* (modo A) ou o curinga não está configurado (modo B) |
