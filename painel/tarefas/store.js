// ─────────────────────────────────────────────────────────────────────────
// STORE — tarefas, log de conclusão, boss e troféus num único documento do
// Firestore (tarefas/estado), compartilhado entre todos os aparelhos.
//
// Como funciona:
//   - iniciarStore() faz login, abre um onSnapshot no documento e só resolve
//     quando o primeiro dado chega. Depois disso todas as leituras são
//     síncronas (vêm do cache em memória, sempre atualizado pelo snapshot).
//   - onStoreChange(fn) avisa quando o documento muda (aqui ou em outro
//     aparelho) — substitui os "pings" via postMessage entre iframes.
//   - Gravações mexem só no campo que mudou (log.dia.dono.tarefa, tasks,
//     boss...). O que pode colidir entre dois aparelhos ao mesmo tempo (vida
//     do boss, virada do dia) vai numa transação.
//
// Migração: na primeira vez que um aparelho que tem tarefas no localStorage
// antigo abre o painel e o banco ainda está vazio, as tarefas locais sobem
// pro banco. O localStorage não é apagado (fica de backup).
// ─────────────────────────────────────────────────────────────────────────
import {
    db, entrar, doc, onSnapshot, setDoc, updateDoc, runTransaction, deleteField,
} from '../../shared/firebase.js';
import { DOIS, recargaDaVirada } from './logica.js';

const STORAGE_KEY = 'myhomedash_tarefas_v1'; // só pra migração do formato antigo
const REF = doc(db, 'tarefas', 'estado');

// ─── NÍVEIS DE DANO (pré-definidos, mas dá pra usar qualquer número) ───────
export const DANO_PRESETS = [
    { dano: 15,  nome: 'Trivial',   cls: 'trivial' },
    { dano: 30,  nome: 'Baixa',     cls: 'baixa'   },
    { dano: 55,  nome: 'Média',     cls: 'media'   },
    { dano: 80,  nome: 'Alta',      cls: 'alta'    },
    { dano: 120, nome: 'Muito Alta',cls: 'muitoalta' },
    { dano: 180, nome: 'Épica',     cls: 'epica'   },
];

const ICON_POR_TIER = { trivial:'·', baixa:'✦', media:'🗡', alta:'⚔', muitoalta:'☠', epica:'💀' };

export function tierFor(dano) {
    if (dano >= 160) return 'epica';
    if (dano >= 100) return 'muitoalta';
    if (dano >= 70)  return 'alta';
    if (dano >= 42)  return 'media';
    if (dano >= 20)  return 'baixa';
    return 'trivial';
}

export function dmgInfoFor(dano) {
    const d = Number(dano) || 30;
    const cls = tierFor(d);
    return { dano: d, cls, label: `${ICON_POR_TIER[cls]} ${d} DMG` };
}

// ─── HELPERS DE DATA (yyyy-mm-dd local, sem fuso) ─────────────────────────
export function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function shiftDay(baseStr, days) { return dateStrOffset(baseStr, days); }
function dateStrOffset(baseStr, days) {
    const [y, m, d] = baseStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + days);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

// ─── ESTADO / PERSISTÊNCIA ──────────────────────────────────────────────────
function defaultState() {
    return {
        version: 3,
        owners: ['Diego', 'Beatriz'],
        tasks: { Diego: [], Beatriz: [], [DOIS]: [] },
        log: {},                                    // log[data][dono] = { [taskId]: true }
        boss: { current: null, trofeus: [] },
        lastRolloverDate: todayStr(),
    };
}

function normalizar(parsed) {
    const base = defaultState();
    return {
        ...base,
        ...parsed,
        tasks: { ...base.tasks, ...(parsed.tasks || {}) },
        boss:  { ...base.boss,  ...(parsed.boss  || {}) },
        log:   parsed.log || {},
    };
}

let cache = null;
const ouvintes = new Set();
let inicio = null;

function temTarefas(st) {
    return !!st && Object.values(st.tasks || {}).some(l => (l || []).length);
}

function lerLocalAntigo() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? normalizar(JSON.parse(raw)) : null;
    } catch { return null; }
}

