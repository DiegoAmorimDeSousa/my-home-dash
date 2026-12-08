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
  const doTorneio = confrontos.filter((c) => (c.torneio || "brasil") === torneio && c.fase !== "Grupos");
  const fases = [...new Set(doTorneio.map((c) => c.fase))].sort((a, b) => tamanhoDaFase(b) - tamanhoDaFase(a));
  return fases.map((fase) => ({
    fase,
    confrontos: doTorneio.filter((c) => c.fase === fase).sort((a, b) => n(a.slot) - n(b.slot)).map((c) => {
      const agregado1 = n(c.ida1) + n(c.volta1);
      const agregado2 = n(c.ida2) + n(c.volta2);
      const pernas = c.jogoUnico ? 1 : 2; // final das copas: jogo único
      const completo = !c.bye && n(c.pernas1) === pernas && n(c.pernas2) === pernas;
      return { ...c, agregado1, agregado2, completo, empateAgregado: completo && agregado1 === agregado2 };
    }),
  }));
}

// Fase de grupos das copas (mesma regra do Apps Script): tabela por grupo
// (pontos, saldo, gols, nome — só jogos em que os dois já jogaram) e os jogos
// por rodada. [{ grupo, tabela: [{nome, jogos, pontos, vitorias, empates, derrotas, golsMarcados, golsSofridos, saldo}], rodadas: [{rodada, jogos}] }]
export function gruposDaCopa(confrontos, copa) {
  const jogos = confrontos.filter((c) => c.torneio === copa && c.fase === "Grupos");
  const grupos = {};
  const linha = (g, nome) => ((grupos[g] ||= { tab: {}, jogos: [] }).tab[nome] ||= { nome, jogos: 0, pontos: 0, vitorias: 0, empates: 0, derrotas: 0, golsMarcados: 0, golsSofridos: 0, saldo: 0 });
  jogos.forEach((j) => {
    const a = linha(j.grupo, j.time1), b = linha(j.grupo, j.time2);
    grupos[j.grupo].jogos.push(j);
    if (!(j.jogou1 && j.jogou2)) return;
    [[a, n(j.gols1), n(j.gols2)], [b, n(j.gols2), n(j.gols1)]].forEach(([t, gf, gc]) => {
      t.jogos++; t.golsMarcados += gf; t.golsSofridos += gc; t.saldo = t.golsMarcados - t.golsSofridos;
      if (gf > gc) { t.vitorias++; t.pontos += 3; } else if (gf === gc) { t.empates++; t.pontos++; } else t.derrotas++;
    });
  });
  return Object.keys(grupos).sort().map((grupo) => {
    const { tab, jogos: js } = grupos[grupo];
    const tabela = Object.values(tab).sort((x, y) => y.pontos - x.pontos || y.saldo - x.saldo || y.golsMarcados - x.golsMarcados || x.nome.localeCompare(y.nome));
    const rodadas = [...new Set(js.map((j) => n(j.rodada)))].sort((x, y) => x - y)
      .map((rodada) => ({ rodada, jogos: js.filter((j) => n(j.rodada) === rodada).sort((x, y) => n(x.slot) - n(y.slot)) }));
    return { grupo, tabela, rodadas };
  });
}

// Campeão de cada torneio cuja Final já tem vencedor. A "chave" identifica o
// título só pela própria final (finalistas e placares): ao gerar outro
// chaveamento o Apps Script apaga os jogos um por um e a final é dos últimos a
// sair — se a chave dependesse das outras fases, cada exclusão viraria um
// "título novo".
export function campeoesDaChave(confrontos) {
  const torneios = [...new Set(confrontos.map((c) => c.torneio || "brasil"))];
  return torneios.flatMap((torneio) => {
    const fases = chave(confrontos, torneio);
    const final = fases.find((f) => f.fase === "Final")?.confrontos[0];
    if (!final?.vencedor) return [];
    const vice = final.vencedor === final.time1 ? final.time2 : final.time1;
    const placar = ["ida1", "volta1", "ida2", "volta2"].map((k) => final[k] ?? "").join("-");
    return [{ torneio, campeao: final.vencedor, vice: vice || "", chave: `${torneio}|${final.vencedor}|${vice || ""}|f:${placar}` }];
  });
}

