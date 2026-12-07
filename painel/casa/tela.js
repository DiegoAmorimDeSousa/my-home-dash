// Aba Casa: chips de lista, itens agrupados por cômodo, subitens, folha de
// edição e (Task 4) folha "Isso teve gasto?".
import { agruparPorComodo, somaGastos, chaveComodo } from "./logica.js";
import { PLANTA, estadoDosComodos, svgMaquete } from "./maquete.js";
import {
  ouvirCasa, ouvirValoresGastos, criarLista, renomearLista, apagarLista,
  criarItem, atualizarItem, apagarItem, marcarFeito, desligarGasto,
} from "./dados.js";
import { esc, brl, CHECK } from "../util.js";
import { danoCasa } from "../tarefas/logica.js";
import { applyDamageToBoss, healBoss } from "../tarefas/store.js";
import { abrirFolha, fecharFolha, quandoFecharFolha, sempreQueFechar, pedirTexto, confirmar, avisar } from "../folha.js";

const COMODOS_SUGERIDOS = ["Sala", "Cozinha", "Quarto", "Banheiro", "Garagem", "Área de serviço", "Varanda", "Escritório"];
const URGENCIAS = [["urgente", "Urgente"], ["logo", "Logo"], ["quando_der", "Quando der"], [null, "Nenhuma"]];
const CHAVE_LISTA = "casa_lista";

const $ = (id) => document.getElementById(id);
const dataCurta = (ts) => (ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : null)?.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) || "";

export const estado = { listas: [], itens: [], valores: new Map(), gastos: new Map(), carregado: false };
let listaAtual = localStorage.getItem(CHAVE_LISTA);
let itemAberto = null; // id do item com a folha de edição aberta
let comodoAberto = null; // id do cômodo da maquete com a folha aberta
let pararValores = null;
sempreQueFechar(() => { itemAberto = null; if (comodoAberto) { comodoAberto = null; renderAba(); } });

const subitensDe = (id) => estado.itens.filter((i) => i.paiId === id)
  .sort((a, b) => (a.criadoEm?.toMillis?.() || 0) - (b.criadoEm?.toMillis?.() || 0));
const gastoDoItem = (item) => somaGastos(item.gastos, estado.valores)
  + subitensDe(item.id).reduce((s, sub) => s + somaGastos(sub.gastos, estado.valores), 0);

// Folhas e diálogos vêm de ../folha.js; reexportados pra ligar-gastos.js.
export { esc, brl, abrirFolha, fecharFolha, quandoFecharFolha, pedirTexto, confirmar };

// Substituído na Task 4: chamado só ao MARCAR um item/subitem.
export let aoMarcarFeito = () => {};
export function definirAoMarcarFeito(fn) { aoMarcarFeito = fn; }

// ── RENDER DA ABA ──
function chipsHtml() {
  return `<div class="casa-chips">
    ${estado.listas.map((l) => `<button class="casa-chip ${l.id === listaAtual ? "ativo" : ""}" onclick="casa.escolher('${l.id}')">${esc(l.nome)}</button>`).join("")}
    <button class="casa-chip novo" onclick="casa.novaLista()">+ Nova lista</button>
  </div>`;
}

function urgenciaHtml(u) {
  const rotulo = URGENCIAS.find(([k]) => k === u)?.[1];
  return u ? `<span class="casa-selo ${u}">${rotulo}</span>` : "";
}

function subitemHtml(sub) {
  const gasto = somaGastos(sub.gastos, estado.valores);
  return `<div class="casa-sub ${sub.feito ? "feito" : ""}">
    <button class="caixa pequena" onclick="casa.alternar('${sub.id}')" aria-pressed="${!!sub.feito}" aria-label="Marcar ${esc(sub.titulo)}">${CHECK}</button>
    <button class="casa-sub-texto" onclick="casa.editar('${sub.paiId}')">${esc(sub.titulo)}</button>
    ${gasto ? `<span class="casa-valor">${brl(gasto)}</span>` : ""}
  </div>`;
}

