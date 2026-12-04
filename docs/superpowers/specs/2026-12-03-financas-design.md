# Finanças: aba nativa focada em "gastamos mais ou menos?"

## Por que

O casal (Diego e Beatriz) abre Finanças mais ou menos uma vez por semana e,
principalmente, no fim do mês. O que querem ver:

- **se gastaram mais ou menos** que nos meses anteriores (comparam o mês
  inteiro, normalmente 3 meses);
- **quanto gastaram no total**;
- **onde gastaram mais**, com destaque para **mercado, gasolina, lanche e
  contas da casa**;
- **o total do cartão da mãe** ("bem importante");
- e o que mais der pra acompanhar, sem competir com o principal.

Hoje Finanças é uma página separada em iframe, no visual antigo, cheia de
gráficos (pizza, método, por dia, por mês) e com 5 avisos nativos do navegador.
Tarefas e Casa já viraram abas nativas do painel; Finanças deve seguir o mesmo
caminho (pedido do usuário: "fazer o mesmo para finanças").

## Decidido com o usuário

- **Comparação = mês fechado contra mês fechado**, últimos 3 meses; o mês atual
  aparece como "até agora".
- **Destaques: Mercado, Gasolina, Lanche, Contas da casa**, mais o **Total** e o
  **Cartão da mãe**.
- O resto (decisões abaixo marcadas como minhas) foi delegado: "pode ir no que
  você entender e recomenda".

## Abordagens consideradas

1. **Aba nativa no painel, sem Chart.js (escolhida).** Mesmo visual, folhas e
   diálogos de Tarefas/Casa (`painel/folha.js`); barras em CSS/SVG simples, que
   bastam pra comparação de 3 meses e são leves na Alexa. Custo: reescrever a
   tela.
2. Aba nativa mantendo Chart.js. Descartada: biblioteca externa só para barras
   simples, visual difícil de casar com o painel.
3. Manter o iframe e só trocar o CSS. Descartada: os avisos nativos e o
   formulário continuariam separados, como já se decidiu para Tarefas.

## O que os dados mostram (205 transações em 03/12/2026)

- Categorias reais incluem Mercado, Lanche, Gasolina, Carro, Viagem, Contas,
  Fatura, Investimento, Casinha, Casa, Pedágio, Estacionamento, Stream etc.
- **Gasolina está espalhada**: "Gasolina" em Gasolina, Carro, Viagem e até
  Contas; postos aparecem como "AutoPostoTopazio" em Carro.
- **Contas da casa já são lançadas** como transações na categoria **Contas**
  (Celesc, Casan, internet, parcela da casa, seguro do carro).
- **Fatura** = pagamento de fatura de cartão (o gasto já foi lançado como
  compra no crédito). **Investimento** = compra de ações (não é gasto).
- Métodos: débito, V.A, crédito, cartão da mãe (`cartao_mae`), indefinido.

## Regras (puras, testadas) — `painel/financas/logica.js`

Testes em `tests/financas-logica.test.mjs`.

- **Gasto do mês** = todas as transações com `data` no mês (pela data da
  compra), **qualquer método** (débito, V.A, crédito, cartão da mãe),
  **exceto categorias Fatura e Investimento**. Isso muda a regra antiga da Visão
  geral, que deixava crédito e cartão da mãe de fora até a fatura ser paga — com
  ela a gasolina (paga no cartão da mãe) quase sumia.
- **Grupos de destaque** (cada transação cai em no máximo um, nesta ordem):
  1. **Gasolina**: categoria "Gasolina" **ou** descrição contendo
     gasolina/posto/combustível (sem acento, sem caixa), em qualquer categoria;
  2. **Contas da casa**: categoria "Contas";
  3. **Mercado**: categoria "Mercado";
  4. **Lanche**: categoria "Lanche".
- **Cartão da mãe** = soma das transações com método `cartao_mae` no mês (todas,
  inclusive gasolina; é um total à parte, não um grupo).
- **Comparação de 3 meses**: para os 2 meses fechados anteriores e o atual
  (parcial): Total, cada grupo, Cartão da mãe; variação do último mês fechado
  contra o anterior em R$ e %, e do mês atual mostrar só "até agora".
  "Gastamos mais ou menos" responde comparando os dois últimos meses fechados.
- **Onde gastamos mais**: todas as categorias do mês escolhido, da maior pra
  menor, com valor e % do total (categorias por nome exato; "Saude"/"Saúde"
  ficam separadas como estão nos dados).
