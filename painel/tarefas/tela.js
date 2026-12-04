// Aba Tarefas (nativa): faixa do boss, navegação por dia, colunas Diego ·
// Dos dois · Beatriz, próximas, estatísticas e a folha de criar/editar.
import {
  onStoreChange, exportState, getTasks, addTask, editTask, removeTask,
  isTaskDone, setTaskDone, dmgInfoFor, DANO_PRESETS, applyDamageToBoss, healBoss,
  getBossState, getTrofeus, todayStr, shiftDay,
} from "./store.js";
import {
  DOIS, tarefasDoDia, proximas, contagemDoDia, resumoPessoa, estatisticasTarefas,
  descreverRepeticao, ultimaConclusao, somarDias,
} from "./logica.js";
import { esc, CHECK } from "../util.js";
import { abrirFolha, fecharFolha, confirmar, escolher } from "../folha.js";

const $ = (id) => document.getElementById(id);
const PESSOAS = ["Diego", "Beatriz"];
const COLUNAS = [
  { lista: "Diego", nome: "Diego", classe: "diego" },
  { lista: DOIS, nome: "Dos dois", classe: "dois" },
  { lista: "Beatriz", nome: "Beatriz", classe: "bia" },
];
const CLASSE = { Diego: "diego", Beatriz: "bia", [DOIS]: "dois" };
const DIAS_SEMANA = [[1, "Seg"], [2, "Ter"], [3, "Qua"], [4, "Qui"], [5, "Sex"], [6, "Sáb"], [0, "Dom"]];
const UNIDADES = [["dia", "dias"], ["semana", "semanas"], ["mes", "meses"]];
const DESTINOS = [["Diego", "Diego"], ["Beatriz", "Beatriz"], ["cada", "Cada um a sua"], [DOIS, "Dos dois (qualquer um faz)"]];

const ddmm = (dia) => { const [, m, d] = dia.split("-"); return `${d}/${m}`; };
const dataLonga = (dia) => {
  const [y, m, d] = dia.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
};

let diaEscolhido = null; // null = seguir o dia de hoje
let visivel = false;
const diaAtual = () => diaEscolhido || todayStr();

// ── Marcar (usada também pelo Início) ─────────────────────────────────────
// Tarefa dos dois ainda não feita pergunta quem fez; desmarcar não pergunta.
export async function marcarComPergunta(lista, id, dia = todayStr()) {
  const task = getTasks(lista).find((t) => t.id === id);
  if (!task) return;
  const marcando = !isTaskDone(lista, id, dia);
  let por = null;
  if (marcando && lista === DOIS) {
    por = await escolher({
      titulo: "Quem fez?",
      texto: task.nome,
      opcoes: [
        { valor: "Diego", rotulo: "Diego", classe: "diego" },
        { valor: "Beatriz", rotulo: "Beatriz", classe: "bia" },
      ],
    });
    if (!por) return;
    // Enquanto a pergunta estava aberta, outro aparelho pode ter marcado.
    if (isTaskDone(lista, id, dia)) return;
  }
  setTaskDone(lista, id, marcando, dia, por);
  const { dano } = dmgInfoFor(task.dano);
  try {
    if (marcando) await applyDamageToBoss(dano);
    else await healBoss(dano);
  } catch (e) { console.error("Boss:", e); }
}

// ── Pedaços de HTML ────────────────────────────────────────────────────────
export function selosHtml({ task, atraso }) {
  const rep = descreverRepeticao(task.repete);
  return `${rep ? `<span class="tf-selo">${esc(rep)}</span>` : ""}${atraso ? `<span class="tf-selo atraso">atrasada há ${atraso} dia${atraso === 1 ? "" : "s"}</span>` : ""}`;
}

