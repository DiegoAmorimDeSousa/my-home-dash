// Tela Integrações: o mapa de manutenção (lista.js) + status ao vivo pela API
// pública do GitHub (sem token; só quando a tela abre, no máximo a cada 2 min).
import { INTEGRACOES } from "./lista.js";
import { saudeAgenda } from "./agenda.js";
import { VERSAO } from "../atualizar.js";
import { diasEntre } from "../tarefas/logica.js";
import { todayStr } from "../tarefas/store.js";
import { textoVencimento } from "../vencimentos.js";
import { esc } from "../util.js";

const API = "https://api.github.com/repos/DiegoAmorimDeSousa/my-home-dash/actions/workflows";
const RECONSULTAR_MS = 2 * 60 * 1000;
const ICONE = { ok: "✅", falhou: "❌", faltou: "⚠️", rodando: "⏳", aguardando: "🕒" };
const TEXTO = { ok: "enviado", falhou: "disparou, mas o envio falhou", faltou: "não disparou", rodando: "enviando agora", aguardando: "aguardando o horário" };

let status = {}; // { lembretes, actions, site } → html
let ultimaConsulta = 0;

const raiz = () => document.getElementById("vista-integracoes");
const quando = (d) => new Date(d).toLocaleString("pt-BR", {
  timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
});
const brData = (iso) => iso.split("-").reverse().join("/");

async function runs(arquivo, quantos) {
  const r = await fetch(`${API}/${arquivo}/runs?per_page=${quantos}`, { cache: "no-store" });
  if (r.status === 403 || r.status === 429) throw new Error("o GitHub limita 60 consultas por hora; tente daqui a pouco");
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}`);
  return (await r.json()).workflow_runs || [];
}

function linhaRun(rotulo, run) {
  if (!run) return `<li>${esc(rotulo)}: nenhum ainda</li>`;
  const ok = run.status !== "completed" ? "⏳" : run.conclusion === "success" ? "✅" : "❌";
  return `<li>${ok} ${esc(rotulo)}: <a href="${esc(run.html_url)}" target="_blank" rel="noopener">${esc(quando(run.created_at))}</a></li>`;
}

async function consultar() {
  ultimaConsulta = Date.now();
  status = { lembretes: "<p class='carregando'>Consultando o GitHub…</p>", actions: "<p class='carregando'>Consultando…</p>", site: "<p class='carregando'>Conferindo…</p>" };
  render();
  const [tg, mensal, versao] = await Promise.allSettled([
    runs("telegram.yml", 40), runs("manter-ativo.yml", 1),
    fetch(`versao.json?t=${Date.now()}`, { cache: "no-store" }).then((r) => r.json()),
  ]);
  if (tg.status === "fulfilled") {
    status.lembretes = `<ul class="in-status">${saudeAgenda(tg.value, new Date()).map((s) => `<li>${ICONE[s.estado]} <b>${esc(s.titulo)}</b> · ${esc(s.quando)}<br><span>${esc(quando(s.previsto))}: ${esc(TEXTO[s.estado])}${s.run ? ` · <a href="${esc(s.run.html_url)}" target="_blank" rel="noopener">ver envio</a>` : ""}</span></li>`).join("")}</ul>`;
    status.actions = `<ul class="in-status">${linhaRun("Último envio do Telegram", tg.value[0])}${mensal.status === "fulfilled" ? linhaRun("Último commit mensal", mensal.value[0]) : ""}</ul>`;
  } else {
    status.lembretes = status.actions = `<p class="erro">Não deu pra consultar: ${esc(tg.reason.message)}</p>`;
  }
  status.site = versao.status === "fulfilled"
    ? (versao.value.versao === VERSAO
      ? `<ul class="in-status"><li>✅ Publicado e esta tela está na versão mais nova (${esc(VERSAO)})</li></ul>`
      : `<ul class="in-status"><li>🔄 Saiu a versão ${esc(versao.value.versao)}; esta tela é ${esc(VERSAO)} — recarrega sozinha no Início</li></ul>`)
    : `<p class="erro">Não consegui ler o versao.json</p>`;
  render();
}

function segredoHtml(s) {
  let venc = "";
  if (s.vence) {
    const dias = diasEntre(todayStr(), s.vence);
    const classe = dias < 0 ? "vencido" : dias <= 30 ? "perto" : "";
    venc = `<span class="in-vence ${classe}">${dias > 30 ? `vence em ${brData(s.vence)} (${dias} dias)` : esc(textoVencimento({ nome: "", dias }).trim())}</span>`;
  }
  return `<li><b>🔑 ${esc(s.nome)}</b> ${venc}<br><span>${esc(s.onde)}</span></li>`;
}

function cartao(i) {
  const links = (i.links || []).map((l) => `<a class="in-link" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.texto)} ↗</a>`).join("");
  return `<article class="bloco in-cartao">
    <div class="in-cabeca"><img class="in-icone" src="${esc(i.icone)}" alt="" loading="lazy" onerror="this.remove()"><h3>${esc(i.nome)}</h3></div>
    <p class="in-papel">${esc(i.papel)}</p>
    ${i.status ? `<div class="in-ao-vivo">${status[i.status] || ""}</div>` : ""}
    <p class="in-onde"><b>Onde:</b> ${esc(i.onde)}</p>
    ${i.segredos?.length ? `<ul class="in-segredos">${i.segredos.map(segredoHtml).join("")}</ul>` : ""}
    ${links ? `<div class="in-links">${links}</div>` : ""}
    ${i.consertar?.length ? `<details class="in-consertar"><summary>Se der problema</summary><ul>${i.consertar.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></details>` : ""}
  </article>`;
}

function render() {
  const el = raiz();
  if (!el) return;
  const abertos = [...el.querySelectorAll("details[open]")].map((d) => d.closest(".in-cartao")?.dataset.id);
  el.innerHTML = `<div class="in-topo">
      <div><h2>Integrações</h2><p class="in-sub">Tudo que o painel usa por fora, onde está configurado e como consertar. Nenhum token fica guardado aqui — só onde ele mora.</p></div>
      <button class="in-atualizar" onclick="atualizarIntegracoes()">Atualizar status</button>
    </div>
    <div class="in-grade">${INTEGRACOES.map((i) => cartao(i).replace("<article ", `<article data-id="${esc(i.id)}" `)).join("")}</div>`;
  abertos.forEach((id) => el.querySelector(`.in-cartao[data-id="${id}"] details`)?.setAttribute("open", ""));
}

window.atualizarIntegracoes = () => consultar();

export function integracoesVisivel(sim) {
  if (!sim) return;
  if (Date.now() - ultimaConsulta > RECONSULTAR_MS) consultar();
  else render();
}
