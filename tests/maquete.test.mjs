import { test } from "node:test";
import assert from "node:assert/strict";
import { PLANTA, estadoDosComodos, svgMaquete } from "../painel/casa/maquete.js";

const it = (comodo, extra = {}) => ({ id: Math.random().toString(36).slice(2), titulo: "x", comodo, feito: false, paiId: null, urgencia: null, ...extra });

test("estadoDosComodos: conta abertos de topo por cômodo, sem acento/maiúscula, jantar é sala", () => {
  const { porComodo, fora } = estadoDosComodos([
    it("Cozinha"), it("cozinha "), it("Escritorio"), it("Jantar"), it("Sala", { urgencia: "urgente" }),
    it("Cozinha", { feito: true }), it("Cozinha", { paiId: "p" }), it(""), it("Garagem"), it("garagem"),
  ]);
  assert.deepEqual(porComodo.cozinha, { abertos: 2, urgente: false, estado: "tem" });
  assert.deepEqual(porComodo.escritorio, { abertos: 1, urgente: false, estado: "tem" });
  assert.deepEqual(porComodo.sala, { abertos: 2, urgente: true, estado: "urg" });
  assert.deepEqual(porComodo.quarto, { abertos: 0, urgente: false, estado: "ok" });
  assert.deepEqual(fora, [{ comodo: "Garagem", abertos: 2 }]);
});

test("itensDoComodo via estadoDosComodos: devolve os itens de cada cômodo da maquete", () => {
  const a = it("Banheiro"), b = it("banheiro", { urgencia: "urgente" });
  const { itens } = estadoDosComodos([a, b, it("Quarto")]);
  assert.deepEqual(itens.banheiro.map((i) => i.id).sort(), [a.id, b.id].sort());
});

test("svgMaquete: um cômodo tocável por cômodo da planta, pino com o número e o selecionado marcado", () => {
  const { porComodo } = estadoDosComodos([it("Cozinha"), it("Cozinha"), it("Cozinha")]);
  const svg = svgMaquete(porComodo, { sel: "quarto" });
  for (const c of PLANTA.comodos) assert.match(svg, new RegExp(`data-id="${c.id}"`));
  assert.match(svg, />3<\/text>/);
  assert.match(svg, /class="mq-comodo sel" data-id="quarto"/);
  assert.match(svg, /^<svg[^>]+viewBox="/);
});