function itemHtml(item) {
  const subs = subitensDe(item.id);
  const feitos = subs.filter((s) => s.feito).length;
  const gasto = gastoDoItem(item);
  return `<div class="casa-item ${item.feito ? "feito" : ""}">
    <div class="casa-item-linha">
      <button class="caixa" onclick="casa.alternar('${item.id}')" aria-pressed="${!!item.feito}" aria-label="Marcar ${esc(item.titulo)}">${CHECK}</button>
      <button class="casa-item-texto" onclick="casa.editar('${item.id}')">
        <span class="casa-item-titulo">${esc(item.titulo)}</span>
        ${item.descricao ? `<span class="casa-item-desc">${esc(item.descricao)}</span>` : ""}
      </button>
      ${urgenciaHtml(item.feito ? null : item.urgencia)}
      ${subs.length ? `<span class="casa-progresso">${feitos}/${subs.length}</span>` : ""}
      ${gasto ? `<span class="casa-valor">${brl(gasto)}</span>`
        : !item.feito && Number(item.valorEstimado) > 0 ? `<span class="casa-estimado">~${brl(Number(item.valorEstimado))}</span>` : ""}
      ${item.feito && item.feitoEm ? `<span class="casa-data">${dataCurta(item.feitoEm)}</span>` : ""}
    </div>
    ${!item.feito && subs.length ? `<div class="casa-subs">${subs.map(subitemHtml).join("")}</div>` : ""}
  </div>`;
}

function listaHtml(lista) {
  const daLista = estado.itens.filter((i) => i.listaId === lista.id);
  const { abertos, feitos } = agruparPorComodo(daLista);
  const nAbertos = abertos.reduce((s, g) => s + g.itens.length, 0);
  const total = daLista.reduce((s, i) => s + somaGastos(i.gastos, estado.valores), 0);
  const umGrupoSemNome = abertos.length === 1 && abertos[0].comodo === null;
  return `<div class="bloco casa-lista">
    <div class="casa-lista-topo">
      <div>
        <h2>${esc(lista.nome)}</h2>
        <p>${nAbertos ? `${nAbertos} aberto${nAbertos === 1 ? "" : "s"}` : "Nada aberto"}${total ? ` · ${brl(total)} gastos` : ""}</p>
      </div>
      <div class="casa-lista-acoes">
        <button onclick="casa.renomear('${lista.id}')">Renomear</button>
        <button class="perigo" onclick="casa.apagarLista('${lista.id}')">Apagar lista</button>
      </div>
    </div>
    <form class="casa-adicionar" onsubmit="event.preventDefault(); casa.adicionar(this)">
      <input name="titulo" type="text" placeholder="Adicionar item…" maxlength="120" autocomplete="off" aria-label="Novo item">
      <button type="submit">Adicionar</button>
    </form>
    ${!daLista.length ? '<p class="casa-vazio">Adicione o primeiro item. Só o título é obrigatório; o resto você completa tocando nele.</p>' : ""}
    ${abertos.map((g) => `<section class="casa-grupo">
      ${umGrupoSemNome ? "" : `<h3>${g.comodo ? esc(g.comodo) : "Sem cômodo"}</h3>`}
      ${g.itens.map(itemHtml).join("")}
    </section>`).join("")}
    ${feitos.length ? `<details class="casa-feitos"><summary>Feitos (${feitos.length})</summary>${feitos.map(itemHtml).join("")}</details>` : ""}
  </div>`;
}

// ── MAQUETE ──
function maqueteHtml() {
  const { porComodo, fora } = estadoDosComodos(estado.itens);
  return `<div class="bloco casa-maquete" onclick="casa.tocarMaquete(event)" onkeydown="casa.teclaMaquete(event)">
    ${svgMaquete(porComodo, { sel: comodoAberto })}
    ${fora.length ? `<p class="mq-fora">Fora da maquete: ${fora.map((f) => `${esc(f.comodo)} (${f.abertos})`).join(" · ")}</p>` : ""}
  </div>`;
}

function comodoHtml(id) {
  const c = PLANTA.comodos.find((x) => x.id === id);
  const itens = estadoDosComodos(estado.itens).itens[id] || [];
  const nomeLista = (lid) => estado.listas.find((l) => l.id === lid)?.nome || "";
  const lista = estado.listas.find((l) => l.id === listaAtual);
  return `<h2 class="mq-titulo">${esc(c.rotulo)}</h2>
    <p class="casa-vazio">${itens.length ? `${itens.length} aberto${itens.length === 1 ? "" : "s"}` : "Nada aberto neste cômodo."}</p>
    ${itens.map((item) => `<div class="casa-item"><div class="casa-item-linha">
      <button class="caixa" onclick="casa.alternar('${item.id}')" aria-pressed="false" aria-label="Marcar ${esc(item.titulo)}">${CHECK}</button>
      <button class="casa-item-texto" onclick="casa.editar('${item.id}')">
        <span class="casa-item-titulo">${esc(item.titulo)}</span>
        <span class="casa-item-desc">${esc(nomeLista(item.listaId))}</span>
      </button>
      ${urgenciaHtml(item.urgencia)}
    </div></div>`).join("")}
    ${lista ? `<form class="casa-adicionar pequeno mq-adicionar" onsubmit="event.preventDefault(); casa.adicionarNoComodo(this, '${id}')">
      <input name="titulo" type="text" placeholder="Adicionar neste cômodo…" maxlength="120" autocomplete="off" aria-label="Novo item neste cômodo">
      <button type="submit">Adicionar</button>
    </form><p class="mq-dica">Vai para a lista "${esc(lista.nome)}" (a escolhida nos botões da aba).</p>`
    : '<p class="casa-vazio">Crie uma lista para adicionar itens.</p>'}`;
}

