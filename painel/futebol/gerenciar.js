// "Gerenciar": adicionar/editar time, importar totais, gerar chaveamento e
// encerrar temporada — tudo em folhas do painel (sem avisos do navegador).
// Mesmas regras do módulo antigo: o nome é a chave do time (não muda), divisão
// cheia manda o time pra próxima, mudar de divisão zera as setinhas.
import { ganchos } from "./tela.js";
import { estado } from "./estado.js";
import { torneioAtual, TORNEIOS } from "./matamata.js";
import { criarTime, atualizarTime, URL_APPS_SCRIPT } from "./dados.js";
import { PAISES, slugify, resolvePais, codigoParaEmoji, nomeDoPais } from "./paises.js";
import { LIMITE_DIVISAO, divisoesDe, contagem, proximaLetra, alocarDivisao } from "./divisoes.js";
import { esc } from "../util.js";
import { abrirFolha, fecharFolha, confirmar, avisar, pedirTexto } from "../folha.js";

const $f = (sel) => document.querySelector(`#folha ${sel}`);
const times = () => estado.times || [];
const abaAtiva = () => document.getElementById("vista-futebol")?.classList.contains("ativa");
const datalistPaises = () => `<datalist id="fb-paises">${Object.keys(PAISES).map((p) => `<option value="${esc(p)}">`).join("")}</datalist>`;

function opcoesDivisao(grupo, atual) {
  const letras = divisoesDe(times(), grupo);
  const nova = proximaLetra(letras[letras.length - 1]);
  const todas = letras.includes(nova) ? letras : [...letras, nova];
  return todas.map((l) => `<option value="${l}" ${l === atual ? "selected" : ""}>${letras.includes(l)
    ? `Divisão ${l} (${contagem(times(), grupo, l)}/${LIMITE_DIVISAO})` : `+ Nova divisão ${l}`}</option>`).join("");
}

const erro = (msg) => { const el = $f(".fb-erro"); if (el) el.textContent = msg; };

// ── Menu ──
export function abrirGerenciar() {
  const nome = TORNEIOS[torneioAtual()];
  abrirFolha(`<h3>Gerenciar</h3>
    <div class="fb-menu">
      <button class="fb-menu-item" onclick="futebol.g.novo()"><b>Adicionar time</b><span>Nome, escudo, país e divisão</span></button>
      <button class="fb-menu-item" onclick="futebol.g.importar()"><b>Importar totais</b><span>Colar linhas de uma planilha</span></button>
      <button class="fb-menu-item" onclick="futebol.g.gerar()"><b>Gerar chaveamento — ${esc(nome)}</b><span>Apaga a chave atual desse torneio</span></button>
      <button class="fb-menu-item perigo" onclick="futebol.g.encerrar()"><b>Encerrar temporada</b><span>Arquiva campeões, zera números, sobe e desce times</span></button>
    </div>`);
}

// ── Adicionar ──
function folhaNovo(r = { nome: "", logo: "", paisNome: "", grupo: "Brasil", divisao: "A" }) {
  abrirFolha(`<h3>Adicionar time</h3>${datalistPaises()}
    <form class="lg-form" onsubmit="event.preventDefault(); futebol.g.salvarNovo(this)">
      <label class="casa-campo lg-largo"><span>Nome</span><input name="nome" type="text" value="${esc(r.nome)}" required></label>
      <label class="casa-campo lg-largo"><span>Escudo (URL da imagem)</span><input name="logo" type="url" value="${esc(r.logo)}" placeholder="https://…"></label>
      <label class="casa-campo"><span>País do time</span><input name="paisNome" type="text" list="fb-paises" value="${esc(r.paisNome)}" placeholder="ex.: Espanha"></label>
      <label class="casa-campo"><span>Grupo</span><select name="grupo" onchange="futebol.g.trocarGrupo(this.form)">
        ${["Brasil", "Mundo"].map((g) => `<option ${g === r.grupo ? "selected" : ""}>${g}</option>`).join("")}</select></label>
      <label class="casa-campo lg-largo"><span>Divisão</span><select name="divisao" onchange="futebol.g.notaDivisao(this.form)">${opcoesDivisao(r.grupo, r.divisao)}</select></label>
      <p class="fb-nota lg-largo"></p><p class="fb-erro lg-erro lg-largo"></p>
      <div class="lg-acoes lg-largo"><button type="button" class="lg-secundario" onclick="folha.fechar()">Cancelar</button>
        <button type="submit" class="lg-principal">Adicionar</button></div>
    </form>`);
  notaDivisaoNovo($f("form"));
}

