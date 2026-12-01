// "Inserir gastos": formulário com uma ou várias linhas, mais um campo pra
// colar uma lista em texto ("22/11 - Gasolina - 200 - cartão da mãe").
// Grava tudo num writeBatch — ou entram todos, ou nenhum.
import { db, collection, doc, writeBatch, Timestamp } from "../../../shared/firebase.js";
import { enviarAltura } from "./estado.js";
import { categoriasConhecidas, metodosConhecidos, metodoLabel, normMetodo } from "./categorias.js";

const DONOS = ["Diego", "Beatriz"];
const CHAVE_DONO = "financas_ultimo_dono";
let linhas = [];
let proximoId = 1;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

function linhaVazia(extra = {}) {
  return { id: proximoId++, data: hojeISO(), descricao: "", valor: "", categoria: "", metodo: "debito",
    dono: localStorage.getItem(CHAVE_DONO) || "Diego", ...extra };
}

// ── LEITURA DA LISTA COLADA ──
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
const semAcento = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function categoriaDe(txt) {
  const alvo = semAcento(txt.trim());
  const conhecida = categoriasConhecidas().find((c) => semAcento(c) === alvo);
  if (conhecida) return conhecida;
  if (alvo === "viajem") return categoriasConhecidas().find((c) => semAcento(c) === "viagem") || "Viagem";
  return txt.trim().charAt(0).toUpperCase() + txt.trim().slice(1);
}