- Normalização de método reaproveita `normMetodo` existente.
- **Parcelas**: hoje não há nenhuma transação com `parcela` preenchida. Cada
  documento conta na própria data, sem tratamento especial (se um dia vierem
  parcelas, uma por documento com a data de cada parcela, funciona igual).
- **Início usa a mesma regra**: o card "Gastos de <mês>" do Início passa a usar
  o gasto do mês de `logica.js` (com crédito e cartão da mãe, sem Fatura e
  Investimento), pra bater com a aba; o subtítulo vira o total do cartão da mãe
  ("dos quais R$ X no cartão da mãe").

## Telas (aba `#vista-financas`, nativa)

1. **Topo**: mês atual — "Dezembro até agora: R$ X" e, ao lado, "Novembro
   fechou em R$ Y (▲/▼ Z% vs outubro)"; cartão da mãe do mês em destaque.
2. **Comparação 3 meses** (o centro da tela): uma linha por destaque — Total,
   Mercado, Gasolina, Lanche, Contas da casa, Cartão da mãe — com três barras
   (mês −2, mês −1, atual parcial, este com textura/transparência para indicar
   que não fechou), valores e seta ▲▼ entre os dois meses fechados (vermelho
   subiu, verde desceu).
3. **Onde gastamos mais**: ranking de categorias, com seletor de mês (padrão:
   mês atual).
4. **Movimentações**: lista do mês com filtros (mês, categoria, método, quem,
   busca), tocar na linha abre folha de edição (descrição, valor, data,
   categoria, método, quem) com "Apagar" via `confirmar`.
5. **Contas do mês**: o que existe hoje (salários e benefícios, resumo e reserva,
   contas com quem paga e checks de pago, divisão, "Dá pra comprar?"), no visual
   novo; adicionar/excluir conta e erros via diálogos do painel.
6. **"+ Inserir gastos"**: o formulário atual (várias linhas e colar lista) numa
   folha.

Navegação interna: duas sub-abas "Visão" (1–4) e "Contas do mês" (5), e o botão
"+ Inserir gastos" sempre visível, como hoje.

## Restrições

- Mesmas do painel: JS puro, sem build, GitHub Pages, Firestore plano gratuito;
  1280×800 com toque (alvos ≥ 44 px), breakpoints 900/560 px.
- Nenhum `alert`/`confirm`/`prompt` nativo.
- Dados não mudam de formato (`transacoes`, `orcamento/m-AAAA-MM`); nenhuma
  transação ou mês de orçamento pode ser perdido ou reescrito sem o usuário
  pedir.
- Leituras: igual ao iframe de hoje — a coleção `transacoes` inteira é ouvida a
  partir da primeira vez que a aba abre e o ouvinte fica ligado até a página
  recarregar (205 docs, poucas centenas de leituras por carregamento). Assim
  "Todos os meses", a busca no histórico e as listas de categorias/métodos
  continuam funcionando. O Início continua ouvindo só o mês atual.
- Atualizar `versao.json` e `VERSAO` em `painel/atualizar.js` ao publicar.

## Organização do código

- `painel/financas/logica.js` (regras novas), `painel/financas/tela.js` (aba),
  `painel/financas/dados.js` (Firestore), reaproveitando o que já é puro em
  `modulos/financas/js/` (`orcamento/calculo.js`, `categorias.js`,
  `novos-gastos.js#lerLista`, `util.js`) movido para `painel/financas/`.
- O Início continua usando `ehDiferido`/`normMetodo`/`corPara` (ajustar import).
- Remover `modulos/financas/` e o iframe quando a aba nativa cobrir tudo.

## Fora do escopo

Orçamento/metas por categoria, alertas de gasto, importação de extrato,
corrigir categorias antigas em lote, Futebol.

## Seria um fracasso se

- a gasolina continuar aparecendo pela metade;
- o total contar a fatura do cartão em dobro (compra no crédito + "Fatura");
- alguma função de hoje sumir sem querer (Contas do mês, Dá pra comprar,
  Inserir gastos, editar/apagar movimentação);
- sobrar aviso nativo.

## Decisões minhas, pra revisar

- Contas da casa = categoria "Contas" das transações (o que foi pago), não o
  planejado do orçamento.
- Gasto do mês inclui crédito e cartão da mãe pela data da compra; exclui
  Fatura e Investimento.
- Gasolina reconhecida também pela descrição, em qualquer categoria.
- "Onde gastamos mais" abre no mês atual; seletor pra ver outro mês.
- Sai: pizza por categoria, gráfico por método, gasto por dia/mês, top 3.
- Sem Chart.js.
- Card do Início passa a usar a regra nova (com crédito e cartão da mãe).
- Movimentações mantém "Todos os meses" e a busca em todo o histórico.
