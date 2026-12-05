// Movimentações: lista com filtros (mês, categoria, método, quem, busca) e
// folha de edição com Apagar.
import { estado } from "./estado.js";
import { filtrar, chaveMes, rotuloMes, mesesComDados, LIMITE_LINHAS } from "./logica.js";
import { categoriasConhecidas, metodosConhecidos, metodoLabel, chaveMetodo, corPara } from "./categorias.js";
import { salvarTransacao, apagarTransacao } from "./dados.js";
import { DONOS } from "./colar.js";
import { esc, brl } from "../util.js";
import { abrirFolha, fecharFolha, confirmar, avisar } from "../folha.js";
import { render } from "./tela.js";

const $ = (id) => document.getElementById(id);
const filtrosPadrao = () => ({ mes: chaveMes(new Date()), cat: "", metodo: "", dono: "", busca: "" });
let filtros = filtrosPadrao();
let mesDoPadrao = filtros.mes;
// O painel fica dias aberto: na virada do mês, o filtro que estava no mês
// atual acompanha o mês novo.
function acompanharMes() {
  const agora = chaveMes(new Date());
  if (agora === mesDoPadrao) return;
  if (filtros.mes === mesDoPadrao) filtros.mes = agora;
  mesDoPadrao = agora;
}

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ddmm = (d) => (d ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}` : "--");

function opcoes(pares, atual, vazio) {
  return (vazio ? `<option value="">${vazio}</option>` : "")
    + pares.map(([v, r]) => `<option value="${esc(v)}" ${v === atual ? "selected" : ""}>${esc(r)}</option>`).join("");
}

function listaHtml() {
  const lista = filtrar(estado.transacoes, filtros);
  const soma = lista.reduce((s, t) => s + (Number(t.valor) || 0), 0);
  const linhas = lista.slice(0, LIMITE_LINHAS).map((t) => `
    <button class="fn-mov" onclick="financas.editar('${esc(t.id)}')">
      <span class="fn-mov-data">${ddmm(t.data)}</span>
      <span class="fn-mov-desc">${esc(t.descricao || "(sem descrição)")}
        <small><i style="background:${corPara(t.categoria || "Outros")}"></i>${esc(t.categoria || "Outros")} · ${esc(metodoLabel(t.metodo))}${t.dono ? ` · ${esc(t.dono)}` : ""}</small></span>
      <b>${brl(Number(t.valor) || 0)}</b>
    </button>`).join("");
  const resumo = `${lista.length} ${lista.length === 1 ? "transação" : "transações"} · soma: <b>${brl(soma)}</b>`
    + (lista.length > LIMITE_LINHAS ? ` · mostrando as ${LIMITE_LINHAS} mais recentes` : "");
  return `<p class="fn-mov-resumo">${resumo}</p>
    <div class="fn-mov-lista">${linhas || '<p class="fn-vazio">Nenhuma transação com esses filtros.</p>'}</div>`;
}

export function movimentacoesHtml() {
  acompanharMes();
  const lista = estado.transacoes;
  const meses = [...mesesComDados(lista, new Date()).map((m) => [m, rotuloMes(m)]), ["todos", "Todos os meses"]];
  const metodos = [...new Map(lista.map((t) => [chaveMetodo(t.metodo), metodoLabel(t.metodo)])).entries()];
  const donos = [...new Set(lista.map((t) => t.dono).filter(Boolean))].map((d) => [d, d]);
  return `<section class="bloco fn-movs">
    <div class="titulo-bloco"><h2>Movimentações</h2>
      ${JSON.stringify(filtros) !== JSON.stringify(filtrosPadrao()) ? '<button class="fn-limpar" onclick="financas.limparFiltros()">Limpar filtros</button>' : ""}</div>
    <div class="fn-filtros">
      <select class="fn-select" aria-label="Mês" onchange="financas.filtro('mes', this.value)">${opcoes(meses, filtros.mes)}</select>
      <select class="fn-select" aria-label="Categoria" onchange="financas.filtro('cat', this.value)">${opcoes(categoriasConhecidas(lista).map((c) => [c, c]), filtros.cat, "Todas as categorias")}</select>
      <select class="fn-select" aria-label="Método" onchange="financas.filtro('metodo', this.value)">${opcoes(metodos, filtros.metodo, "Todos os métodos")}</select>
      <select class="fn-select" aria-label="Quem" onchange="financas.filtro('dono', this.value)">${opcoes(donos, filtros.dono, "Os dois")}</select>
      <input class="fn-select fn-busca" type="search" placeholder="Buscar descrição" value="${esc(filtros.busca)}" oninput="financas.buscar(this.value)">
    </div>
    <div id="fn-mov-corpo">${listaHtml()}</div>
  </section>`;
}

// ── Folha de edição ─────────────────────────────────────────────────────────
function folhaEdicao(t, r) {
  const metodos = metodosConhecidos(estado.transacoes);
  const metodoAtual = chaveMetodo(r.metodo);
  const conhecido = metodoAtual === "indefinido" || metodos.includes(metodoAtual);
  abrirFolha(`<h3>Editar gasto</h3>
    <form class="lg-form" onsubmit="event.preventDefault(); financas.salvarEdicao('${esc(t.id)}')">
      <label class="casa-campo lg-largo"><span>Descrição</span><input name="descricao" type="text" value="${esc(r.descricao)}" required></label>
      <label class="casa-campo"><span>Valor (R$)</span><input name="valor" type="number" step="0.01" inputmode="decimal" value="${esc(r.valor)}" required></label>
      <label class="casa-campo"><span>Data</span><input name="data" type="date" value="${esc(r.data)}" required></label>
      <label class="casa-campo"><span>Categoria</span><input name="categoria" type="text" list="fn-cats" value="${esc(r.categoria)}" placeholder="Outros"></label>
      <datalist id="fn-cats">${categoriasConhecidas(estado.transacoes).map((c) => `<option value="${esc(c)}">`).join("")}</datalist>
      <label class="casa-campo"><span>Método</span>
        <select name="metodo" onchange="this.form.metodoOutro.hidden = this.value !== '__outro__'">
          <option value="indefinido" ${metodoAtual === "indefinido" ? "selected" : ""}>Indefinido</option>
          ${metodos.map((m) => `<option value="${esc(m)}" ${m === metodoAtual ? "selected" : ""}>${esc(metodoLabel(m))}</option>`).join("")}
          <option value="__outro__" ${conhecido ? "" : "selected"}>Outro…</option>
        </select>
        <input name="metodoOutro" type="text" placeholder="Nome do método" value="${conhecido ? "" : esc(r.metodo)}" ${conhecido ? "hidden" : ""} style="margin-top:8px">
      </label>
      <div class="casa-campo lg-largo"><span>Quem</span>
        <div class="casa-urgencias">${DONOS.map((d) => `<label class="fn-quem"><input type="radio" name="dono" value="${d}" ${d === r.dono ? "checked" : ""}><span>${d}</span></label>`).join("")}</div>
      </div>
      <button type="button" class="casa-apagar-item lg-largo" onclick="financas.apagar('${esc(t.id)}')">Apagar gasto</button>
      <div class="lg-acoes lg-largo">
        <button type="button" class="lg-secundario" onclick="folha.fechar()">Cancelar</button>
        <button type="submit" class="lg-principal">Salvar</button>
      </div>
    </form>`);
}

const rascunhoDe = (t) => ({
  descricao: t.descricao || "", valor: Number(t.valor) || "", data: t.data ? iso(t.data) : iso(new Date()),
  categoria: t.categoria || "", metodo: t.metodo || "indefinido", dono: t.dono || "",
});

function lerForm() {
  const f = document.querySelector("#folha form");
  const metodo = f.metodo.value === "__outro__" ? (f.metodoOutro.value.trim() || "indefinido") : f.metodo.value;
  return {
    descricao: f.descricao.value.trim(), valor: f.valor.value, data: f.data.value,
    categoria: f.categoria.value.trim() || "Outros", metodo, dono: f.dono.value || "",
  };
}

// Só reabre a folha se a aba continua na tela (a volta automática pro Início fecha tudo).
const abaAtiva = () => $("vista-financas")?.classList.contains("ativa");
const acharT = (id) => estado.transacoes?.find((t) => t.id === id);

window.financas = Object.assign(window.financas || {}, {
  filtro(campo, valor) { filtros[campo] = valor; render(); },
  buscar(valor) {
    filtros.busca = valor;
    const el = $("fn-mov-corpo");
    if (el) el.innerHTML = listaHtml();
  },
  limparFiltros() { filtros = filtrosPadrao(); render(); },
  editar(id) { const t = acharT(id); if (t) folhaEdicao(t, rascunhoDe(t)); },
  async salvarEdicao(id) {
    const t = acharT(id);
    const r = lerForm();
    if (!t) { fecharFolha(); return; }
    fecharFolha();
    try {
      await salvarTransacao(id, r);
    } catch (e) {
      console.error("Salvar gasto:", e);
      await avisar({ titulo: "Não consegui salvar", texto: "Confira a conexão e tente de novo." });
      if (abaAtiva()) folhaEdicao(t, r);
    }
  },
  async apagar(id) {
    const t = acharT(id);
    if (!t) return;
    const r = lerForm();
    const ok = await confirmar({ titulo: "Apagar gasto?", texto: `${r.descricao || t.descricao} · ${brl(Number(t.valor) || 0)}`, botao: "Apagar" });
    if (ok === false) { if (abaAtiva()) folhaEdicao(t, r); return; }
    if (!ok) return;
    try {
      await apagarTransacao(id);
    } catch (e) {
      console.error("Apagar gasto:", e);
      avisar({ titulo: "Não consegui apagar", texto: "Confira a conexão e tente de novo." });
    }
  },
});
