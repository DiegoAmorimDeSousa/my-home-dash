# Tarefas: aba nativa, tarefas dos dois, repetição e Casa dando dano no boss

## Por que

A aba Tarefas é a última parte "do dia a dia" ainda no visual antigo (página
separada em iframe, fontes gamer, avisos nativos do navegador). O casal (Diego e
Beatriz) usa o painel principalmente na tela da Alexa (1280×800, toque) e quer:

- tudo no mesmo visual e com os mesmos diálogos da aba Casa;
- tarefas que qualquer um dos dois pode fazer ("dos dois");
- tarefas que não são diárias;
- que concluir itens da aba Casa também bata no boss;
- que a lista do Início não estoure com 14 tarefas por pessoa (hoje rola sem
  barra visível).

## Decidido com o usuário

- **Aba Tarefas nativa no painel** (como a Casa). Os iframes `frame-boss` e
  `frame-tarefas` saem; a página antiga do módulo deixa de ser usada.
- **Dados continuam no documento único `tarefas/estado`**, sem migração. Só
  campos novos. (Conta feita: o log cresce ~1 KB/dia, ~3 anos até o limite de
  1 MB; arquivar histórico antigo fica pra depois.)
- **Tarefa dos dois**: uma tarefa só, que qualquer um marca uma vez; fica feita
  pros dois e mostra quem fez. Dá o dano uma vez; se ninguém fizer num dia em
  que ela vence, recarrega o boss uma vez.
- **Itens da Casa dão dano no boss** ao serem marcados como feitos, pelo nível
  de urgência: urgente 80, logo 55, quando der 30, sem urgência 30. Desmarcar
  devolve. Item parado não recarrega o boss. Subitens não dão dano.
- **Dois jeitos novos de repetir**, além de diária:
  - **dias fixos da semana** (ex.: seg/qua/sex): igual à diária nesses dias,
    inclusive recarregando o boss se não for feita no dia;
  - **a cada N dias / semanas / meses**: aparece quando vence e fica pendente
    até alguém fazer, com selo "atrasada há X dias"; a próxima data conta a
    partir do dia em que foi feita; **não recarrega o boss**.
- **Lista do Início**: pendentes primeiro; feitas recolhidas num "✓ N feitas"
  que abre ao tocar.

## Abordagens consideradas

1. **Aba nativa no painel + documento único (escolhida).** Mesmo visual, folhas
   e diálogos da Casa; dano dos itens da Casa é uma chamada direta; sem
   migração de dados. Custo: reescrever a tela.
2. Manter a página do módulo em iframe e só trocar o CSS. Descartada:
   formulário e diálogos teriam de ser refeitos separados, e a página continua
   se afastando do resto.
3. Uma tarefa por documento no Firestore. Descartada por agora: exigiria migrar
   boss, histórico e as transações sem ganho imediato.

## Restrições

- Site estático no GitHub Pages, JS puro em módulos ES, sem build. Firebase Web
  SDK via `shared/firebase.js`. Plano gratuito do Firestore.
- Tela principal 1280×800 com toque: alvos grandes (≥ 44 px), nada de hover
  como única forma de ação. Também precisa funcionar no PC e no celular
  (breakpoints existentes de 900 px e 560 px em `painel/painel.css`).
- Vários aparelhos ao mesmo tempo: vida do boss, virada do dia e troca de boss
  continuam em transação (`transacao()` em `store.js`).
- Volta automática ao Início após 3 min já fecha folhas abertas; a aba nova
  deve respeitar isso.
- Nada pode apagar ou corromper tarefas, histórico (log), boss atual ou
  troféus existentes.

## Modelo de dados (campos novos em `tarefas/estado`)

Estado atual: `owners: ["Diego","Beatriz"]`, `tasks: {Diego: [...], Beatriz:
[...]}`, `log[AAAA-MM-DD][dono][taskId] = true`, `boss`, `lastRolloverDate`.
Tarefa: `{id, nome, hora, dano, donos}`.

- **Tarefas dos dois** ficam numa lista própria `tasks.Dois` (não entram em
  `owners`, que continua sendo as duas pessoas). Conclusão em
  `log[dia].Dois[taskId] = { por: "Diego"|"Beatriz", hora: "HH:MM" }`. Quem lê
  "feita?" testa só se existe valor, então o formato antigo (`true`) continua
  valendo nas listas pessoais.
- **Repetição** em `task.repete` (ausente = diária):
  - `{ tipo: "diaria" }`
  - `{ tipo: "semana", dias: [1,3,5] }` (0 = domingo, igual a `Date.getDay()`)
  - `{ tipo: "intervalo", cada: 3, unidade: "dia"|"semana"|"mes", inicio:
    "AAAA-MM-DD" }`. `inicio` é a primeira data em que vence (padrão: dia da
    criação; editável no formulário como "Primeira vez em").
