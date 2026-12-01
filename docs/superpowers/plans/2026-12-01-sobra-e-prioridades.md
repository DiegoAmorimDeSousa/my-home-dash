# Sobra e prioridades Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Sobra do mês, valor estimado nos itens, card "Dá pra comprar?" em Contas do mês e bloco "Casa" no Início.

**Architecture:** Regras puras novas em `painel/casa/logica.js`; o Início (`painel/app.js`) e Contas do mês (`modulos/financas/js/orcamento/`) importam de lá.

**Tech Stack:** JS puro, Firestore, `node --test tests/*.test.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-01-sobra-e-prioridades-design.md`

## Global Constraints

- Sobra = `salarios.Diego.salario + salarios.Beatriz.salario − Σ contas[].valor`; sem documento → `null`.
- Só itens de topo abertos entram (subitens e feitos não).
- Ordem de urgência: urgente, logo, sem, quando_der.

## Review Focus

- `valorEstimado` vazio, 0 ou texto: tratado como sem valor.
- Mês sem documento de orçamento: aviso, sem "cabe".
- Sobra negativa: tudo com valor vira "Faltam".

---

### Task 1: Regras puras

**Files:** Modify `painel/casa/logica.js`; Test `tests/casa-logica.test.mjs`

**Produces:**
- `sobraDoMes(orc) -> number|null`
- `comprasPossiveis(itens, sobra) -> { cabem: Item[], faltam: { item, falta }[], semValor: Item[] }`; com `sobra === null`, `cabem` e `faltam` vazios e todos os itens em `semValor` (a tela mostra o aviso de configurar o mês).
- `prioridadesCasa(itens, n) -> Item[]`

- [ ] Testes: sobra com contas e sem documento; sobra ignora extras; cabe/faltam/sem valor (inclui 0, "", null); sobra negativa; sobra null; prioridades por urgência e criação, ignora feitos e subitens.
- [ ] Ver falhar; implementar; ver passar; commit.

### Task 2: Valor estimado na Casa

**Files:** Modify `painel/casa/tela.js`, `painel/casa/dados.js` (default `valorEstimado: null`)

- [ ] Campo "Valor estimado" (number, opcional) na folha de edição; grava número > 0 ou `null`.
- [ ] Linha do item aberto mostra `~R$ X`.
- [ ] Verificar no navegador; commit.

### Task 3: Início — bloco Casa

**Files:** Modify `painel/app.js`, `index.html`, `painel/painel.css`

- [ ] Ouvir `orcamento/m-AAAA-MM` do mês atual; bloco mostra sobra, linha de cômodos (top 3) e até 3 prioridades com selo, cômodo e "cabe"/valor.
- [ ] Screenshot 1280×800 sem cortes; commit.

### Task 4: Card "Dá pra comprar?"

**Files:** Modify `modulos/financas/js/main.js`, `modulos/financas/js/orcamento/orcamento.js`, `modulos/financas/financas.html`, `modulos/financas/financas.css`

- [ ] Ouvir `itens`; card dentro de `#view-contas` usando o mês na tela.
- [ ] Screenshot; commit; push.