// Sobe o localStorage antigo pro banco se o banco ainda não tem tarefas.
// Transação pra dois aparelhos não migrarem ao mesmo tempo.
async function migrarSePreciso(remoto) {
    const local = lerLocalAntigo();
    if (temTarefas(remoto)) return false;
    if (!temTarefas(local)) {
        if (!remoto) await setDoc(REF, defaultState());
        return !remoto;
    }
    await runTransaction(db, async (tx) => {
        const snap = await tx.get(REF);
        if (snap.exists() && temTarefas(snap.data())) return;
        const { spawning, ...boss } = local.boss || {};
        tx.set(REF, { ...local, boss, version: 3, migradoEm: new Date().toISOString() });
    });
    console.info('Tarefas do localStorage migradas pro Firestore.');
    return true;
}

// Login + primeira leitura. Pode ser chamado várias vezes (reaproveita).
export function iniciarStore() {
    if (inicio) return inicio;
    inicio = (async () => {
        await entrar();
        await new Promise((resolve, reject) => {
            let primeiro = true;
            let migrando = false;
            onSnapshot(REF, async (snap) => {
                const remoto = snap.exists() ? normalizar(snap.data()) : null;
                if (primeiro && !migrando && !temTarefas(remoto)) {
                    migrando = true;
                    try {
                        if (await migrarSePreciso(remoto)) return; // o próximo snapshot traz o dado
                    } catch (e) { primeiro = false; reject(e); return; }
                }
                cache = remoto || defaultState();
                if (primeiro) { primeiro = false; resolve(); }
                ouvintes.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
            }, (err) => { if (primeiro) { primeiro = false; reject(err); } else console.error(err); });
        });
    })();
    return inicio;
}

// Chamado sempre que o documento muda (aqui ou em outro aparelho).
export function onStoreChange(fn) {
    ouvintes.add(fn);
    return () => ouvintes.delete(fn);
}

function load() {
    if (!cache) throw new Error('store não iniciado — chame iniciarStore() antes');
    return cache;
}

// Grava só os campos de topo indicados (o snapshot local já atualiza a tela).
function salvarCampos(campos) {
    const state = load();
    const dados = {};
    campos.forEach(c => { dados[c] = state[c]; });
    return updateDoc(REF, dados).catch(e => console.error('Erro ao salvar tarefas:', e));
}

// Lê o boss/estado dentro de uma transação e aplica fn(estado) → campos a gravar.
// Depois de confirmar, aplica os mesmos campos no cache — transação não tem
// atualização otimista, e quem chamou pode ler o estado logo em seguida.
async function transacao(fn) {
    let gravados = null;
    const retorno = await runTransaction(db, async (tx) => {
        const snap = await tx.get(REF);
        const state = normalizar(snap.exists() ? snap.data() : defaultState());
        const { campos, retorno } = fn(state) || {};
        gravados = campos && Object.keys(campos).length ? campos : null;
        if (gravados) tx.update(REF, gravados);
        return retorno;
    });
    if (gravados && cache) {
        Object.entries(gravados).forEach(([caminho, valor]) => {
            const partes = caminho.split('.');
            let alvo = cache;
            partes.slice(0, -1).forEach(p => { alvo = alvo[p] = alvo[p] || {}; });
            alvo[partes[partes.length - 1]] = valor;
        });
        ouvintes.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
    }
    return retorno;
}

