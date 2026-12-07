// Envia os lembretes do Telegram. Roda no GitHub Actions (.github/workflows/telegram.yml).
//
// Variáveis de ambiente:
//   CRON           github.event.schedule — decide a mensagem mesmo se o GitHub atrasar
//   MENSAGEM       escolha manual: ontem | hoje | semana | futebol
//   SO_DIEGO       "true" → tudo vai só pro Diego (pra testar)
//   DRY_RUN        "1" → imprime em vez de enviar
//   TELEGRAM_TOKEN, TELEGRAM_DIEGO, TELEGRAM_BEATRIZ (Secrets)
import { pathToFileURL } from "node:url";
import { entrar, lerDoc, lerColecao } from "./firestore.js";
import { mensagemOntem, mensagemHoje, mensagemSemana, mensagemFutebol, avisoVencimentos } from "./mensagens.js";
import { VENCIMENTOS } from "../painel/config.js";

const FUSO = "America/Sao_Paulo";
// Minuto 7: a hora cheia é quando o GitHub mais atrasa ou pula agendamentos.
const CRONS = { "7 15 * * *": "ontem", "7 1 * * *": "hoje", "7 13 * * 0,1,4": "futebol" };
const ESCOLHAS = ["ontem", "hoje", "semana", "futebol"];

export const diaEmBrasilia = (data) => new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(data);
export const domingoEmBrasilia = (data) => new Intl.DateTimeFormat("en-US", { timeZone: FUSO, weekday: "short" }).format(data) === "Sun";

// O último instante (UTC) em que o agendamento deveria ter disparado, até `agora`.
// Só entende o formato usado aqui: "minuto hora * * [dias da semana]".
export function horarioPrevisto(cron, agora) {
  const [min, hora, , , dows] = cron.split(" ");
  const dias = dows === "*" ? null : dows.split(",").map(Number);
  for (let i = 0; i <= 7; i++) {
    const d = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() - i, Number(hora), Number(min)));
    if (d <= agora && (!dias || dias.includes(d.getUTCDay()))) return d;
  }
  throw new Error(`Agendamento "${cron}" não disparou na última semana?`);
}

// O GitHub chega a atrasar horas. Uma mensagem só serve se ainda for o mesmo dia
// (em Brasília) do horário combinado: "falta hoje" às 5 da manhã não ajuda ninguém.
export function aindaVale(cron, agora) {
  if (!cron || !CRONS[cron]) return true;
  return diaEmBrasilia(horarioPrevisto(cron, agora)) === diaEmBrasilia(agora);
}

export function qualMensagem(cron, escolha) {
  if (escolha && ESCOLHAS.includes(escolha)) return escolha;
  if (cron && CRONS[cron]) return CRONS[cron];
  throw new Error(`Não sei qual mensagem mandar (cron "${cron || ""}", escolha "${escolha || ""}").`);
}

async function enviarTelegram(token, chatId, texto) {
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: texto, parse_mode: "HTML", disable_web_page_preview: true }),
  });
  if (!r.ok) throw new Error(`Telegram ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

async function main() {
  const env = process.env;
  const agora = new Date();
  const qual = qualMensagem(env.CRON, env.MENSAGEM);
  const porAgenda = !env.MENSAGEM && CRONS[env.CRON];
  if (porAgenda && !aindaVale(env.CRON, agora)) {
    console.log(`Pulei "${qual}": o GitHub atrasou demais (previsto ${horarioPrevisto(env.CRON, agora).toISOString()}, agora ${agora.toISOString()}).`);
    return;
  }
  // Dia de Brasília do horário combinado, não do horário em que o GitHub rodou.
  const referencia = porAgenda ? horarioPrevisto(env.CRON, agora) : agora;
  const hoje = diaEmBrasilia(referencia);
  const seco = env.DRY_RUN === "1";
  const soDiego = env.SO_DIEGO === "true";
  const chats = { Diego: env.TELEGRAM_DIEGO, Beatriz: env.TELEGRAM_BEATRIZ };
  if (!seco && (!env.TELEGRAM_TOKEN || !chats.Diego)) throw new Error("Faltam os Secrets TELEGRAM_TOKEN / TELEGRAM_DIEGO.");

  // [{ para, texto }]
  const envios = [];
  const sessao = await entrar();
  try {
    if (qual === "futebol") {
      const times = await lerColecao(sessao.idToken, "times");
      mensagemFutebol(times).forEach((texto) => envios.push({ para: "Diego", texto }));
    } else {
      const st = await lerDoc(sessao.idToken, "tarefas/estado");
      if (!st) throw new Error("Documento tarefas/estado não encontrado.");
      for (const pessoa of st.owners || ["Diego", "Beatriz"]) {
        const textos = [];
        if (qual === "ontem") textos.push(mensagemOntem(st, pessoa, hoje));
        if (qual === "hoje") textos.push(mensagemHoje(st, pessoa, hoje));
        if (qual === "semana" || (qual === "hoje" && domingoEmBrasilia(referencia))) textos.push(mensagemSemana(st, pessoa, hoje));
        textos.forEach((texto) => envios.push({ para: soDiego ? "Diego" : pessoa, texto: soDiego && pessoa !== "Diego" ? `<i>(mensagem da ${pessoa})</i>\n${texto}` : texto }));
      }
    }
  } finally {
    await sessao.apagar().catch((e) => console.error("Não apaguei o usuário anônimo:", e.message));
  }

  const aviso = avisoVencimentos(VENCIMENTOS, hoje);
  if (aviso) envios.push({ para: "Diego", texto: aviso });

  let falhas = 0;
  for (const { para, texto } of envios) {
    if (seco) { console.log(`── para ${para} ──\n${texto}\n`); continue; }
    if (!chats[para]) { console.error(`Sem chat id para ${para}.`); falhas++; continue; }
    try { await enviarTelegram(env.TELEGRAM_TOKEN, chats[para], texto); console.log(`Enviado: ${qual} → ${para}`); }
    catch (e) { console.error(`Falhou ${qual} → ${para}: ${e.message}`); falhas++; }
  }
  if (falhas) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
