# Worker de auditoria

Endpoint que a landing page usa para analisar o site de um visitante.

## Por que existe

O navegador não consegue ler o HTML de outro domínio. A política de mesma origem
bloqueia a leitura da resposta a menos que o site de destino envie
`Access-Control-Allow-Origin`, o que sites institucionais praticamente nunca fazem
(verificado em `oab.org.br`, `gov.br` e `uol.com.br` — todos sem o cabeçalho).

Sem este Worker, um analisador no navegador só consegue disparar a requisição e
receber uma resposta opaca: nada de status, cabeçalhos ou conteúdo. Qualquer
"resultado" exibido nessa condição seria inventado.

## Rodar localmente

```bash
cd worker
npm install
npm run dev        # http://localhost:8787/audit?url=silvasatin.adv.br
```

`npm run dev` sobe o ambiente `dev` do `wrangler.toml` (`wrangler dev --env dev`),
que atende `localhost` e `127.0.0.1` e aceita as origens de produção e também
`http://localhost:5173` e `http://localhost:4173`. O servidor Node da raiz
(`npm run worker:dev`) lê as mesmas listas de `[env.dev.vars]`. A configuração
de produção (`[vars]`) não aceita localhost. `wrangler dev --env=""` reescreve
a URL para o host da rota de produção e recusa a origem `http://localhost:5173`
com 403, como em produção.

## Testes e tipos

Os testes e a checagem de tipos do Worker rodam pela raiz, com o Vitest e o
TypeScript instalados lá:

```bash
npm test             # inclui worker/src/*.test.ts e worker/dev-dispatcher.test.ts
npm run typecheck    # inclui tsc -p worker/tsconfig.json --noEmit
```

## Hosts atendidos

O handler só responde aos hostnames de `ALLOWED_HOSTS`, lista separada por
vírgula. Em produção (`[vars]`) é só `servicos-api.pedrosatin.com`; no ambiente
`dev`, `localhost` e `127.0.0.1`. Qualquer outro host recebe 404 sem CORS, antes
do limite por cliente e de qualquer subrequest. Sem a variável, ou com curinga,
vale só o domínio de produção.

O ambiente de produção também desliga o `*.workers.dev` (`workers_dev = false`)
e as preview URLs (`preview_urls = false`). A regra de Rate Limiting do WAF
descrita abaixo filtra pelo host do domínio próprio, e um segundo hostname
passaria sem ela.

## Só HTTPS

Num host atendido, GET e HEAD em `http://` recebem 308 para a mesma URL em
`https://`. Os outros métodos recebem 403, sem contar no limite por cliente e
sem subrequest. Toda resposta em HTTPS leva
`Strict-Transport-Security: max-age=31536000; includeSubDomains`, sem `preload`.
`localhost`, `127.0.0.1` e `[::1]` continuam em HTTP para o servidor de dev.

## Publicar

```bash
npm run deploy     # wrangler deploy --env="", o ambiente de produção
```

O Worker fica só no domínio próprio. Para apontar o front para ele, crie um
`.env` na raiz do projeto:

```
VITE_AUDIT_ENDPOINT=https://servicos-api.pedrosatin.com
```

Trocar de domínio exige mudar a rota em `routes`, o `ALLOWED_HOSTS` de
`[vars]`, a regra do WAF e o `connect-src` de `public/_headers`.

## O que a rota devolve

`GET /audit?url=exemplo.com.br`

- Cadeia completa de redirecionamentos e se `http://` força HTTPS
- Cabeçalhos de cache, compressão e segurança (HSTS, CSP, X-Frame-Options, ...)
- `title`, `meta description`, `canonical`, `viewport`, `lang`, H1/H2
- Imagens sem `alt` e sem `width`/`height` (origem de layout shift)
- Scripts bloqueantes, folhas de estilo, CSS embutido
- Open Graph, Twitter Card e tipos de JSON-LD
- Plataforma detectada (WordPress, Wix, Shopify, Next.js, ...)
- `robots.txt` (inclusive se bloqueia o site inteiro) e `sitemap.xml`
- Contagem de palavras do HTML inicial — revela sites que dependem de
  JavaScript para exibir conteúdo

## PageSpeed

`GET /pagespeed?domain=exemplo.com.br&strategy=mobile` repassa a medição do
PageSpeed Insights. O navegador não recebe a chave: ela fica no secret
`PSI_KEY` do Worker.

`PSI_KEY` é requisito de produção. Sem ela, o Worker usa a cota anônima do
Google, que sai de IPs da Cloudflare compartilhados com outros clientes e
costuma responder 429. Trate a cota anônima só como fallback limitado para
desenvolvimento.

