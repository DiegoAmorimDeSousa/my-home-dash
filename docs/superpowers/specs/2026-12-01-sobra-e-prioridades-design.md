# Sobra do mês, valor estimado e prioridades da Casa no Início

## Por que

O casal quer saber, olhando o painel, se dá pra comprar o que está nas listas
da Casa com o que sobra do salário no mês, e quer ver no Início os itens mais
prioritários da casa, não só os cômodos.

## Decidido com o usuário

- **Sobra do mês (casal) = salário do Diego + salário da Beatriz − soma de todas
  as contas do mês** (documento `orcamento/m-AAAA-MM`). Não entram extras/VA,
  nem gastos das Finanças, nem cartão da mãe. Mês sem documento → sem número,
  com aviso para configurar.
- Itens ganham **"Valor estimado"** opcional. Itens sem valor continuam
  aparecendo, só sem o cálculo.
- **Card "Dá pra comprar?"** em Contas do mês: sobra em destaque; itens abertos
  de todas as listas: "Cabe" (valor ≤ sobra), "Faltam R$ X", e "Sem valor
  estimado" por último. Cada item comparado sozinho com a sobra.
- **Bloco "Casa" no Início** no lugar de "Cômodos que pedem atenção": sobra do
  mês no topo, linha com os 3 cômodos que mais pedem atenção, e os itens mais
  prioritários (urgência, depois criação) com selo, cômodo e "cabe" ou valor.

## Abordagens

1. **Funções puras em `painel/casa/logica.js`, usadas pelo Início e pelo módulo
   de Finanças (escolhida).** Um lugar só para a regra, testado.
2. Calcular dentro de cada tela. Descartada: a regra da sobra ficaria duplicada.

## Fora do escopo

Somar vários itens para ver quantos cabem juntos; sobra por pessoa; valor
estimado em subitens.

## Decisões minhas, pra revisar

- "Contas do mês" considera todas as contas cadastradas no mês, pagas ou não.
- Valor estimado só em itens (não em subitens).
- Ordem no card: Cabe, Faltam, Sem valor; dentro de cada, urgência e depois valor.
- No Início, até 3 itens prioritários (cabe no bloco de meia coluna).
