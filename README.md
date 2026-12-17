# my-home-dash

Painel da casa, hospedado no GitHub Pages. HTML/CSS/JS puro, sem build.
Pensado pra ficar aberto na tela da Alexa (1280×800, toque), mas funciona no PC e no celular.

## Estrutura

```
index.html            painel principal (precisa ficar na raiz por causa do GitHub Pages)
versao.json           versão publicada; o painel aberto recarrega sozinho quando ela muda
painel/
  app.js              relógio, clima, abas e a tela de Início (tarefas de hoje, boss, gastos, casa, futebol)
  tarefas/            aba Tarefas: logica.js (repetição, dos dois, recarga do boss — testadas),
                      store.js (Firestore: tarefas/estado), tela.js (aba e folha de criar/editar),
                      boss.js (golpe e derrota do boss)
  financas/           aba Finanças: logica.js (gasto do mês, grupos, comparação de 3 meses — testadas),
                      categorias.js, calculo.js (contas do mês), colar.js (lista colada), dados.js (Firestore),
                      tela.js (Visão), movimentacoes.js, inserir.js (folha de inserir gastos), contas.js
  futebol/            aba Futebol: logica.js (tabela, destaques, histórico, chave — testadas), paises.js,
                      divisoes.js, dados.js (Firestore), historico.js (foto diária), tela.js (Tabela),
                      graficos.js, matamata.js, gerenciar.js
  casa/               aba Casa: logica.js (regras puras, testadas), dados.js (Firestore),
                      tela.js (listas, itens, edição), ligar-gastos.js (folha "Isso teve gasto?"),
                      maquete.js + planta.js (maquete isométrica no topo da aba; a planta
                      — cômodos, paredes, móveis — é só dados em planta.js)
  folha.js            folhas e diálogos do painel (no lugar de alert/confirm/prompt)
  util.js             esc, brl, ícone de check
  atualizar.js        confere versao.json e recarrega quando sai versão nova
  config.js           cidade do clima, tempo pra voltar ao Início, divisão do futebol no resumo
  painel.css          visual do painel
shared/
  firebase.js         conexão única com o Firebase (config + login anônimo)
  frame.js            comunicação módulo ↔ painel em iframe (só o Valorant usa)
  compacto.js         marca body.is-compact quando a URL tem ?compact=1 (cards antigos)
modulos/
  valorant/           tabela VCT (planilha Google) — fora do painel por enquanto
```

Todas as abas (Início, Tarefas, Casa, Finanças e Futebol) são desenhadas
direto pelo painel; cada aba só começa a ler o banco na primeira vez que abre. Depois de alguns minutos sem toque, o painel volta pro Início.

## Tarefas

- Pra quem: Diego, Beatriz, cada um a sua (cópia pra cada um) ou dos dois
  (uma tarefa só; quem marcar diz quem fez).
- Repetição: todo dia, dias da semana, ou a cada N dias/semanas/meses (fica
  pendente até alguém fazer, com selo de atraso).
- Concluir bate no boss; na virada do dia, diárias e semanais esquecidas
  recarregam a vida dele (as "a cada N" não). Itens da Casa também batem no
  boss pela urgência (urgente 80, logo 55, quando der/sem 30).

## Finanças

- Gasto do mês = todas as compras com data no mês, qualquer método (débito, V.A,
  crédito, cartão da mãe), menos as categorias Fatura (pagamento de fatura) e
  Investimento.
- Destaques: Mercado, Gasolina (também reconhecida pela descrição: gasolina,
  posto, combustível), Lanche e Contas da casa (categoria Contas), mais o total
  do cartão da mãe.
- "Gastamos mais ou menos?" compara os dois últimos meses fechados; o mês atual
  aparece como "até agora".

## Futebol

- Os resultados chegam pela planilha (Apps Script), que atualiza `times`.
- Sub-abas: Tabela, Mata-mata, Copas e Títulos.
- Copas (Libertadores: 1º–6º do Brasil A e do Mundo A; Sul-Americana: 7º–12º):
  o "Encerrar temporada" sorteia 3 grupos de 4 (2 do Brasil + 2 do Mundo),
  turno e returno; quando os grupos acabam, o Apps Script monta quartas e semi
  (ida e volta) e a final em jogo único com os 2 primeiros de cada grupo e os 2
  melhores 3º. Ficam na coleção `matamata` (`fase: "Grupos"` nos jogos de
  grupo). Cada jogo real preenche o próximo jogo do time em cada competição.
  O script está em `apps-script/futebol.gs`; `?action=copas&dia=AAAA-MM-DD`
  gera as copas a partir de uma foto do histórico.
- Gráficos: ataque × defesa, vitórias/empates/derrotas e evolução da posição.
- Histórico: o painel aberto guarda uma foto por dia da tabela em
  `futebolHistorico/AAAA-MM-DD` (só quando há resultado novo; ~8 KB por dia).
- Campeões: cada final de mata-mata com vencedor é guardada em
  `futebolHistorico/campeoes`, então o título continua na lista depois de
  "Gerar chaveamento" (que apaga a chave).
