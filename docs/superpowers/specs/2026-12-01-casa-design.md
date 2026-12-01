# Aba Casa: listas, cômodos e ligação com gastos

## Por que existe

Diego e Beatriz querem um lugar só para tudo que precisa ser feito ou comprado
na casa (reformas, consertos, compras, desejos) que funcione na tela da Alexa e
no celular, sem depender de Trello ou Notion. As listas são deles: nomes,
estrutura e quanto detalhe colocar ficam a critério de quem cadastra. Quando um
item é resolvido, dá pra ligar ele aos gastos que já entram no painel, e assim
fica visível quanto cada reforma custou.

## Objetivos

- Criar, renomear e apagar listas com qualquer nome ("Reformas", "Compras",
  "Presentes de Natal").
- Itens com só o título obrigatório. Opcionais: descrição, cômodo, urgência e
  subitens.
- Agrupamento automático por cômodo dentro da lista.
- Ao marcar um item ou subitem como feito, oferecer (sem obrigar) a ligação com
  gastos: escolher gastos já lançados ou lançar um gasto novo ali mesmo.
- Total gasto por item e por lista.
- No Início, mostrar os cômodos que pedem mais atenção.

## Fora do escopo agora

- Reordenar itens arrastando.
- Mais de um nível de subitens.
- Adicionar itens pelo Telegram (entra na parte de lembretes/bot).
- Saber quem cadastrou cada item (não existe login por pessoa).
- Redesenho dos módulos Tarefas, Finanças e Futebol (próximas partes, nessa ordem).

## O que tornaria isso um fracasso

- Formulário com campos obrigatórios demais: cadastrar algo tem que levar
  segundos, inclusive no celular.
- Ligação com gastos que interrompe o fluxo: tem que dar pra fechar com um toque.
- Ficar ruim de tocar na Alexa (alvos pequenos, texto miúdo).

## Restrições

- Site estático no GitHub Pages, HTML/CSS/JS puro, sem build.
- Firestore no plano gratuito, com login anônimo. Precisa de regras para as
  coleções novas `listas` e `itens`.
- Visual do painel novo (painel/painel.css: fundo índigo, Figtree e Bricolage
  Grotesque, cores menta/lilás por pessoa, âmbar para aviso).
- Tela principal: Alexa 1280×800 por toque. Também celular e PC.

## Abordagens consideradas

1. **Aba nativa no painel, dados no Firestore (escolhida).** Mesmo visual e
   mesma base do resto, acesso de qualquer aparelho, grátis. A ligação com
   gastos fica simples porque `transacoes` já está no mesmo banco.
2. **Trello ou Notion embutidos.** Descartada: exige chave de API exposta num
   site público, outro app para manter, e não conversa com os gastos.
3. **Módulo em iframe como Finanças e Futebol.** Descartada: a aba Casa nasce
   no visual novo e precisa conversar com o Início (bloco de cômodos). Sendo
   nativa, reaproveita o CSS e o login do painel sem duplicar.

## Como funciona

### Navegação

- Nova aba **Casa** na barra de baixo, entre Tarefas e Finanças.
- No topo da aba, um chip por lista e um chip "+ Nova lista". A lista
  selecionada aparece abaixo. A última lista aberta fica lembrada no aparelho.
- Menu da lista (⋯): renomear e apagar. Apagar pede confirmação e remove os
  itens junto. Os gastos ligados continuam nas finanças.

### Itens

- Campo "Adicionar item" no topo da lista: digita e aperta Enter (ou toca em
  "Adicionar"). O item entra sem cômodo e sem urgência.
- Tocar no texto do item abre uma folha de edição com: título, descrição,
  cômodo (texto livre com sugestões: os cômodos já usados mais Sala, Cozinha,
  Quarto, Banheiro, Garagem, Área de serviço, Varanda, Escritório), urgência
  (Urgente, Logo, Quando der, ou nenhuma), subitens (adicionar, marcar, apagar),
  gastos ligados (ver e desligar), e um botão para apagar o item.