function notaDivisaoNovo(form) {
  const escolhida = form.divisao.value;
  const destino = alocarDivisao(times(), form.grupo.value, escolhida);
  $f(".fb-nota").textContent = destino === escolhida ? "" : `A Divisão ${escolhida} está cheia — o time vai entrar na Divisão ${destino}.`;
}

async function salvarNovo(form) {
  const nome = form.nome.value.trim();
  const logo = form.logo.value.trim();
  const paisNome = form.paisNome.value.trim();
  const grupo = form.grupo.value;
  const escolhida = form.divisao.value;
  if (!nome) { erro("Digite o nome do time."); return; }
  if (times().some((t) => slugify(t.nome) === slugify(nome))) { erro("Já existe um time com esse nome."); return; }
  let paisCodigo = grupo === "Brasil" ? "br" : "";
  if (paisNome) {
    paisCodigo = resolvePais(paisNome);
    if (!paisCodigo) { erro("Não reconheci esse país. Use um da lista ou o código de 2 letras (ex.: es, ar, pt)."); return; }
  }
  const divisao = alocarDivisao(times(), grupo, escolhida);
  try {
    await criarTime(slugify(nome), {
      nome, logo, pais: grupo, divisao, paisCodigo, bandeira: paisCodigo ? codigoParaEmoji(paisCodigo) : "",
      pontos: 0, jogos: 0, vitorias: 0, empates: 0, derrotas: 0,
      golsMarcados: 0, golsSofridos: 0, saldoGols: 0, aproveitamento: 0,
      ultimoPlacar: "", posicaoAtual: 0, posicaoAnterior: 0, tendencia: "igual",
    });
    fecharFolha();
    if (divisao !== escolhida) avisar({ titulo: "Time adicionado", texto: `A Divisão ${escolhida} estava cheia: "${nome}" entrou na Divisão ${divisao}.` });
  } catch (e) {
    console.error("Adicionar time:", e);
    erro("Não consegui adicionar. Confira a conexão e as regras do Firestore.");
  }
}

// ── Editar ──
export function editarTime(slug, r = null) {
  const t = times().find((x) => x.slug === slug);
  if (!t) return;
  const v = r || { logo: t.logo || "", paisNome: nomeDoPais(t.paisCodigo || ""), grupo: t.pais, divisao: t.divisao };
  abrirFolha(`<h3>Editar: ${esc(t.nome)}</h3>${datalistPaises()}
    <p class="lg-sub">O nome não muda: é por ele que a planilha acha o time.</p>
    <form class="lg-form" onsubmit="event.preventDefault(); futebol.g.salvarEdicao('${esc(slug)}', this)">
      <label class="casa-campo lg-largo"><span>Escudo (URL da imagem)</span><input name="logo" type="url" value="${esc(v.logo)}"></label>
      <label class="casa-campo"><span>País do time</span><input name="paisNome" type="text" list="fb-paises" value="${esc(v.paisNome)}"></label>
      <label class="casa-campo"><span>Grupo</span><select name="grupo" onchange="futebol.g.trocarGrupoEdicao(this.form)">
        ${["Brasil", "Mundo"].map((g) => `<option ${g === v.grupo ? "selected" : ""}>${g}</option>`).join("")}</select></label>
      <label class="casa-campo lg-largo"><span>Divisão</span><select name="divisao">${opcoesDivisao(v.grupo, v.divisao)}</select></label>
      <p class="fb-erro lg-erro lg-largo"></p>
      <div class="lg-acoes lg-largo"><button type="button" class="lg-secundario" onclick="folha.fechar()">Cancelar</button>
        <button type="submit" class="lg-principal">Salvar</button></div>
    </form>`);
}

