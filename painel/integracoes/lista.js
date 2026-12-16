// Tudo que o painel usa por fora dele: para que serve, onde está configurado,
// quais segredos usa (só ONDE ficam — nunca o valor: o repositório é público)
// e como consertar. É a memória de manutenção da tela Integrações.
//
// Ao renovar um segredo com data, troque o `vence` aqui: o aviso do Início
// (30 dias antes) e do Telegram (14 dias antes) saem daqui.

const REPO = "https://github.com/DiegoAmorimDeSousa/my-home-dash";
const FIREBASE = "https://console.firebase.google.com/project/my-home-dash-b554d";
// Logos: Simple Icons (CDN grátis, sem chave) ou o ícone do próprio site.
const LOGO = (slug) => `https://cdn.simpleicons.org/${slug}`;

export const INTEGRACOES = [
  {
    id: "lembretes",
    icone: "https://console.cron-job.org/logo192.png",
    nome: "cron-job.org",
    papel: "Dispara os lembretes do Telegram no horário exato.",
    onde: "3 cronjobs (Tarefas ontem, Tarefas hoje, Futebol), fuso America/Sao_Paulo. Cada um faz um POST na API do GitHub que roda o envio.",
    status: "lembretes",
    links: [
      { texto: "Abrir os cronjobs", url: "https://console.cron-job.org/jobs" },
      { texto: "Tokens do GitHub", url: "https://github.com/settings/personal-access-tokens" },
    ],
    segredos: [
      {
        nome: "Token do GitHub (lembretes do Telegram)",
        onde: "Header Authorization (\"Bearer …\") dos 3 cronjobs. No GitHub: token fine-grained \"cron-job telegram\", só o repositório my-home-dash, Actions: Read and write.",
        vence: "2027-03-07",
        como: "Gerar outro token e trocar o Authorization nos 3 cronjobs do cron-job.org",
      },
    ],
    consertar: [
      "Lembrete \"faltou\": abra o cronjob → History. 401 = token vencido ou errado; 403 = token sem permissão Actions; 404 = método não é POST ou URL errada.",
      "Lembrete \"falhou\": o cron-job.org disparou, mas o envio deu erro. Abra o envio no GitHub (link no status) e leia o log.",
      "Testar sem esperar o horário: no cronjob, EDIT → TEST RUN (deve dar 204).",
    ],
  },
  {
    id: "actions",
    icone: LOGO("githubactions"),
    nome: "GitHub Actions",
    papel: "Roda o envio do Telegram (telegram.yml) e um commit vazio todo dia 1º (manter-ativo.yml).",
    onde: "Pasta .github/workflows do repositório. Os segredos do Telegram ficam em Settings → Secrets and variables → Actions.",
    status: "actions",
    links: [
      { texto: "Envios (Actions)", url: `${REPO}/actions/workflows/telegram.yml` },
      { texto: "Secrets", url: `${REPO}/settings/secrets/actions` },
    ],
    segredos: [
      { nome: "TELEGRAM_TOKEN", onde: "GitHub Secrets. É o token do bot; se trocar no @BotFather, troque aqui também." },
      { nome: "TELEGRAM_DIEGO e TELEGRAM_BEATRIZ", onde: "GitHub Secrets. O chat id de cada um (pessoa manda /start pro bot e abre getUpdates)." },
      { nome: "FIREBASE_EMAIL e FIREBASE_SENHA", onde: "GitHub Secrets. A conta da casa no Firebase, pro envio do Telegram ler o banco. Trocou a senha no Firebase? Troque aqui." },
    ],
    consertar: [
      "Mandar um lembrete na mão: Actions → Telegram → Run workflow (escolha a mensagem; \"só pro Diego\" vem marcado).",
      "O commit mensal faz o seu próximo push pedir git pull antes — é normal.",
    ],
  },
  {
    id: "telegram",
    icone: LOGO("telegram"),
    nome: "Telegram (bot)",
    papel: "Leva os lembretes das tarefas pros dois e o resumo do futebol pro Diego.",
    onde: "Bot criado no @BotFather. Cada um conversa com ele direto (sem grupo).",
    links: [{ texto: "@BotFather", url: "https://t.me/BotFather" }],
    segredos: [
      { nome: "Token do bot", onde: "Só no GitHub Secrets (TELEGRAM_TOKEN). Ver de novo ou trocar: @BotFather → /mybots → API Token." },
    ],
    consertar: [
      "Alguém parou de receber: a pessoa pode ter bloqueado o bot — mandar /start de novo.",
    ],
  },
  {
    id: "github",
    icone: LOGO("github/white"),
    nome: "GitHub (site)",
    papel: "Guarda o código e publica o painel (GitHub Pages) a cada push na main.",
    onde: "Repositório público DiegoAmorimDeSousa/my-home-dash, Pages a partir da main.",
    status: "site",
    links: [
      { texto: "Repositório", url: REPO },
      { texto: "Painel publicado", url: "https://diegoamorimdesousa.github.io/my-home-dash/" },
      { texto: "Config. do Pages", url: `${REPO}/settings/pages` },
    ],
    segredos: [],
    consertar: [
      "Mudança não apareceu: espere 1–2 min (Actions → pages-build-deployment). O painel aberto recarrega sozinho quando a versão muda.",
    ],
  },
  {
    id: "firebase",
    icone: LOGO("firebase"),
    nome: "Firebase (Firestore)",
    papel: "O banco de tudo: tarefas, casa, finanças, futebol.",
    onde: "Projeto my-home-dash-b554d, plano Spark (grátis). Login com a conta da casa (e-mail e senha); as regras só aceitam o UID dela (cópia em firestore.rules).",
    links: [
      { texto: "Banco", url: `${FIREBASE}/firestore` },
      { texto: "Uso / cota", url: `${FIREBASE}/firestore/usage` },
      { texto: "Regras", url: `${FIREBASE}/firestore/rules` },
      { texto: "Contas (login)", url: `${FIREBASE}/authentication/users` },
    ],
    segredos: [
      { nome: "apiKey", onde: "shared/firebase.js. É pública de propósito (não é segredo); quem protege são as regras." },
      { nome: "Senha da conta da casa", onde: "Só na cabeça de vocês e nos GitHub Secrets (FIREBASE_SENHA). Cada aparelho pede uma vez e guarda o login." },
    ],
    consertar: [
      "\"Quota exceeded\": passou de 50 mil leituras no dia. Volta sozinho por volta das 05:00 (Brasília).",
      "Coleção nova não salva: falta a regra dela em Regras.",
    ],
  },
  {
    id: "apps-script",
    icone: LOGO("googleappsscript"),
    nome: "Google Apps Script (futebol)",
    papel: "Recebe os placares do celular e roda as ações do futebol: gerar chaveamento e encerrar temporada.",
    onde: "Web app do Apps Script; o endereço fica em painel/futebol/dados.js (URL_APPS_SCRIPT). Como o endereço é público, toda chamada precisa da chave.",
    links: [{ texto: "Meus scripts", url: "https://script.google.com/home" }],
    segredos: [
      { nome: "CHAVE_PAINEL", onde: "Propriedades do Script (Configurações do projeto). Uma cópia vai no envio de placar do celular e cada aparelho do painel pede uma vez (fica no navegador)." },
      { nome: "FIREBASE_SA_JSON", onde: "Propriedades do Script. A service account que grava no Firestore." },
    ],
    consertar: [
      "\"Chave inválida\": a chave do pedido não bate com CHAVE_PAINEL. No painel, é só tentar de novo que ele pede a chave; no celular, confira a chave no envio do placar.",
      "Se reimplantar o script como implantação nova, o endereço muda: troque URL_APPS_SCRIPT.",
    ],
  },
  {
    id: "livres",
    icone: "https://www.google.com/s2/favicons?domain=open-meteo.com&sz=64",
    nome: "Serviços sem cadastro",
    papel: "Open-Meteo (clima), flagcdn (bandeiras), PokeAPI (boss das tarefas), Google Fonts.",
    onde: "Local do clima em painel/config.js (LOCAL_CLIMA). Nenhum precisa de conta ou chave.",
    links: [{ texto: "Open-Meteo", url: "https://open-meteo.com" }],
    segredos: [],
    consertar: ["Se um deles sair do ar, só aquela parte some; o resto do painel segue."],
  },
];

// Segredos com data de vencimento, no formato dos avisos ({ nome, vence, como }).
export function vencimentosDe(lista) {
  return lista.flatMap((i) => (i.segredos || []).filter((s) => s.vence)
    .map((s) => ({ nome: s.nome, vence: s.vence, como: s.como })));
}