function abrirComodo(id) {
  comodoAberto = id;
  abrirFolha(`<div id="casa-comodo">${comodoHtml(id)}</div>`);
  renderAba();
}

function atualizarComodoAberto() {
  const el = $("casa-comodo");
  if (!comodoAberto || !el) return;
  const input = el.querySelector("input");
  const texto = input?.value || "";
  const focado = document.activeElement === input;
  el.innerHTML = comodoHtml(comodoAberto);
  const novo = el.querySelector("input");
  if (novo) { novo.value = texto; if (focado) novo.focus(); }
}

function renderAba() {
  const vista = $("vista-casa");
  if (!vista) return;
  if (!estado.carregado) return;
  if (!estado.listas.find((l) => l.id === listaAtual)) listaAtual = estado.listas[0]?.id || null;
  const lista = estado.listas.find((l) => l.id === listaAtual);
  // Preserva o que está sendo digitado no "Adicionar item" e a seção Feitos aberta.
  const digitando = vista.querySelector(".casa-adicionar input");
  const texto = digitando?.value || "";
  const focado = document.activeElement === digitando;
  const feitosAberto = vista.querySelector(".casa-feitos")?.open;
  vista.innerHTML = `<div class="casa">
    ${maqueteHtml()}
    ${chipsHtml()}
    ${lista ? listaHtml(lista) : `<div class="bloco casa-lista"><p class="casa-vazio">Crie a primeira lista, como "Reformas" ou "Compras".</p>
      <button class="casa-botao" onclick="casa.novaLista()">+ Nova lista</button></div>`}
  </div>`;
  const novo = vista.querySelector(".casa-adicionar input");
  if (novo) { novo.value = texto; if (focado) novo.focus(); }
  const det = vista.querySelector(".casa-feitos");
  if (det && feitosAberto) det.open = true;
}

// ── FOLHA DE EDIÇÃO ──
function opcoesComodo() {
  const usados = estado.itens.map((i) => (i.comodo || "").trim()).filter(Boolean);
  const vistos = new Map();
  [...COMODOS_SUGERIDOS, ...usados].forEach((c) => { if (!vistos.has(chaveComodo(c))) vistos.set(chaveComodo(c), c); });
  return [...vistos.values()].map((c) => `<option value="${esc(c)}">`).join("");
}

function edicaoDinamicaHtml(item) {
  const subs = subitensDe(item.id);
  const pares = [...(item.gastos || []).map((id) => [item.id, id]), ...subs.flatMap((s) => (s.gastos || []).map((id) => [s.id, id]))];
  const linhaGasto = (dono, id) => {
    const g = estado.gastos.get(id);
    if (!g) return "";
    return `<div class="casa-gasto-ligado"><span>${dataCurta(g.data)}</span><span>${esc(g.descricao)}</span><b>${brl(Number(g.valor) || 0)}</b>
      <button onclick="casa.desligar('${dono}','${id}')" aria-label="Desligar gasto">Desligar</button></div>`;
  };
  return `
    <h4>Subitens</h4>
    <div class="casa-subs editando">${subs.map((s) => `<div class="casa-sub ${s.feito ? "feito" : ""}">
      <button class="caixa pequena" onclick="casa.alternar('${s.id}')" aria-pressed="${!!s.feito}" aria-label="Marcar ${esc(s.titulo)}">${CHECK}</button>
      <span class="casa-sub-texto">${esc(s.titulo)}</span>
      <button class="casa-x" onclick="casa.apagarSub('${s.id}')" aria-label="Apagar subitem">✕</button>
    </div>`).join("")}</div>
    <form class="casa-adicionar pequeno" onsubmit="event.preventDefault(); casa.adicionarSub(this, '${item.id}')">
      <input name="titulo" type="text" placeholder="Adicionar subitem…" maxlength="120" autocomplete="off" aria-label="Novo subitem">
      <button type="submit">Adicionar</button>
    </form>
    <h4>Gastos ligados</h4>
    ${!pares.length ? '<p class="casa-vazio">Nenhum gasto ligado. Ao marcar o item como feito, dá pra ligar.</p>'
      : !estado.gastos.size ? '<p class="casa-vazio">Carregando gastos…</p>'
      : pares.map(([dono, id]) => linhaGasto(dono, id)).join("") || '<p class="casa-vazio">Os gastos ligados foram apagados nas Finanças.</p>'}
    <button class="casa-apagar-item" onclick="casa.apagarItem('${item.id}')">Apagar item</button>`;
}

