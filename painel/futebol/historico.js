// Uma "foto" por dia da tabela inteira em futebolHistorico/AAAA-MM-DD, pros
// gráficos de evolução. Qualquer painel aberto grava (a Alexa fica sempre
// aberta). Custo: 1 leitura por hora pra saber se mudou; quando mudou, lê os
// times e grava 1 documento (~8 KB).
import { db, collection, doc, getDoc, getDocs, setDoc, query, orderBy, limit } from "../../shared/firebase.js";
import { fotoDoDia, diaLocal, registrarNaCarreira } from "./logica.js";

const CHAVE = "futebolFotoEm";

// forcar: tira a foto mesmo sem mudança no atualizadoEm — o "Encerrar
// temporada" (Apps Script) zera os times sem mexer nesse campo.
export async function fotografarSePreciso({ forcar = false } = {}) {
  const ultimo = await getDocs(query(collection(db, "times"), orderBy("atualizadoEm", "desc"), limit(1)));
  if (ultimo.empty) return "sem-dados";
  const T = ultimo.docs[0].data().atualizadoEm;
  if (!T?.toMillis) return "sem-dados";
  const ms = T.toMillis();
  if (!forcar && Number(localStorage.getItem(CHAVE)) >= ms) return "igual";
  const dia = diaLocal(forcar ? new Date() : T.toDate());
  const ref = doc(db, "futebolHistorico", dia);
  const atual = await getDoc(ref);
  if (!forcar && atual.exists() && (atual.data().atualizadoEm?.toMillis?.() || 0) >= ms) {
    localStorage.setItem(CHAVE, String(ms));
    return "igual";
  }
  const times = (await getDocs(collection(db, "times"))).docs.map((d) => ({ ...d.data(), slug: d.id }));
  const foto = fotoDoDia(times);
  // Antes de sobrescrever: a foto anterior (do mesmo dia, se houver) pode ser a
  // tabela final da temporada que acabou de virar.
  const anterior = atual.exists() ? atual.data()
    : (await getDocs(query(collection(db, "futebolHistorico"), orderBy("dia", "desc"), limit(1)))).docs[0]?.data();
  await atualizarCarreira(anterior, foto, dia);
  await setDoc(ref, { dia, atualizadoEm: T, times: foto });
  localStorage.setItem(CHAVE, String(ms));
  return "gravou";
}

// Divisões em que cada time já jogou e a tabela final de cada temporada
// (quadro de honra). Um doc só, sem campo "dia" (fica fora das fotos).
async function atualizarCarreira(anterior, foto, dia) {
  const ref = doc(db, "futebolHistorico", "carreira");
  const salvo = await getDoc(ref);
  const nova = registrarNaCarreira(salvo.exists() ? salvo.data() : null, anterior?.times || null, foto, anterior?.dia || dia);
  if (nova) await setDoc(ref, { ...nova, desde: salvo.data()?.desde || anterior?.dia || dia });
}

export function vigiarHistorico() {
  const tentar = () => fotografarSePreciso().catch((e) => console.error("Histórico do futebol:", e));
  tentar();
  setInterval(tentar, 60 * 60 * 1000);
}