// Junta os títulos salvos com os da chave atual: { lista (novos primeiro), novos }.
// Chaves antigas (antes de 08/12/2026) terminavam num resumo da 1ª fase: valem
// pelo torneio, campeão e vice.
const semPlacar = (k) => String(k || "").split("|").slice(0, 3).join("|");
export function juntarCampeoes(salvos, atuais, hoje) {
  const conhecidas = new Set(salvos.map((c) => c.chave));
  const antigas = new Set(salvos.filter((c) => !String(c.chave).includes("|f:")).map((c) => semPlacar(c.chave)));
  const novos = atuais.filter((c) => !conhecidas.has(c.chave) && !antigas.has(semPlacar(c.chave))).map((c) => ({ ...c, em: hoje }));
  return { lista: [...novos, ...salvos], novos };
}

// ── Quadro de honra (conta a partir de quando começou a ser salvo) ──
const somaJogos = (foto) => Object.values(foto || {}).reduce((s, v) => s + n(v[3]), 0);

// A temporada virou: a soma de jogos caiu pra menos da metade (tabela zerada).
export const virada = (antes, depois) => !!antes && somaJogos(antes) > 0 && somaJogos(depois) < somaJogos(antes) / 2;

const nomeDiv = (v) => `${v[0]} ${v[1]}`;

// Tabela final de cada divisão: { "Brasil A": [slug 1º, slug 2º, …] }.
function tabelasDaFoto(foto) {
  const tabela = {};
  [...new Set(Object.values(foto).map(nomeDiv))].forEach((d) => {
    const [pais, div] = [d.slice(0, d.lastIndexOf(" ")), d.slice(d.lastIndexOf(" ") + 1)];
    const pos = posicoesNaFoto(foto, pais, div);
    tabela[d] = Object.keys(pos).sort((a, b) => pos[a] - pos[b]);
  });
  return tabela;
}

// carreira = { divisoes: { slug: ["Brasil B", "Brasil A"] }, temporadas: [{ fim, tabela }] }.
// Devolve a carreira atualizada, ou null se nada mudou.
export function registrarNaCarreira(carreira, fotoAnterior, fotoNova, diaAnterior) {
  const c = { divisoes: { ...(carreira?.divisoes || {}) }, temporadas: [...(carreira?.temporadas || [])] };
  let mudou = !carreira;
  const virou = virada(fotoAnterior, fotoNova);
  if (virou) {
    c.temporadas.push({ fim: diaAnterior, tabela: tabelasDaFoto(fotoAnterior) });
    mudou = true;
  }
  // Na virada, a foto anterior também conta (a divisão em que o time terminou).
  [...(virou ? Object.entries(fotoAnterior) : []), ...Object.entries(fotoNova)].forEach(([slug, v]) => {
    const vistas = c.divisoes[slug] || [];
    if (!vistas.includes(nomeDiv(v))) { c.divisoes[slug] = [...vistas, nomeDiv(v)]; mudou = true; }
  });
  return mudou ? c : null;
}

