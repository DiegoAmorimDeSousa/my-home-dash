// Firestore da aba Finanças: "transacoes" (gastos) e "orcamento" (contas do mês).
import {
  db, collection, doc, onSnapshot, updateDoc, deleteDoc, setDoc, writeBatch, Timestamp, query, orderBy,
} from "../../shared/firebase.js";

// Toda a coleção, ordenada da mais recente pra mais antiga, com data já em Date.
export function ouvirTransacoes(cb, aoErrar = console.error) {
  const q = query(collection(db, "transacoes"), orderBy("data", "desc"));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => {
    const t = d.data();
    return { ...t, id: d.id, data: t.data?.toDate ? t.data.toDate() : null };
  })), aoErrar);
}

export const ouvirOrcamento = (cb, aoErrar = console.error) => onSnapshot(collection(db, "orcamento"), (s) => cb(s.docs), aoErrar);

// "AAAA-MM-DD" → Timestamp ao meio-dia local (igual ao lançamento manual antigo)
export function dataParaTimestamp(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return Timestamp.fromDate(new Date(a, m - 1, d, 12, 0, 0));
}
const centavos = (v) => Math.round(Number(v) * 100) / 100;

// campos: { descricao, valor, categoria, metodo, dono, data: "AAAA-MM-DD" }
export function salvarTransacao(id, { data, valor, ...resto }) {
  return updateDoc(doc(db, "transacoes", id), { ...resto, valor: centavos(valor), data: dataParaTimestamp(data) });
}

export const apagarTransacao = (id) => deleteDoc(doc(db, "transacoes", id));

// linhas: [{ data: "AAAA-MM-DD", descricao, valor, categoria, metodo, dono }] — todas ou nenhuma
export function inserirTransacoes(linhas) {
  const lote = writeBatch(db);
  linhas.forEach((l) => {
    lote.set(doc(collection(db, "transacoes")), {
      data: dataParaTimestamp(l.data),
      descricao: l.descricao.trim(),
      valor: centavos(l.valor),
      categoria: (l.categoria || "").trim() || "Outros",
      metodo: l.metodo || "indefinido",
      dono: l.dono,
      parcela: null,
      origem: { app: "manual", titulo: "Lançamento manual (painel)" },
    });
  });
  return lote.commit();
}

export const salvarOrcamento = (id, dados) => setDoc(doc(db, "orcamento", id), dados);
export const atualizarOrcamento = (id, campos) => updateDoc(doc(db, "orcamento", id), campos);
