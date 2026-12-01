// Regras da aba Casa, sem Firestore nem DOM (testadas em tests/casa-logica.test.mjs).

const PESO = { urgente: 3, logo: 2, quando_der: 1 };
const ORDEM_URGENCIA = { urgente: 0, logo: 1, null: 2, quando_der: 3 };
const DIA = 86400000;

const semAcento = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Timestamp do Firestore, Date ou nada → milissegundos.
const ms = (x) => (x?.toMillis ? x.toMillis() : x instanceof Date ? x.getTime() : 0);

export function chaveComodo(nome) {
  return semAcento(nome).trim();
}

const pesoDe = (item) => PESO[item.urgencia] ?? 1;
const ordemDe = (item) => ORDEM_URGENCIA[item.urgencia ?? "null"] ?? 2;
const abertoDeTopo = (item) => !item.paiId && !item.feito;

// Itens de topo abertos com cômodo, somados por cômodo.
export function pontuacaoComodos(itens) {
  const porChave = new Map();
  itens.filter(abertoDeTopo).forEach((item) => {
    const chave = chaveComodo(item.comodo);
    if (!chave) return;
    const atual = porChave.get(chave) || { comodo: item.comodo.trim(), pontos: 0, abertos: 0, urgente: false };
    atual.pontos += pesoDe(item);
    atual.abertos += 1;
    atual.urgente = atual.urgente || item.urgencia === "urgente";
    porChave.set(chave, atual);
  });
  return [...porChave.values()].sort((a, b) => b.pontos - a.pontos || a.comodo.localeCompare(b.comodo, "pt-BR"));
}

// Itens de topo de uma lista → grupos de abertos por cômodo + feitos.
export function agruparPorComodo(itens) {
  const topo = itens.filter((i) => !i.paiId);
  const feitos = topo.filter((i) => i.feito).sort((a, b) => ms(b.feitoEm) - ms(a.feitoEm));
  const abertos = topo.filter((i) => !i.feito)
    .sort((a, b) => ordemDe(a) - ordemDe(b) || ms(a.criadoEm) - ms(b.criadoEm));

  const grupos = new Map();
  abertos.forEach((item) => {
    const chave = chaveComodo(item.comodo);
    if (!grupos.has(chave)) grupos.set(chave, { comodo: chave ? item.comodo.trim() : null, itens: [] });
    grupos.get(chave).itens.push(item);
  });
  const ordem = new Map(pontuacaoComodos(abertos).map((p, i) => [chaveComodo(p.comodo), i]));
  const lista = [...grupos.entries()]
    .sort(([a], [b]) => (a ? ordem.get(a) : Infinity) - (b ? ordem.get(b) : Infinity))
    .map(([, g]) => g);
  return { abertos: lista, feitos };
}

const palavras = (texto) => new Set(semAcento(texto).split(/[^a-z0-9]+/).filter((p) => p.length > 2));

// Gastos dos últimos 60 dias; os que dividem palavras com o título vêm antes.
export function sugerirGastos(titulo, transacoes, hoje = new Date()) {
  const alvo = palavras(titulo);
  const limite = hoje.getTime() - 60 * DIA;
  return transacoes
    .filter((t) => ms(t.data) >= limite)
    .map((t) => ({ t, comuns: [...palavras(t.descricao)].filter((p) => alvo.has(p)).length }))
    .sort((a, b) => b.comuns - a.comuns || ms(b.t.data) - ms(a.t.data))
    .map(({ t }) => t);
}

export function somaGastos(ids, valorPorId) {
  return (ids || []).reduce((s, id) => s + (valorPorId.get(id) || 0), 0);
}

// ── Sobra do mês e compras ──────────────────────────────────────────────────
const r2 = (x) => Math.round(x * 100) / 100;

// Salário do Diego + salário da Beatriz − todas as contas do mês (sem extras/VA).
export function sobraDoMes(orc) {
  if (!orc) return null;
  const salarios = ["Diego", "Beatriz"].reduce((s, p) => s + (Number(orc.salarios?.[p]?.salario) || 0), 0);
  const contas = (orc.contas || []).reduce((s, c) => s + (Number(c.valor) || 0), 0);
  return r2(salarios - contas);
}

const valorDe = (item) => { const v = Number(item.valorEstimado); return v > 0 ? v : null; };
const porUrgencia = (a, b) => ordemDe(a) - ordemDe(b) || ms(a.criadoEm) - ms(b.criadoEm);

// Itens de topo abertos, comparados um a um com a sobra.
export function comprasPossiveis(itens, sobra) {
  const abertos = itens.filter(abertoDeTopo);
  if (sobra === null || sobra === undefined) return { cabem: [], faltam: [], semValor: abertos.sort(porUrgencia) };
  const comValor = abertos.filter((i) => valorDe(i) !== null)
    .sort((a, b) => ordemDe(a) - ordemDe(b) || valorDe(a) - valorDe(b));
  return {
    cabem: comValor.filter((i) => valorDe(i) <= sobra),
    faltam: comValor.filter((i) => valorDe(i) > sobra).map((item) => ({ item, falta: r2(valorDe(item) - sobra) })),
    semValor: abertos.filter((i) => valorDe(i) === null).sort(porUrgencia),
  };
}

export function prioridadesCasa(itens, n) {
  return itens.filter(abertoDeTopo).sort(porUrgencia).slice(0, n);
}
