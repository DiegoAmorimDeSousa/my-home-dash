// Card "Dá pra comprar?" em Contas do mês: compara os itens abertos das listas
// da Casa (com valor estimado) com a sobra do mês. As regras ficam em
// painel/casa/logica.js, as mesmas usadas no Início.
import { sobraDoMes, comprasPossiveis } from "../../../../painel/casa/logica.js";
import { enviarAltura } from "../estado.js";
import { esc } from "../util.js";

const URGENCIA = { urgente: "Urgente", logo: "Logo", quando_der: "Quando der" };
const brl = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

let itens = null;
let docMes = null;

export function receberItens(lista) {
  itens = lista;
  renderCompras(docMes);
}

function linha(item, direita, classe = "") {
  const meta = [item.urgencia ? `<span class="cp-selo ${item.urgencia}">${URGENCIA[item.urgencia]}</span>` : "",
    item.comodo ? `<span>${esc(item.comodo)}</span>` : ""].join("");
  return `<div class="cp-linha ${classe}">
    <div class="cp-info"><span class="cp-titulo">${esc(item.titulo)}</span>${meta ? `<span class="cp-meta">${meta}</span>` : ""}</div>
    <div class="cp-direita">${direita}</div>
  </div>`;
}

export function renderCompras(d) {
  docMes = d;
  const el = document.getElementById("orc-compras");
  if (!el || !d) return;
  const sobra = sobraDoMes(d);
  const topo = `<div class="cp-topo">
      <div><div class="total-label">Dá pra comprar?</div>
        <div class="cp-explica">Salários dos dois menos todas as contas do mês</div></div>
      <div class="cp-sobra ${sobra < 0 ? "neg" : ""}">${brl(sobra)}<small>sobram</small></div>
    </div>`;
  if (!itens) { el.innerHTML = `${topo}<div class="top3-vazio">Carregando listas da Casa…</div>`; return; }
  const { cabem, faltam, semValor } = comprasPossiveis(itens, sobra);
  if (!cabem.length && !faltam.length && !semValor.length) {
    el.innerHTML = `${topo}<div class="top3-vazio">Nenhum item aberto nas listas da Casa.</div>`;
    enviarAltura();
    return;
  }
  const secao = (titulo, html) => (html ? `<div class="cp-secao"><div class="cp-secao-titulo">${titulo}</div>${html}</div>` : "");
  el.innerHTML = topo
    + secao("Cabe no mês", cabem.map((i) => linha(i, `<b>${brl(i.valorEstimado)}</b>`, "cabe")).join(""))
    + secao("Ainda não dá", faltam.map(({ item, falta }) => linha(item, `<b>${brl(item.valorEstimado)}</b><small>faltam ${brl(falta)}</small>`, "falta")).join(""))
    + secao("Sem valor estimado", semValor.map((i) => linha(i, '<small>adicione um valor na aba Casa</small>')).join(""));
  enviarAltura();
}
