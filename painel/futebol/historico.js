// Uma "foto" por dia da tabela inteira em futebolHistorico/AAAA-MM-DD, pros
// gráficos de evolução. Qualquer painel aberto grava (a Alexa fica sempre
// aberta). Custo: 1 leitura por hora pra saber se mudou; quando mudou, lê os
// times e grava 1 documento (~8 KB).
import { db, collection, doc, getDoc, getDocs, setDoc, query, orderBy, limit } from "../../shared/firebase.js";
import { fotoDoDia, diaLocal } from "./logica.js";

const CHAVE = "futebolFotoEm";

export async function fotografarSePreciso() {
  const ultimo = await getDocs(query(collection(db, "times"), orderBy("atualizadoEm", "desc"), limit(1)));
  if (ultimo.empty) return "sem-dados";
  const T = ultimo.docs[0].data().atualizadoEm;
  if (!T?.toMillis) return "sem-dados";
  const ms = T.toMillis();
  if (Number(localStorage.getItem(CHAVE)) >= ms) return "igual";
  const dia = diaLocal(T.toDate());
  const ref = doc(db, "futebolHistorico", dia);
  const atual = await getDoc(ref);
  if (atual.exists() && (atual.data().atualizadoEm?.toMillis?.() || 0) >= ms) {
    localStorage.setItem(CHAVE, String(ms));
    return "igual";
  }
  const times = (await getDocs(collection(db, "times"))).docs.map((d) => ({ ...d.data(), slug: d.id }));
  await setDoc(ref, { dia, atualizadoEm: T, times: fotoDoDia(times) });
  localStorage.setItem(CHAVE, String(ms));
  return "gravou";
}

export function vigiarHistorico() {
  const tentar = () => fotografarSePreciso().catch((e) => console.error("Histórico do futebol:", e));
  tentar();
  setInterval(tentar, 60 * 60 * 1000);
}
