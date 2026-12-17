// Valorant: funções puras (sem tela nem rede), testadas em tests/valorant-logica.test.mjs.

export const REGIOES = ["AMÉRICAS", "EMEA", "PACÍFICO", "CHINA"];
export const NOME_REGIAO = { "AMÉRICAS": "Américas", EMEA: "EMEA", "PACÍFICO": "Pacífico", CHINA: "China" };

const num = (v) => { const n = Number(String(v ?? "").replace("+", "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const txt = (v) => String(v ?? "").trim();

// Resposta do gviz do Google ("/*O_o*/ google.visualization.Query.setResponse({...});")
// → linhas como listas de valores (texto formatado quando o número vem como %).
export function linhasDaGviz(texto) {
  const ini = texto.indexOf("{"), fim = texto.lastIndexOf("}");
  if (ini < 0 || fim < 0) throw new Error("Resposta da planilha sem JSON");
  const json = JSON.parse(texto.slice(ini, fim + 1));
  if (json.status === "error") throw new Error("Planilha: " + (json.errors?.[0]?.detailed_message || "erro"));
  // Datas vêm como "Date(2026,0,16)": aí vale o texto formatado ("16/01/2026").
  const valor = (c) => (c == null ? "" : typeof c.v === "string" && c.v.startsWith("Date(") ? c.f ?? c.v : c.v ?? c.f ?? "");
  return (json.table?.rows || []).map((r) => (r.c || []).map(valor));
}

export function normalizarRegiao(v) {
  const r = txt(v).toUpperCase();
  if (r === "EME") return "EMEA";
  if (r === "AMERICAS") return "AMÉRICAS";
  if (r === "PACIFICO") return "PACÍFICO";
  return r;
}

const urlSegura = (u) => (/^https:\/\//i.test(txt(u)) ? txt(u) : "");

// Aba Classificacao: logo, time, P, V, D, J, MG, MP, SM, TM, %, último jogo, região, logo da região, sigla.
export function timesDaClassificacao(linhas) {
  return linhas.filter((l) => txt(l[1]) && txt(l[1]).toLowerCase() !== "time").map((l) => {
    const v = num(l[3]), d = num(l[4]), j = num(l[5]) || v + d, mg = num(l[6]), mp = num(l[7]);
    return {
      logo: urlSegura(l[0]), nome: txt(l[1]), pontos: num(l[2]), vitorias: v, derrotas: d, jogos: j,
      mapasGanhos: mg, mapasPerdidos: mp, saldo: mg - mp,
      aproveitamento: j ? Math.round((v / j) * 100) : 0,
      ultimo: txt(l[11]), regiao: normalizarRegiao(l[12]), logoRegiao: urlSegura(l[13]), sigla: txt(l[14]),
    };
  });
}

export function ordenarValorant(times) {
  return [...times].sort((a, b) => b.pontos - a.pontos || b.saldo - a.saldo || b.mapasGanhos - a.mapasGanhos
    || b.vitorias - a.vitorias || a.nome.localeCompare(b.nome));
}

export const daRegiao = (times, regiao) => (regiao === "TODOS" ? times : times.filter((t) => t.regiao === regiao));

// Destaques da tabela: quem lidera, melhor % (mín. metade dos jogos do líder), melhor saldo e mais vitórias.
export function destaquesValorant(times) {
  const comJogos = times.filter((t) => t.jogos > 0);
  if (!comJogos.length) return [];
  const ordem = ordenarValorant(comJogos);
  const maxJ = Math.max(...comJogos.map((t) => t.jogos));
  const melhor = (lista, f) => [...lista].sort((a, b) => f(b) - f(a) || b.pontos - a.pontos)[0];
  const elegiveis = comJogos.filter((t) => t.jogos >= maxJ / 2);
  return [
    { rotulo: "Líder", time: ordem[0], valor: `${ordem[0].pontos} pts` },
    { rotulo: "Melhor %", time: melhor(elegiveis, (t) => t.aproveitamento), valor: `${melhor(elegiveis, (t) => t.aproveitamento).aproveitamento}%` },
    { rotulo: "Saldo de mapas", time: melhor(comJogos, (t) => t.saldo), valor: sinal(melhor(comJogos, (t) => t.saldo).saldo) },
    { rotulo: "Mais vitórias", time: melhor(comJogos, (t) => t.vitorias), valor: String(melhor(comJogos, (t) => t.vitorias).vitorias) },
  ];
}
export const sinal = (n) => (n > 0 ? `+${n}` : String(n));

// Data da aba ProximosJogos: "18/12/2026", "19/12" (sem ano: o mais próximo de hoje)
// ou data do próprio Sheets ("Date(2026,11,18)" no gviz).
export function lerData(v, hoje = new Date()) {
  const s = txt(v);
  let m = s.match(/^Date\((\d+),(\d+),(\d+)/);
  if (m) return new Date(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (!m) return null;
  const dia = +m[1], mes = +m[2] - 1;
  if (m[3]) return new Date(m[3].length === 2 ? 2000 + +m[3] : +m[3], mes, dia);
  const ano = hoje.getFullYear();
  const d = new Date(ano, mes, dia);
  // sem ano e mais de 2 meses atrás: é do ano que vem
  return d < new Date(ano, hoje.getMonth() - 2, hoje.getDate()) ? new Date(ano + 1, mes, dia) : d;
}

export function lerHora(v) {
  const s = txt(v);
  let m = s.match(/^Date\(\d+,\d+,\d+,(\d+),(\d+)/);
  if (m) return `${m[1].padStart(2, "0")}:${m[2].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2}):(\d{2})/);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
}

// Próximos jogos a partir de hoje, em ordem.
export function proximosJogos(linhas, hoje = new Date(), limite = 8) {
  const inicioHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return linhas.map((l) => ({ data: lerData(l[0], hoje), hora: lerHora(l[1]), a: txt(l[2]), b: txt(l[3]) }))
    .filter((j) => j.data && j.a && j.b && j.data >= inicioHoje)
    .sort((x, y) => x.data - y.data || x.hora.localeCompare(y.hora))
    .slice(0, limite);
}

const quebrar = (v) => txt(v).split("|").map((s) => s.trim()).filter(Boolean);

// Aba Temporada2026: time, região, jogos, V, D, %, MG, MP, saldo, eventos, títulos, eventos que ganhou, eventos em que foi vice.
export function anoPorTime(linhas) {
  return linhas.filter((l) => txt(l[0]) && txt(l[0]).toLowerCase() !== "time").map((l) => ({
    nome: txt(l[0]), regiao: normalizarRegiao(l[1]), jogos: num(l[2]), vitorias: num(l[3]), derrotas: num(l[4]),
    aproveitamento: num(l[5]), mapasGanhos: num(l[6]), mapasPerdidos: num(l[7]), saldo: num(l[8]),
    eventos: num(l[9]), titulos: num(l[10]), ganhou: quebrar(l[11]), vice: quebrar(l[12]),
  })).sort((a, b) => b.titulos - a.titulos || b.aproveitamento - a.aproveitamento || b.jogos - a.jogos);
}

// Aba Eventos2026: time, região, evento, tipo, primeiro jogo, último jogo, jogos, V, D, MG, MP, resultado.
export function campanhas(linhas) {
  return linhas.filter((l) => txt(l[0]) && txt(l[2]) && txt(l[0]).toLowerCase() !== "time").map((l) => ({
    time: txt(l[0]), regiao: normalizarRegiao(l[1]), evento: txt(l[2]), tipo: txt(l[3]),
    inicio: txt(l[4]), fim: txt(l[5]), jogos: num(l[6]), vitorias: num(l[7]), derrotas: num(l[8]),
    mapasGanhos: num(l[9]), mapasPerdidos: num(l[10]), resultado: txt(l[11]),
  }));
}

// Qualificatória não é título de verdade: some da lista de campeões do ano.
export const ehQualificatoria = (evento) => /qualifier|qualificat/i.test(evento);

// Campeões do ano no VCT (e fora, se pedir), um por evento, do mais recente pro mais antigo.
export function campeoesDoAno(lista, { soVct = true } = {}) {
  const porEvento = new Map();
  lista.forEach((c) => {
    if (!/^campe/i.test(c.resultado) || ehQualificatoria(c.evento)) return;
    if (soVct && c.tipo !== "VCT") return;
    if (!porEvento.has(c.evento)) porEvento.set(c.evento, { evento: c.evento, campeao: c.time, regiao: c.regiao, fim: c.fim, tipo: c.tipo, vice: "" });
  });
  lista.forEach((c) => { const e = porEvento.get(c.evento); if (e && /^vice/i.test(c.resultado)) e.vice = c.time; });
  const quando = (s) => { const d = lerData(String(s).split(" ")[0]); return d ? d.getTime() : 0; };
  return [...porEvento.values()].sort((a, b) => quando(b.fim) - quando(a.fim));
}

// Aba Campeoes (gravada pelo "Encerrar temporada"): temporada, encerrada em, liga
// (GERAL ou a região), campeão, pontos, vice. → temporadas, a mais nova primeiro,
// com o geral antes das regiões.
export function titulosDaLiga(linhas) {
  const ordemLiga = ["GERAL", ...REGIOES];
  const porTemporada = new Map();
  linhas.filter((l) => txt(l[0]) && txt(l[3]) && txt(l[0]).toLowerCase() !== "temporada").forEach((l) => {
    const t = txt(l[0]);
    if (!porTemporada.has(t)) porTemporada.set(t, { temporada: t, encerrada: txt(l[1]), campeoes: [] });
    porTemporada.get(t).campeoes.push({ liga: normalizarRegiao(l[2]), campeao: txt(l[3]), pontos: txt(l[4]), vice: txt(l[5]) });
  });
  const lista = [...porTemporada.values()];
  lista.forEach((s) => s.campeoes.sort((a, b) => ordemLiga.indexOf(a.liga) - ordemLiga.indexOf(b.liga)));
  return lista.sort((a, b) => b.temporada.localeCompare(a.temporada, "pt-BR", { numeric: true }));
}

// "hoje 19:00", "amanhã 05:00" ou "11/01 10:00", para o destaque do Início.
export function quandoJogo(jogo, hoje = new Date()) {
  const dia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const diff = Math.round((jogo.data - dia) / 86400000);
  const quando = diff === 0 ? "hoje" : diff === 1 ? "amanhã"
    : `${String(jogo.data.getDate()).padStart(2, "0")}/${String(jogo.data.getMonth() + 1).padStart(2, "0")}`;
  return jogo.hora ? `${quando} ${jogo.hora}` : quando;
}
