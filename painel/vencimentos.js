// Coisas que vencem e param o painel em silêncio se ninguém lembrar
// (a lista fica em config.js). Puro: o Início e o Telegram usam.
import { diasEntre } from "./tarefas/logica.js";

// As que vencem em até `antecedencia` dias (ou já venceram), com `dias` restantes (negativo = vencido).
export function vencendo(lista, hoje, antecedencia) {
  return lista.map((v) => ({ ...v, dias: diasEntre(hoje, v.vence) }))
    .filter((v) => v.dias <= antecedencia)
    .sort((a, b) => a.dias - b.dias);
}

export function textoVencimento({ nome, dias }) {
  if (dias === 0) return `${nome} vence hoje`;
  if (dias === 1) return `${nome} vence amanhã`;
  if (dias > 1) return `${nome} vence em ${dias} dias`;
  return `${nome} venceu há ${-dias} ${dias === -1 ? "dia" : "dias"}`;
}