- **`task.criadoEm`** ("AAAA-MM-DD") em tarefas novas. A virada do dia ignora
  dias anteriores à criação. Tarefas antigas sem o campo se comportam como hoje.
- A opção atual de criar a mesma tarefa pra cada um (cópias com o mesmo id,
  `donos` com dois nomes) continua funcionando para as que existirem e
  continua disponível no formulário (ver abaixo).
- **Itens da Casa** (`itens`): ao marcar feito, gravar `danoBoss: <número>`
  junto com `feito/feitoEm`; ao desmarcar, curar exatamente `danoBoss` (0 se
  não existir, ex.: itens feitos antes desta mudança) e limpar o campo.

## Regras (puras, com testes) — `painel/tarefas/logica.js`

Mesmo padrão de `painel/casa/logica.js`, testadas em
`tests/tarefas-logica.test.mjs` (rodar com `node --test tests/*.test.mjs`).

- **Vence no dia?** diária: sempre; semana: se o dia da semana está em `dias`;
  intervalo: se o dia ≥ próxima data. Nenhuma vence antes de `criadoEm` (quando
  existe).
- **Próxima data de um intervalo** = última conclusão + `cada` `unidade`; sem
  conclusão = `inicio`. "Mês" soma meses de calendário (31/01 + 1 mês → último
  dia de fevereiro). A última conclusão vem do log (procurar a data mais
  recente com a tarefa marcada pra aquele dono, ou em `Dois`).
- **Atrasada há X dias** = hoje − próxima data, quando > 0 e ainda não feita.
- **Tarefas do dia de uma pessoa** = as da lista dela que vencem no dia, mais
  as de intervalo que estão pendentes (atrasadas) e as feitas naquele dia.
- **Recarga da virada** (substitui o laço atual de `processRollover`): para
  cada dia fechado, soma o dano das tarefas diárias e semanais que venciam
  naquele dia e não foram feitas — nas listas pessoais por pessoa, nas dos dois
  uma vez. Intervalos nunca recarregam. Mantém o limite de 60 dias por segurança.
- **Contagem do dia / estatísticas** (`countDay`, `computeStats`,
  `computeTaskStats`) passam a considerar só o que vencia no dia. Percentual por
  tarefa: dias em que foi feita ÷ dias em que vencia, na janela de 30 dias. Para
  intervalos, mostrar "feita N vezes" e a última data em vez de percentual.
- **Tarefas dos dois nas estatísticas pessoais**: contam para quem fez (`por`)
  nos quadradinhos, na sequência e no recorde. A contagem "X de Y feitas" de
  cada pessoa no Início e na aba considera só a lista dela; os dos dois têm a
  própria contagem.
- **Dias passados** usam a repetição atual da tarefa (não se guarda histórico de
  repetição).
- **Dano da Casa** por urgência: `{ urgente: 80, logo: 55, quando_der: 30,
  null: 30 }`.

## Telas

### Aba Tarefas (`#vista-tarefas`, nativa)

De cima pra baixo, rolando dentro da vista como a Casa:

1. **Faixa do boss**: sprite, nome, sala, barra de vida e HP; ao levar dano, o
   sprite treme e sobe um "−55". Botão "Troféus" abre uma folha com a sala de
   troféus (os já derrotados).
2. **Barra de ações**: botão "+ Nova tarefa" e navegação de dia (◀ data ▶,
   "Hoje"), que já existe e serve pra marcar dias anteriores. Fora de hoje, um
   aviso curto de que está editando outro dia.
3. **Três colunas: Diego · Dos dois · Beatriz** (empilham no celular). Cada
   linha: caixa de marcar, nome, hora, selo de repetição quando não for diária
   ("seg · qua · sex", "a cada 3 meses"), selo "atrasada há X dias" quando for
   o caso, e na coluna dos dois o "feita por Bia às 20:14". Tocar na linha
   marca/desmarca; um botão "⋯" na linha abre a edição. Feitas vão pro fim da
   coluna, esmaecidas.
4. **Próximas**: tarefas que não vencem hoje — semanais com os dias, intervalos
   com a data ("vira o colchão · 15/02").
5. **Como está indo**: por pessoa, quadradinhos dos últimos 30 dias, sequência
   atual e recorde, e por tarefa o percentual (ou "feita N vezes" nos
   intervalos). É o conteúdo atual de estatísticas e insights, condensado.

### Criar / editar tarefa (folha, mesmo estilo da edição de item da Casa)

Campos: nome; pra quem — **Diego · Beatriz · Cada um a sua · Dos dois
(qualquer um faz)**; hora (opcional); repetição — Todo dia · Dias da semana
(sete botões) · A cada N [dias|semanas|meses] + "Primeira vez em"; dano (os
níveis atuais, de Trivial 15 a Épica 180, mais personalizado). Na edição:
"Apagar tarefa" com o diálogo de confirmação estilizado da Casa (texto atual:
compartilhada some dos dois; histórico não é apagado). Sem nenhum `alert`,
`confirm` ou `prompt` nativo.