async function salvarEdicao(slug, form) {
  const t = times().find((x) => x.slug === slug);
  if (!t) { fecharFolha(); return; }
  const v = { logo: form.logo.value.trim(), paisNome: form.paisNome.value.trim(), grupo: form.grupo.value, divisao: form.divisao.value };
  let codigo = t.paisCodigo || "";
  if (v.paisNome) {
    codigo = resolvePais(v.paisNome);
    if (!codigo) { erro("Não reconheci esse país. Use um da lista ou o código de 2 letras (ex.: es, ar, pt)."); return; }
  } else if (v.grupo === "Brasil" && !codigo) codigo = "br";
  const mudouLugar = t.pais !== v.grupo || t.divisao !== v.divisao;
  const n = contagem(times(), v.grupo, v.divisao);
  if (mudouLugar && n >= LIMITE_DIVISAO) {
    const ok = await confirmar({ titulo: "Divisão cheia", texto: `A Divisão ${v.divisao} do ${v.grupo} já tem ${n}/${LIMITE_DIVISAO}. Mover mesmo assim?`, botao: "Mover" });
    if (!ok) { if (ok === false && abaAtiva()) editarTime(slug, v); return; }
  }
  const dados = { logo: v.logo, pais: v.grupo, divisao: v.divisao, paisCodigo: codigo, bandeira: codigo ? codigoParaEmoji(codigo) : "" };
  if (mudouLugar) Object.assign(dados, { posicaoAtual: 0, posicaoAnterior: 0, tendencia: "igual" });
  try {
    await atualizarTime(slug, dados);
    fecharFolha();
    if (mudouLugar) window.futebol.divisao(v.grupo, v.divisao);
  } catch (e) {
    console.error("Editar time:", e);
    if (document.querySelector("#folha form")) erro("Não consegui salvar. Confira a conexão.");
    else avisar({ titulo: "Não consegui salvar", texto: "Confira a conexão e tente de novo." });
  }
}

// ── Importar totais ──
function folhaImportar() {
  abrirFolha(`<h3>Importar totais</h3>
    <p class="lg-sub">Uma linha por time: <code>Nome;J;V;E;D;GM;GS</code> (aceita ; , ou tab).</p>
    <label class="casa-campo"><span>Linhas</span><textarea class="fb-import" rows="6" placeholder="Real Madrid;38;27;6;5;81;32"></textarea></label>
    <label class="casa-campo"><span>Modo</span><select class="fb-import-modo">
      <option value="substituir">Substituir os números atuais</option><option value="somar">Somar aos números atuais</option></select></label>
    <pre class="fb-import-res"></pre>
    <div class="lg-acoes"><button class="lg-secundario" onclick="folha.fechar()">Fechar</button>
      <button class="lg-principal" onclick="futebol.g.rodarImport()">Importar</button></div>`);
}

const parseLinhas = (texto) => texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
  const sep = l.includes("\t") ? "\t" : l.includes(";") ? ";" : ",";
  return l.split(sep).map((c) => c.trim());
});

async function rodarImport() {
  const linhas = parseLinhas($f(".fb-import").value);
  const modo = $f(".fb-import-modo").value;
  const saida = $f(".fb-import-res");
  if (!linhas.length) { saida.textContent = "Cole pelo menos uma linha."; return; }
  const porSlug = {};
  times().forEach((t) => { porSlug[slugify(t.nome)] = t; });
  const atualizados = [], naoAchou = [], invalidas = [], inconsistentes = [];
  for (const cols of linhas) {
    const [nome, ...resto] = cols;
    const nums = resto.slice(0, 6).map((x) => parseInt(String(x).replace(/\./g, ""), 10));
    if (nums.length < 6 || nums.some(Number.isNaN)) {
      if (resto.length && !/jogos|^j$/i.test(resto[0])) invalidas.push(nome || cols.join(" "));
      continue;
    }
    const t = porSlug[slugify(nome)];
    if (!t) { naoAchou.push(nome); continue; }
    const [j, v, e, d, gm, gs] = nums;
    if (j !== v + e + d) inconsistentes.push(`${nome} (J=${j}, V+E+D=${v + e + d})`);
    const base = modo === "somar"
      ? { jogos: (t.jogos || 0) + j, vitorias: (t.vitorias || 0) + v, empates: (t.empates || 0) + e, derrotas: (t.derrotas || 0) + d,
          golsMarcados: (t.golsMarcados || 0) + gm, golsSofridos: (t.golsSofridos || 0) + gs }
      : { jogos: j, vitorias: v, empates: e, derrotas: d, golsMarcados: gm, golsSofridos: gs };
    const pontos = base.vitorias * 3 + base.empates;
    try {
      await atualizarTime(t.slug, { ...base, pontos, saldoGols: base.golsMarcados - base.golsSofridos,
        aproveitamento: base.jogos > 0 ? Math.round((pontos / (base.jogos * 3)) * 1000) / 10 : 0 });
      atualizados.push(t.nome);
    } catch (err) { invalidas.push(`${nome} (erro: ${err.message})`); }
  }
  const el = $f(".fb-import-res");
  if (!el) return;
  el.textContent = `✅ ${atualizados.length} time(s) atualizado(s)`
    + (naoAchou.length ? `\n⚠️ Não encontrei no banco (confira o nome): ${naoAchou.join(", ")}` : "")
    + (inconsistentes.length ? `\n⚠️ Jogos diferente de V+E+D (importei mesmo assim): ${inconsistentes.join("; ")}` : "")
    + (invalidas.length ? `\n⚠️ Linhas ignoradas: ${invalidas.join("; ")}` : "")
    + (atualizados.length ? "\nA setinha de subiu/desceu só se atualiza no próximo jogo de cada time." : "");
}