function abrirEdicao(item) {
  itemAberto = item.id;
  abrirFolha(`
    <label class="casa-campo"><span>Título</span>
      <input type="text" value="${esc(item.titulo)}" maxlength="120" onchange="casa.campo('${item.id}','titulo',this.value)"></label>
    <label class="casa-campo"><span>Descrição</span>
      <textarea rows="2" placeholder="Opcional" onchange="casa.campo('${item.id}','descricao',this.value)">${esc(item.descricao)}</textarea></label>
    <label class="casa-campo"><span>Cômodo</span>
      <input type="text" list="casa-comodos" value="${esc(item.comodo)}" placeholder="Opcional" onchange="casa.campo('${item.id}','comodo',this.value)">
      <datalist id="casa-comodos">${opcoesComodo()}</datalist></label>
    <label class="casa-campo"><span>Valor estimado</span>
      <input type="number" step="0.01" min="0" inputmode="decimal" placeholder="Opcional — usado em &quot;Dá pra comprar?&quot;" value="${Number(item.valorEstimado) > 0 ? item.valorEstimado : ""}" onchange="casa.valor('${item.id}',this.value)"></label>
    <div class="casa-campo"><span>Urgência</span>
      <div class="casa-urgencias" id="casa-urgencias">${URGENCIAS.map(([k, r]) => `<button class="${(item.urgencia ?? null) === k ? "ativo" : ""}" onclick="casa.urgencia('${item.id}', ${k ? `'${k}'` : "null"})">${r}</button>`).join("")}</div>
    </div>
    <div id="casa-edicao-dinamica">${edicaoDinamicaHtml(item)}</div>`);
}

function atualizarFolhaAberta() {
  if (!itemAberto) return;
  const item = estado.itens.find((i) => i.id === itemAberto);
  if (!item) { fecharFolha(); return; }
  const din = $("casa-edicao-dinamica");
  if (!din) return;
  const input = din.querySelector("input");
  const texto = input?.value || "";
  const focado = document.activeElement === input;
  din.innerHTML = edicaoDinamicaHtml(item);
  const novo = din.querySelector("input");
  if (novo) { novo.value = texto; if (focado) novo.focus(); }
  $("casa-urgencias")?.querySelectorAll("button").forEach((b, i) => b.classList.toggle("ativo", (item.urgencia ?? null) === URGENCIAS[i][0]));
}

// ── AÇÕES (chamadas pelos onclick) ──
const falhou = (e) => {
  console.error("Casa:", e);
  avisar({ titulo: "Não deu certo", texto: e?.code === "permission-denied" ? "O banco recusou. Confira as regras do Firestore para listas e itens." : "Não consegui salvar. Tente de novo." });
};

