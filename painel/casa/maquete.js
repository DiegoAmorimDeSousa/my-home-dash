// Maquete isométrica da casa (SVG em texto, sem DOM): estado de cada cômodo a
// partir dos itens da Casa e o desenho. Testado em tests/maquete.test.mjs.
import { PLANTA } from "./planta.js";
import { chaveComodo } from "./logica.js";
import { esc } from "../util.js";

export { PLANTA };

const porNome = new Map(PLANTA.comodos.flatMap((c) => c.nomes.map((n) => [chaveComodo(n), c.id])));
const aberto = (i) => !i.paiId && !i.feito;

// { porComodo: {id: {abertos, urgente, estado: ok|tem|urg}}, itens: {id: [item]}, fora: [{comodo, abertos}] }
export function estadoDosComodos(itens) {
  const porComodo = {}, lista = {};
  PLANTA.comodos.forEach((c) => { porComodo[c.id] = { abertos: 0, urgente: false, estado: "ok" }; lista[c.id] = []; });
  const fora = new Map();
  itens.filter(aberto).forEach((i) => {
    const chave = chaveComodo(i.comodo);
    if (!chave) return;
    const id = porNome.get(chave);
    if (!id) {
      const f = fora.get(chave) || { comodo: String(i.comodo).trim(), abertos: 0 };
      f.abertos++; fora.set(chave, f);
      return;
    }
    const e = porComodo[id];
    e.abertos++;
    e.urgente = e.urgente || i.urgencia === "urgente";
    e.estado = e.urgente ? "urg" : "tem";
    lista[id].push(i);
  });
  return { porComodo, itens: lista, fora: [...fora.values()].sort((a, b) => b.abertos - a.abertos) };
}