- Títulos (quadro de honra, contado desde 04/12/2026): ao gravar a foto do dia,
  o painel guarda em `futebolHistorico/carreira` as divisões em que cada time já
  jogou e, quando a temporada vira (soma de jogos cai pra menos da metade), a
  tabela final de cada divisão. Os títulos de liga vêm da coleção
  `temporadas`, gravada pelo "Encerrar temporada" (campeão de cada divisão e
  campeão geral); a tabela da carreira dá os vices (só quando o 1º dela bate
  com o campeão oficial), acessos, rebaixamentos, nunca caiu e nunca jogou a A.
  O Apps Script zera os times sem mudar `atualizadoEm`, então, quando aparece
  uma temporada nova ainda não registrada, o painel força a foto na hora.
  Os campeões de 2019–2025 (antes do painel) ficam em
  `painel/futebol/titulosAntigos.js` — só campeões, com o nome igual ao do time.
- "Gerenciar": adicionar/editar time, importar totais, gerar chaveamento e
  encerrar temporada (estes dois chamam o Apps Script).

## Telegram

Lembretes pelo bot do Telegram, enviados pelo GitHub Actions
(`.github/workflows/telegram.yml`, script em `telegram/`):

- **12:00** — para cada um, as tarefas que ficaram por fazer ontem.
- **22:00** — o que falta hoje, com as críticas em destaque e as tarefas paradas
  há dias; no domingo vem junto o resumo da semana.
- **Dom, seg e qui às 10:00** — resumo das tabelas de futebol, só pro Diego.

Quem dispara no horário é o cron-job.org (3 cronjobs, fuso America/Sao_Paulo),
chamando a API `workflow_dispatch` do `telegram.yml` com
`{"ref":"main","inputs":{"mensagem":"ontem|hoje|futebol","so_diego":"false"}}` e
um token fine-grained do GitHub (só este repositório, Actions: Read and write).
**O token vence em 07/03/2027** (avisa no topo do Início 30 dias antes e no Telegram do Diego 14 dias antes; a data fica em `painel/integracoes/lista.js`): quando vencer, gere outro e troque nos 3
cronjobs. Os agendamentos do próprio GitHub foram tirados porque atrasavam horas.
Secrets (Settings → Secrets and variables →
Actions): `TELEGRAM_TOKEN`, `TELEGRAM_DIEGO`, `TELEGRAM_BEATRIZ`, e
`FIREBASE_EMAIL`/`FIREBASE_SENHA` (conta da casa, pra ler o banco). Para descobrir
um chat id: a pessoa manda "oi" pro bot e abre
`https://api.telegram.org/bot<TOKEN>/getUpdates`.

Testar na mão: Actions → **Telegram** → *Run workflow*, escolha a mensagem e
deixe "só pro Diego" marcado. Localmente, sem enviar:
`DRY_RUN=1 MENSAGEM=hoje node telegram/enviar.mjs`.

O workflow **Manter agendamentos ativos** faz um commit vazio todo dia 1º, porque
o GitHub desliga agendamentos depois de 60 dias sem atividade.

O painel abre direto numa aba pelo `#` da URL (`#tarefas`, `#casa`,
`#financas`, `#futebol`) — é o link que vai nas mensagens.

## Integrações

A engrenagem no topo (ou `…/#integracoes`) abre o mapa de manutenção: cada serviço
que o painel usa (cron-job.org, GitHub Actions, Telegram, GitHub Pages, Firebase,
Apps Script, serviços sem cadastro), para que serve, onde está configurado,
quais segredos usa e **onde** eles ficam (nunca o valor: o repositório é
público), quando vencem e o que fazer se der problema. Com status ao vivo pela
API pública do GitHub: se cada lembrete do cron-job.org disparou no último
horário, o último envio, o último commit mensal e se o site está na versão nova.
A lista fica em `painel/integracoes/lista.js`; serviço novo ou token renovado
é ali.

## Publicar

A cada publicação, atualize `versao.json` e a constante `VERSAO` em `painel/atualizar.js` com o mesmo valor (data e hora). O painel aberto confere
o arquivo a cada 10 minutos e recarrega quando estiver no Início sem nada aberto.

## Caixa de entrada (gastos e tarefas pelo chat)

Gastos e tarefas da casa mandados pelo chat entram por uma planilha privada,
"my-home-dash · Caixa de entrada" (abas Gastos, Tarefas e Referência). O Claude
escreve as linhas pelo Google Sheets; o `apps-script/caixa.gs`, no mesmo projeto
do futebol, lê de 5 em 5 minutos as linhas com status vazio e grava em
`transacoes` ou `itens` com o service account. Cada linha vira um documento de
id fixo (`caixa-<id>`), então ler a mesma linha duas vezes não duplica nada.
Linha com problema fica com status "erro" e o motivo; corrigir e apagar o
status faz ela ser lida de novo.

Instalação (uma vez): propriedade do script `CAIXA_PLANILHA_ID` com o id da
planilha, arquivo `caixa.gs` colado no projeto, e ▶ `instalarCaixa()`.

## Segurança (login e chave)

O repositório é público, então nada que está aqui é segredo. Por isso:

- **Firestore:** o painel entra com a conta da casa (e-mail e senha do
  Firebase Authentication; cada aparelho pede uma vez e guarda). As regras só
  aceitam o UID dessa conta — cópia em `firestore.rules`. O login anônimo fica
  desligado no Firebase.
- **Apps Script:** o endereço está em `painel/futebol/dados.js`, então toda
  chamada precisa da chave `CHAVE_PAINEL` (Propriedades do Script). O celular
  manda a chave junto do placar; o painel pede a chave uma vez em "Gerenciar".

Passo a passo de como ligar tudo isso: `docs/seguranca.md`.

## Testes

```
node --test tests/*.test.mjs
```
