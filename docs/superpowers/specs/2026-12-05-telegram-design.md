# Telegram: lembretes das tarefas e resumo do futebol

## Por que

Diego e Beatriz esquecem de fazer e de marcar as tarefas do painel. O painel
fica aberto na Alexa, mas ninguém olha pra ela na hora certa. O Telegram leva o
lembrete até o celular, no horário em que ainda dá pra agir, com um link que
abre o painel direto na aba Tarefas pra marcar ali mesmo. O Diego também quer
um resumo das tabelas de futebol sem precisar abrir o painel.

Tudo tem que ser de graça.

## Decidido com o usuário

- **Mensagens e horários (horário de Brasília):**
  - **12:00 todo dia — "ontem ficou por fazer":** para cada pessoa, as tarefas
    que venciam ontem e não foram feitas.
  - **22:00 todo dia — "falta hoje":** as tarefas que ainda não foram feitas
    hoje, mais as que estão há vários dias sem ser feitas.
  - **Futebol, só para o Diego:** segunda, quinta e domingo às 10:00, um resumo
    das tabelas.
- **As "críticas" aparecem em destaque** no topo da mensagem, para chamar mais
  atenção do que o resto da lista.
- **Resumo da semana das tarefas** (proposto e aceito junto com os horários): vai
  junto da mensagem de domingo às 22:00.
- **Link do painel nas mensagens de tarefas:** abre direto na aba Tarefas
  (`https://diegoamorimdesousa.github.io/my-home-dash/#tarefas`), pra marcar
  pelo celular.
- **Quem roda: GitHub Actions** (opção A). Atraso de 5 a 30 minutos é aceitável.
- **Commit automático mensal** pra o GitHub não desligar o agendamento (o
  GitHub desliga workflows agendados de repositório público depois de 60 dias
  sem atividade).

## Abordagens consideradas

1. **GitHub Actions + script Node no repositório (escolhida).** Reaproveita as
   regras puras de `painel/tarefas/logica.js` e `painel/futebol/logica.js`
   (já testadas e importáveis no Node, como os testes fazem). Painel e Telegram
   nunca discordam sobre o que está feito. Contras: o GitHub atrasa os
   agendamentos e pode pular um em dia de pico; o agendamento é desligado com
   60 dias sem atividade (resolvido pelo commit mensal); o token do bot fica
   nos Secrets, nunca no código, porque o repositório é público.
2. **Apps Script com gatilho por horário.** Mesmo lugar da planilha do futebol,
   mas o horário é "dentro da hora" (12:00–13:00) e as regras das tarefas
   teriam que ser reescritas lá, fora do repositório. Com o tempo, as duas
   cópias discordariam.
3. **Cloudflare Workers.** Minuto exato, mas exige outra conta e um passo de
   empacotamento que o projeto não tem. Peça a mais para ganho pequeno.

Descartado: Cloud Functions do Firebase (exige o plano pago Blaze).

## Como funciona

### Destinatários

Um bot só, criado pelo Diego no @BotFather. Cada um abre conversa com o bot
(manda `/start`), sem grupo: cada pessoa recebe só as próprias tarefas e as
"dos dois"; o futebol vai só pro Diego.

Secrets no GitHub (Settings → Secrets → Actions):
- `TELEGRAM_TOKEN`: token do bot.
- `TELEGRAM_DIEGO`, `TELEGRAM_BEATRIZ`: o chat id de cada um.

O README ganha um passo a passo curto: criar o bot, mandar `/start`, descobrir
o chat id (`https://api.telegram.org/bot<TOKEN>/getUpdates`) e cadastrar os
Secrets. Os nomes das pessoas são os `owners` do documento `tarefas/estado`
("Diego", "Beatriz").

### Leitura do banco

Sem dependências npm: o script usa a API REST.
- Login anônimo pela Identity Toolkit (`accounts:signUp?key=<apiKey>`), com a
  mesma apiKey pública do painel (`shared/firebase.js`). Ao terminar, apaga
  esse usuário anônimo (`accounts:delete`) pra não acumular contas.
- Lê `tarefas/estado` (1 leitura) e, no futebol, a coleção `times` (cerca de
  152 leituras, 3 vezes por semana). Fica muito abaixo do limite gratuito.
- Decodifica o formato de valores do Firestore REST
  (`stringValue`, `integerValue`, `mapValue` etc.) num objeto JS comum.

### "Hoje" e "ontem"

Calculados no fuso `America/Sao_Paulo`, nunca no fuso do servidor do GitHub
(UTC). A mensagem das 22:00 roda às 01:00 UTC do dia seguinte e precisa dizer
"hoje" sobre o dia de Brasília.

### Mensagem das 12:00: ontem