function dataDe(txt) {
  const m = txt.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (!m) return null;
  const hoje = new Date();
  let ano = m[3] ? Number(m[3].length === 2 ? "20" + m[3] : m[3]) : hoje.getFullYear();
  const d = new Date(ano, Number(m[2]) - 1, Number(m[1]));
  if (!m[3] && d > hoje) ano -= 1; // "28/12" colado em janeiro é do ano passado
  return `${ano}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
}

const valorDe = (txt) => {
  const limpo = txt.replace(/r\$\s*/i, "").trim();
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(limpo)) return null;
  return Number(limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo);
};

export function lerLista(texto) {
  return texto.split("\n").map((l) => l.trim()).filter(Boolean).map((linha) => {
    const partes = linha.split(/\s+-\s+|\s*;\s*|\t/).map((p) => p.trim()).filter(Boolean);
    const item = linhaVazia();
    const sobras = [];
    partes.forEach((p) => {
      const data = dataDe(p);
      if (data && !item._data) { item.data = data; item._data = true; return; }
      const valor = valorDe(p);
      if (valor !== null && item.valor === "") { item.valor = valor; return; }
      const metodo = metodoDe(p);
      if (metodo && !item._metodo) { item.metodo = metodo; item._metodo = true; return; }
      const dono = DONOS.find((d) => semAcento(d) === semAcento(p) || (semAcento(p) === "bia" && d === "Beatriz"));
      if (dono) { item.dono = dono; return; }
      sobras.push(p);
    });
    item.descricao = sobras.shift() || "";
    if (sobras.length) item.categoria = categoriaDe(sobras.join(" "));
    else item.categoria = categoriasConhecidas().find((c) => semAcento(c) === semAcento(item.descricao)) || "";
    delete item._data; delete item._metodo;
    return item;
  });
}

// ── TELA ──
function opcoesMetodo(atual) {
  const lista = [...new Set(["debito", "credito", "cartao_mae", "pix", ...metodosConhecidos(), atual])];
  return lista.map((m) => `<option value="${esc(m)}" ${normMetodo(m) === normMetodo(atual) ? "selected" : ""}>${esc(m === "pix" ? "Pix" : metodoLabel(m))}</option>`).join("");
}

function linhaHtml(l) {
  return `
    <div class="ng-linha" data-id="${l.id}">
      <input class="edit-input ng-data" type="date" value="${l.data}" max="${hojeISO()}" onchange="ngCampo(${l.id},'data',this.value)">
      <input class="edit-input ng-desc" type="text" placeholder="Descrição" value="${esc(l.descricao)}" oninput="ngCampo(${l.id},'descricao',this.value)">
      <input class="edit-input ng-valor" type="number" step="0.01" min="0" inputmode="decimal" placeholder="Valor" value="${l.valor}" oninput="ngCampo(${l.id},'valor',this.value)">
      <input class="edit-input ng-cat" type="text" list="ng-categorias" placeholder="Categoria" value="${esc(l.categoria)}" oninput="ngCampo(${l.id},'categoria',this.value)">
      <select class="edit-select ng-metodo" onchange="ngCampo(${l.id},'metodo',this.value)">${opcoesMetodo(l.metodo)}</select>
      <select class="edit-select ng-dono" onchange="ngCampo(${l.id},'dono',this.value)">${DONOS.map((d) => `<option ${d === l.dono ? "selected" : ""}>${d}</option>`).join("")}</select>
      <button class="ng-remover" title="Remover linha" onclick="ngRemover(${l.id})">✕</button>
    </div>`;
}

function render() {
  document.getElementById("ng-categorias").innerHTML = categoriasConhecidas().map((c) => `<option value="${esc(c)}">`).join("");
  document.getElementById("ng-linhas").innerHTML = linhas.map(linhaHtml).join("");
  atualizarBotao();
  enviarAltura();
}

const valida = (l) => l.descricao.trim() && Number(l.valor) > 0 && l.data;

function atualizarBotao() {
  const validas = linhas.filter(valida);
  const total = validas.reduce((s, l) => s + Number(l.valor), 0);
  document.getElementById("ng-salvar").textContent = validas.length > 1
    ? `Salvar ${validas.length} gastos · ${total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`
    : "Salvar gasto";
}

window.ngCampo = function (id, campo, valor) {
  const l = linhas.find((x) => x.id === id);
  if (!l) return;
  l[campo] = valor;
  if (campo === "dono") localStorage.setItem(CHAVE_DONO, valor);
  document.querySelector(`.ng-linha[data-id="${id}"]`)?.classList.remove("invalida");
  atualizarBotao();
};

window.ngRemover = function (id) {
  linhas = linhas.filter((l) => l.id !== id);
  if (!linhas.length) linhas.push(linhaVazia());
  render();
};

window.ngAdicionarLinha = function () {
  const ultima = linhas[linhas.length - 1];
  // A linha nova herda data, método e dono da anterior (geralmente é o mesmo dia/cartão).
  linhas.push(linhaVazia(ultima ? { data: ultima.data, metodo: ultima.metodo, dono: ultima.dono } : {}));
  render();
  document.querySelector(".ng-linha:last-child .ng-desc")?.focus();
};

window.ngAbrir = function (abrir = true) {
  const painel = document.getElementById("novo-gasto");
  painel.classList.toggle("aba-oculta", !abrir);
  document.getElementById("ng-msg").textContent = "";
  if (abrir) {
    if (!linhas.length) linhas = [linhaVazia()];
    render();
    document.querySelector(".ng-linha .ng-desc")?.focus();
  }
  enviarAltura();
};

window.ngColar = function () {
  const area = document.getElementById("ng-colar");
  const lidas = lerLista(area.value);
  if (!lidas.length) return;
  // Substitui a linha vazia inicial; senão, acrescenta no fim.
  linhas = [...linhas.filter((l) => l.descricao.trim() || l.valor !== ""), ...lidas];
  area.value = "";
  document.getElementById("ng-colar-box").open = false;
  render();
  const msg = document.getElementById("ng-msg");
  msg.className = "ng-msg";
  msg.textContent = `${lidas.length} linha${lidas.length === 1 ? "" : "s"} lida${lidas.length === 1 ? "" : "s"}. Confira antes de salvar.`;
};

window.ngSalvar = async function () {
  const msg = document.getElementById("ng-msg");
  const preenchidas = linhas.filter((l) => l.descricao.trim() || l.valor !== "");
  const invalidas = preenchidas.filter((l) => !valida(l));
  document.querySelectorAll(".ng-linha").forEach((el) => {
    el.classList.toggle("invalida", invalidas.some((l) => String(l.id) === el.dataset.id));
  });
  if (!preenchidas.length) { msg.className = "ng-msg erro"; msg.textContent = "Preencha pelo menos um gasto."; return; }
  if (invalidas.length) { msg.className = "ng-msg erro"; msg.textContent = "Cada gasto precisa de descrição e valor maior que zero."; return; }

  const botao = document.getElementById("ng-salvar");
  botao.disabled = true;
  try {
    const lote = writeBatch(db);
    preenchidas.forEach((l) => {
      const [a, m, d] = l.data.split("-").map(Number);
      lote.set(doc(collection(db, "transacoes")), {
        data: Timestamp.fromDate(new Date(a, m - 1, d, 12, 0, 0)),
        descricao: l.descricao.trim(),
        valor: Math.round(Number(l.valor) * 100) / 100,
        categoria: l.categoria.trim() || "Outros",
        metodo: l.metodo || "indefinido",
        dono: l.dono,
        parcela: null,
        origem: { app: "manual", titulo: "Lançamento manual (painel)" },
      });
    });
    await lote.commit();
    linhas = [];
    ngAbrir(false);
    const ok = document.getElementById("ng-ok");
    ok.textContent = preenchidas.length === 1 ? "Gasto salvo." : `${preenchidas.length} gastos salvos.`;
    ok.classList.remove("aba-oculta");
    setTimeout(() => { ok.classList.add("aba-oculta"); enviarAltura(); }, 4000);
    enviarAltura();
  } catch (e) {
    console.error("Erro ao salvar gastos:", e);
    msg.className = "ng-msg erro";
    msg.textContent = e.code === "permission-denied"
      ? "O banco recusou: as regras do Firestore precisam liberar create em transacoes."
      : "Não consegui salvar. Confira a conexão e tente de novo.";
  } finally {
    botao.disabled = false;
  }
};
