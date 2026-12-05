// Regras puras do Futebol (testadas em tests/futebol-logica.test.mjs).
import { slugify } from "./paises.js";

const n = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const saldo = (t) => (t.saldoGols !== undefined ? n(t.saldoGols) : n(t.golsMarcados) - n(t.golsSofridos));
export const slugDe = (t) => t.slug || slugify(t.nome || "");

export function diaLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// pontos, depois saldo, depois gols marcados
const comparar = (a, b) => n(b.pontos) - n(a.pontos) || saldo(b) - saldo(a) || n(b.golsMarcados) - n(a.golsMarcados);
export const ordenarTabela = (times) => [...times].sort(comparar);

export function zona(pos, total) {
  if (pos === 1) return "lider";
  if (pos <= 6) return "g6";
  if (total > 12 && pos > total - 6) return "z6";
  return "";
}

const DESTAQUES = [
  { id: "v_max", rotulo: "Mais vitórias", valor: (t) => n(t.vitorias), maior: true },
  { id: "gm_max", rotulo: "Melhor ataque", valor: (t) => n(t.golsMarcados), maior: true },
  { id: "gs_min", rotulo: "Melhor defesa", valor: (t) => n(t.golsSofridos), maior: false },
  { id: "sg_max", rotulo: "Maior saldo", valor: saldo, maior: true },
  { id: "ap_max", rotulo: "Melhor aproveitamento", valor: (t) => n(t.aproveitamento), maior: true, pct: true },
  { id: "gs_max", rotulo: "Pior defesa", valor: (t) => n(t.golsSofridos), maior: true },
];

export function destaques(times) {
  const jogaram = ordenarTabela(times.filter((t) => n(t.jogos) > 0));
  if (!jogaram.length) return [];
  return DESTAQUES.map(({ id, rotulo, valor, maior, pct }) => {
    const time = jogaram.reduce((m, t) => ((maior ? valor(t) > valor(m) : valor(t) < valor(m)) ? t : m));
    return { id, rotulo, time, valor: valor(time), pct: !!pct };
  });
}

// ── Histórico ──
const CAMPOS = ["pais", "divisao", "pontos", "jogos", "vitorias", "empates", "derrotas", "golsMarcados", "golsSofridos"];

export function fotoDoDia(times) {
  const foto = {};
  times.forEach((t) => { foto[slugDe(t)] = CAMPOS.map((c, i) => (i < 2 ? t[c] || "" : n(t[c]))); });
  return foto;
}

const daFoto = (foto, pais, divisao) => Object.entries(foto)
  .filter(([, v]) => v[0] === pais && v[1] === divisao)
  .map(([slug, v]) => ({ slug, pontos: v[2], jogos: v[3], golsMarcados: v[7], golsSofridos: v[8] }));

export function posicoesNaFoto(foto, pais, divisao) {
  const pos = {};
  ordenarTabela(daFoto(foto, pais, divisao)).forEach((t, i) => { pos[t.slug] = i + 1; });
  return pos;
}

// Fotos em ordem crescente de dia. Começa depois da última virada de
// temporada (dia em que a soma de jogos da divisão caiu).
export function evolucao(fotos, pais, divisao) {
  const somas = fotos.map((f) => daFoto(f.times, pais, divisao).reduce((s, t) => s + t.jogos, 0));
  let inicio = 0;
  somas.forEach((s, i) => { if (i > 0 && s < somas[i - 1]) inicio = i; });
  const trecho = fotos.slice(inicio);
  const posicoes = trecho.map((f) => posicoesNaFoto(f.times, pais, divisao));
  const slugs = [...new Set(posicoes.flatMap((p) => Object.keys(p)))];
  const series = {};
  slugs.forEach((s) => { series[s] = posicoes.map((p) => p[s] ?? null); });
  return { dias: trecho.map((f) => f.dia), series };
}

// ── Mata-mata ──
function tamanhoDaFase(fase) {
  if (fase === "Final") return 2;
  if (fase === "Semifinal") return 4;
  if (fase === "Quartas") return 8;
  if (fase === "Oitavas") return 16;
  return Number((String(fase).match(/\d+/) || [0])[0]);
}

export function chave(confrontos, torneio) {
  const doTorneio = confrontos.filter((c) => (c.torneio || "brasil") === torneio);
  const fases = [...new Set(doTorneio.map((c) => c.fase))].sort((a, b) => tamanhoDaFase(b) - tamanhoDaFase(a));
  return fases.map((fase) => ({
    fase,
    confrontos: doTorneio.filter((c) => c.fase === fase).sort((a, b) => n(a.slot) - n(b.slot)).map((c) => {
      const agregado1 = n(c.ida1) + n(c.volta1);
      const agregado2 = n(c.ida2) + n(c.volta2);
      const completo = !c.bye && n(c.pernas1) === 2 && n(c.pernas2) === 2;
      return { ...c, agregado1, agregado2, completo, empateAgregado: completo && agregado1 === agregado2 };
    }),
  }));
}

// Campeão de cada torneio cuja Final já tem vencedor. A "chave" identifica o
// título: torneio, final e um resumo dos jogos da 1ª fase (cada chaveamento
// novo é sorteado, então a mesma final em outro ano vira outro título).
export function campeoesDaChave(confrontos) {
  const torneios = [...new Set(confrontos.map((c) => c.torneio || "brasil"))];
  return torneios.flatMap((torneio) => {
    const fases = chave(confrontos, torneio);
    const final = fases.find((f) => f.fase === "Final")?.confrontos[0];
    if (!final?.vencedor) return [];
    const vice = final.vencedor === final.time1 ? final.time2 : final.time1;
    const primeira = fases[0].confrontos.map((c) => `${c.time1}-${c.time2}`).join(",");
    let h = 5381;
    for (const ch of primeira) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
    return [{ torneio, campeao: final.vencedor, vice: vice || "", chave: `${torneio}|${final.vencedor}|${vice || ""}|${h.toString(36)}` }];
  });
}

// Junta os títulos salvos com os da chave atual: { lista (novos primeiro), novos }.
export function juntarCampeoes(salvos, atuais, hoje) {
  const conhecidas = new Set(salvos.map((c) => c.chave));
  const novos = atuais.filter((c) => !conhecidas.has(c.chave)).map((c) => ({ ...c, em: hoje }));
  return { lista: [...novos, ...salvos], novos };
}
