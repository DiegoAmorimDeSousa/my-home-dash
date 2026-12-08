# Libertadores e Sul-Americana

## Por que

O Diego quer copas continentais na liga virtual: os melhores do Brasil A e do
Mundo A disputam a Libertadores e os seguintes a Sul-Americana, com fase de
grupos e mata-mata, como na vida real.

## Como os jogos funcionam (já é assim no mata-mata)

Os jogos do painel são virtuais. Cada time entra com os gols que fez no próprio
jogo da vida real (notificação do Sofascore → app leitor → Apps Script →
Firestore). O mesmo jogo real conta na liga e em todas as competições em que o
time está, de forma independente.

## Decidido

- **Quem joga:** ao encerrar a temporada, pela classificação final (antes de
  zerar):
  - Libertadores: 1º ao 6º do Brasil A e do Mundo A (12 times);
  - Sul-Americana: 7º ao 12º do Brasil A e do Mundo A (12 times).
- **Grupos:** 3 grupos de 4, sorteados, sempre 2 do Brasil e 2 do Mundo por
  grupo (potes por posição: 1º–3º e 4º–6º de cada país). Turno e returno
  (6 jogos por time). Cada jogo real preenche o próximo jogo do time no grupo;
  o jogo fecha quando os dois jogaram. Tabela por pontos, saldo, gols.
- **Mata-mata:** quando todos os jogos dos grupos fecham, o script monta a
  chave sozinho: 2 primeiros de cada grupo + 2 melhores 3º = 8. Ordem por
  campanha (1×8, 4×5, 2×7, 3×6), sem sorteio. Quartas e semi em ida e volta,
  **final em jogo único**. Empate no agregado: passa quem teve melhor campanha.
- **Primeira edição:** gerada agora pela foto da tabela de 04/12/2026 (a
  classificação final de 2026 não ficou salva). As próximas saem do
  "Encerrar temporada".
- **Painel:** sub-aba nova "Copas" (Libertadores / Sul-Americana) com as
  tabelas e jogos dos grupos e depois a chave. Campeões e vices das copas
  entram em "Mais títulos"/"Mais vices".
- **Dados:** na coleção `matamata` que o painel já lê (sem regra nova):
  jogos de grupo com `fase: "Grupos"`; mata-mata no formato de sempre, com
  `torneio: "libertadores" | "sulamericana"`, `seed1/seed2` e a final com
  `jogoUnico: true`.
- **Script:** fica versionado em `apps-script/futebol.gs` (sem segredos — a
  chave está nas Propriedades do Script), com as funções puras testadas no
  Node. O Diego cola no editor e reimplanta mantendo o mesmo endereço.
- O "Encerrar temporada" passa a gravar `atualizadoEm` ao zerar os times.

## Fora (por enquanto)

- Sorteio no mata-mata das copas (vai por campanha).
- Copas com outro número de times ou de grupos.
