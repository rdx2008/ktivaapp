# Análise: Cativa (cativa.social/lp/bio) e concorrentes

_Pesquisa feita em 13/12/2026. [V] = conferido no site oficial · [I] = inferido ou vindo de terceiros._

## 1. O que a Cativa vende

Um **app white-label com a marca do cliente**, publicado na App Store e no Google Play, para infoprodutores, mentores e comunidades. A proposta é substituir três ferramentas: área de membros, grupo de WhatsApp e Google Drive.

Módulos que a landing promete:

- **Cursos e trilhas**: vitrine estilo streaming, módulos e certificado
- **Comunidade**: feed, grupos por turma com permissão ("a turma A vê só o que é da turma A") e mentoria em grupo
- **Gamificação**: conquistas, moedas e selos que liberam acesso
- **Push**
- **IA como produto**: o cliente cria agentes e cobra por eles
- **Checkout nativo**
- **Formulários**
- **Segmentações e automações**
- **Dados e gatilhos de conversão**, com o argumento de "aumentar o ROAS"

### Preço [V] (cativa.social/pricing)

| Plano | Preço | O que inclui |
|---|---|---|
| CORE | R$ 899/mês (R$ 10.788/ano em 12x) | Só web, 10 mil membros, 200 GB |
| ESSENTIAL | R$ 1.499/mês (R$ 17.988/ano em 12x) | **App iOS e Android**, push, 10 mil membros, 500 GB |
| PRO | Sob consulta | Squad dedicado, 50 mil membros, 2 TB |

Os planos são, na prática, **contrato anual parcelado no cartão**. Não há taxa de setup. A garantia é de 7 dias, a web fica pronta em 7 dias e o app em até 4 semanas.

## 2. Anatomia da landing /lp/bio

É uma página de **tráfego vindo do link da bio do Instagram**, curta (cerca de 4.100 px), com um único objetivo: **agendar uma demonstração**.