- Tocar na caixinha marca ou desmarca como feito.
- Subitens têm só título, caixinha e gastos ligados. Aparecem embaixo do item
  na lista, e o item mostra o progresso (ex: 1/2). Marcar todos os subitens não
  marca o item sozinho.

### Organização da lista

- Itens com cômodo ficam agrupados sob o nome do cômodo. Os grupos aparecem em
  ordem de atenção (ver "pontuação" abaixo). Os itens sem cômodo vão num grupo
  "Sem cômodo" no fim. Se nenhum item da lista tem cômodo, não aparece título
  de grupo.
- Dentro do grupo: Urgente, depois Logo, depois sem urgência, depois Quando
  der. Empates pela data de criação.
- Os itens feitos saem dos grupos e vão para uma seção "Feitos" recolhida no fim
  da lista, com a data em que foram feitos.
- No topo da lista: quantos itens estão abertos e o total gasto (soma dos gastos
  ligados aos itens e subitens).

### Ligar com gastos

Ao marcar como feito (nunca ao desmarcar) um item ou subitem, abre uma folha
pequena:

- **"É algum destes gastos?"**: os gastos dos últimos 60 dias, primeiro os que
  têm palavras em comum com o título do item (ignorando acentos e palavras de
  até 2 letras), depois os mais recentes, até 8 na tela, com "ver mais". Dá pra
  tocar em vários. "Ligar" grava.
- **"Lançar gasto"**: formulário curto dentro da própria folha (descrição já
  preenchida com o título, valor, data de hoje, método, quem pagou, categoria
  com sugestão "Casinha"). Salva em `transacoes` no mesmo formato do formulário
  de Finanças (`origem.app = "manual"`) e liga ao item.
- **"Agora não"**: fecha. O item fica marcado.

Os gastos ligados aparecem na folha de edição do item, com opção de desligar.
Desligar não apaga o gasto. Gasto apagado nas finanças some da soma sem erro.

### Início: cômodos que pedem atenção

- Bloco novo na coluna da direita, entre Gastos e Futebol. O futebol passa a
  mostrar 4 times.
- Pontuação por cômodo, somando os itens abertos (de todas as listas) com aquele
  cômodo: Urgente vale 3, Logo 2, sem urgência 1, Quando der 1.
- Mostra os 3 cômodos com maior pontuação: nome, quantos itens abertos e um
  selo "Urgente" se houver algum. Tocar abre a aba Casa.
- Se nenhum item aberto tem cômodo, o bloco mostra quantos itens estão abertos
  no total. Se não há nada aberto, o bloco diz "Nada pendente na casa".

### Dados (Firestore)

- `listas/{id}`: `nome`, `criadoEm` (Timestamp), `ordem` (número; a ordem é a
  de criação).
- `itens/{id}`: `listaId`, `paiId` (null para item, id do item para subitem),
  `titulo`, `descricao`, `comodo`, `urgencia` (`"urgente" | "logo" |
  "quando_der" | null`), `feito` (bool), `feitoEm` (Timestamp ou null),
  `gastos` (array de ids de `transacoes`), `criadoEm`.
- Um onSnapshot em cada coleção, inteiras (são pequenas). Para somar gastos,
  um onSnapshot em `transacoes` só aberto enquanto a aba Casa está visível, ou
  enquanto a folha de ligação está aberta.
- Regras novas: `listas` e `itens` com leitura e escrita para usuário logado.

## Decisões que eu (Claude) tomei, pra revisar

- Aba nativa em painel/casa.js, chamada por painel/app.js.
- Sem itens pré-cadastrados: as listas começam vazias.
- O texto exato das telas, os ícones e o espaçamento seguem o painel.
- "Lançar gasto" não reaproveita o formulário de Finanças (que roda em outro
  iframe): tem um formulário próprio, curto.
