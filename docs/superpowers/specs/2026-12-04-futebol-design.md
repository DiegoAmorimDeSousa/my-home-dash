# Futebol: aba nativa com tabelas, mata-mata e gráficos

## Por que

Só o Diego abre o Futebol, umas 2 vezes por semana, para **ver as tabelas e
como está o mata-mata**. Hoje a aba é o módulo antigo em iframe: ~3.600 px de
altura (16 caixinhas de filtro, 16 cards, tabela de 12 colunas, mata-mata,
campeões), visual antigo e 15 avisos nativos do navegador. Pediu: "se tiver
gráficos ia ser bem top", e topou começar a salvar histórico "se não for
perder o grátis do banco".

## Decidido com o usuário

- Aba nativa, no mesmo visual de Tarefas/Finanças (aprovado: "pode seguir assim").
- Duas sub-abas: **Tabela** e **Mata-mata**; botão **Gerenciar** para o que é raro.
- Gráficos: ataque × defesa, vitórias/empates/derrotas por time, evolução da
  posição (com histórico novo).
- Salvar histórico diário da tabela, dentro do plano gratuito.
- Saem as 16 caixinhas de escolher destaques; ficam poucos destaques fixos.

## Abordagens consideradas

1. **Aba nativa, gráficos em SVG/CSS próprios (escolhida).** Leve na Alexa,
   mesmo visual, folhas do painel no lugar dos avisos.
2. Manter o iframe e trocar o CSS. Descartada: avisos nativos e a tela
   comprida continuariam.
3. Biblioteca de gráficos (Chart.js). Descartada, como em Finanças: peso extra
   para gráficos simples e visual difícil de casar.

## Dados (sem mudar formato)

- `times/<slug>`: `nome, logo, pais ("Brasil"|"Mundo"), divisao ("A"…),
  paisCodigo, bandeira, pontos, jogos, vitorias, empates, derrotas,
  golsMarcados, golsSofridos, saldoGols, aproveitamento, ultimoPlacar,
  posicaoAtual, posicaoAnterior, tendencia, atualizadoEm`. 152 times hoje.
  Os resultados chegam pela planilha/Apps Script (fora do repositório).
- `matamata/<id>`: `torneio ("brasil"|"mundo"|"geral", ausente = brasil),
  fase, slot, time1, time2, ida1, volta1, ida2, volta2, pernas1, pernas2,
  vencedor, bye, proximaFase, proximoSlot`.
- `temporadas`: `ano, campeaoGeral, campeoesPorDivisao, recordes` (vazia hoje).
- Ações "Gerar chaveamento" e "Encerrar temporada" continuam chamando o Apps
  Script pela mesma URL e parâmetros (`?action=gerar&torneio=…`,
  `?action=encerrar`).

## Histórico (novo) — coleção `futebolHistorico`

- Um documento por dia, id `AAAA-MM-DD` (dia local do último `atualizadoEm`
  entre os times): `{ dia, atualizadoEm: Timestamp, times: { <slug>: [pais,
  divisao, pontos, jogos, vitorias, empates, derrotas, golsMarcados,
  golsSofridos] } }` (~8 KB).
- **Quem grava:** o painel (qualquer aparelho com ele aberto), na carga e a
  cada hora: lê o time com `atualizadoEm` mais recente (1 leitura); se esse
  instante é mais novo que o já fotografado (lembrado no aparelho e no próprio
  documento do dia), lê a coleção `times` e grava o documento do dia
  (`setDoc`, idempotente: dois aparelhos gravando o mesmo dia não duplicam).
- Custo: ~1 gravação e algumas centenas de leituras por dia com jogos;
  ~3 MB/ano. Plano grátis: 1 GiB, 20 mil gravações e 50 mil leituras por dia.
- Os gráficos de evolução leem no máximo os últimos 60 documentos, só quando
  a sub-aba Tabela abre.
- **Virada de temporada:** "Encerrar temporada" zera os números. A evolução
  mostra só os dias desde o último em que o total de jogos da divisão caiu.
- Regra do Firestore precisa liberar `futebolHistorico` para o usuário logado
  (README).

## Regras puras (testadas) — `painel/futebol/logica.js`