| Seção | Conteúdo | Por que funciona |
|---|---|---|
| Header fixo | Logo + "Demonstração ao vivo · 30 min" + CTA verde | O CTA fica sempre visível |
| Hero | Headline com a dor ("Substitua sua área de membros, grupo no WhatsApp e Drive…"), subtítulo, CTA e mockup de iPhone com o app real de um cliente na App Store | Mostra a marca do cliente dentro da loja, que é a prova de "app próprio" |
| Marquee | Faixa rolando: CURSO ✳ COMUNIDADE ✳ GAMIFICAÇÃO ✳ PUSH… | Lista os recursos sem ocupar espaço |
| Provas (#provas) | 6 cards com foto e nome de clientes conhecidos (Cortella, Murilo Gun, Mariana Rios…) | Autoridade por associação |
| Produto (#produto) | Mockup desktop + mobile e um grid de 8 features com ícone, título e uma linha | Fácil de escanear |
| Bloco roxo de destaque | "Seus dados… para aumentar o seu ROAS" | Fala a língua de quem já roda tráfego pago |
| Formulário (#form) | Nome, e-mail, telefone, **Instagram profissional** + campo honeypot oculto `website` | O campo Instagram qualifica o lead (tamanho da audiência); o honeypot barra bots |
| Footer | Termos, privacidade, Instagram | — |

**Identidade visual**

- Fundo preto `#000` e superfícies `#0A0A0A`
- Roxo `#8A14F5`
- Verde-limão `#BEFF01`, usado nos CTAs e nas palavras de destaque da headline
- Fontes: **Funnel Display** nos títulos e textos, **JetBrains Mono** nos rótulos em CAIXA ALTA (o "eyebrow" tech)
- Detalhes pixelados (✳ e blocos 8-bit)
- Animações: `pulse` e um marquee em loop

**Stack de rastreamento**

- GTM e Google Ads (conversão)
- GA4
- Meta Pixel
- Microsoft Clarity (heatmap e gravação de sessão)
- ActiveCampaign (diffuser/prism): CRM e automação de e-mail
- VisitorAPI (geolocalização do visitante)
- Cloudflare

## 3. Concorrentes

| Concorrente | País | App próprio nas lojas | Gamificação | Checkout | Preço com app | Venda |
|---|---|---|---|---|---|---|
| **TheMembers** | BR | Sim [V] | Não citada | Sim (Pix 0%) [V] | App "grátis" sob condições não divulgadas | Self-serve + especialista |
| **WAID (ex-Curseduca)** | BR | Sim, em todos os planos [V] | Sim [V] | Gateway externo | "12x R$997" / "12x R$1.997" [V] | Demo |
| **Entrega Digital** | BR | Sim (~20 dias) [V] | Não citada | Opcional | Sob proposta (% ou fixo) | Consultiva |
| **Memberkit** | BR | Não citado [V] | Pontos [V] | Externo | R$197–697/mês, sem app | Self-serve, trial |
| **Cademí** | BR | Não citado | Não citada | Multi-gateway | Sem número | Self-serve |
| **Hotmart Club / Greenn / HeroSpark** | BR | **App compartilhado** (Greenn chama de "app próprio") [V] | Hotmart tem | Sim | Grátis, cobram % por venda | Self-serve |
| **Circle** | EUA | Só no Circle Plus [V] | Sim | Sim | Custom | Self-serve → vendas |
| **Mighty Networks** | EUA | Só no Mighty Pro [V] | Sim | Sim | Custom | Trial → demo |
| **Kajabi** | EUA | Plano Pro [V] | — | Sim | US$499/mês (US$399 no anual) | 100% self-serve |
| **Passion.io** | EUA | Expand/Plus [V] | Streaks e badges | Sim, in-app | US$599/mês (anual) | Self-serve |
| **Uscreen** | EUA | Sim [V] | Só no Custom | Sim | US$359/mês + US$0,99 por assinante | Talk to us |
| **Skool** | EUA | Não, app compartilhado [I] | Níveis e leaderboard | Sim | US$9 / US$99 | Self-serve |

**Os concorrentes mais diretos são a WAID e a TheMembers.** A WAID tem a mesma proposta e o mesmo modelo consultivo, com preço parecido. A TheMembers ataca pelo preço, com o app "grátis", mas o app dela aparece com nota 3,4 na loja [V].

**Leituras do mercado**

- Pelo mundo, o app com marca custa entre **US$359 e US$599/mês** ou sai em tier enterprise. No Brasil, a Cativa cobra R$1.499.
- A objeção de custo número 1 é: "a área de membros da Hotmart/Kiwify é grátis". Por isso todos vendem **percepção de valor e retenção**, não features.
- Quase todos têm um "Tutor IA". Ninguém mostra números auditáveis de retenção.

## 4. Oportunidades para um novo entrante

1. **App nas lojas com preço público e self-serve no Brasil.** Hoje todo player brasileiro com app próprio exige uma call. Um tier de R$500–800/mês com limite de membros, voltado a mentores menores que estão no WhatsApp, fica num espaço vazio.
2. **Ser neutro em relação ao checkout.** Funcionar como camada de app e engajamento sobre Hotmart, Kiwify ou Eduzz, via webhook, sem exigir migração.
3. **Gamificação profunda como carro-chefe.** É rara no Brasil, e o Skool prova que atrai.
4. **Transparência como arma de marketing.** Comparar "app com marca × app compartilhado" e "quem é dono da conta de desenvolvedor". Dá para virar conteúdo de SEO.
5. **IA para retenção.** Push personalizado, previsão de churn e próximo conteúdo recomendado, com cases que mostrem números de cohort.
6. **Qualidade do app como prova.** Usar "nota 4,8+ nas lojas" como argumento verificável.

## 5. Como construir algo igual

### A) Só a landing page (1–2 dias)

Uma página estática (Next.js, Astro ou HTML puro) seguindo a estrutura da seção 2:

- Hero com a dor e o mockup do app na loja
- Marquee
- Prova social
- Grid de features
- Bloco de ROI
- Formulário curto com campo de Instagram e honeypot

O formulário vai para o CRM (ActiveCampaign, RD ou HubSpot) e dispara um agendador (Cal.com ou Calendly). Instale GTM, GA4, Meta Pixel e Clarity desde o primeiro dia.

### B) O produto (é o que de fato custa)

| Camada | Opção recomendada |
|---|---|
| App mobile white-label | **React Native + Expo** com um único código-base e builds por cliente via EAS (nome, ícone, cores e bundle ID por configuração). Publicação na **conta de desenvolvedor do cliente** (US$99/ano na Apple, US$25 uma vez no Google) |
| Backend multi-tenant | Supabase/Postgres com RLS por tenant, ou Node/Nest + Postgres |
| Vídeo | Mux, Bunny Stream ou Panda Video (DRM e streaming adaptativo) |
| Comunidade e chat | Construir o feed e usar Stream ou Supabase Realtime para o chat |
| Push | Expo Notifications / FCM + APNs, com segmentação por tag |
| Gamificação | Motor de eventos (assistiu aula, comentou, logou N dias) → pontos, níveis, badges e desbloqueio de conteúdo |
| Pagamentos | Asaas, Pagar.me ou Stripe para assinatura e Pix, mais webhooks de Hotmart, Kiwify e Eduzz para liberar acesso |
| Lives | LiveKit, 100ms ou Zoom SDK |
| IA | Claude API para agentes por tenant (RAG sobre o conteúdo do curso) |

**Atenção às lojas.**

- A Apple rejeita apps "template" idênticos (diretriz 4.2.6) quando publicados por um mesmo fornecedor. Por isso cada app deve sair na conta do cliente e com conteúdo próprio.
- Vender conteúdo digital **dentro** do app iOS pode exigir compra in-app da Apple, conforme as regras atuais de cada região. Muitos players resolvem fazendo a venda pela web e o login no app.

**MVP realista:** cursos, comunidade, push, gamificação simples e integração com checkouts externos. Isso leva de 3 a 4 meses com 2–3 devs. Checkout nativo, IA e automações ficam para a fase 2.

### Fontes
cativa.social/lp/bio · cativa.social/pricing · themembers.com.br · waid.io · entregadigital.app.br/pricing · memberkit.com.br · cademi.com.br · hotmart.com/pt-br/club · greenn.com.br/club · herospark.com · circle.so/pricing · onmighty.com/pricing · kajabi.com/pricing · passion.io/pricing · uscreen.tv/pricing · skool.com/pricing

**Não verificado:** Kiwify, Eduzz Nutror e Astron Members (domínio fora do ar). Todos os números de retenção são autodeclarados pelos fornecedores.
