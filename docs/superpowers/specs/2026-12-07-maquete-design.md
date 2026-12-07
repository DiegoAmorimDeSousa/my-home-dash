# Maquete da casa na aba Casa

## Por que

O Diego quer ver a casa desenhada no painel e, tocando num cômodo, saber o que
tem para fazer nele. Mais para a frente, também controlar as lâmpadas por ali.
O rascunho isométrico (feito a partir do desenho da planta e das fotos) foi
aprovado: "nesse primeiro momento batem, depois vamos corrigir as coisas".

## Decidido

- **Onde:** no topo da aba Casa, num bloco próprio, acima dos chips de lista.
  A versão pequena no Início fica para depois de ver esta funcionando.
- **Desenho:** o do rascunho. Vista isométrica fixa, sem teto, paredes baixas
  e móveis simples. É SVG gerado por código, sem biblioteca. Girar em 3D foi
  pedido, mas fica para depois.
- **Cores por cômodo**, contando os itens abertos de topo de **todas as
  listas** (a casa inteira), pelo campo `comodo`:
  - piso normal: nada aberto;
  - âmbar, com um pino e o número de abertos: tem coisa aberta;
  - vermelho: tem item urgente.
- **O nome do cômodo** no item é comparado sem acento e sem diferença de
  maiúsculas. "Jantar" conta como Sala. Os cômodos da maquete são Cozinha,
  Sala, Corredor, Banheiro, Escritório e Quarto. Itens com outro cômodo
  ("Garagem", "Varanda") aparecem numa linha embaixo da maquete, para não
  sumirem.
- **Tocar num cômodo** abre a folha do painel com os itens abertos dele (de
  todas as listas, mostrando a lista de cada um). Na folha dá para:
  - marcar como feito (dano no boss igual ao de hoje);
  - tocar no item para abrir a edição de sempre;
  - usar "+ Adicionar neste cômodo", que cria o item na lista escolhida nos
    chips, já com o cômodo preenchido.
- **Os dados ficam onde já estão:** nenhuma coleção nova e nenhuma leitura a
  mais. A maquete usa os itens que a aba Casa já escuta.

## Fora (por enquanto)

- Girar ou mexer na casa em 3D.
- Lâmpadas.
- Corrigir medidas e móveis da planta.
- O guarda-roupa: a faixa estreita entre o escritório e o quarto ficou como
  guarda-roupa do quarto, a confirmar depois.
- Maquete pequena no Início.

## Para o builder

Visual dos pinos e da folha dentro do estilo do painel. A planta fica num
arquivo só de dados, para ser fácil de corrigir depois.
