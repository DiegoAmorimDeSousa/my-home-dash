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
} from '../../../shared/firebase.js';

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
function diasEntre(a, b) {
    const da = new Date(a + 'T00:00:00');
    const db = new Date(b + 'T00:00:00');
    return Math.round((db - da) / 86400000);
}

// ─── ESTADO / PERSISTÊNCIA ──────────────────────────────────────────────────
function defaultState() {
    return {
        version: 3,
        owners: ['Diego', 'Beatriz'],
        tasks: { Diego: [], Beatriz: [] },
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

// owners: array com 1 ou 2 nomes — cria a MESMA tarefa (mesmo id) em cada
// lista escolhida, marcada como "compartilhada" se for mais de uma pessoa.
// Cada pessoa continua concluindo (e batendo no boss) de forma independente.
export function addTask(owners, { nome, hora, dano }) {
    const state = load();
    const alvos = (owners || []).filter(o => state.tasks[o]);
    if (!alvos.length) return null;

    const id = uid();
    const task = {
        id,
        nome: (nome || '').trim(),
        hora: (hora || '').trim(),
        dano: Number(dano) || 30,
        donos: alvos,
    };
    alvos.forEach(o => { state.tasks[o].push({ ...task }); });
    salvarCampos(['tasks']);
    return task;
}

// Remove a tarefa pelo id em TODAS as listas onde ela aparece (se for
// compartilhada, sai dos dois de uma vez — é a mesma tarefa).
export function removeTask(taskId) {
    const state = load();
    state.owners.forEach(o => {
        state.tasks[o] = (state.tasks[o] || []).filter(t => t.id !== taskId);
    });
    salvarCampos(['tasks']);
}

// ─── LOG DE CONCLUSÃO (por dia, por pessoa) ─────────────────────────────────
export function isTaskDone(owner, taskId, dia = todayStr()) {
    const state = load();
    const d = state.log[dia];
    return !!(d && d[owner] && d[owner][taskId]);
}
export function isTaskDoneToday(owner, taskId) {
    return isTaskDone(owner, taskId, todayStr());
}

export function setTaskDone(owner, taskId, done, dia = todayStr()) {
    const state = load();
    if (!state.log[dia]) state.log[dia] = {};
    if (!state.log[dia][owner]) state.log[dia][owner] = {};
    if (done) state.log[dia][owner][taskId] = true;
    else delete state.log[dia][owner][taskId];
    // Só o caminho exato — dois aparelhos marcando tarefas diferentes não se atropelam.
    return updateDoc(REF, { [`log.${dia}.${owner}.${taskId}`]: done ? true : deleteField() })
        .catch(e => console.error('Erro ao marcar tarefa:', e));
}

// Quantas tarefas da pessoa foram feitas em um dia específico.
export function countDay(owner, dia = todayStr()) {
    const state = load();
    const tasks = state.tasks[owner] || [];
    const doneMap = (state.log[dia] && state.log[dia][owner]) || {};
    return { feitas: tasks.filter(t => doneMap[t.id]).length, total: tasks.length };
}

// ─── BOSS ───────────────────────────────────────────────────────────────────
function totalDanoPossivelDoDia(state) {
    let total = 0;
    state.owners.forEach(o => {
        (state.tasks[o] || []).forEach(t => { total += Number(t.dano) || 30; });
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
// Tarefas não concluídas em um dia que se encerrou recarregam o boss no
// valor do dano que dariam. Processa em loop caso o painel fique dias sem
// ser aberto (ex: viagem de fim de semana). Em transação: se dois aparelhos
// abrirem juntos na virada, só um recarrega.
export async function processRollover() {
    const hoje = todayStr();
    if (load().lastRolloverDate >= hoje) return false;
    await ensureBoss();
    return transacao((state) => {
        let cursor = state.lastRolloverDate;
        if (!cursor || cursor >= hoje) return { retorno: false };
        let danoFalhado = 0;
        let seguranca = 0;
        while (cursor < hoje && seguranca < 60) {
            state.owners.forEach(o => {
                const doneMap = (state.log[cursor] && state.log[cursor][o]) || {};
                (state.tasks[o] || []).forEach(t => {
                    if (!doneMap[t.id]) danoFalhado += Number(t.dano) || 30;
                });
            });
            cursor = dateStrOffset(cursor, 1);
            seguranca++;
        }
        const campos = { lastRolloverDate: hoje };
        const boss = state.boss.current;
        if (boss && danoFalhado > 0) {
            campos['boss.current.vidaAtual'] = Math.min(boss.vidaMaxima, boss.vidaAtual + danoFalhado);
        }
        return { campos, retorno: true };
    });
}

// ─── ANALYTICS / DASHBOARD ──────────────────────────────────────────────────
// Estatística POR TAREFA: em quantos dos últimos N dias cada tarefa foi
// concluída. Serve pra responder "como tá indo o 'não comer lanche'?" —
// quanto maior o percentual, mais dias a tarefa foi cumprida.
export function computeTaskStats(owner, dias = 30) {
    const state = load();
    const tasks = state.tasks[owner] || [];
    const hoje = todayStr();

    // monta a lista de datas da janela (inclui hoje)
    const janela = [];
    for (let i = dias - 1; i >= 0; i--) janela.push(dateStrOffset(hoje, -i));

    return tasks.map((t) => {
        let feitas = 0;
        janela.forEach((data) => {
            const doneMap = (state.log[data] && state.log[data][owner]) || {};
            if (doneMap[t.id]) feitas++;
        });
        const pct = dias > 0 ? Math.round((feitas / dias) * 100) : 0;
        return {
            id: t.id,
            nome: t.nome,
            dano: Number(t.dano) || 30,
            feitas,
            dias,
            pct,
        };
    }).sort((a, b) => b.pct - a.pct);
}

export function computeStats(owner) {
    const state = load();
    const tasks = state.tasks[owner] || [];
    const hoje = todayStr();
    const hojeDone = (state.log[hoje] && state.log[hoje][owner]) || {};
    const dT = tasks.length;
    const dH = tasks.filter(t => hojeDone[t.id]).length;

    const freq = {};
    const ultimaData = {};
    const diasOrdenados = Object.keys(state.log).sort();
    const diasComContagem = [];

    diasOrdenados.forEach(date => {
        const doneMap = (state.log[date] && state.log[date][owner]) || {};
        const doneIds = Object.keys(doneMap).filter(id => doneMap[id]);
        doneIds.forEach(id => {
            freq[id] = (freq[id] || 0) + 1;
            if (!ultimaData[id] || date > ultimaData[id]) ultimaData[id] = date;
        });
        diasComContagem.push({ date, count: doneIds.length });
    });
    if (!diasComContagem.length || diasComContagem[diasComContagem.length - 1].date !== hoje) {
        diasComContagem.push({ date: hoje, count: dH });
    }

    let topTask = null, topCount = 0;
    tasks.forEach(t => { if ((freq[t.id] || 0) > topCount) { topCount = freq[t.id]; topTask = t; } });

    let negligTask = null, negligDias = -1;
    tasks.forEach(t => {
        const ultima = ultimaData[t.id];
        const dias = ultima ? diasEntre(ultima, hoje) : 9999;
        if (dias > negligDias) { negligDias = dias; negligTask = t; }
    });

    const seteDiasAtras = dateStrOffset(hoje, -6);
    const mesAtual = hoje.slice(0, 7);
    let semana = 0, mes = 0;
    diasComContagem.forEach(({ date, count }) => {
        if (date >= seteDiasAtras && date <= hoje) semana += count;
        if (date.slice(0, 7) === mesAtual) mes += count;
    });

    const mapaPorData = {};
    diasComContagem.forEach(d => { mapaPorData[d.date] = d.count; });
    const maisRecente = diasComContagem[diasComContagem.length - 1];
    const tipoAtual = maisRecente.count > 0 ? 'ativo' : 'zerado';
    let streakAtivo = 0, streakZerado = 0, cursor = maisRecente.date;
    for (let i = 0; i < 90; i++) {
        const count = mapaPorData[cursor];
        if (count === undefined) break;
        if (tipoAtual === 'ativo') { if (count > 0) streakAtivo++; else break; }
        else { if (count === 0) streakZerado++; else break; }
        cursor = dateStrOffset(cursor, -1);
    }

    let recorde = 0, atual = 0;
    diasComContagem.forEach(({ count }) => {
        if (count > 0) { atual++; if (atual > recorde) recorde = atual; } else atual = 0;
    });

    return {
        hoje: { feitas: dH, total: dT },
        semana, mes,
        topTask: topTask ? { nome: topTask.nome, count: topCount } : null,
        negligenciada: (negligTask && negligDias > 0 && negligDias < 9999)
            ? { nome: negligTask.nome, dias: negligDias } : null,
        streakAtivo, streakZerado, recorde,
        historicoMapa: mapaPorData,
    };
}

export function exportState() {
    return load();
}
