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
// senão contagens de divisão e a tabela sairiam erradas. Se o servidor não
// responder em 8 s (Wi-Fi sem internet) ou a rede cair, usa o cache mesmo e
// avisa com cb(lista, true) que pode estar incompleto.
export function ouvirTimes(cb, erro = console.error) {
  let doServidor = false, aceitarCache = !navigator.onLine, ultimo = null;
  const lista = (s) => s.docs.map((d) => ({ ...d.data(), slug: d.id }));
  const liberar = () => { aceitarCache = true; if (!doServidor && ultimo) cb(lista(ultimo), true); };
  const relogio = setTimeout(liberar, 8000);
  window.addEventListener("offline", liberar);
  const parar = onSnapshot(collection(db, "times"), { includeMetadataChanges: true }, (s) => {
    if (!s.metadata.fromCache) { doServidor = true; clearTimeout(relogio); }
    else if (!doServidor) { ultimo = s; if (!aceitarCache) return; }
    cb(lista(s), !doServidor);
  }, erro);
  return () => { clearTimeout(relogio); window.removeEventListener("offline", liberar); parar(); };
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

// Títulos de mata-mata já vistos, num doc só (sem campo "dia", então não entra
// na consulta do histórico). Sobrevive a "Gerar chaveamento", que apaga a chave.
export const ouvirCampeoes = (cb, erro = console.error) =>
  onSnapshot(doc(db, "futebolHistorico", "campeoes"), (s) => cb(s.exists() ? s.data().lista || [] : []), erro);
export const salvarCampeoes = (lista) => setDoc(doc(db, "futebolHistorico", "campeoes"), { lista });

export const ouvirCarreira = (cb, erro = console.error) =>
  onSnapshot(doc(db, "futebolHistorico", "carreira"), (s) => cb(s.exists() ? s.data() : null), erro);

export const criarTime = (slug, dados) => setDoc(doc(db, "times", slug), dados);
export const atualizarTime = (slug, campos) => updateDoc(doc(db, "times", slug), campos);
