# my-home-dash

Painel da casa, hospedado no GitHub Pages. HTML/CSS/JS puro, sem build.
Pensado pra ficar aberto na tela da Alexa (1280×800, toque), mas funciona no PC e no celular.

## Estrutura

```
index.html            painel principal (precisa ficar na raiz por causa do GitHub Pages)
painel/
  app.js              relógio, clima, abas e a tela de Início (tarefas de hoje, boss, gastos, cômodos, futebol)
  casa/               aba Casa: logica.js (regras puras, testadas), dados.js (Firestore),
                      tela.js (listas, itens, edição), ligar-gastos.js (folha "Isso teve gasto?")
  config.js           cidade do clima, tempo pra voltar ao Início, divisão do futebol no resumo
  painel.css          visual do painel
shared/
  firebase.js         conexão única com o Firebase (config + login anônimo)
  frame.js            comunicação módulo ↔ painel (frameId, altura do iframe)
  compacto.js         marca body.is-compact quando a URL tem ?compact=1 (cards antigos)
modulos/
  financas/           gestão financeira (Firestore: transacoes, orcamento)
  futebol/            tabela, mata-mata e campeões (Firestore: times, matamata, temporadas)
  tarefas/            checklist diário + boss (Firestore: tarefas/estado)
  valorant/           tabela VCT (planilha Google) — fora do painel por enquanto
```

A aba Casa também é nativa (Firestore: listas, itens; lê transacoes pra somar gastos).
O Início é desenhado direto pelo painel. As abas Tarefas, Finanças e Futebol
abrem a página completa de cada módulo num iframe, carregado só na primeira vez
que a aba é aberta. Depois de alguns minutos sem toque, o painel volta pro Início.

## Regras do Firestore

Toda coleção usada precisa de regra liberando o usuário logado (login anônimo),
inclusive `tarefas`, `listas`, `itens` e `orcamento`.

## Testes

```
node --test tests/*.test.mjs
```