- Produção: o deploy do GitHub Actions copia o secret `PSI_KEY` do repositório
  para o Worker antes de publicá-lo. Se o secret do repositório estiver vazio,
  o Worker mantém o valor já cadastrado. Para cadastrar à mão:
  `npx wrangler secret put PSI_KEY --env=""`.
- `wrangler dev`: use `worker/.dev.vars` com `PSI_KEY=<valor>`.
- Servidor Node local (`npm run worker:dev` na raiz): lê `PSI_KEY` do ambiente
  e escuta só em 127.0.0.1.

Desde 20/11/2026 a produção usa uma chave criada no projeto do Google Cloud
do operador, restrita só à PageSpeed Insights API e gravada no secret
`PSI_KEY` do repositório do GitHub e no Worker. Depois da troca, uma medição
pelo endpoint `/pagespeed` respondeu 200 com resultado do Lighthouse.
`VITE_PSI_KEY` continua fora do deploy. A chave anterior não aparece em nenhum
projeto visível à conta do operador, nem entre as apagadas nos últimos 30
dias, e em 21/11/2026 o Google já a recusava com `API key expired`. Não sobrou
nada para revogar.

O Worker guarda cada medição bem-sucedida por 10 minutos, por destino e
estratégia, na memória do isolate. Repetir a mesma medição nesse intervalo não
gasta cota do Google. O cache é por isolate, então outra região ou outro
isolate mede de novo.

### Teto de chamadas ao Google

