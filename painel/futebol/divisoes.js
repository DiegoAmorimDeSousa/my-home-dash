// Divisões dinâmicas (A, B, C...) por grupo (Brasil / Mundo), com limite de
// times por divisão. Funções puras: recebem a lista de times.
export const LIMITE_DIVISAO = 30; // mesmo número do Apps Script

export function divisoesDe(times, pais) {
  const letras = [...new Set(times.filter((t) => t.pais === pais).map((t) => t.divisao))].filter(Boolean).sort();
  return letras.length ? letras : ["A"];
}
export const contagem = (times, pais, divisao) => times.filter((t) => t.pais === pais && t.divisao === divisao).length;
export const proximaLetra = (l) => String.fromCharCode(Math.min(l.charCodeAt(0) + 1, 90));

// Se a divisão escolhida está cheia, o time desce pra próxima com vaga.
export function alocarDivisao(times, pais, escolhida) {
  let letra = escolhida;
  while (contagem(times, pais, letra) >= LIMITE_DIVISAO && letra !== "Z") letra = proximaLetra(letra);
  return letra;
}