function linhaHtml(lista, linha) {
  const { task, feita, por } = linha;
  const quem = feita && por ? `<span class="tf-por">feita por ${esc(por === "Beatriz" ? "Bia" : por)}${linhaHora(lista, task.id)}</span>` : "";
  return `<div class="tf-linha ${feita ? "feita" : ""}">
    <button class="tf-marcar" onclick="tarefas.marcar('${lista}','${task.id}')" aria-pressed="${feita}">
      <span class="caixa">${CHECK}</span>
      <span class="tf-texto">
        <span class="tf-nome">${esc(task.nome)}</span>
        <span class="tf-meta">${task.hora ? `<span>${esc(task.hora)}</span>` : ""}${selosHtml(linha)}${quem}</span>
      </span>
    </button>
    <button class="tf-mais" onclick="tarefas.editar('${task.id}')" aria-label="Editar ${esc(task.nome)}">⋯</button>
  </div>`;
}
const linhaHora = (lista, id) => {
  const v = exportState().log[diaAtual()]?.[lista]?.[id];
  return v?.hora ? ` às ${esc(v.hora)}` : "";
};

function bossHtml() {
  const b = getBossState();
  if (!b) return '<p class="carregando">Sorteando boss…</p>';
  const pct = Math.max(0, Math.round((b.vidaAtual / b.vidaMaxima) * 100));
  return `${b.sprite ? `<img class="tf-boss-sprite" src="${esc(b.sprite)}" alt="">` : ""}
    <div class="tf-boss-info">
      <div class="tf-boss-sala">Sala ${b.salaId} · ${esc(b.salaNome || "")}</div>
      <div class="tf-boss-nome">${esc((b.nome || "").toLowerCase())}</div>
      <div class="boss-vida"><div style="width:${pct}%"></div></div>
    </div>
    <div class="boss-hp">${b.vidaAtual}<small>de ${b.vidaMaxima} HP</small></div>
    <button class="tf-trofeus" onclick="tarefas.trofeus()">Troféus</button>`;
}

function colunaHtml(st, { lista, nome, classe }, dia) {
  const linhas = tarefasDoDia(st, lista, dia);
  const { feitas, total } = contagemDoDia(st, lista, dia);
  const vazio = lista === DOIS && !(st.tasks[DOIS] || []).length
    ? `<p class="tf-vazio">Nada dos dois ainda.</p><button class="tf-criar" onclick="tarefas.nova('${DOIS}')">+ Tarefa dos dois</button>`
    : '<p class="tf-vazio">Nada pra este dia.</p>';
  return `<section class="bloco tf-coluna ${classe}">
    <div class="tf-coluna-topo"><h2>${nome}</h2><span>${total ? `${feitas} de ${total}` : ""}</span></div>
    <div class="tf-lista">${linhas.map((l) => linhaHtml(lista, l)).join("") || vazio}</div>
  </section>`;
}

function proximasHtml(st, dia) {
  const lista = proximas(st, dia);
  if (!lista.length) return "";
  return `<section class="bloco tf-proximas">
    <div class="titulo-bloco"><h2>Próximas</h2></div>
    ${lista.map(({ task, lista: l, quando }) => {
      const quandoTxt = task.repete?.tipo === "semana" ? descreverRepeticao(task.repete) : quando ? ddmm(quando) : "";
      return `<button class="tf-proxima ${CLASSE[l]}" onclick="tarefas.editar('${task.id}')">
        <i></i><span class="tf-nome">${esc(task.nome)}</span><span class="tf-quando">${esc(quandoTxt)}</span>
      </button>`;
    }).join("")}
  </section>`;
}

function nivel(n) { return n === 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4; }

function metricasHtml(st, lista, hoje) {
  return estatisticasTarefas(st, lista, hoje).map(({ task, feitas, pct }) => {
    if (pct === null) {
      const ultima = ultimaConclusao(st.log, lista, task.id, somarDias(hoje, 1));
      return `<div class="tf-metrica"><span class="tf-nome">${esc(task.nome)}</span>
        <span class="tf-metrica-txt">feita ${feitas} ${feitas === 1 ? "vez" : "vezes"}${ultima ? ` · última ${ddmm(ultima)}` : ""}</span></div>`;
    }
    const cor = pct >= 70 ? "var(--diego)" : pct >= 40 ? "var(--aviso)" : "var(--perigo)";
    return `<div class="tf-metrica"><span class="tf-nome">${esc(task.nome)}</span><b style="color:${cor}">${pct}%</b>
      <div class="tf-barra"><div style="width:${pct}%;background:${cor}"></div></div></div>`;
  }).join("") || '<p class="tf-vazio">Sem tarefas.</p>';
}