A cota padrão de uma chave da PageSpeed Insights API é de 25.000 consultas por
dia e 400 a cada 100 segundos, o que dá 240 por minuto. Fonte: [Monitoring
Performance with the PageSpeed Insights
API](https://dev.to/addyosmani/monitoring-performance-with-the-pagespeed-insights-api-33k7),
de Addy Osmani, da equipe do Chrome no Google. As páginas
[Get Started](https://developers.google.com/speed/docs/insights/v5/get-started),
[referência REST](https://developers.google.com/speed/docs/insights/rest) e
[FAQ](https://developers.google.com/speed/docs/insights/faq) da API não
publicam os números. O valor que vale para a chave do projeto aparece no Google Cloud
Console, em **APIs e serviços** > **PageSpeed Insights API** > **Cotas**.

A cota lida no console em 20/11/2026 para a chave em produção é de 25.000
consultas por dia e 30 por minuto.

Além do limite por cliente, o Worker limita as chamadas que saem para o
Google. Os valores ficam em `PAGESPEED_UPSTREAM_LIMITS`, em `src/index.ts`:

| Teto | Valor | Conta |
| :--- | :--- | :--- |
| Por bloco (/48 no IPv6, /24 no IPv4) | 4 por minuto | duas análises no bloco, cada uma com 2 chamadas ao Google (mobile e desktop) |
| Por isolate | 6 por minuto | 4 isolates × 6 = 24, 80% da cota de 30/min |
| Por isolate | 250 por hora | 4 isolates × 250 × 24 h = 24.000, abaixo das 25.000 diárias |

Os tetos cabem na cota efetiva de 30/min da chave atual. Com até quatro
isolates recebendo medições ao mesmo tempo, 4 × 6 = 24 por minuto, 80% da
cota de 30, com margem de 20%. O alerta no Cloud Monitoring dispara acima de
24 consultas em 60 s; se ele disparar, a premissa de quatro isolates deixou
de valer.

A conta da tabela supõe até quatro isolates recebendo medições ao mesmo
tempo, porque o público do site está no Brasil e passa por poucos data centers
da Cloudflare. Com mais isolates, o teto real cresce na mesma proporção, e a
regra do WAF e o alerta de cota no Google Cloud ficam como as proteções
seguintes.

O teto por bloco fecha o caminho do security audit. Antes, 32 /64 de um mesmo
/56, cada um com 30 medições por minuto e query única para escapar do cache,
faziam 960 chamadas ao Google. Agora fazem 4.

Os tetos são aproximações, com dois limites conhecidos:

- As janelas são fixas, como as do limite por cliente. Na virada do minuto, um
  isolate pode soltar até 2 × 6 = 12 chamadas (fim de uma janela e começo da
  seguinte); quatro isolates em rajada podem chegar a 48 numa virada, acima
  dos 30 da chave. Aí o Google devolve 429 e o visitante recebe a mesma
  resposta de indisponível, sem custo extra na chave. A cota padrão de 400 a
  cada 100 segundos continua como referência (fonte acima).
- O teto do isolate é dividido entre todos os blocos. Dois blocos esgotam o
  minuto. Um bloco sozinho chega a 240 chamadas por hora, abaixo do teto
  horário de 250; dois blocos ativos no mesmo isolate podem esgotar a hora.
  Enquanto isso durar, outros visitantes que caírem no mesmo isolate só
  recebem medições que já estejam no cache. A troca é proposital: o teto
  protege a cota da chave, e a regra do WAF limita quem tenta esgotá-lo.

Só a chamada que sai para o Google conta. Resposta do cache não gasta nenhum
dos tetos. Quando um deles acaba, o visitante recebe a mesma resposta da cota
esgotada no Google, 429 com `{"error":"PageSpeed indisponível."}`, e o Google
não é chamado. O front trata como limite de uso do Google e espera mais entre
as tentativas, que também não saem do Worker enquanto o teto durar. O log
registra `pagespeed upstream cap reached` com o nome do teto esgotado: `bloco`,
`minuto` ou `hora`.

## Destinos aceitos

Toda saída HTTP da auditoria (alvo, redirecionamentos, `robots.txt`, sitemaps e
a versão `http://`) passa pela mesma validação:

- só `http:` e `https:`, sem usuário e senha na URL e sem porta customizada
  (`https://exemplo.com:8443` recebe "Domínio inválido");
- nomes como `localhost`, `*.local`, `*.internal` e `*.home.arpa` são recusados;
- o host é resolvido por DoH (A e AAAA) e recusado se algum endereço for
  interno ou reservado: faixas privadas, laço local, link-local, CGNAT
  (100.64.0.0/10), 198.18.0.0/15, multicast, 240.0.0.0/4, IPv6 fora de
  2000::/3 (inclui `::`, `fc00::/7`, `fe80::/10`, `fec0::/10`) e IPv4 embutido
  em `::ffff:`, NAT64 (`64:ff9b::/96`) e 6to4 (`2002::/16`);
- DNS sem resposta conclusiva recusa o destino. Se só uma das consultas (A ou
  AAAA) falhar e a outra trouxer endereços públicos, o destino é aceito.

O resultado do DNS fica guardado por host durante a requisição, então cada host
custa duas consultas por auditoria. Quando a consulta de um sitemap falha por
rede, DNS ou limite de subrequests, o relatório marca o sitemap como não
verificado em vez de ausente.

Sitemaps só são buscados no host do site auditado ou na variante com ou sem
`www.`, inclusive nos redirecionamentos. Subdomínios e outros domínios ficam de
fora: sem a Public Suffix List não há como separar um subdomínio do próprio
site de outro cliente da mesma plataforma (`*.pages.dev`, `*.github.io`). Para
IP literal, só o próprio IP. Um sitemap citado no `robots.txt` em outro host
não é buscado, e o relatório o marca como não verificado.

Cada auditoria tem teto de 40 subrequests, somando fetches e consultas DoH. Uma
auditoria comum gasta perto de 12. Se a página principal passar do teto, a
resposta traz `ok: false` com a explicação; se o teto acabar durante a
verificação de `robots.txt` e sitemap, o sitemap sai como não verificado.

Erros inesperados (rede, runtime) vão para o log do Worker. O cliente recebe
uma mensagem fixa em português, sem o texto da exceção.

O Worker usa o fetch da plataforma, que já bloqueia redes privadas; a checagem
por DoH não fixa o IP que o fetch vai usar.

No servidor Node local, `worker/dev-server.mjs` instala como dispatcher global
do undici o `Agent` definido em `worker/dev-dispatcher.mjs` porque o Node não
impõe bloqueio de rede privada. O dispatcher resolve o hostname de cada conexão
nova pelo mesmo DoH público, sem consultar o DNS do sistema, e recusa endereço
interno ou reservado antes de abrir o socket. IP literal interno é recusado sem
consulta. Só a consulta ao próprio `cloudflare-dns.com` usa a resolução do
sistema, ainda filtrada pelas mesmas faixas de IP público. O certificado TLS de
`cloudflare-dns.com` impede que um IP público forjado responda pelo DoH. Um IP
privado nessa resolução só faz a auditoria falhar. Com esse dispatcher próprio,
o dev server deixa de usar `HTTP_PROXY` e `NODE_USE_ENV_PROXY`, e cada conexão
nova faz duas consultas DoH, dos tipos A e AAAA, sem cache.

Tetos de leitura: 3 MB para HTML, 128 KB para `robots.txt` e 1 MB para cada
sitemap. A cadeia da página principal tem até seis requisições; as de
`robots.txt` e de cada sitemap, até três. Todas têm 12 segundos para
cabeçalhos e corpo. O proxy do PageSpeed tem destino fixo, teto de 12 MB e 45
segundos, e repassa o corpo sem reprocessar o JSON.

O parser de HTML percorre o documento em tempo linear. O HTML vem do site
auditado, e as regex com retrocesso de antes deixavam um documento hostil de
100 KB custar segundos de CPU.

## Limite por cliente

Cada cliente tem, por minuto, 10 requisições para `/audit` e 30 para
`/pagespeed`. IPv4 conta por endereço; IPv6 conta pelo prefixo /64, porque um
provedor entrega um /64 inteiro a cada assinante e trocar de endereço dentro
dele não pode zerar o contador.
Uma auditoria completa faz uma chamada a `/audit` e duas a `/pagespeed`
(celular e computador), e o front repete cada medição até três vezes; o
orçamento separado evita que as medições consumam o limite da auditoria. O 429
do limitador traz `code: "rate_limited"`, e o front mostra uma mensagem própria
em vez de culpar o Google. As medições que saem para o Google passam ainda
pelos tetos por bloco e por isolate de [Teto de chamadas ao
Google](#teto-de-chamadas-ao-google).

Um bloco grosso, o /48 no IPv6 e o /24 no IPv4, abre no máximo 32 contadores
de cliente em cada rota. Os clientes novos do bloco que passam disso dividem um
contador do próprio bloco, com o mesmo limite de um cliente (10 `/audit` e 30
`/pagespeed` por minuto). Quem gira /64 dentro de um /48 gasta só o orçamento
desse /48 e ocupa no máximo 33 entradas por rota.

O contador vive na memória de cada isolate e guarda até 5000 entradas. Quando
enche, as janelas vencidas saem primeiro. Se todas estiverem ativas, o cliente
novo divide o contador do próprio bloco. Se o bloco ainda não tem contador, a
janela mais antiga sai para abrir a vaga, e a tabela não passa de 5000. Um
bloco ocupa no máximo 66 entradas somando as duas rotas, então encher a tabela
exige pelo menos 76 blocos. Nenhum contador é dividido entre blocos.

Esse limite é por isolate: cada data center e cada isolate da Cloudflare
contam à parte, então o limite efetivo fica acima do nominal. Origens HTTP
podem ser forjadas fora do navegador. A proteção forte é uma regra de Rate
Limiting no WAF da Cloudflare, que conta em toda a borda antes de o Worker
rodar. Desde 20/11/2026 a regra está ativa na zona `pedrosatin.com`, com a
expressão `(http.host eq "servicos-api.pedrosatin.com")`, característica IP,
20 requisições a cada 10 segundos e ação Block por 10 segundos. É a única
regra de rate limiting que o plano Free permite (contador 1/1). Não houve
teste de saturação em produção. Para reverter, desative a regra no painel.
Os passos abaixo servem para recriá-la:

1. No painel da Cloudflare, abra a zona `pedrosatin.com`.
2. Vá em **Security** > **WAF** > **Rate limiting rules** (no painel novo,
   **Security** > **Security rules** > **Create rule** > **Rate limiting rule**).
3. Dê um nome, por exemplo `servicos-api`.
4. Em **If incoming requests match**, use a expressão
   `(http.host eq "servicos-api.pedrosatin.com")`.
5. Em **With the same characteristics**, deixe **IP**.
6. Em **When rate exceeds**, use 20 requisições a cada 10 segundos. No plano
   Free, o período de 10 segundos e a característica IP são os únicos
   disponíveis. Uma análise completa faz até 7 requisições (uma auditoria e
   duas medições com até três tentativas cada), então esse valor deixa folga
   para uso normal.
7. Em **Then take action**, escolha **Block** com duração de 10 segundos e
   salve com **Deploy**.

A regra não substitui a cota no Google Cloud. No projeto do Google Cloud do
operador já existe um alerta no Cloud Monitoring: dispara com mais de 24
consultas à PageSpeed Insights numa janela de 60 segundos (80% da cota de
30/min), sobre a métrica de uso de cota
`serviceruntime.googleapis.com/quota/rate/net_usage` filtrada pelo serviço
`pagespeedonline.googleapis.com`, e avisa por e-mail o dono do projeto. O
alerta não bloqueia o uso e não cobre o teto diário. O disparo e a entrega
do e-mail não foram testados.


## Contagens agregadas

O binding opcional `ANALYTICS` grava no dataset `servicos_events`. Cada chamada
usa somente `blobs: [evento, status]` e `doubles: [1]`, sem indexes. O status é
vazio, exceto em `audit_completed`, quando vale `ok` ou `error` conforme o
resultado de `/audit`. Não há URL auditada, IP, User-Agent, texto de formulário,
identificador de pessoa/sessão ou cookie nesse payload.

`audit_started` conta requisições de `/audit` aceitas após método, origem,
limite e parâmetro obrigatório. `audit_completed` conta sua resposta no Worker,
inclusive cache do isolate e falhas; repetições servidas pelo cache do navegador
(`cache-control: public, max-age`) não chegam ao Worker. Isso mede a etapa do
Worker, não o término de todas as fontes DNS e PageSpeed do navegador.
`whatsapp_result_click` conta links que compartilham o resultado;
`whatsapp_form_click` conta apenas o botão principal do formulário de orçamento.
Links genéricos do cabeçalho e CTA só contam quando há resultado; links genéricos
de contato (lateral e rodapé) não entram na contagem.

O navegador envia apenas o enum em texto para `POST /events`, com `keepalive`,
credenciais omitidas e sem referrer. A rota exige origem autorizada e
`cf-connecting-ip`, aplica limite de 30 requisições por minuto por cliente, limita
o corpo a menos de 64 bytes e recusa valores adicionais. Os cliques seguem sem
esperar a rede. O envio é best-effort: bloqueadores, falhas de rede e navegação
podem perder eventos. Origem/CORS não autentica clientes fora do navegador,
então as contagens continuam sujeitas a cliques repetidos ou forjados dentro do
limite de taxa. Não representam visitantes únicos nem têm garantia de entrega.
Ausência do binding ou exceção de `writeDataPoint` não muda a resposta da API.

### Plano e ativação

Consulta documental em **2026-11-29**, antes da configuração:

- [Pricing](https://developers.cloudflare.com/analytics/analytics-engine/pricing/)
  inclui Workers Free com 100.000 pontos escritos/dia e 10.000 consultas/dia.
  A página informa que a cobrança ainda não começou e apresenta os preços
  antecipadamente.
- [Limits](https://developers.cloudflare.com/analytics/analytics-engine/limits/)
  informa retenção de três meses, até 250 pontos por invocação, 20 blobs e 20
  doubles por ponto, 16 KB totais em blobs e um index de até 96 bytes.

Assim, o plano documentado cobre este binding. O
[guia oficial](https://developers.cloudflare.com/analytics/analytics-engine/get-started/)
orienta declarar `analytics_engine_datasets` no Wrangler e informa que a primeira
escrita cria o dataset automaticamente, sem criá-lo manualmente no dashboard.
Não documenta habilitação prévia obrigatória da conta pelo painel.
A [configuração do Wrangler](https://developers.cloudflare.com/workers/wrangler/configuration/#analytics-engine-datasets)
confirma essa chave e o descarte local por padrão.

`worker/wrangler.toml` declara o binding de produção. `env.dev` não o declara,
portanto o desenvolvimento continua sem contagem remota. Nenhum deploy ou
mudança de conta foi feito nesta implementação. A aceitação real do binding
pela conta Free e as permissões do token de deploy ainda precisam ser validadas
pelo operador ao publicar. Se a conta exigir ativação, faça-a manualmente no
painel antes de publicar com o binding; não há ativação automática neste código.
Para publicar sem contagem enquanto isso, remova apenas o bloco
`[[analytics_engine_datasets]]`; o Worker suporta essa ausência.

### Consulta

Com o ID da conta em `CF_ACCOUNT_ID` e um token com `Account Analytics Read` em
`CF_ANALYTICS_TOKEN`, execute localmente:

```bash
curl "https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/analytics_engine/sql" \
  --header "Authorization: Bearer ${CF_ANALYTICS_TOKEN}" \
  --data "SELECT blob1 AS evento, blob2 AS status, SUM(_sample_interval * double1) AS total FROM servicos_events WHERE timestamp >= NOW() - INTERVAL '7' DAY GROUP BY evento, status ORDER BY evento, status"
```

O fator `_sample_interval` compensa amostragem; os totais podem ser estimados.
O dataset aparece após a primeira escrita. O token de consulta nunca vai para
o frontend nem precisa ser adicionado ao Worker. A SQL API e a persistência
remota não foram exercitadas durante a implementação local.
