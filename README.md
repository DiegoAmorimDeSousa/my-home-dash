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
  casa/               aba Casa: logica.js (regras puras, testadas), dados.js (Firestore),
                      tela.js (listas, itens, edição), ligar-gastos.js (folha "Isso teve gasto?")
  folha.js            folhas e diálogos do painel (no lugar de alert/confirm/prompt)
  util.js             esc, brl, ícone de check
  atualizar.js        confere versao.json e recarrega quando sai versão nova
  config.js           cidade do clima, tempo pra voltar ao Início, divisão do futebol no resumo
  painel.css          visual do painel
shared/
  firebase.js         conexão única com o Firebase (config + login anônimo)
  frame.js            comunicação módulo ↔ painel (frameId, altura do iframe)
  compacto.js         marca body.is-compact quando a URL tem ?compact=1 (cards antigos)
modulos/
  futebol/            tabela, mata-mata e campeões (Firestore: times, matamata, temporadas)
  valorant/           tabela VCT (planilha Google) — fora do painel por enquanto
```

Início, Tarefas, Casa e Finanças são desenhados direto pelo painel. A aba
Futebol abre a página completa do módulo num iframe, carregado só na primeira
vez que a aba é aberta. Depois de alguns minutos sem toque, o painel volta pro Início.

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

## Publicar

A cada publicação, atualize `versao.json` e a constante `VERSAO` em `painel/atualizar.js` com o mesmo valor (data e hora). O painel aberto confere
o arquivo a cada 10 minutos e recarrega quando estiver no Início sem nada aberto.

## Regras do Firestore

Toda coleção usada precisa de regra liberando o usuário logado (login anônimo),
inclusive `tarefas`, `listas`, `itens`, `orcamento` e `futebolHistorico`.

## Testes

```
node --test tests/*.test.mjs
```