function comoHtml(st) {
  const hoje = todayStr();
  const pessoas = PESSOAS.map((p) => {
    const r = resumoPessoa(st, p, hoje);
    return `<div class="tf-como-pessoa ${CLASSE[p]}">
      <h3>${p}</h3>
      <p class="tf-sequencia">${r.sequencia ? `sequência de ${r.sequencia} dia${r.sequencia === 1 ? "" : "s"}` : "sem sequência agora"} · recorde ${r.recorde}</p>
      <div class="tf-cubos">${Object.entries(r.historico).map(([d, n]) => `<i class="n${nivel(n)}" title="${ddmm(d)}: ${n}"></i>`).join("")}</div>
      <div class="tf-metricas">${metricasHtml(st, p, hoje)}</div>
    </div>`;
  }).join("");
  const dois = (st.tasks[DOIS] || []).length
    ? `<div class="tf-como-pessoa dois"><h3>Dos dois</h3><div class="tf-metricas">${metricasHtml(st, DOIS, hoje)}</div></div>` : "";
  return `<section class="bloco tf-como">
    <div class="titulo-bloco"><h2>Como está indo · últimos 30 dias</h2></div>
    <div class="tf-como-grade">${pessoas}${dois}</div>
  </section>`;
}

// ── Render ────────────────────────────────────────────────────────────────
function render() {
  const raiz = $("tarefas-raiz");
  if (!raiz) return;
  let st;
  try { st = exportState(); } catch { return; }
  const dia = diaAtual();
  const ehHoje = dia === todayStr();
  raiz.innerHTML = `<div class="tf">
    <section class="bloco tf-boss">${bossHtml()}</section>
    <div class="tf-acoes">
      <button class="tf-nova" onclick="tarefas.nova()">+ Nova tarefa</button>
      <div class="tf-dia">
        <button onclick="tarefas.dia(-1)" aria-label="Dia anterior">◀</button>
        <span class="tf-dia-rotulo">${ehHoje ? "Hoje · " : ""}${dataLonga(dia)}</span>
        <button onclick="tarefas.dia(1)" aria-label="Próximo dia" ${ehHoje ? "disabled" : ""}>▶</button>
        ${ehHoje ? "" : '<button class="tf-hoje" onclick="tarefas.hoje()">Hoje</button>'}
      </div>
    </div>
    ${ehHoje ? "" : `<p class="tf-aviso">Editando ${ddmm(dia)} — marcar ajusta o boss como se fosse no dia.</p>`}
    <div class="tf-colunas">${COLUNAS.map((c) => colunaHtml(st, c, dia)).join("")}</div>
    ${proximasHtml(st, dia)}
    ${comoHtml(st)}
  </div>`;
}

// ── Folha de criar/editar ─────────────────────────────────────────────────
let form = null;

function acharTarefa(id) {
  const st = exportState();
  const listas = Object.keys(st.tasks).filter((l) => (st.tasks[l] || []).some((t) => t.id === id));
  const task = listas.length ? st.tasks[listas[0]].find((t) => t.id === id) : null;
  return { task, listas };
}

function destinoDe(listas) {
  if (listas.includes(DOIS)) return DOIS;
  return listas.length > 1 ? "cada" : listas[0];
}

function novoForm(campos = {}) {
  return {
    id: null, nome: "", destino: "Diego", hora: "", tipo: "diaria", dias: [], cada: 1,
    unidade: "semana", inicio: todayStr(), dano: 55, danoOutro: "", erro: "", ...campos,
  };
}