// Rankings: títulos e vices (ligas + mata-mata), subidas, quedas, nunca caiu, nunca jogou a A.
// oficiais: docs de "temporadas" gravados pelo "Encerrar temporada" (Apps Script):
// { ano, campeaoGeral, campeoesPorDivisao: { "Brasil-A": nome } }. As antigas
// (antes do painel, { antiga: true, mataMata: { brasil: nome } }) só têm campeões. São a fonte
// dos títulos de liga; a tabela salva na carreira só dá os vices (quando o 1º
// dela bate com o campeão oficial) e as subidas/quedas.
export function quadroDeHonra(carreira, campeoesMM, timesAtuais, oficiais = []) {
  const porSlug = Object.fromEntries(timesAtuais.map((t) => [t.slug, t]));
  const porNome = Object.fromEntries(timesAtuais.map((t) => [t.nome, t]));
  const nomeDe = (slug) => porSlug[slug]?.nome || slug;
  const conta = () => { const m = {}; return { m, add: (nome, onde) => { (m[nome] ||= { nome, time: porNome[nome], total: 0, onde: [] }); m[nome].total++; m[nome].onde.push(onde); } }; };
  const tit = conta(), vic = conta();
  const temporadas = carreira?.temporadas || [];
  const ROT = { brasil: "Mata-mata Brasil", mundo: "Mata-mata Mundo", geral: "Mata-mata Geral", libertadores: "Libertadores", sulamericana: "Sul-Americana" };
  const campeoesOficiais = {};
  oficiais.forEach((o) => {
    Object.entries(o.mataMata || {}).forEach(([torneio, nome]) => { if (nome) tit.add(nome, ROT[torneio] || torneio); });
    Object.entries(o.campeoesPorDivisao || {}).forEach(([k, nome]) => {
      if (!nome) return;
      const div = k.replace("-", " ");
      tit.add(nome, div);
      (campeoesOficiais[div] ||= new Set()).add(nome);
    });
    if (o.campeaoGeral) tit.add(o.campeaoGeral, "Campeão geral");
  });
  temporadas.forEach(({ tabela }) => Object.entries(tabela).forEach(([div, ordem]) => {
    if (!oficiais.length) {
      if (ordem[0]) tit.add(nomeDe(ordem[0]), div);
      if (ordem[1]) vic.add(nomeDe(ordem[1]), div);
    } else if (ordem[1] && campeoesOficiais[div]?.has(nomeDe(ordem[0]))) vic.add(nomeDe(ordem[1]), div);
  }));
  (campeoesMM || []).forEach((c) => {
    tit.add(c.campeao, ROT[c.torneio] || c.torneio);
    if (c.vice) vic.add(c.vice, ROT[c.torneio] || c.torneio);
  });
  const ranking = (m) => Object.values(m).map((x) => ({ ...x, onde: [...x.onde].sort() }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));

  // Divisão de cada time em cada temporada salva + a atual; compara vizinhas.
  const sobe = {}, cai = {};
  const letra = (d) => d.slice(d.lastIndexOf(" ") + 1), pais = (d) => d.slice(0, d.lastIndexOf(" "));
  timesAtuais.forEach((t) => {
    const seq = temporadas.map(({ tabela }) => Object.keys(tabela).find((d) => tabela[d].includes(t.slug))).concat(`${t.pais} ${t.divisao}`);
    for (let i = 1; i < seq.length; i++) {
      const [a, b] = [seq[i - 1], seq[i]];
      if (!a || !b || pais(a) !== pais(b) || a === b) continue;
      if (letra(b) < letra(a)) sobe[t.slug] = (sobe[t.slug] || 0) + 1; else cai[t.slug] = (cai[t.slug] || 0) + 1;
    }
  });
  const lista = (m) => Object.entries(m).map(([slug, total]) => ({ nome: nomeDe(slug), time: porSlug[slug], total }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
  const jogouA = (t) => [...(carreira?.divisoes?.[t.slug] || []), `${t.pais} ${t.divisao}`].some((d) => letra(d) === "A");
  const pelo = (t) => ({ nome: t.nome, time: t });
  return {
    temporadas: Math.max(temporadas.length, oficiais.length),
    // encerrada no Apps Script, mas o painel ainda não registrou a virada (sobe/desce)
    pendente: oficiais.filter((o) => !o.antiga).length > temporadas.length,
    titulos: ranking(tit.m), vices: ranking(vic.m), subidas: lista(sobe), quedas: lista(cai),
    nuncaCaiu: timesAtuais.filter((t) => jogouA(t) && !cai[t.slug]).map(pelo),
    nuncaA: timesAtuais.filter((t) => !jogouA(t)).map(pelo),
  };
}
