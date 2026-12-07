// Textos das mensagens do Telegram (puros: só montam texto a partir do estado).
// Reusam as regras do painel, então o que a mensagem diz que falta é o mesmo
// que o painel mostra como pendente. HTML do Telegram: só <b>, <i> e <a>.
import {
  DOIS, somarDias, diasEntre, feita, ultimaConclusao, venceNoDia, atrasoDias, tarefasDoDia, resumoPessoa,
} from "../painel/tarefas/logica.js";
import { ordenarTabela, zona, destaques } from "../painel/futebol/logica.js";
import { vencendo, textoVencimento } from "../painel/vencimentos.js";

export const LINK = "https://diegoamorimdesousa.github.io/my-home-dash/#tarefas";
const LIMITE = 4096;

export const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const tipo = (task) => task.repete?.tipo || "diaria";
const dano = (task) => Number(task.dano) || 30;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const rodape = `👉 <a href="${LINK}">Abrir o painel</a>`;

// Quantas vezes venceu sem ser feita desde a última conclusão (contando o
// próprio dia, se vence e não foi feita). Pra diária é o número de dias; pra
// semanal, só os dias da semana dela. Intervalo: dias de atraso.
export function diasSemFazer(st, lista, task, dia) {
  const log = st.log || {};
  if (feita(log, lista, task.id, dia)) return 0;
  if (tipo(task) === "intervalo") return atrasoDias(task, log, lista, dia);
  const ultima = ultimaConclusao(log, lista, task.id, dia);
  let cursor = ultima ? somarDias(ultima, 1) : task.criadoEm || dia;
  if (diasEntre(cursor, dia) > 400) cursor = somarDias(dia, -400);
  let faltas = 0;
  for (; cursor <= dia; cursor = somarDias(cursor, 1)) {
    if (venceNoDia(task, log, lista, cursor) && !feita(log, lista, task.id, cursor)) faltas++;
  }
  return faltas;
}

const ordem = (a, b) => b.dias - a.dias || dano(b.task) - dano(a.task) || a.task.nome.localeCompare(b.task.nome);
const listasDe = (pessoa) => [pessoa, DOIS];

// Pendentes do dia para a pessoa (as dela + as dos dois), mais urgentes primeiro.
export function pendentesDe(st, pessoa, dia, { intervalos = true } = {}) {
  return listasDe(pessoa).flatMap((lista) => tarefasDoDia(st, lista, dia)
    .filter((l) => !l.feita && (intervalos || tipo(l.task) !== "intervalo"))
    .map((l) => ({ task: l.task, lista, dias: diasSemFazer(st, lista, l.task, dia) })))
    .sort(ordem);
}

// Até 3 com 2+ dias sem fazer; se nenhuma, só a de maior dano.
export function criticas(pendentes) {
  const velhas = pendentes.filter((p) => p.dias >= 2).slice(0, 3);
  if (velhas.length) return velhas;
  return pendentes.length ? [[...pendentes].sort((a, b) => dano(b.task) - dano(a.task))[0]] : [];
}

const tempo = (p) => {
  if (tipo(p.task) === "intervalo") return `atrasada há ${plural(p.dias, "dia", "dias")}`;
  if (tipo(p.task) === "semana") return `${plural(p.dias, "vez", "vezes")} sem fazer`;
  return `${plural(p.dias, "dia", "dias")} sem fazer`;
};
const linhaCritica = (p) => `🔴 <b>${esc(p.task.nome)}</b>${p.dias >= 2 ? ` — ${tempo(p)}` : ""}`;

function blocoPendentes(pendentes) {
  const crit = criticas(pendentes);
  const resto = pendentes.filter((p) => !crit.includes(p));
  return [...crit.map(linhaCritica), ...resto.map((p) => `• ${esc(p.task.nome)}`)].join("\n");
}

export function mensagemOntem(st, pessoa, hoje) {
  const ontem = somarDias(hoje, -1);
  const pendentes = pendentesDe(st, pessoa, ontem, { intervalos: false });
  if (!pendentes.length) return `☀️ <b>Bom dia, ${esc(pessoa)}!</b>\n✅ Ontem você fez tudo. Boa!\n\n${rodape}`;
  return `☀️ <b>Bom dia, ${esc(pessoa)}!</b>\nOntem ficou por fazer:\n${blocoPendentes(pendentes)}\n\n${rodape}`;
}

// Tarefas paradas há 2+ dias (inclusive as que não vencem hoje).
function paradas(st, pessoa, hoje) {
  return listasDe(pessoa).flatMap((lista) => (st.tasks?.[lista] || [])
    .filter((task) => !(task.criadoEm && hoje < task.criadoEm))
    .map((task) => ({ task, lista, dias: diasSemFazer(st, lista, task, hoje) })))
    .filter((p) => p.dias >= 2)
    .sort(ordem);
}

export function mensagemHoje(st, pessoa, hoje) {
  const pendentes = pendentesDe(st, pessoa, hoje);
  const crit = criticas(pendentes);
  const resto = pendentes.filter((p) => !crit.includes(p));
  const partes = [`🌙 <b>${esc(pessoa)}, como está o dia?</b>`];
  if (!pendentes.length) partes.push("✅ Tudo feito hoje!");
  else {
    partes.push(`🚨 <b>Não deixe passar:</b>\n${crit.map(linhaCritica).join("\n")}`);
    if (resto.length) partes.push(`<b>Faltam hoje:</b>\n${resto.map((p) => `• ${esc(p.task.nome)}`).join("\n")}`);
  }
  const velhas = paradas(st, pessoa, hoje).filter((p) => !pendentes.some((c) => c.task === p.task));
  if (velhas.length) partes.push(`<b>Há dias sem fazer:</b>\n${velhas.map((p) => `⏳ ${esc(p.task.nome)}: ${tempo(p)}`).join("\n")}`);
  partes.push(rodape);
  return partes.join("\n\n");
}