function formHtml() {
  const f = form;
  const ehPreset = DANO_PRESETS.some((p) => p.dano === f.dano);
  const destinoTxt = DESTINOS.find(([v]) => v === f.destino)?.[1] || f.destino;
  return `<h3>${f.id ? "Editar tarefa" : "Nova tarefa"}</h3>
    <form class="tf-form" onsubmit="event.preventDefault(); tarefas.salvar()">
      <label class="casa-campo"><span>Nome</span>
        <input name="nome" type="text" maxlength="60" autocomplete="off" value="${esc(f.nome)}" oninput="tarefas.campo('nome', this.value)" placeholder="Ex.: Lavar a louça"></label>

      <div class="casa-campo"><span>Pra quem</span>
        ${f.id ? `<p class="tf-fixo">${esc(destinoTxt)} <small>· pra trocar, apague e crie de novo</small></p>`
          : `<div class="casa-urgencias">${DESTINOS.map(([v, txt]) =>
            `<button type="button" class="${f.destino === v ? "ativo" : ""}" onclick="tarefas.campo('destino','${v}')">${txt}</button>`).join("")}</div>`}
      </div>

      <label class="casa-campo tf-hora"><span>Hora (opcional)</span>
        <input name="hora" type="time" value="${esc(f.hora)}" oninput="tarefas.campo('hora', this.value)"></label>

      <div class="casa-campo"><span>Repetição</span>
        <div class="casa-urgencias">
          ${[["diaria", "Todo dia"], ["semana", "Dias da semana"], ["intervalo", "A cada…"]].map(([v, txt]) =>
            `<button type="button" class="${f.tipo === v ? "ativo" : ""}" onclick="tarefas.campo('tipo','${v}')">${txt}</button>`).join("")}
        </div>
        ${f.tipo === "semana" ? `<div class="tf-dias">${DIAS_SEMANA.map(([d, txt]) =>
          `<button type="button" class="${f.dias.includes(d) ? "ativo" : ""}" onclick="tarefas.dia_semana(${d})">${txt}</button>`).join("")}</div>` : ""}
        ${f.tipo === "intervalo" ? `<div class="tf-intervalo">
          <span>A cada</span>
          <input type="number" min="1" max="365" value="${esc(f.cada)}" oninput="tarefas.campo('cada', this.value)" aria-label="Quantidade">
          <select onchange="tarefas.campo('unidade', this.value)" aria-label="Unidade">${UNIDADES.map(([v, txt]) =>
            `<option value="${v}" ${f.unidade === v ? "selected" : ""}>${txt}</option>`).join("")}</select>
          <label><span>Primeira vez em</span><input type="date" value="${esc(f.inicio)}" oninput="tarefas.campo('inicio', this.value)"></label>
        </div>` : ""}
      </div>

      <div class="casa-campo"><span>Dano no boss</span>
        <div class="casa-urgencias">
          ${DANO_PRESETS.map((p) => `<button type="button" class="${f.dano === p.dano ? "ativo" : ""}" onclick="tarefas.campo('dano', ${p.dano})">${p.nome} ${p.dano}</button>`).join("")}
          <button type="button" class="${ehPreset ? "" : "ativo"}" onclick="tarefas.campo('dano', 'outro')">Outro</button>
        </div>
        ${ehPreset ? "" : `<input class="tf-dano-outro" type="number" min="1" max="999" value="${esc(f.danoOutro)}" oninput="tarefas.campo('danoOutro', this.value)" placeholder="1 a 999" aria-label="Dano personalizado">`}
      </div>

      <p class="lg-erro" role="alert">${esc(f.erro)}</p>
      <div class="dialogo-acoes">
        ${f.id ? '<button type="button" class="casa-apagar-item tf-apagar" onclick="tarefas.apagar()">Apagar tarefa</button>' : ""}
        <button type="button" class="lg-secundario" onclick="folha.fechar()">Cancelar</button>
        <button type="submit" class="lg-principal">${f.id ? "Salvar" : "Criar"}</button>
      </div>
    </form>`;
}

function redesenharForm() {
  const alvo = $("folha-conteudo");
  if (alvo && form) alvo.innerHTML = formHtml();
}

function abrirForm(f) {
  form = f;
  abrirFolha(formHtml());
  if (!f.id) document.querySelector("#folha input[name=nome]")?.focus();
}

function repeteDoForm(f) {
  if (f.tipo === "semana") return { tipo: "semana", dias: [...f.dias].sort((a, b) => a - b) };
  if (f.tipo === "intervalo") return { tipo: "intervalo", cada: Number(f.cada), unidade: f.unidade, inicio: f.inicio };
  return null;
}

function validar(f) {
  if (!f.nome.trim()) return "Dê um nome pra tarefa.";
  if (f.tipo === "semana" && !f.dias.length) return "Escolha pelo menos um dia da semana.";
  if (f.tipo === "intervalo") {
    const n = Number(f.cada);
    if (!Number.isInteger(n) || n < 1 || n > 365) return "A repetição precisa ser de 1 a 365.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.inicio)) return "Escolha a data da primeira vez.";
  }
  if (f.dano === "outro") {
    const d = Number(f.danoOutro);
    if (!Number.isInteger(d) || d < 1 || d > 999) return "O dano precisa ser de 1 a 999.";
  }
  return "";
}

