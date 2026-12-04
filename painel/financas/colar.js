// Lê uma lista colada em texto, uma linha por gasto:
// "22/11 - Gasolina - 200 - cartão da mãe" (separador " - ", ";" ou tab).
import { semAcento } from "./logica.js";

export const DONOS = ["Diego", "Beatriz"];

const ALIAS_METODO = [
  [/^(d[eé]bito|deb)$/i, "debito"],
  [/^(cr[eé]dito|cred|cart[aã]o)$/i, "credito"],
  [/^(cart[aã]o\s*(da\s*)?m[aã]e|m[aã]e)$/i, "cartao_mae"],
  [/^(v\.?\s*a\.?|vale\s*alimenta[cç][aã]o)$/i, "V.A"],
  [/^(v\.?\s*r\.?|vale\s*refei[cç][aã]o)$/i, "V.R"],
  [/^pix$/i, "pix"],
  [/^dinheiro$/i, "dinheiro"],
];
const metodoDe = (txt) => (ALIAS_METODO.find(([re]) => re.test(txt.trim())) || [])[1];

function categoriaDe(txt, categorias) {
  const alvo = semAcento(txt.trim());
  const conhecida = categorias.find((c) => semAcento(c) === alvo);
  if (conhecida) return conhecida;
  if (alvo === "viajem") return categorias.find((c) => semAcento(c) === "viagem") || "Viagem";
  return txt.trim().charAt(0).toUpperCase() + txt.trim().slice(1);
}

function dataDe(txt, hoje) {
  const m = txt.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (!m) return null;
  let ano = m[3] ? Number(m[3].length === 2 ? "20" + m[3] : m[3]) : hoje.getFullYear();
  if (!m[3] && new Date(ano, Number(m[2]) - 1, Number(m[1])) > hoje) ano -= 1; // "28/12" colado em janeiro
  return `${ano}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
}

function valorDe(txt) {
  const limpo = txt.replace(/r\$\s*/i, "").trim();
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(limpo)) return null;
  return Number(limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo);
}

const hojeISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function lerLista(texto, { hoje, categorias, dono }) {
  return texto.split("\n").map((l) => l.trim()).filter(Boolean).map((linha) => {
    const partes = linha.split(/\s+-\s+|\s*;\s*|\t/).map((p) => p.trim()).filter(Boolean);
    const item = { data: hojeISO(hoje), descricao: "", valor: "", categoria: "", metodo: "debito", dono };
    let temData = false, temMetodo = false;
    const sobras = [];
    partes.forEach((p) => {
      const data = dataDe(p, hoje);
      if (data && !temData) { item.data = data; temData = true; return; }
      const valor = valorDe(p);
      if (valor !== null && item.valor === "") { item.valor = valor; return; }
      const metodo = metodoDe(p);
      if (metodo && !temMetodo) { item.metodo = metodo; temMetodo = true; return; }
      const quem = DONOS.find((d) => semAcento(d) === semAcento(p) || (semAcento(p) === "bia" && d === "Beatriz"));
      if (quem) { item.dono = quem; return; }
      sobras.push(p);
    });
    item.descricao = sobras.shift() || "";
    item.categoria = sobras.length
      ? categoriaDe(sobras.join(" "), categorias)
      : categorias.find((c) => semAcento(c) === semAcento(item.descricao)) || "";
    return item;
  });
}
