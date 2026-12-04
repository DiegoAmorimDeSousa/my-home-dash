// Golpe no boss (tremida + "−N") e derrota: o painel está sempre aberto, então
// é ele quem mostra a derrota e sobe o troféu, em qualquer aba.
import { onStoreChange, getBossState, avancarProximoBoss } from "./store.js";
import { esc } from "../util.js";

const DURACAO_DERROTA_MS = 3000;

export function golpe(el, dano) {
  if (!el) return;
  el.classList.remove("golpe");
  void el.offsetWidth; // reinicia a animação
  el.classList.add("golpe");
  setTimeout(() => el.classList.remove("golpe"), 600);
  const r = el.getBoundingClientRect();
  if (!dano || !r.width) return; // sem número (só tremida) ou escondido (outra aba)
  const n = document.createElement("div");
  n.className = "golpe-numero";
  n.textContent = `−${dano}`;
  n.style.left = `${r.left + r.width / 2}px`;
  n.style.top = `${r.top + r.height / 3}px`;
  document.body.appendChild(n);
  setTimeout(() => n.remove(), 1200);
}

export function mostrarDerrota(boss) {
  const el = document.getElementById("derrota");
  if (!el || !boss) return Promise.resolve();
  el.innerHTML = `<div class="derrota-cartao">
    ${boss.sprite ? `<img src="${esc(boss.sprite)}" alt="">` : ""}
    <div class="derrota-nome">${esc((boss.nome || "").toLowerCase())}</div>
    <div class="derrota-texto">derrotado!</div>
    <div class="derrota-sala">Sala ${boss.salaId} vencida · vem aí o próximo</div>
  </div>`;
  el.classList.add("ativa");
  return new Promise((resolve) => setTimeout(() => {
    el.classList.remove("ativa");
    el.innerHTML = "";
    resolve();
  }, DURACAO_DERROTA_MS));
}

export function vigiarBoss() {
  let ultima = null;          // { salaId, vidaAtual } da última vez que olhamos
  let derrotaMostrada = null; // salaId cuja derrota já foi mostrada aqui
  let golpeAte = 0;           // o snapshot do servidor redesenha o sprite logo depois: reaplica a tremida
  const sprites = () => document.querySelectorAll(".tf-boss-sprite, #boss-mini img");
  const olhar = async () => {
    const b = getBossState();
    if (!b) return;
    if (ultima && ultima.salaId === b.salaId && b.vidaAtual < ultima.vidaAtual) {
      const dano = ultima.vidaAtual - b.vidaAtual;
      sprites().forEach((img) => golpe(img, dano));
      golpeAte = Date.now() + 1500;
    } else if (Date.now() < golpeAte) {
      sprites().forEach((img) => { if (!img.classList.contains("golpe")) golpe(img, 0); });
    }
    ultima = { salaId: b.salaId, vidaAtual: b.vidaAtual };
    if (b.vidaAtual <= 0 && derrotaMostrada !== b.salaId) {
      derrotaMostrada = b.salaId;
      await mostrarDerrota(b);
      try { await avancarProximoBoss(); }
      catch (e) { console.error("Próximo boss:", e); derrotaMostrada = null; } // tenta de novo na próxima mudança
    }
  };
  onStoreChange(olhar);
  olhar();
}
