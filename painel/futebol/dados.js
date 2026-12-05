// Firestore da aba Futebol: "times", "matamata", "temporadas" e o histórico
// diário "futebolHistorico".
import {
  db, collection, doc, onSnapshot, setDoc, updateDoc, query, orderBy, limit, getDocs,
} from "../../shared/firebase.js";

// Ações administrativas (gerar chaveamento / encerrar temporada) — Apps Script.
export const URL_APPS_SCRIPT =
  "https://script.google.com/macros/s/AKfycbyzVZOl7vbrtlVtre_12NFn-UqkT0zAJuEN_u865x6gDMnY6jesiNTZ44thrlOqb6hoTw/exec";

// A primeira resposta pode vir do cache local com só parte dos times (os que o
// Início já tinha lido). Com rede, espera a resposta completa do servidor —
// senão contagens de divisão e a tabela sairiam erradas.
export function ouvirTimes(cb, erro = console.error) {
  let doServidor = false;
  return onSnapshot(collection(db, "times"), { includeMetadataChanges: true }, (s) => {
    if (!s.metadata.fromCache) doServidor = true;
    else if (!doServidor && navigator.onLine) return;
    cb(s.docs.map((d) => ({ ...d.data(), slug: d.id })));
  }, erro);
}
export const ouvirMatamata = (cb, erro = console.error) =>
  onSnapshot(collection(db, "matamata"), (s) => cb(s.docs.map((d) => d.data())), erro);
export const ouvirTemporadas = (cb, erro = console.error) =>
  onSnapshot(query(collection(db, "temporadas"), orderBy("ano", "desc")), (s) => cb(s.docs.map((d) => d.data())), erro);

// Últimas fotos do histórico, em ordem crescente de dia.
export async function lerHistorico(quantas = 60) {
  const s = await getDocs(query(collection(db, "futebolHistorico"), orderBy("dia", "desc"), limit(quantas)));
  return s.docs.map((d) => d.data()).reverse();
}

export const criarTime = (slug, dados) => setDoc(doc(db, "times", slug), dados);
export const atualizarTime = (slug, campos) => updateDoc(doc(db, "times", slug), campos);