// ── Desenho: projeção dimétrica (x desce pra direita, y desce pra esquerda) ──
const A = 17 * Math.PI / 180, B = 56 * Math.PI / 180, S = 62, ALT = 0.55, ESP = 0.12;
const P = (x, y, z = 0) => [(x * Math.cos(A) - y * Math.cos(B)) * S, (x * Math.sin(A) + y * Math.sin(B) - z) * S];
const pts = (l) => l.map((p) => P(...p).map((n) => n.toFixed(1)).join(",")).join(" ");
const tom = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${[16, 8, 0].map((s) => Math.round(((n >> s) & 255) * f)).join(",")})`;
};
const profundidade = (x, y) => x * Math.sin(A) + y * Math.sin(B);

function caixa(x0, y0, x1, y1, h, topo, lado, z = 0) {
  const l = lado || topo, z1 = z + h;
  return `<polygon points="${pts([[x0, y1, z], [x1, y1, z], [x1, y1, z1], [x0, y1, z1]])}" fill="${tom(l, 0.84)}"/>`
    + `<polygon points="${pts([[x1, y0, z], [x1, y1, z], [x1, y1, z1], [x1, y0, z1]])}" fill="${tom(l, 0.7)}"/>`
    + `<polygon points="${pts([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])}" fill="${topo}"/>`;
}

// Paredes e móveis não mudam: desenhados uma vez, já em ordem (fundo → frente).
// As paredes vão em pedaços curtos pra essa ordem não errar.
let fixos = null;
function desenhoFixo() {
  if (fixos) return fixos;
  const blocos = [];
  for (const [x0, y0, x1, y1] of PLANTA.paredes) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.4));
    for (let i = 0; i < n; i++) {
      const ax = x0 + (x1 - x0) * i / n, ay = y0 + (y1 - y0) * i / n;
      const bx = x0 + (x1 - x0) * (i + 1) / n, by = y0 + (y1 - y0) * (i + 1) / n;
      const [cx0, cx1, cy0, cy1] = [Math.min(ax, bx) - ESP / 2, Math.max(ax, bx) + ESP / 2, Math.min(ay, by) - ESP / 2, Math.max(ay, by) + ESP / 2];
      blocos.push({ k: profundidade((cx0 + cx1) / 2, (cy0 + cy1) / 2), svg: caixa(cx0, cy0, cx1, cy1, ALT, "#fbfaf7", "#e9e4dc") });
    }
  }
  for (const [x0, y0, x1, y1, h, topo, lado, z] of PLANTA.moveis) {
    blocos.push({ k: profundidade((x0 + x1) / 2, (y0 + y1) / 2) + 0.01, svg: caixa(x0, y0, x1, y1, h, topo, lado, z || 0) });
  }
  blocos.sort((a, b) => a.k - b.k);
  const cantos = [...PLANTA.contorno.map(([x, y]) => P(x, y, 0)), ...PLANTA.contorno.map(([x, y]) => P(x, y, 1.95))];
  const xs = cantos.map((c) => c[0]), ys = cantos.map((c) => c[1]);
  const vb = [Math.min(...xs) - 20, Math.min(...ys) - 10, Math.max(...xs) - Math.min(...xs) + 40, Math.max(...ys) - Math.min(...ys) + 50];
  const sombra = `<polygon points="${pts(PLANTA.contorno.map(([x, y]) => [x + 0.15, y + 0.25]))}" fill="#0b0c1a" opacity=".55"/>`;
  fixos = { vb: vb.map((n) => n.toFixed(0)).join(" "), sombra, blocos: `<g pointer-events="none">${blocos.map((b) => b.svg).join("")}</g>` };
  return fixos;
}

const PISO = { ok: "#ece6dc", tem: "#f3cf93", urg: "#f6a3a8" };
const PINO = { tem: "#ffb547", urg: "#ff6f7d" };

// porComodo: o de estadoDosComodos. sel: id do cômodo destacado (ou null).
export function svgMaquete(porComodo, { sel = null } = {}) {
  const f = desenhoFixo();
  const pisos = PLANTA.comodos.map((c) => {
    const [x0, y0, x1, y1] = c.r, e = porComodo[c.id]?.estado || "ok";
    const quad = pts([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    return `<g class="mq-comodo${sel === c.id ? " sel" : ""}" data-id="${c.id}" tabindex="0" role="button" aria-label="${esc(c.rotulo)}">`
      + `<polygon class="mq-piso" points="${quad}" fill="${PISO[e]}"/><polygon class="mq-contorno" points="${quad}" fill="none"/></g>`;
  }).join("");
  const nomes = PLANTA.comodos.map((c) => {
    const [x0, y0, x1, y1] = c.r, [lx, ly] = P((x0 + x1) / 2, (y0 + y1) / 2);
    const w = c.rotulo.length * 12 + 26;
    return `<rect x="${(lx - w / 2).toFixed(1)}" y="${(ly - 4).toFixed(1)}" width="${w.toFixed(1)}" height="34" rx="17" fill="#16182b" opacity=".82"/>`
      + `<text x="${lx.toFixed(1)}" y="${(ly + 20).toFixed(1)}" text-anchor="middle" class="mq-nome">${esc(c.rotulo)}</text>`;
  }).join("");
  const pinos = PLANTA.comodos.filter((c) => porComodo[c.id]?.abertos).map((c) => {
    const [x0, y0, x1, y1] = c.r, e = porComodo[c.id];
    const [cx, cy] = P((x0 + x1) / 2, (y0 + y1) / 2), [, ty] = P((x0 + x1) / 2, (y0 + y1) / 2, 1.5);
    const cor = PINO[e.estado];
    return `<line x1="${cx.toFixed(1)}" y1="${(cy - 2).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(ty + 22).toFixed(1)}" stroke="${cor}" stroke-width="3.5"/>`
      + `<circle cx="${cx.toFixed(1)}" cy="${ty.toFixed(1)}" r="24" fill="${cor}" stroke="#16182b" stroke-width="4"/>`
      + `<text x="${cx.toFixed(1)}" y="${(ty + 8.5).toFixed(1)}" text-anchor="middle" class="mq-num">${e.abertos}</text>`;
  }).join("");
  return `<svg class="mq-svg" viewBox="${f.vb}" role="img" aria-label="Maquete da casa">${f.sombra}${pisos}${f.blocos}`
    + `<g pointer-events="none">${nomes}${pinos}</g></svg>`;
}