- `ordenarTabela(times)`: pontos, depois saldo, depois gols marcados (igual hoje).
- `zonas(pos, total)`: 1 = líder, 2–6 = G6, últimos 6 = Z6.
- `destaques(times)`: Mais vitórias, Melhor ataque, Melhor defesa (menos gols
  sofridos), Maior saldo, Melhor aproveitamento, Pior defesa — time e valor;
  ignora times com 0 jogos.
- `fotoDoDia(times)` → formato do histórico; `posicoesNaFoto(foto, pais,
  divisao)` → `{slug: posição}` pela mesma ordenação.
- `evolucao(fotos, pais, divisao)` → `{dias:[...], series:{slug:[pos|null]}}`
  desde a última virada de temporada.
- `chave(confrontos, torneio)` → fases ordenadas da maior para a final, cada
  uma com confrontos por `slot`; agregados e se houve empate no agregado.

## Telas (`#vista-futebol`, nativa)

- **Topo:** sub-abas Tabela | Mata-mata; botão "Gerenciar".
- **Tabela:**
  - Seletor de divisão em chips: Brasil A/B/C, Mundo A/B/C, Todos (lembra a
    última escolha no aparelho).
  - Tabela: posição (cor da zona), seta ▲▼ com a diferença, bandeira, escudo,
    nome, P, J, V, E, D, SG, %, último placar. No ≤ 560 px ficam #, time, P, J,
    SG, %.
  - Tocar num time abre folha com os números completos e "Editar time".
  - Destaques (6 cards pequenos) ao lado da tabela em 1280 px, abaixo em telas menores.
  - **Gráficos** da divisão escolhida:
    1. Ataque × defesa: pontos com escudo (x = gols marcados, y = gols
       sofridos, eixo invertido: melhor defesa em cima), linhas de média.
    2. V/E/D: barra empilhada por time, na ordem da tabela.
    3. Evolução da posição: linhas dos 5 primeiros atuais + um time escolhido
       num seletor; enquanto houver menos de 2 dias salvos, mostra "O
       histórico começou em DD/MM; o gráfico aparece a partir do 2º dia".
- **Mata-mata:** abas Brasil | Mundo | Geral; chave em colunas da primeira fase
  até a final, rolagem horizontal; cada confronto com escudos, ida, volta,
  agregado no empate e vencedor destacado; campeão em destaque quando houver.
  Abaixo, "Campeões" das temporadas encerradas.
- **Gerenciar (folha):** Adicionar time, Importar totais, Gerar chaveamento
  (do torneio da aba), Encerrar temporada. Editar time (escudo, país, grupo,
  divisão) abre da folha do time. Confirmações e erros via `confirmar`/`avisar`;
  as mesmas regras de hoje (divisão cheia aloca na próxima; nome não muda;
  mudar de divisão zera as setas; importar com "substituir"/"somar").

## Restrições

- JS puro, sem build, GitHub Pages, Firestore grátis; 1280×800 com toque
  (alvos ≥ 44 px), breakpoints 900/560 px.
- Nenhum `alert`/`confirm`/`prompt`.
- A aba só ouve `times`, `matamata` e `temporadas` a partir da primeira
  abertura (como o iframe hoje). O card de futebol do Início continua igual.
- Atualizar `versao.json` e `VERSAO` ao publicar.

## Organização

- `painel/futebol/`: `logica.js`, `paises.js` e `divisoes.js` (portados, puros,
  recebendo a lista de times), `dados.js`, `historico.js`, `tela.js`,
  `graficos.js`, `matamata.js`, `gerenciar.js`.
- Testes em `tests/futebol-logica.test.mjs`.
- Remover `modulos/futebol/` e o código de iframe do painel (`shared/frame.js`
  e `shared/compacto.js` ficam: o Valorant usa).

## Fora do escopo

Lançar resultados pelo painel, mudar o Apps Script, Valorant.

## Seria um fracasso se

- o plano grátis do banco estourar;
- alguma função de hoje sumir (adicionar/editar time, importar, gerar
  chaveamento, encerrar temporada, campeões);
- sobrar aviso nativo;
- a tabela ficar ilegível na Alexa.

## Decisões minhas, pra revisar

- Os 6 destaques escolhidos acima.
- Histórico diário (não por rodada), gravado por qualquer painel aberto.
- Evolução mostra os 5 primeiros + 1 time escolhido.
- Mata-mata em colunas da esquerda pra direita (não espelhado como hoje), com
  rolagem horizontal.
- Bandeira deixa de ser editável tocando nela; o país muda em "Editar time".