window.casa = {
  fecharFolha,
  tocarMaquete(ev) { const g = ev.target.closest?.(".mq-comodo"); if (g) abrirComodo(g.dataset.id); },
  teclaMaquete(ev) {
    const g = ev.target.closest?.(".mq-comodo");
    if (g && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); abrirComodo(g.dataset.id); }
  },
  adicionarNoComodo(form, id) {
    const titulo = form.titulo.value.trim();
    const c = PLANTA.comodos.find((x) => x.id === id);
    if (!titulo || !listaAtual || !c) return;
    form.titulo.value = "";
    criarItem(listaAtual, titulo, null, c.nomes[0]).catch(falhou);
  },
  escolher(id) { listaAtual = id; localStorage.setItem(CHAVE_LISTA, id); renderAba(); },
  async novaLista() {
    const nome = await pedirTexto({ titulo: "Nova lista", rotulo: "Nome", dica: "Reformas, Compras, Presentes de Natal…", botao: "Criar lista" });
    if (!nome) return;
    try { listaAtual = await criarLista(nome); localStorage.setItem(CHAVE_LISTA, listaAtual); renderAba(); } catch (e) { falhou(e); }
  },
  async renomear(id) {
    const lista = estado.listas.find((l) => l.id === id);
    const nome = await pedirTexto({ titulo: "Renomear lista", rotulo: "Nome", valor: lista?.nome || "", botao: "Salvar" });
    if (nome && nome !== lista?.nome) renomearLista(id, nome).catch(falhou);
  },
  async apagarLista(id) {
    const lista = estado.listas.find((l) => l.id === id);
    const n = estado.itens.filter((i) => i.listaId === id).length;
    const ok = await confirmar({
      titulo: `Apagar "${lista?.nome}"?`,
      texto: `${n ? `Os ${n} itens dela também serão apagados. ` : ""}Os gastos ligados continuam nas Finanças.`,
      botao: "Apagar lista",
    });
    if (!ok) return;
    try {
      await apagarLista(id, estado.itens);
      listaAtual = estado.listas.find((l) => l.id !== id)?.id || null;
      if (listaAtual) localStorage.setItem(CHAVE_LISTA, listaAtual); else localStorage.removeItem(CHAVE_LISTA);
      renderAba();
    } catch (e) { falhou(e); }
  },
  adicionar(form) {
    const titulo = form.titulo.value.trim();
    if (!titulo || !listaAtual) return;
    form.titulo.value = "";
    criarItem(listaAtual, titulo).catch(falhou);
  },
  adicionarSub(form, paiId) {
    const titulo = form.titulo.value.trim();
    const pai = estado.itens.find((i) => i.id === paiId);
    if (!titulo || !pai) return;
    form.titulo.value = "";
    criarItem(pai.listaId, titulo, paiId).catch(falhou);
  },
  async alternar(id) {
    const item = estado.itens.find((i) => i.id === id);
    if (!item) return;
    const marcando = !item.feito;
    const deTopo = !item.paiId; // subitens não batem no boss
    const dano = marcando && deTopo ? danoCasa(item.urgencia) : null;
    try {
      await marcarFeito(id, marcando, dano);
      if (marcando) aoMarcarFeito(item);
    } catch (e) { falhou(e); return; }
    try {
      if (dano) await applyDamageToBoss(dano);
      else if (!marcando && Number(item.danoBoss) > 0) await healBoss(Number(item.danoBoss));
    } catch (e) { console.error("Boss:", e); }
  },
  editar(id) { const item = estado.itens.find((i) => i.id === id); if (item) abrirEdicao(item); },
  campo(id, campo, valor) {
    const limpo = valor.trim();
    if (campo === "titulo" && !limpo) return; // título não pode ficar vazio
    atualizarItem(id, { [campo]: limpo }).catch(falhou);
  },
  urgencia(id, valor) { atualizarItem(id, { urgencia: valor }).catch(falhou); },
  valor(id, texto) {
    const v = Math.round(Number(texto) * 100) / 100;
    atualizarItem(id, { valorEstimado: v > 0 ? v : null }).catch(falhou);
  },
  apagarSub(id) { apagarItem(id, estado.itens).catch(falhou); },
  async apagarItem(id) {
    const item = estado.itens.find((i) => i.id === id);
    const n = subitensDe(id).length;
    const ok = await confirmar({
      titulo: `Apagar "${item?.titulo}"?`,
      texto: `${n ? `Os ${n} subite${n === 1 ? "m" : "ns"} também serão apagados. ` : ""}Os gastos ligados continuam nas Finanças.`,
      botao: "Apagar item",
    });
    if (!ok) { if (ok === false && item) abrirEdicao(item); return; } // Cancelar volta pra edição
    try { await apagarItem(id, estado.itens); } catch (e) { falhou(e); }
  },
  desligar(itemId, gastoId) { desligarGasto(itemId, gastoId).catch(falhou); },
};

// ── INÍCIO ──
const ouvintes = new Set();
export function iniciarCasa({ aoMudar } = {}) {
  if (aoMudar) ouvintes.add(aoMudar);
  ouvirCasa(({ listas, itens }) => {
    Object.assign(estado, { listas, itens, carregado: true });
    renderAba();
    atualizarFolhaAberta();
    atualizarComodoAberto();
    ouvintes.forEach((fn) => fn(estado));
  }, (e) => {
    console.error("Casa:", e);
    const vista = $("vista-casa");
    if (vista) vista.innerHTML = '<div class="bloco"><p class="erro">Não consegui ler as listas. Confira se as regras do Firestore liberam "listas" e "itens".</p></div>';
    ouvintes.forEach((fn) => fn({ ...estado, erro: true }));
  });
}

// Soma dos gastos só enquanto a aba está aberta (economiza leituras).
export function casaVisivel(visivel) {
  if (visivel && !pararValores) {
    pararValores = ouvirValoresGastos((valores, gastos) => {
      estado.valores = valores; estado.gastos = gastos;
      renderAba(); atualizarFolhaAberta();
    });
  } else if (!visivel && pararValores) {
    pararValores(); pararValores = null;
  }
}
