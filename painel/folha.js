// Folha (painel que sobe de baixo, ou centralizado) e diálogos no visual do
// painel, no lugar de alert/confirm/prompt do navegador. Usado pela Casa e
// pelas Tarefas. Fechar a folha (✕, fundo, troca de aba) conta como cancelar.
import { esc } from "./util.js";

const $ = (id) => document.getElementById(id);
const umaVez = new Set();
const sempre = new Set();

export function abrirFolha(html, { centro = false } = {}) {
  const f = $("folha");
  f.innerHTML = `<div class="folha-fundo" onclick="folha.fechar()"></div>
    <div class="folha-painel${centro ? " centro" : ""}" role="dialog" aria-modal="true">
      <button class="folha-fechar" onclick="folha.fechar()" aria-label="Fechar">✕</button>
      <div id="folha-conteudo">${html}</div>
    </div>`;
  f.classList.add("aberta");
}

export function fecharFolha() {
  $("folha").classList.remove("aberta");
  $("folha").innerHTML = "";
  sempre.forEach((fn) => fn());
  const fns = [...umaVez];
  umaVez.clear();
  fns.forEach((fn) => fn());
}

export const folhaAberta = () => $("folha")?.classList.contains("aberta") || false;
// Chamada no próximo fechamento só.
export const quandoFecharFolha = (fn) => umaVez.add(fn);
// Chamada em todo fechamento.
export const sempreQueFechar = (fn) => sempre.add(fn);

export function pedirTexto({ titulo, rotulo, valor = "", botao = "Salvar", dica = "", texto = "", tipo = "text" }) {
  return new Promise((resolve) => {
    let respondido = false;
    abrirFolha(`<h3>${esc(titulo)}</h3>
      ${texto ? `<p class="lg-sub">${esc(texto)}</p>` : ""}
      <form class="dialogo" onsubmit="event.preventDefault(); folha._responder(this.texto.value)">
        <label class="casa-campo"><span>${esc(rotulo)}</span>
          <input name="texto" type="${tipo === "password" ? "password" : "text"}" maxlength="80" autocomplete="off" value="${esc(valor)}" placeholder="${esc(dica)}" required></label>
        <div class="dialogo-acoes">
          <button type="button" class="lg-secundario" onclick="folha.fechar()">Cancelar</button>
          <button type="submit" class="lg-principal">${esc(botao)}</button>
        </div>
      </form>`, { centro: true });
    window.folha._responder = (texto) => { respondido = true; fecharFolha(); resolve(texto.trim() || null); };
    quandoFecharFolha(() => { if (!respondido) resolve(null); });
    const input = document.querySelector("#folha input[name=texto]");
    input.focus(); input.select();
  });
}

// Resolve true (confirmou), false (tocou em Cancelar) ou null (fechou por
// fora: ✕, fundo, troca de aba ou volta automática pro Início).
export function confirmar({ titulo, texto, botao = "Confirmar" }) {
  return new Promise((resolve) => {
    let respondido = false;
    abrirFolha(`<h3>${esc(titulo)}</h3>
      <p class="lg-sub">${esc(texto)}</p>
      <div class="dialogo-acoes">
        <button class="lg-secundario" onclick="folha._cancelar()">Cancelar</button>
        <button class="lg-perigo" onclick="folha._confirmar()">${esc(botao)}</button>
      </div>`, { centro: true });
    const responder = (valor) => { respondido = true; fecharFolha(); resolve(valor); };
    window.folha._confirmar = () => responder(true);
    window.folha._cancelar = () => responder(false);
    quandoFecharFolha(() => { if (!respondido) resolve(null); });
  });
}

// Botões grandes, um por opção. Resolve com o valor escolhido ou null.
export function escolher({ titulo, texto = "", opcoes }) {
  return new Promise((resolve) => {
    let respondido = false;
    abrirFolha(`<h3>${esc(titulo)}</h3>
      ${texto ? `<p class="lg-sub">${esc(texto)}</p>` : ""}
      <div class="escolha">${opcoes.map((o, i) =>
        `<button class="escolha-opcao ${esc(o.classe || "")}" onclick="folha._escolher(${i})">${esc(o.rotulo)}</button>`).join("")}
      </div>`, { centro: true });
    window.folha._escolher = (i) => { respondido = true; fecharFolha(); resolve(opcoes[i].valor); };
    quandoFecharFolha(() => { if (!respondido) resolve(null); });
  });
}

// Login com a conta da casa. Resolve { email, senha } ou null ("Agora não").
export function pedirLogin({ erro = "" } = {}) {
  return new Promise((resolve) => {
    let respondido = false;
    abrirFolha(`<h3>Entrar no painel</h3>
      <p class="lg-sub">Use a conta da casa (a do Firebase). Fica salva neste aparelho.</p>
      ${erro ? `<p class="erro">${esc(erro)}</p>` : ""}
      <form class="dialogo" onsubmit="event.preventDefault(); folha._entrar(this.email.value, this.senha.value)">
        <label class="casa-campo"><span>E-mail</span>
          <input name="email" type="email" autocomplete="username" required></label>
        <label class="casa-campo"><span>Senha</span>
          <input name="senha" type="password" autocomplete="current-password" required></label>
        <div class="dialogo-acoes">
          <button type="button" class="lg-secundario" onclick="folha.fechar()">Agora não</button>
          <button type="submit" class="lg-principal">Entrar</button>
        </div>
      </form>`, { centro: true });
    window.folha._entrar = (email, senha) => { respondido = true; fecharFolha(); resolve({ email: email.trim(), senha }); };
    quandoFecharFolha(() => { if (!respondido) resolve(null); });
    document.querySelector("#folha input[name=email]")?.focus();
  });
}

// Aviso simples com um botão (no lugar de alert).
export function avisar({ titulo, texto, botao = "Ok" }) {
  return new Promise((resolve) => {
    abrirFolha(`<h3>${esc(titulo)}</h3>
      <p class="lg-sub">${esc(texto)}</p>
      <div class="dialogo-acoes"><button class="lg-principal" onclick="folha.fechar()">${esc(botao)}</button></div>`, { centro: true });
    quandoFecharFolha(resolve);
  });
}

window.folha = { fechar: fecharFolha };
