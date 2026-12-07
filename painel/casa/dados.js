// Firestore da aba Casa: coleções "listas" e "itens", e o que ela lê/grava em "transacoes".
import {
  db, collection, doc, onSnapshot, addDoc, updateDoc, writeBatch, Timestamp,
  query, where, orderBy, arrayUnion, arrayRemove,
} from "../../shared/firebase.js";

const comId = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

// Chama cb({ listas, itens }) a cada mudança, depois que as duas coleções chegaram.
export function ouvirCasa(cb, aoErrar = console.error) {
  let listas = null, itens = null;
  const avisar = () => { if (listas && itens) cb({ listas, itens }); };
  const parar1 = onSnapshot(collection(db, "listas"), (s) => { listas = comId(s).sort((a, b) => (a.ordem || 0) - (b.ordem || 0)); avisar(); }, aoErrar);
  const parar2 = onSnapshot(collection(db, "itens"), (s) => { itens = comId(s); avisar(); }, aoErrar);
  return () => { parar1(); parar2(); };
}

export function ouvirGastosRecentes(dias, cb) {
  const desde = new Date(Date.now() - dias * 86400000);
  const q = query(collection(db, "transacoes"), where("data", ">=", Timestamp.fromDate(desde)), orderBy("data", "desc"));
  return onSnapshot(q, (s) => cb(comId(s)), console.error);
}

// cb(valorPorId: Map<id, number>, gastoPorId: Map<id, transação>)
export function ouvirValoresGastos(cb) {
  return onSnapshot(collection(db, "transacoes"), (s) => {
    const gastos = comId(s);
    cb(new Map(gastos.map((g) => [g.id, Number(g.valor) || 0])), new Map(gastos.map((g) => [g.id, g])));
  }, console.error);
}

// ── listas ──
export async function criarLista(nome) {
  const ref = await addDoc(collection(db, "listas"), { nome: nome.trim(), criadoEm: Timestamp.now(), ordem: Date.now() });
  return ref.id;
}
export const renomearLista = (id, nome) => updateDoc(doc(db, "listas", id), { nome: nome.trim() });
export function apagarLista(id, itens) {
  const lote = writeBatch(db);
  lote.delete(doc(db, "listas", id));
  itens.filter((i) => i.listaId === id).forEach((i) => lote.delete(doc(db, "itens", i.id)));
  return lote.commit();
}

// ── itens ──
export async function criarItem(listaId, titulo, paiId = null, comodo = "") {
  const ref = await addDoc(collection(db, "itens"), {
    listaId, paiId, titulo: titulo.trim(), descricao: "", comodo, urgencia: null,
    valorEstimado: null, feito: false, feitoEm: null, gastos: [], criadoEm: Timestamp.now(),
  });
  return ref.id;
}
export const atualizarItem = (id, campos) => updateDoc(doc(db, "itens", id), campos);
export function apagarItem(id, itens) {
  const lote = writeBatch(db);
  lote.delete(doc(db, "itens", id));
  itens.filter((i) => i.paiId === id).forEach((i) => lote.delete(doc(db, "itens", i.id)));
  return lote.commit();
}
// danoBoss: quanto o item tirou do boss ao ser marcado (pra devolver o mesmo ao desmarcar).
export const marcarFeito = (id, feito, danoBoss = null) =>
  updateDoc(doc(db, "itens", id), { feito, feitoEm: feito ? Timestamp.now() : null, danoBoss: feito ? danoBoss : null });
export const ligarGastos = (itemId, ids) => updateDoc(doc(db, "itens", itemId), { gastos: arrayUnion(...ids) });
export const desligarGasto = (itemId, gastoId) => updateDoc(doc(db, "itens", itemId), { gastos: arrayRemove(gastoId) });

// Mesmo formato do "Inserir gastos" das Finanças.
export async function lancarGasto({ descricao, valor, data, metodo, dono, categoria }) {
  const [a, m, d] = data.split("-").map(Number);
  const ref = await addDoc(collection(db, "transacoes"), {
    data: Timestamp.fromDate(new Date(a, m - 1, d, 12, 0, 0)),
    descricao: descricao.trim(),
    valor: Math.round(Number(valor) * 100) / 100,
    categoria: (categoria || "").trim() || "Outros",
    metodo: metodo || "indefinido",
    dono,
    parcela: null,
    origem: { app: "manual", titulo: "Lançamento manual (painel)" },
  });
  return ref.id;
}
