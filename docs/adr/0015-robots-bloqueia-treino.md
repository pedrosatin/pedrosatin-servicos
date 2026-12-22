# robots.txt recusa treino de IA e libera busca

O `robots.txt` liberava todos os crawlers de IA, inclusive os que coletam para treinar modelos. O palpitae já bloqueava esses.

**Decisão:** `public/robots.txt` nega o site aos agentes da lista gerenciada da Cloudflare, a mesma do palpitae, e declara `Content-Signal: search=yes,ai-train=no,use=reference`. Buscadores e agentes acionados pelo usuário (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot) não têm grupo próprio: um grupo próprio deixaria de herdar o `Content-Signal` da regra geral.

**Consequências:** o `/index.md` (ADR 0014) atende busca e usuário, não treino. A lista é cópia e não se atualiza sozinha. Alguns agentes fazem mais que treino: `Google-Extended` também controla o uso do conteúdo como fonte nas respostas do Gemini (não afeta a Busca Google), `GoogleOther` é de uso geral do Google, e `Baiduspider` e `PetalBot` alimentam os buscadores Baidu e Petal. `robots.txt` é um pedido: barrar quem o ignora exige regra na borda.
