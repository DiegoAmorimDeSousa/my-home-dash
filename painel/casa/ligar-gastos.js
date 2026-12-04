// Folha "Isso teve gasto?": aparece ao marcar um item/subitem como feito.
// Ligar gastos já lançados, lançar um novo, ou fechar sem fazer nada.
import { sugerirGastos } from "./logica.js";
import { avisar } from "../folha.js";
import { ouvirGastosRecentes, ligarGastos, lancarGasto } from "./dados.js";
import { abrirFolha, fecharFolha, quandoFecharFolha, definirAoMarcarFeito, esc, brl } from "./tela.js";

const VISIVEIS = 8;
const METODOS = [["debito", "Débito"], ["credito", "Crédito"], ["cartao_mae", "Cartão Mãe"], ["pix", "Pix"], ["V.A", "V.A"]];
const DONOS = ["Diego", "Beatriz"];
const CHAVE_DONO = "financas_ultimo_dono";

let atual = null; // { item, recentes, escolhidos: Set, verMais }

const $ = (id) => document.getElementById(id);
const dataCurta = (ts) => (ts?.toDate ? ts.toDate() : null)?.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) || "";
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

function renderSugestoes() {
  const alvo = $("lg-lista");
  if (!alvo || !atual) return;
  if (!atual.recentes) { alvo.innerHTML = '<p class="casa-vazio">Carregando gastos…</p>'; return; }
  const jaLigados = new Set(atual.item.gastos || []);
  const todos = sugerirGastos(atual.item.titulo, atual.recentes.filter((t) => !jaLigados.has(t.id)), new Date());
  const mostrar = atual.verMais ? todos : todos.slice(0, VISIVEIS);
  alvo.innerHTML = !todos.length ? '<p class="casa-vazio">Nenhum gasto nos últimos 60 dias.</p>'
    : mostrar.map((t) => `<button class="lg-gasto ${atual.escolhidos.has(t.id) ? "ativo" : ""}" onclick="ligarGastosUI.alternar('${t.id}')" aria-pressed="${atual.escolhidos.has(t.id)}">
        <span class="lg-marca"></span>
        <span class="lg-data">${dataCurta(t.data)}</span>
        <span class="lg-desc">${esc(t.descricao)}<small>${esc(t.dono || "")}</small></span>
        <b>${brl(Number(t.valor) || 0)}</b>
      </button>`).join("")
      + (!atual.verMais && todos.length > VISIVEIS ? `<button class="lg-mais" onclick="ligarGastosUI.verMais()">Ver mais ${todos.length - VISIVEIS}</button>` : "");
  const n = atual.escolhidos.size;
  const botao = $("lg-ligar");
  botao.disabled = !n;
  botao.textContent = n > 1 ? `Ligar ${n} gastos` : "Ligar gasto";
}

function telaEscolher() {
  $("folha-conteudo").innerHTML = `
    <h3>Isso teve gasto?</h3>
    <p class="lg-sub">${esc(atual.item.titulo)} foi marcado como feito. Se teve gasto, ligue aqui pra ele contar no total da lista.</p>
    <div class="lg-lista" id="lg-lista"></div>
    <div class="lg-acoes">
      <button class="lg-secundario" onclick="casa.fecharFolha()">Agora não</button>
      <button class="lg-secundario" onclick="ligarGastosUI.lancar()">Lançar gasto</button>
      <button class="lg-principal" id="lg-ligar" onclick="ligarGastosUI.ligar()" disabled>Ligar gasto</button>
    </div>`;
  renderSugestoes();
}

function telaLancar() {
  const categorias = [...new Set(["Casinha", ...(atual.recentes || []).map((t) => t.categoria).filter(Boolean)])];
  const dono = localStorage.getItem(CHAVE_DONO) || "Diego";
  $("folha-conteudo").innerHTML = `
    <h3>Lançar gasto</h3>
    <p class="lg-sub">Vai para as Finanças e fica ligado a ${esc(atual.item.titulo)}.</p>
    <form class="lg-form" onsubmit="event.preventDefault(); ligarGastosUI.salvar(this)">
      <label class="casa-campo lg-largo"><span>Descrição</span><input name="descricao" value="${esc(atual.item.titulo)}" maxlength="120" required></label>
      <label class="casa-campo"><span>Valor</span><input name="valor" type="number" step="0.01" min="0.01" inputmode="decimal" required></label>
      <label class="casa-campo"><span>Data</span><input name="data" type="date" value="${hojeISO()}" max="${hojeISO()}" required></label>
      <label class="casa-campo"><span>Método</span><select name="metodo">${METODOS.map(([v, r]) => `<option value="${v}">${r}</option>`).join("")}</select></label>
      <label class="casa-campo"><span>Quem pagou</span><select name="dono">${DONOS.map((d) => `<option ${d === dono ? "selected" : ""}>${d}</option>`).join("")}</select></label>
      <label class="casa-campo lg-largo"><span>Categoria</span><input name="categoria" list="lg-categorias" value="Casinha"><datalist id="lg-categorias">${categorias.map((c) => `<option value="${esc(c)}">`).join("")}</datalist></label>
      <p class="lg-erro lg-largo" id="lg-erro" role="status"></p>
      <div class="lg-acoes lg-largo">
        <button type="button" class="lg-secundario" onclick="ligarGastosUI.voltar()">Voltar</button>
        <button type="submit" class="lg-principal" id="lg-salvar">Salvar e ligar</button>
      </div>
    </form>`;
  $("folha-conteudo").querySelector("input[name=valor]").focus();
}

window.ligarGastosUI = {
  alternar(id) {
    if (atual.escolhidos.has(id)) atual.escolhidos.delete(id); else atual.escolhidos.add(id);
    renderSugestoes();
  },
  verMais() { atual.verMais = true; renderSugestoes(); },
  lancar: telaLancar,
  voltar: telaEscolher,
  async ligar() {
    if (!atual.escolhidos.size) return;
    try { await ligarGastos(atual.item.id, [...atual.escolhidos]); fecharFolha(); }
    catch (e) { console.error(e); avisar({ titulo: "Não deu certo", texto: "Não consegui ligar os gastos. Tente de novo." }); }
  },
  async salvar(form) {
    const dados = Object.fromEntries(new FormData(form));
    if (!dados.descricao.trim() || !(Number(dados.valor) > 0)) return;
    $("lg-salvar").disabled = true;
    try {
      localStorage.setItem(CHAVE_DONO, dados.dono);
      const id = await lancarGasto(dados);
      await ligarGastos(atual.item.id, [id]);
      fecharFolha();
    } catch (e) {
      console.error(e);
      $("lg-erro").textContent = e?.code === "permission-denied"
        ? "O banco recusou: as regras do Firestore precisam liberar create em transacoes."
        : "Não consegui salvar. Confira a conexão e tente de novo.";
      $("lg-salvar").disabled = false;
    }
  },
};

definirAoMarcarFeito((item) => {
  atual = { item, recentes: null, escolhidos: new Set(), verMais: false };
  abrirFolha("");
  telaEscolher();
  const parar = ouvirGastosRecentes(60, (recentes) => { if (atual) { atual.recentes = recentes; renderSugestoes(); } });
  quandoFecharFolha(() => { parar(); atual = null; });
});
