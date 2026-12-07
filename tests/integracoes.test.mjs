import { test } from "node:test";
import assert from "node:assert/strict";
import { AGENDA, horarioPrevisto, saudeAgenda } from "../painel/integracoes/agenda.js";
import { INTEGRACOES, vencimentosDe } from "../painel/integracoes/lista.js";

const run = (criado, conclusion = "success", event = "workflow_dispatch", status = "completed") =>
  ({ created_at: criado, conclusion, event, status, html_url: "u" });
const de = (r, id) => r.find((x) => x.id === id);

test("AGENDA: os 3 lembretes do cron-job.org em UTC (Brasília = UTC-3)", () => {
  assert.deepEqual(AGENDA.map((a) => [a.id, a.cron]), [
    ["ontem", "0 15 * * *"], ["hoje", "0 1 * * *"], ["futebol", "0 13 * * 0,1,4"],
  ]);
});

test("saudeAgenda: ok quando houve envio até 15 min depois do horário", () => {
  // segunda 07/12 21:00 BRT = 08/12 00:00 UTC
  const agora = new Date("2026-12-08T00:00:00Z");
  const r = saudeAgenda([run("2026-12-07T15:00:40Z"), run("2026-12-07T13:01:00Z")], agora);
  assert.equal(de(r, "ontem").estado, "ok");
  assert.equal(de(r, "futebol").estado, "ok");
  assert.equal(de(r, "hoje").estado, "faltou"); // domingo 22:00 (07/12 01:00 UTC) sem envio
  assert.equal(de(r, "hoje").previsto.toISOString(), "2026-12-07T01:00:00.000Z");
});

test("saudeAgenda: falhou, rodando, aguardando e ignora envio fora da janela ou de outro tipo", () => {
  const agora = new Date("2026-12-07T15:05:00Z");
  const r = saudeAgenda([
    run("2026-12-07T01:00:30Z", "failure"),
    run("2026-12-06T13:20:00Z"),                              // 20 min depois: fora da janela
    run("2026-12-07T13:00:10Z", null, "schedule"),            // agendamento antigo do GitHub não conta
  ], agora);
  assert.equal(de(r, "hoje").estado, "falhou");
  assert.equal(de(r, "ontem").estado, "aguardando");          // 12:00 foi há 5 min
  assert.equal(de(r, "futebol").estado, "faltou");
  const rodando = saudeAgenda([run("2026-12-07T15:00:20Z", null, "workflow_dispatch", "in_progress")], new Date("2026-12-07T15:01:00Z"));
  assert.equal(de(rodando, "ontem").estado, "rodando");
});

test("horarioPrevisto continua igual (usado pelo envio)", () => {
  assert.equal(horarioPrevisto("7 1 * * *", new Date("2026-12-06T08:42:00Z")).toISOString(), "2026-12-06T01:07:00.000Z");
});

test("vencimentosDe: tira os segredos com data da lista de integrações", () => {
  const v = vencimentosDe(INTEGRACOES);
  assert.ok(v.some((x) => x.vence === "2027-03-07" && /token/i.test(x.nome) && x.como));
  assert.ok(v.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.vence)));
});

test("INTEGRACOES: todo card tem id, nome, papel e links válidos; nenhum segredo com valor", () => {
  for (const i of INTEGRACOES) {
    assert.ok(i.id && i.nome && i.papel, i.id);
    assert.match(i.icone || "", /^https:\/\//, `${i.id} sem ícone`);
    for (const l of i.links || []) assert.match(l.url, /^https:\/\//, i.id);
    for (const s of i.segredos || []) {
      assert.ok(s.nome && s.onde, i.id);
      assert.equal(s.valor, undefined);
    }
  }
});