Por pessoa, com as tarefas dela + as "dos dois":
- tarefas que venciam ontem (`venceNoDia`) e não foram feitas (`feita`);
- as críticas primeiro (ver abaixo), com 🔴;
- se não ficou nada pendente: uma linha curta de parabéns ("✅ Ontem você fez
  tudo").
- No fim, o link do painel.

### Mensagem das 22:00: falta hoje

Por pessoa:
- **Críticas no topo**, em destaque.
- **Faltam hoje:** as que vencem hoje e não foram feitas.
- **Há dias sem fazer:** tarefas com 2 dias ou mais desde a última conclusão
  (diárias e de dias da semana: dias desde a última vez feita; de intervalo:
  "atrasada há X dias", via `atrasoDias`). Ex.: "🚨 Beber água: 4 dias sem
  fazer".
- Se não falta nada: parabéns curto, sem lista.
- No domingo, **resumo da semana** em seguida (mesma mensagem ou uma segunda,
  à escolha do builder): tarefas feitas/previstas nos últimos 7 dias e a
  porcentagem, sequência de dias (`resumoPessoa`), as 3 tarefas que mais
  falharam na semana e a vida do boss, se estiver no documento.
- Link do painel.

**Crítica** = entre as pendentes, as até 3 com mais dias seguidos sem ser
feitas; empate desempata pelo maior `dano` (padrão 30). Uma tarefa feita há
menos de 2 dias só é crítica se não houver outras.

### Futebol: segunda, quinta e domingo às 10:00 (só Diego)

Uma mensagem com, para cada divisão (Brasil A, B, C…, Mundo A, B, C…), usando
`ordenarTabela` e `zona`:
- top 3 com pontos e jogos, a linha de corte do G6 e os 3 últimos (Z6) quando a
  divisão tiver mais de 12 times;
- quem mais subiu e mais caiu desde a última atualização (`tendencia` e
  `posicaoAnterior`);
- uma linha de destaques gerais (melhor ataque, melhor defesa) via `destaques`.

Tem que caber no limite do Telegram (4096 caracteres por mensagem); se passar,
divide em mais de uma mensagem por país.

### Formato

`parse_mode: HTML`, com nomes de times e tarefas escapados. Sem botões nesta
parte: marcar pelo Telegram fica para depois.

### Link direto na aba

O painel passa a abrir na aba do `#` da URL (`#tarefas`, `#casa`,
`#financas`, `#futebol`). Isso não pode quebrar a volta automática pro Início:
continua funcionando como hoje depois de aberto.

### Workflows

- `.github/workflows/telegram.yml`, com:
  - agendamentos (cron em UTC): `0 15 * * *` (12:00), `0 1 * * *` (22:00),
    `0 13 * * 0,1,4` (futebol);
  - o script decide a mensagem pelo horário de Brasília em que rodou (com folga
    pros atrasos do GitHub), ou pelo nome do agendamento;
  - `workflow_dispatch` com escolha da mensagem (`ontem`, `hoje`, `semana`,
    `futebol`) e uma opção "só pro Diego", pra testar sem incomodar a Beatriz.
- **Commit mensal:** um agendamento mensal (`0 12 1 * *`) faz um commit vazio
  na main ("chore: mantém agendamentos ativos"), com permissão `contents: write`.

### Código

- `telegram/` na raiz: o script Node (ES modules, sem build, sem npm), com as
  partes puras (montar o texto de cada mensagem a partir do estado) separadas
  do que fala com a rede (Firestore REST, Telegram).
- Testes das partes puras em `tests/telegram.test.mjs`, rodando com
  `node --test tests/*.test.mjs` como os outros.

## Objetivos

- As duas mensagens diárias de tarefas e a do futebol chegam nos horários
  combinados, com até ~30 min de atraso.
- O que a mensagem diz que falta é exatamente o que o painel mostra como
  pendente.
- O link abre o painel na aba Tarefas no celular.

## Fora desta parte

- Marcar tarefa ou adicionar item da Casa respondendo no Telegram (bot de duas
  vias).
- Lembretes de datas e prazos ("virar o colchão", "presentes de Natal", contas
  a vencer). A lista de "o que lembrar" vai crescer em partes seguintes.
- Avisos da Casa e das Finanças.

## O que tornaria isso um fracasso

- Mensagem dizendo que falta uma tarefa que já foi marcada (ou o contrário).
- "Hoje" calculado em UTC, com a mensagem das 22:00 falando do dia seguinte.
- Token do bot aparecendo no repositório público.
- Mensagens chatas demais: a Beatriz recebendo futebol, ou listas longas sem
  destaque, que acabam ignoradas.
- O agendamento parando em silêncio.

## Deixado para o builder

- Texto exato das mensagens e emojis, dentro do que está acima.
- Resumo da semana na mesma mensagem das 22:00 ou numa segunda mensagem.
- Como o script identifica qual mensagem mandar quando o GitHub atrasa.
