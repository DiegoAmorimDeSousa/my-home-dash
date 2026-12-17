// Regras puras de Finanças (testadas em tests/financas-logica.test.mjs).
// Gasto do mês = todas as transações com data no mês (pela data da compra),
// qualquer método, menos as categorias Fatura (pagamento de fatura, a compra
// já foi lançada) e Investimento (não é gasto).

export const MESES_PT = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const FORA_DO_GASTO = ["fatura", "investimento"];

export const GRUPOS = [
  { id: "gasolina", rotulo: "Gasolina" },
  { id: "contas", rotulo: "Contas da casa" },
  { id: "mercado", rotulo: "Mercado" },
  { id: "lanche", rotulo: "Lanche" },
];
// ordem das linhas da comparação de 3 meses
const LINHAS = [
  { id: "total", rotulo: "Total" },
  { id: "mercado", rotulo: "Mercado" },
  { id: "gasolina", rotulo: "Gasolina" },
  { id: "lanche", rotulo: "Lanche" },
  { id: "contas", rotulo: "Contas da casa" },
  { id: "mae", rotulo: "Cartão da mãe" },
];

export const semAcento = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// "Cartão Mãe", "cartao mae" e "cartao_mae" são o mesmo método.
export function normMetodo(m) {
  return semAcento(m).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

export function dataDe(t) {
  const d = t?.data;
  if (!d) return null;
  const data = d instanceof Date ? d : typeof d.toDate === "function" ? d.toDate() : null;
  return data && !isNaN(data) ? data : null;
}

const valorDe = (t) => { const v = Number(t.valor); return Number.isFinite(v) ? v : 0; };
const r2 = (v) => Math.round(v * 100) / 100;

export const chaveMes = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export function somarMes(chave, n) {
  const [a, m] = chave.split("-").map(Number);
  return chaveMes(new Date(a, m - 1 + n, 1));
}

export function rotuloMes(chave) {
  if (chave === "todos") return "Todos os meses";
  const [a, m] = chave.split("-");
  return `${MESES_PT[Number(m) - 1]} ${a}`;
}
export const nomeMes = (chave) => MESES_PT[Number(chave.split("-")[1]) - 1];

export const contaComoGasto = (t) => !FORA_DO_GASTO.includes(semAcento(t.categoria).trim());

export function grupoDe(t) {
  const cat = semAcento(t.categoria).trim();
  const desc = semAcento(t.descricao);
  if (cat === "gasolina" || /gasolina|posto|combustivel/.test(desc)) return "gasolina";
  if (cat === "contas") return "contas";
  if (cat === "mercado") return "mercado";
  if (cat === "lanche") return "lanche";
  return null;
}

const doMes = (transacoes, chave) => transacoes.filter((t) => {
  const d = dataDe(t);
  return d && chaveMes(d) === chave && contaComoGasto(t);
});

export function resumoMes(transacoes, chave) {
  const r = { total: 0, mae: 0, qtd: 0, grupos: { gasolina: 0, contas: 0, mercado: 0, lanche: 0 } };
  doMes(transacoes, chave).forEach((t) => {
    const v = valorDe(t);
    r.total += v;
    r.qtd += 1;
    if (normMetodo(t.metodo) === "cartao_mae") r.mae += v;
    const g = grupoDe(t);
    if (g) r.grupos[g] += v;
  });
  r.total = r2(r.total);
  r.mae = r2(r.mae);
  Object.keys(r.grupos).forEach((g) => { r.grupos[g] = r2(r.grupos[g]); });
  return r;
}

export function comparacao(transacoes, hoje) {
  const atual = chaveMes(hoje);
  const meses = [somarMes(atual, -2), somarMes(atual, -1), atual];
  const resumos = meses.map((m) => resumoMes(transacoes, m));
  const valor = (r, id) => (id === "total" ? r.total : id === "mae" ? r.mae : r.grupos[id]);
  const linhas = LINHAS.map(({ id, rotulo }) => {
    const valores = resumos.map((r) => valor(r, id));
    const [a, b] = valores;
    const delta = r2(b - a);
    return { id, rotulo, valores, delta, pct: a > 0 ? Math.round((delta / a) * 100) : null };
  });
  return { meses, linhas };
}

// Gasto de cada dia de um mês (Fatura e Investimento ficam de fora).
// No mês atual, para no dia de hoje.
export function gastoPorDia(transacoes, chave, hoje = new Date()) {
  const [a, m] = chave.split("-").map(Number);
  const diasNoMes = new Date(a, m, 0).getDate();
  const ultimo = chave === chaveMes(hoje) ? hoje.getDate() : diasNoMes;
  const soma = new Array(ultimo).fill(0);
  doMes(transacoes, chave).forEach((t) => {
    const d = dataDe(t).getDate();
    if (d <= ultimo) soma[d - 1] += valorDe(t);
  });
  const dias = soma.map((v, i) => ({ dia: i + 1, valor: r2(v) }));
  const total = r2(soma.reduce((s, v) => s + v, 0));
  const maior = dias.reduce((mx, d) => (d.valor > (mx?.valor ?? 0) ? d : mx), null);
  return { dias, total, media: ultimo ? r2(total / ultimo) : 0, maior };
}

// As maiores compras de um mês, uma a uma (Contas, Fatura e Investimento
// ficam de fora: conta fixa não é compra).
export function maioresCompras(transacoes, chave, n = 3) {
  return doMes(transacoes, chave)
    .filter((t) => semAcento(t.categoria || "") !== "contas")
    .map((t) => ({ descricao: t.descricao || "", categoria: t.categoria || "Outros", valor: r2(valorDe(t)), data: dataDe(t), dono: t.dono || "" }))
    .filter((c) => c.valor > 0)
    .sort((a, b) => b.valor - a.valor || a.data - b.data)
    .slice(0, n);
}

export function ranking(transacoes, chave) {
  const porCat = new Map();
  doMes(transacoes, chave).forEach((t) => {
    const c = t.categoria || "Outros";
    porCat.set(c, (porCat.get(c) || 0) + valorDe(t));
  });
  const total = [...porCat.values()].reduce((s, v) => s + v, 0);
  return [...porCat.entries()]
    .map(([categoria, v]) => ({ categoria, valor: r2(v), pct: total > 0 ? Math.round((v / total) * 100) : 0 }))
    .sort((a, b) => b.valor - a.valor);
}

export function mesesComDados(transacoes, hoje) {
  const meses = new Set([chaveMes(hoje)]);
  transacoes.forEach((t) => { const d = dataDe(t); if (d) meses.add(chaveMes(d)); });
  return [...meses].sort().reverse();
}

// ── Movimentações ──
export const LIMITE_LINHAS = 400;
const chaveFiltroMetodo = (m) => normMetodo(m) || "indefinido";

// filtros: { mes: "AAAA-MM"|"todos", cat, metodo, dono, busca } (vazio = todos)
export function filtrar(transacoes, { mes, cat, metodo, dono, busca }) {
  const alvo = semAcento(busca).trim();
  return transacoes.filter((t) => {
    if (mes !== "todos") { const d = dataDe(t); if (!d || chaveMes(d) !== mes) return false; }
    if (cat && (t.categoria || "Outros") !== cat) return false;
    if (metodo && chaveFiltroMetodo(t.metodo) !== chaveFiltroMetodo(metodo)) return false;
    if (dono && t.dono !== dono) return false;
    if (alvo && !semAcento(t.descricao).includes(alvo)) return false;
    return true;
  });
}