function uid() {
    return 't_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ─── TAREFAS (CRUD) ─────────────────────────────────────────────────────────
export function getOwners() {
    return [...load().owners];
}

export function getTasks(owner) {
    const state = load();
    return [...(state.tasks[owner] || [])];
}

// destino: "Diego" | "Beatriz" | "cada" (cópias com o mesmo id nas duas
// listas, cada um conclui a sua) | "Dois" (uma tarefa só, qualquer um faz).
export function addTask(destino, { nome, hora, dano, repete }) {
    const state = load();
    const alvos = destino === 'cada' ? [...state.owners] : [destino];
    if (!alvos.every(o => state.tasks[o])) return null;

    const task = {
        id: uid(),
        nome: (nome || '').trim(),
        hora: (hora || '').trim(),
        dano: Number(dano) || 30,
        donos: destino === DOIS ? [DOIS] : alvos,
        criadoEm: todayStr(),
    };
    if (repete && repete.tipo !== 'diaria') task.repete = repete;
    alvos.forEach(o => { state.tasks[o].push({ ...task }); });
    salvarCampos(['tasks']);
    return task;
}

// Altera nome/hora/dano/repetição em todas as cópias com esse id.
// repete null (ou diária) volta a ser diária.
export function editTask(id, { nome, hora, dano, repete }) {
    const state = load();
    Object.keys(state.tasks).forEach(lista => {
        state.tasks[lista] = (state.tasks[lista] || []).map(t => {
            if (t.id !== id) return t;
            const nova = { ...t, nome: (nome || '').trim() || t.nome, hora: (hora || '').trim(), dano: Number(dano) || t.dano };
            if (repete && repete.tipo !== 'diaria') nova.repete = repete; else delete nova.repete;
            return nova;
        });
    });
    salvarCampos(['tasks']);
}

// Remove a tarefa pelo id em TODAS as listas onde ela aparece (se for
// compartilhada, sai dos dois de uma vez — é a mesma tarefa).
export function removeTask(taskId) {
    const state = load();
    Object.keys(state.tasks).forEach(o => {
        state.tasks[o] = (state.tasks[o] || []).filter(t => t.id !== taskId);
    });
    salvarCampos(['tasks']);
}

// ─── LOG DE CONCLUSÃO (por dia, por pessoa) ─────────────────────────────────
export function isTaskDone(lista, taskId, dia = todayStr()) {
    const d = load().log[dia];
    return !!(d && d[lista] && d[lista][taskId]);
}

// Nas listas pessoais grava true; na dos dois grava quem fez e a hora.
export function setTaskDone(lista, taskId, done, dia = todayStr(), por = null) {
    const state = load();
    const agora = new Date();
    const valor = lista === DOIS
        ? { por, hora: `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}` }
        : true;
    if (!state.log[dia]) state.log[dia] = {};
    if (!state.log[dia][lista]) state.log[dia][lista] = {};
    if (done) state.log[dia][lista][taskId] = valor;
    else delete state.log[dia][lista][taskId];
    // Só o caminho exato — dois aparelhos marcando tarefas diferentes não se atropelam.
    return updateDoc(REF, { [`log.${dia}.${lista}.${taskId}`]: done ? valor : deleteField() })
        .catch(e => console.error('Erro ao marcar tarefa:', e));
}

// ─── BOSS ───────────────────────────────────────────────────────────────────
function totalDanoPossivelDoDia(state) {
    let total = 0;
    Object.values(state.tasks).forEach(lista => {
        (lista || []).forEach(t => { total += Number(t.dano) || 30; });
    });
    return total || 100;
}

function randomBossHp(totalDano) {
    const piso = 800 + Math.random() * 400;     // 800–1200 de base, sempre
    const escalaComTarefas = totalDano * (0.8 + Math.random() * 0.6); // cresce mais se vocês cadastrarem mais tarefas
    return Math.round(piso + escalaComTarefas);
}

function randomPokemonId() {
    // Gerações 1–8 (id 1–898): faixa com sprite garantido na PokeAPI
    return 1 + Math.floor(Math.random() * 898);
}

async function fetchPokemonFlavor(id) {
    const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${id}`);
    if (!res.ok) throw new Error('pokeapi falhou');
    const poke = await res.json();
    const sprite =
        poke.sprites?.versions?.['generation-v']?.['black-white']?.animated?.front_default ||
        poke.sprites?.front_default || '';
    return {
        nome: poke.name.toUpperCase(),
        sprite,
        tipos: poke.types.map(t => t.type.name),
        altura: poke.height,
        peso: poke.weight,
    };
}

const NOMES_SALA = [
    'Torre da Procrastinação', 'Câmara das Tarefas Infinitas', 'Covil do Adiamento Eterno',
    'Salão dos Compromissos Esquecidos', 'Labirinto da Rotina', 'Fortaleza da Disciplina',
    'Abismo do "Depois Eu Faço"', 'Arena da Consistência', 'Cripta do Último Minuto', 'Bastião do Foco',
];

// Garante que existe um boss. O Pokémon é sorteado fora da transação (fetch
// na PokeAPI); a transação só grava se ninguém (outro iframe ou aparelho)
// tiver criado um boss nesse meio-tempo.
export async function ensureBoss() {
    const state = load();
    if (state.boss.current) return state.boss.current;

    const vidaMaxima = randomBossHp(totalDanoPossivelDoDia(state));
    let pokemonId = randomPokemonId();
    let flavor;
    try {
        flavor = await fetchPokemonFlavor(pokemonId);
    } catch (e) {
        pokemonId = 25; // fallback: Pikachu, sempre disponível
        try { flavor = await fetchPokemonFlavor(pokemonId); }
        catch (e2) { flavor = { nome: 'DESCONHECIDO', sprite: '', tipos: [], altura: 0, peso: 0 }; }
    }

    return transacao((st) => {
        if (st.boss.current) return { retorno: st.boss.current };
        const novo = {
            pokemonId, salaId: st.boss.trofeus.length + 1,
            salaNome: NOMES_SALA[Math.floor(Math.random() * NOMES_SALA.length)],
            vidaMaxima, vidaAtual: vidaMaxima, criadoEm: todayStr(),
            ...flavor,
        };
        return { campos: { 'boss.current': novo }, retorno: novo };
    });
}

export function getBossState() {
    return load().boss.current;
}

export function getTrofeus() {
    return [...load().boss.trofeus];
}

// Soma delta na vida do boss (negativo = dano), dentro de uma transação.
// Se o boss já está com 0 de vida (derrota em andamento) não revive.
async function mudarVida(delta) {
    await ensureBoss();
    return transacao((st) => {
        const boss = st.boss.current;
        if (!boss) return { retorno: null };
        if (delta > 0 && boss.vidaAtual <= 0) return { retorno: boss };
        const vida = Math.max(0, Math.min(boss.vidaMaxima, boss.vidaAtual + delta));
        return { campos: { 'boss.current.vidaAtual': vida }, retorno: { ...boss, vidaAtual: vida } };
    });
}

// Aplica dano; NÃO troca de boss automaticamente — quem decide o momento de
// avançar de sala é a UI (depois de tocar a animação de derrota).
export async function applyDamageToBoss(dano) {
    const boss = await mudarVida(-dano);
    return { derrotado: !!boss && boss.vidaAtual <= 0, boss };
}

// Desmarcar uma tarefa devolve o dano que ela tinha causado.
export async function healBoss(amount) {
    return mudarVida(amount);
}

// Chamado pela UI depois da animação de derrota. Se mais de uma tela estiver
// mostrando a derrota, só a primeira sobe o troféu (confere a sala).
export async function avancarProximoBoss() {
    const salaVista = load().boss.current?.salaId;
    await transacao((st) => {
        const atual = st.boss.current;
        if (!atual || atual.salaId !== salaVista || atual.vidaAtual > 0) return {};
        return { campos: {
            'boss.trofeus': [{ ...atual, derrotadoEm: todayStr() }, ...st.boss.trofeus],
            'boss.current': null,
        } };
    });
    return ensureBoss();
}

// ─── ROLLOVER DIÁRIO ────────────────────────────────────────────────────────
// Tarefas diárias/semanais não concluídas num dia que se encerrou recarregam
// o boss (regra em logica.js: dos dois uma vez, intervalos nunca). Em
// transação: se dois aparelhos abrirem juntos na virada, só um recarrega.
export async function processRollover() {
    const hoje = todayStr();
    if (load().lastRolloverDate >= hoje) return false;
    await ensureBoss();
    return transacao((state) => {
        const de = state.lastRolloverDate;
        if (!de || de >= hoje) return { retorno: false };
        const recarga = recargaDaVirada(state, de, hoje);
        const campos = { lastRolloverDate: hoje };
        const boss = state.boss.current;
        if (boss && recarga > 0) {
            campos['boss.current.vidaAtual'] = Math.min(boss.vidaMaxima, boss.vidaAtual + recarga);
        }
        return { campos, retorno: true };
    });
}

export function exportState() {
    return load();
}