Editar uma tarefa compartilhada (cópias) altera as duas cópias. **"Pra quem"
não muda depois de criada** (na edição aparece só como texto, com a dica "pra
trocar, apague e crie de novo"). Motivo: o log é guardado por pessoa e id;
mover a tarefa deixaria a conclusão de hoje na lista antiga (dano em dobro ao
marcar de novo) e quebraria a "última vez" dos intervalos. Assim o histórico
nunca precisa ser reescrito.

### Marcar tarefa dos dois

Tocar numa tarefa dos dois pendente abre um diálogo centralizado "Quem fez?"
com dois botões grandes (Diego, Beatriz). Desmarcar não pergunta nada.

### Início

- Coluna de cada pessoa: pendentes de hoje primeiro (ordenadas por hora, sem
  hora no fim), depois uma linha "✓ N feitas" que expande/recolhe as feitas.
  Estado expandido não precisa persistir. Barra de rolagem fina visível quando
  ainda assim não couber.
- **Dos dois** aparece no bloco de tarefas do Início abaixo das duas pessoas,
  só com as pendentes de hoje (e o "✓ N feitas" igual). Some se não houver
  nenhuma tarefa dos dois.
- Selos de "atrasada" e de repetição aparecem também aqui.

### Derrota do boss

Hoje a derrota (animação + subir troféu + sortear o próximo) só acontece na
página do boss. Passa a ser do painel, que está sempre aberto: quando a vida
chega a 0, mostra uma sobreposição curta "<NOME> derrotado!" com o sprite
(~3 s, em qualquer aba) e chama `avancarProximoBoss()` (já é seguro com vários
aparelhos). O boss-mini do Início e a faixa da aba Tarefas atualizam sozinhos.

### Painel se atualiza sozinho (telas antigas abertas)

A Alexa fica dias com o painel aberto. Uma tela com o código antigo faria a
virada do dia com a regra antiga (recarregando o boss por tarefas semanais em
dias que não vencem e por intervalos). Hoje não há tarefas não diárias, então o
risco só existe se criarem uma antes de a Alexa recarregar; ainda assim:

- novo arquivo `versao.json` na raiz (`{"versao": "<data-hora do deploy>"}`),
  atualizado a cada mudança publicada;
- o painel lê esse arquivo ao abrir e a cada 10 min (`cache: "no-store"`); se
  mudou, recarrega a página quando estiver no Início sem folha aberta;
- no deploy desta mudança, recarregar a Alexa uma vez à mão (é a última vez
  que isso será preciso).

## Organização do código

- `modulos/tarefas/js/store.js` vai para `painel/tarefas/store.js` (painel e aba
  usam o mesmo). Ajustar os imports.
- `painel/tarefas/logica.js` (regras puras) e `painel/tarefas/tela.js` (aba,
  folhas, `iniciarTarefas`/`tarefasVisivel`, no mesmo formato de
  `painel/casa/tela.js`).
- Folhas e diálogos (`abrirFolha`, `fecharFolha`, `pedirTexto`, `confirmar`)
  hoje vivem em `painel/casa/tela.js`; mover para um arquivo comum
  (ex.: `painel/folha.js`) e importar dos dois lados.
- Remover `modulos/tarefas/` (HTML, CSS, `boss.js`, `tarefas.js`, `ui.js`) e os
  iframes de `index.html`. Atualizar o README.
- Estilos novos em `painel/painel.css` com os tokens existentes (`--diego`,
  `--bia`, `--aviso`, `--perigo` etc.). Cor da coluna "Dos dois": a builder
  escolhe dentro da paleta, distinta das duas pessoas.

## Fora do escopo

Lembretes no Telegram, agenda/calendário, Valorant, energia; arquivar
histórico antigo; uma tarefa por documento; mudar a fórmula da vida do boss
(pode continuar somando o dano de todas as tarefas cadastradas); notificações.

## Seria um fracasso se

- alguma tarefa, histórico, boss ou troféu atual se perder;
- a lista do Início continuar estourando sem dar pra ver que rola;
- marcar uma lista com vários subitens na Casa virar uma "metralhadora" de dano;
- tarefas de intervalo punirem o boss por atraso;
- sobrar algum aviso nativo do navegador na aba.

## Decisões minhas, pra revisar

- Tarefa dos dois pergunta "Quem fez?" ao marcar (um toque a mais).
- Opção "Cada um a sua" (cópias) continua existindo ao lado de "Dos dois".
- Intervalo mostra "feita N vezes" em vez de percentual nas estatísticas.
- Derrota do boss vira sobreposição do painel, em qualquer aba.
- Troféus numa folha, aberta pela faixa do boss.
- "Pra quem" fica fixo depois de criada a tarefa.
- Tarefas dos dois contam nas estatísticas de quem fez.
- Painel se atualiza sozinho quando sai versão nova (`versao.json`).
