// Categorias, métodos de pagamento e suas cores. As listas "conhecidas"
// recebem as transações por parâmetro (sem estado global).
import { normMetodo } from "./logica.js";

export { normMetodo };
export const CATEGORIAS = ["Contas", "Lanche", "Lazer", "Almoço", "Café", "Mercado", "Saúde", "Vestuária", "Casinha", "Outros"];
const colorMap = {
  Mercado: "#3b82f6", Lanche: "#f59e0b", Saúde: "#ef4444", Almoço: "#22c55e",
  Contas: "#a855f7", Lazer: "#ec4899", Casinha: "#00d4ff",
  Vestuária: "#eab308", Café: "#a16207", Outros: "#8b949e",
};
const METODO_LABEL_FIXO = { debito: "Débito", credito: "Crédito", cartao_mae: "Cartão da mãe" };

export function chaveMetodo(m) {
  const n = normMetodo(m);
  if (!n || n === "indefinido") return "indefinido";
  return METODO_LABEL_FIXO[n] ? n : m;
}

export function metodoLabel(metodo) {
  if (chaveMetodo(metodo) === "indefinido") return "Indefinido";
  return METODO_LABEL_FIXO[normMetodo(metodo)] || metodo;
}

// Cor estável pra categorias fora do mapa fixo.
export function corPara(categoria) {
  if (colorMap[categoria]) return colorMap[categoria];
  let hash = 0;
  for (let i = 0; i < categoria.length; i++) hash = categoria.charCodeAt(i) + ((hash << 5) - hash);
  return `hsl(${Math.abs(hash) % 360}, 65%, 58%)`;
}

export function categoriasConhecidas(transacoes) {
  const vistas = new Set(CATEGORIAS);
  transacoes.forEach((t) => { if (t.categoria) vistas.add(t.categoria); });
  return [...vistas];
}

export function metodosConhecidos(transacoes) {
  const vistos = new Set(["debito", "credito", "cartao_mae"]);
  transacoes.forEach((t) => { const k = chaveMetodo(t.metodo); if (k !== "indefinido") vistos.add(k); });
  return [...vistos];
}
