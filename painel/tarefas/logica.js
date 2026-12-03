// Regras puras das tarefas (sem Firebase): repetição, tarefas dos dois,
// recarga do boss na virada do dia, estatísticas e dano dos itens da Casa.
// Datas sempre "AAAA-MM-DD" no fuso local. Testadas em tests/tarefas-logica.test.mjs.
//
// st = { owners: ["Diego","Beatriz"], tasks: { Diego, Beatriz, Dois }, log }
// log[dia][lista][id] = true (pessoais) | { por, hora } (dos dois)

export const DOIS = "Dois";

// ── Datas ──────────────────────────────────────────────────────────────────
const partes = (dia) => dia.split("-").map(Number);
const formatar = (dt) =>
  `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

export function somarDias(dia, n) {
  const [y, m, d] = partes(dia);
  return formatar(new Date(y, m - 1, d + n));
}

export function somarMeses(dia, n) {
  const [y, m, d] = partes(dia);
  const ultimo = new Date(y, m - 1 + n + 1, 0).getDate();
  return formatar(new Date(y, m - 1 + n, Math.min(d, ultimo)));
}

export function diaDaSemana(dia) {
  const [y, m, d] = partes(dia);
  return new Date(y, m - 1, d).getDay();
}

export function diasEntre(a, b) {
  const [ya, ma, da] = partes(a);
  const [yb, mb, db] = partes(b);
  return Math.round((new Date(yb, mb - 1, db, 12) - new Date(ya, ma - 1, da, 12)) / 86400000);
}

// ── Conclusões ─────────────────────────────────────────────────────────────
export function feita(log, lista, id, dia) {
  return !!log?.[dia]?.[lista]?.[id];
}

export function ultimaConclusao(log, lista, id, antesDe) {
  let ultima = null;
  for (const dia of Object.keys(log || {})) {
    if (dia < antesDe && feita(log, lista, id, dia) && (!ultima || dia > ultima)) ultima = dia;
  }
  return ultima;
}

// ── Repetição ──────────────────────────────────────────────────────────────
const tipoDe = (task) => task.repete?.tipo || "diaria";

function somarIntervalo(dia, { cada, unidade }) {
  const n = Number(cada) || 1;
  if (unidade === "mes") return somarMeses(dia, n);
  if (unidade === "semana") return somarDias(dia, 7 * n);
  return somarDias(dia, n);
}

export function proximaData(task, log, lista, dia) {
  if (tipoDe(task) !== "intervalo") return null;
  const ultima = ultimaConclusao(log, lista, task.id, dia);
  if (ultima) return somarIntervalo(ultima, task.repete);
  return task.repete.inicio || task.criadoEm || dia;
}

export function venceNoDia(task, log, lista, dia) {
  if (task.criadoEm && dia < task.criadoEm) return false;
  const tipo = tipoDe(task);
  if (tipo === "semana") return (task.repete.dias || []).includes(diaDaSemana(dia));
  if (tipo === "intervalo") return dia >= proximaData(task, log, lista, dia);
  return true;
}

export function atrasoDias(task, log, lista, dia) {
  if (tipoDe(task) !== "intervalo" || feita(log, lista, task.id, dia)) return 0;
  const atraso = diasEntre(proximaData(task, log, lista, dia), dia);
  return atraso > 0 ? atraso : 0;
}

// ── Listas do dia ──────────────────────────────────────────────────────────
const listas = (st) => [...(st.owners || ["Diego", "Beatriz"]), DOIS];
const tarefasDe = (st, lista) => st.tasks?.[lista] || [];
const porHora = (a, b) => (a.task.hora || "99").localeCompare(b.task.hora || "99");

export function tarefasDoDia(st, lista, dia) {
  const log = st.log || {};
  const linhas = tarefasDe(st, lista)
    .filter((task) => venceNoDia(task, log, lista, dia) || feita(log, lista, task.id, dia))
    .map((task) => ({
      task,
      feita: feita(log, lista, task.id, dia),
      atraso: atrasoDias(task, log, lista, dia),
      por: lista === DOIS ? log[dia]?.[DOIS]?.[task.id]?.por || null : null,
    }));
  return [...linhas.filter((l) => !l.feita).sort(porHora), ...linhas.filter((l) => l.feita).sort(porHora)];
}

function proximoDiaDaSemana(dias, dia) {
  for (let i = 1; i <= 7; i++) {
    const d = somarDias(dia, i);
    if (dias.includes(diaDaSemana(d))) return d;
  }
  return null;
}

export function proximas(st, dia) {
  const log = st.log || {};
  const r = [];
  for (const lista of listas(st)) {
    for (const task of tarefasDe(st, lista)) {
      if (venceNoDia(task, log, lista, dia) || feita(log, lista, task.id, dia)) continue;
      const tipo = tipoDe(task);
      let quando = null;
      if (task.criadoEm && dia < task.criadoEm && tipo === "diaria") quando = task.criadoEm;
      else if (tipo === "intervalo") quando = proximaData(task, log, lista, dia);
      else if (tipo === "semana") quando = proximoDiaDaSemana(task.repete.dias || [], dia);
      r.push({ task, lista, quando });
    }
  }
  return r.sort((a, b) => (a.quando || "9999").localeCompare(b.quando || "9999") || a.task.nome.localeCompare(b.task.nome));
}

export function contagemDoDia(st, lista, dia) {
  const linhas = tarefasDoDia(st, lista, dia);
  return { feitas: linhas.filter((l) => l.feita).length, total: linhas.length };
}

// ── Boss ───────────────────────────────────────────────────────────────────
const LIMITE_DIAS_VIRADA = 60;

// Dias de `de` (inclusive) até `ate` (exclusive): dano das diárias e semanais
// que venciam e não foram feitas. Dos dois conta uma vez; intervalos nunca.
export function recargaDaVirada(st, de, ate) {
  const log = st.log || {};
  let total = 0;
  let cursor = de;
  for (let n = 0; cursor < ate && n < LIMITE_DIAS_VIRADA; n++) {
    for (const lista of listas(st)) {
      for (const task of tarefasDe(st, lista)) {
        if (tipoDe(task) === "intervalo") continue;
        if (venceNoDia(task, log, lista, cursor) && !feita(log, lista, task.id, cursor)) {
          total += Number(task.dano) || 30;
        }
      }
    }
    cursor = somarDias(cursor, 1);
  }
  return total;
}

// ── Estatísticas ───────────────────────────────────────────────────────────
function conclusoesDaPessoa(log, pessoa, dia) {
  const proprias = Object.values(log[dia]?.[pessoa] || {}).filter(Boolean).length;
  const dosDois = Object.values(log[dia]?.[DOIS] || {}).filter((v) => v?.por === pessoa).length;
  return proprias + dosDois;
}

export function resumoPessoa(st, pessoa, hoje) {
  const log = st.log || {};
  const historico = {};
  for (let i = 29; i >= 0; i--) {
    const d = somarDias(hoje, -i);
    historico[d] = conclusoesDaPessoa(log, pessoa, d);
  }

  let sequencia = 0;
  let cursor = conclusoesDaPessoa(log, pessoa, hoje) > 0 ? hoje : somarDias(hoje, -1);
  while (sequencia < 3650 && conclusoesDaPessoa(log, pessoa, cursor) > 0) {
    sequencia++;
    cursor = somarDias(cursor, -1);
  }

  let recorde = 0, atual = 0, anterior = null;
  for (const d of Object.keys(log).sort()) {
    if (conclusoesDaPessoa(log, pessoa, d) === 0) continue;
    atual = anterior && somarDias(anterior, 1) === d ? atual + 1 : 1;
    recorde = Math.max(recorde, atual);
    anterior = d;
  }
  return { historico, sequencia, recorde };
}

export function estatisticasTarefas(st, lista, hoje, janela = 30) {
  const log = st.log || {};
  const dias = [];
  for (let i = janela - 1; i >= 0; i--) dias.push(somarDias(hoje, -i));
  return tarefasDe(st, lista).map((task) => {
    const feitas = dias.filter((d) => feita(log, lista, task.id, d)).length;
    const vencia = dias.filter((d) => venceNoDia(task, log, lista, d)).length;
    const pct = tipoDe(task) === "intervalo" || !vencia ? null : Math.round((feitas / vencia) * 100);
    return { task, feitas, vencia, pct };
  }).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
}

// ── Casa ───────────────────────────────────────────────────────────────────
export const DANO_CASA = { urgente: 80, logo: 55, quando_der: 30 };
export const danoCasa = (urgencia) => DANO_CASA[urgencia] ?? 30;

// ── Texto ──────────────────────────────────────────────────────────────────
const NOMES_DIA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const ORDEM_SEMANA = [1, 2, 3, 4, 5, 6, 0];
const UNIDADES = { dia: ["todo dia", "dias"], semana: ["toda semana", "semanas"], mes: ["todo mês", "meses"] };

export function descreverRepeticao(repete) {
  if (!repete || repete.tipo === "diaria") return "";
  if (repete.tipo === "semana") {
    return ORDEM_SEMANA.filter((d) => (repete.dias || []).includes(d)).map((d) => NOMES_DIA[d]).join(" · ");
  }
  const [um, varios] = UNIDADES[repete.unidade] || UNIDADES.dia;
  const n = Number(repete.cada) || 1;
  return n === 1 ? um : `a cada ${n} ${varios}`;
}