// ── Apps Script ──
// O endereço do Apps Script está no repositório público, então ele só aceita
// pedidos com a chave (Propriedades do Script → CHAVE_PAINEL). O painel pede a
// chave uma vez e guarda só neste aparelho; ela nunca vai pro código.
const CHAVE_LOCAL = "chaveAppsScript";

async function chaveDoAparelho() {
  const salva = localStorage.getItem(CHAVE_LOCAL);
  if (salva) return salva;
  const nova = await pedirTexto({
    titulo: "Chave do Apps Script",
    texto: "É a mesma chave guardada no Apps Script (CHAVE_PAINEL). Fica salva só neste aparelho.",
    rotulo: "Chave",
    botao: "Usar",
    tipo: "password",
  });
  if (nova) localStorage.setItem(CHAVE_LOCAL, nova);
  return nova;
}

async function chamarAppsScript(acao, titulo) {
  const chave = await chaveDoAparelho();
  if (!chave) return;
  try {
    const resp = await fetch(`${URL_APPS_SCRIPT}?${acao}&chave=${encodeURIComponent(chave)}`);
    let texto = "Pedido enviado. Pode levar alguns segundos pra aparecer.";
    try { texto = (await resp.text()) || texto; } catch { /* mantém o texto padrão */ }
    if (texto.trim() === "Chave inválida") {
      localStorage.removeItem(CHAVE_LOCAL);
      texto = "O Apps Script recusou a chave deste aparelho. Na próxima vez o painel pede de novo.";
    }
    avisar({ titulo, texto });
  } catch (e) {
    console.error(titulo, e);
    avisar({ titulo: "Não deu certo", texto: `Erro ao falar com a planilha: ${e.message}` });
  }
}

async function gerar() {
  const t = torneioAtual();
  const ok = await confirmar({ titulo: "Gerar novo chaveamento?", texto: `"${TORNEIOS[t]}": o chaveamento atual desse torneio será apagado (os outros ficam como estão).`, botao: "Gerar" });
  if (!ok) { if (ok === false && abaAtiva()) abrirGerenciar(); return; }
  chamarAppsScript(`action=gerar&torneio=${encodeURIComponent(t)}`, "Chaveamento");
}

async function encerrar() {
  const ok = await confirmar({ titulo: "Encerrar temporada?", texto: "Arquiva os campeões/recordes do ano, zera as estatísticas de todos os times e aplica promoção/rebaixamento (6 sobem / 6 descem entre divisões). Não dá pra desfazer.", botao: "Encerrar" });
  if (!ok) { if (ok === false && abaAtiva()) abrirGerenciar(); return; }
  chamarAppsScript("action=encerrar", "Temporada");
}

ganchos.gerenciar = abrirGerenciar;
ganchos.editarTime = (slug) => editarTime(slug);

window.futebol = window.futebol || {};
window.futebol.g = {
  novo: () => folhaNovo(),
  trocarGrupo(form) {
    form.divisao.innerHTML = opcoesDivisao(form.grupo.value, divisoesDe(times(), form.grupo.value)[0]);
    notaDivisaoNovo(form);
  },
  trocarGrupoEdicao(form) { form.divisao.innerHTML = opcoesDivisao(form.grupo.value, divisoesDe(times(), form.grupo.value)[0]); },
  notaDivisao: notaDivisaoNovo,
  salvarNovo,
  salvarEdicao,
  importar: folhaImportar,
  rodarImport,
  gerar,
  encerrar,
};
