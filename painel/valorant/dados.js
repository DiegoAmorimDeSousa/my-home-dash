// Leitura da planilha VALORANT (pública para leitura) pelo gviz do Google.
// Só leitura: nenhuma chave passa por aqui.
import { linhasDaGviz } from "./logica.js";

export const PLANILHA_VALORANT = "1X0JK-WAZtRtRq8N_XQ_sTF82IA0aCuxmnJ60OgKlpGw";

export async function lerAba(aba) {
  const url = `https://docs.google.com/spreadsheets/d/${PLANILHA_VALORANT}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(aba)}`;
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`Planilha ${aba}: ${r.status}`);
  return linhasDaGviz(await r.text());
}
