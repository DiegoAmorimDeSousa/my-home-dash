// Os lembretes do Telegram disparados pelo cron-job.org, e a conferência de que
// dispararam (pelos envios do workflow no GitHub). Puro: usado pelo painel e pelo envio.

// Em UTC (Brasília = UTC-3, sem horário de verão).
export const AGENDA = [
  { id: "ontem", titulo: "Tarefas de ontem", quando: "todo dia às 12:00", cron: "0 15 * * *" },
  { id: "hoje", titulo: "Tarefas de hoje", quando: "todo dia às 22:00", cron: "0 1 * * *" },
  { id: "futebol", titulo: "Futebol (só Diego)", quando: "dom, seg e qui às 10:00", cron: "0 13 * * 0,1,4" },
];
const JANELA_MIN = 15;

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

// Para cada lembrete: o último horário previsto e se houve envio (workflow_dispatch)
// até 15 min depois. estado: ok | falhou | rodando | aguardando | faltou.
export function saudeAgenda(runs, agora) {
  return AGENDA.map((a) => {
    const previsto = horarioPrevisto(a.cron, agora);
    const fim = previsto.getTime() + JANELA_MIN * 60000;
    const run = runs.find((r) => r.event === "workflow_dispatch"
      && new Date(r.created_at) >= previsto && new Date(r.created_at).getTime() <= fim);
    let estado;
    if (!run) estado = agora.getTime() < fim ? "aguardando" : "faltou";
    else if (run.status !== "completed") estado = "rodando";
    else estado = run.conclusion === "success" ? "ok" : "falhou";
    return { ...a, previsto, run, estado };
  });
}