// ── Handlers globais ──────────────────────────────────────────────────────
window.tarefas = {
  marcar(lista, id) { return marcarComPergunta(lista, id, diaAtual()); },
  dia(delta) {
    const novo = shiftDay(diaAtual(), delta);
    if (novo > todayStr()) return;
    diaEscolhido = novo === todayStr() ? null : novo;
    render();
  },
  hoje() { diaEscolhido = null; render(); },
  nova(destino) { abrirForm(novoForm(destino ? { destino } : {})); },
  editar(id) {
    const { task, listas } = acharTarefa(id);
    if (!task) return;
    const rep = task.repete || { tipo: "diaria" };
    const preset = DANO_PRESETS.some((p) => p.dano === Number(task.dano));
    abrirForm(novoForm({
      id, nome: task.nome, destino: destinoDe(listas), hora: task.hora || "", tipo: rep.tipo,
      dias: rep.dias || [], cada: rep.cada || 1, unidade: rep.unidade || "semana",
      inicio: rep.inicio || todayStr(),
      dano: preset ? Number(task.dano) : "outro", danoOutro: preset ? "" : String(task.dano || ""),
    }));
  },
  campo(nome, valor) {
    if (!form) return;
    form[nome] = valor;
    // Campos de texto não redesenham (não perder o foco); botões sim.
    if (["destino", "tipo", "dano", "unidade"].includes(nome)) { form.erro = ""; redesenharForm(); }
  },
  dia_semana(d) {
    if (!form) return;
    form.dias = form.dias.includes(d) ? form.dias.filter((x) => x !== d) : [...form.dias, d];
    redesenharForm();
  },
  salvar() {
    if (!form) return;
    const erro = validar(form);
    if (erro) { form.erro = erro; redesenharForm(); return; }
    const dados = {
      nome: form.nome.trim(), hora: form.hora,
      dano: form.dano === "outro" ? Number(form.danoOutro) : form.dano,
      repete: repeteDoForm(form),
    };
    if (form.id) editTask(form.id, dados);
    else addTask(form.destino, dados);
    form = null;
    fecharFolha();
  },
  async apagar() {
    if (!form?.id) return;
    const guardado = form;
    const { listas } = acharTarefa(guardado.id);
    const compartilhada = listas.length > 1;
    const ok = await confirmar({
      titulo: "Apagar tarefa?",
      texto: compartilhada
        ? "Essa tarefa é compartilhada entre Diego e Beatriz: vai sair dos dois. O histórico já registrado não é apagado."
        : "O histórico já registrado não é apagado.",
      botao: "Apagar",
    });
    if (ok) { removeTask(guardado.id); form = null; }
    else if (ok === false) abrirForm(guardado); // Cancelar volta pra edição; fechar por fora não
  },
  trofeus() {
    const lista = getTrofeus();
    abrirFolha(`<h3>Sala de troféus</h3>
      ${lista.length ? `<div class="tf-trofeus-grade">${lista.map((t) => `<div class="tf-trofeu">
        ${t.sprite ? `<img src="${esc(t.sprite)}" alt="">` : ""}
        <b>${esc((t.nome || "").toLowerCase())}</b>
        <span>Sala ${t.salaId}${t.derrotadoEm ? ` · ${ddmm(t.derrotadoEm)}/${t.derrotadoEm.slice(2, 4)}` : ""}</span>
      </div>`).join("")}</div>` : '<p class="lg-sub">Nenhum boss derrotado ainda. Concluam tarefas pra causar dano!</p>'}`);
  },
};

// ── Entrada ───────────────────────────────────────────────────────────────
export function iniciarTarefasAba() {
  onStoreChange(render);
  render();
  // Virada do dia com o painel aberto.
  let dia = todayStr();
  setInterval(() => { if (todayStr() !== dia) { dia = todayStr(); render(); } }, 60000);
}

export function tarefasVisivel(sim) {
  if (sim && !visivel) render();
  if (!sim && visivel) diaEscolhido = null; // voltar pra aba começa em hoje
  visivel = sim;
}