export function mensagemSemana(st, pessoa, hoje) {
  const log = st.log || {};
  let previstas = 0, feitas = 0;
  const falhas = new Map();
  for (let i = 6; i >= 0; i--) {
    const dia = somarDias(hoje, -i);
    for (const lista of listasDe(pessoa)) {
      for (const task of st.tasks?.[lista] || []) {
        if (tipo(task) === "intervalo" || !venceNoDia(task, log, lista, dia)) continue;
        previstas++;
        if (feita(log, lista, task.id, dia)) feitas++;
        else falhas.set(task, (falhas.get(task) || 0) + 1);
      }
    }
  }
  const pct = previstas ? Math.round((feitas / previstas) * 100) : 100;
  const { sequencia } = resumoPessoa(st, pessoa, hoje);
  const piores = [...falhas].sort((a, b) => b[1] - a[1] || a[0].nome.localeCompare(b[0].nome)).slice(0, 3);
  const linhas = [`📊 <b>Sua semana, ${esc(pessoa)}</b>`, `${feitas}/${previstas} tarefas (${pct}%)`, `🔥 Sequência: ${plural(sequencia, "dia", "dias")}`];
  if (piores.length) linhas.push(`<b>Mais falharam:</b>\n${piores.map(([t, n]) => `• ${esc(t.nome)} (${plural(n, "vez", "vezes")})`).join("\n")}`);
  const boss = st.boss?.current;
  if (boss && boss.vidaMaxima) linhas.push(`👾 Boss: ${boss.vidaAtual} / ${boss.vidaMaxima}`);
  return linhas.join("\n");
}

// Linha extra pro Diego quando algo (ex.: o token do cron-job.org) vence em até 14 dias.
export function avisoVencimentos(lista, hoje) {
  return vencendo(lista, hoje, 14)
    .map((v) => `⚠️ <b>${esc(textoVencimento(v))}</b>${v.como ? `\n${esc(v.como)}` : ""}`).join("\n\n");
}

// ── Futebol ──
const ORDEM_PAIS = ["Brasil", "Mundo"];
const nomeTime = (t) => esc(t.nome);

function blocoDivisao(pais, div, times) {
  const tab = ordenarTabela(times);
  const total = tab.length;
  const l = [`<b>🏆 ${esc(pais)} ${esc(div)}</b>`];
  tab.slice(0, 3).forEach((t, i) => l.push(`${i + 1}. ${nomeTime(t)} — ${Number(t.pontos) || 0} pts (${Number(t.jogos) || 0} j)`));
  if (total > 6) l.push(`✂️ G6: ${nomeTime(tab[5])}`);
  const z6 = tab.filter((t, i) => zona(i + 1, total) === "z6");
  if (z6.length) l.push(`⬇️ Lanterna: ${tab.slice(-3).map(nomeTime).join(", ")}`);
  const mov = tab.map((t) => ({ t, d: (Number(t.posicaoAnterior) || 0) - (Number(t.posicaoAtual) || 0) }))
    .filter((m) => m.t.posicaoAnterior && m.t.posicaoAtual && m.d);
  const subiu = mov.reduce((m, x) => (!m || x.d > m.d ? x : m), null);
  const caiu = mov.reduce((m, x) => (!m || x.d < m.d ? x : m), null);
  if (subiu?.d > 0) l.push(`📈 ${nomeTime(subiu.t)} +${subiu.d}`);
  if (caiu?.d < 0) l.push(`📉 ${nomeTime(caiu.t)} ${caiu.d}`);
  return l.join("\n");
}

export function mensagemFutebol(times) {
  const divisoes = [...new Set(times.map((t) => `${t.pais}|${t.divisao}`))].map((k) => k.split("|"))
    .sort(([pa, da], [pb, db]) => {
      const ia = ORDEM_PAIS.indexOf(pa), ib = ORDEM_PAIS.indexOf(pb);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || pa.localeCompare(pb) || da.localeCompare(db);
    });
  const blocos = ["⚽ <b>Resumo do futebol</b>",
    ...divisoes.map(([p, d]) => blocoDivisao(p, d, times.filter((t) => t.pais === p && t.divisao === d)))];
  const dest = destaques(times);
  const ataque = dest.find((x) => x.id === "gm_max"), defesa = dest.find((x) => x.id === "gs_min");
  if (ataque && defesa) blocos.push(`⚔️ Melhor ataque: ${nomeTime(ataque.time)} (${ataque.valor})\n🧱 Melhor defesa: ${nomeTime(defesa.time)} (${defesa.valor})`);
  const msgs = [];
  let atual = "";
  for (const b of blocos.map((x) => x.slice(0, LIMITE))) {
    if (atual && atual.length + 2 + b.length > LIMITE) { msgs.push(atual); atual = b; }
    else atual = atual ? `${atual}\n\n${b}` : b;
  }
  if (atual) msgs.push(atual);
  return msgs;
}
