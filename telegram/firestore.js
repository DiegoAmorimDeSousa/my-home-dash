// Firestore pela API REST (sem SDK, sem npm), pro script do Telegram rodar no
// GitHub Actions. Entra com a conta da casa (Secrets FIREBASE_EMAIL e
// FIREBASE_SENHA). Sem esses Secrets, cai no modo antigo: usuário anônimo,
// apagado no fim pra não acumular contas (só funciona enquanto o login
// anônimo estiver ligado no Firebase).

// Mesma apiKey pública de shared/firebase.js (aquele arquivo importa o SDK do
// CDN e não roda no Node).
const API_KEY = "AIzaSyCbsu_WD-7L-elljYBJ0j1naGiSGCnhDbE";
const PROJETO = "my-home-dash-b554d";
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJETO}/databases/(default)/documents`;
const AUTH = "https://identitytoolkit.googleapis.com/v1/accounts";
// Se a apiKey tiver restrição por site, as chamadas precisam parecer vir do painel.
const CABECALHOS = { Referer: "https://diegoamorimdesousa.github.io/", "Content-Type": "application/json" };

export function decodificar(v) {
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return v.timestampValue;
  if ("referenceValue" in v) return v.referenceValue;
  if ("geoPointValue" in v) return v.geoPointValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(decodificar);
  if ("mapValue" in v) return decodificarCampos(v.mapValue.fields);
  return undefined;
}
const decodificarCampos = (fields = {}) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decodificar(v)]));
export const decodificarDoc = (doc) => decodificarCampos(doc.fields);

async function pedir(operacao, url, opcoes = {}) {
  const r = await fetch(url, { ...opcoes, headers: { ...CABECALHOS, ...(opcoes.headers || {}) } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${operacao}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

export async function entrar(env = {}) {
  if (env.FIREBASE_EMAIL && env.FIREBASE_SENHA) {
    const r = await pedir("login da casa", `${AUTH}:signInWithPassword?key=${API_KEY}`, {
      method: "POST",
      body: JSON.stringify({ email: env.FIREBASE_EMAIL, password: env.FIREBASE_SENHA, returnSecureToken: true }),
    });
    return { idToken: r.idToken, apagar: async () => {} };
  }
  const r = await pedir("login anônimo", `${AUTH}:signUp?key=${API_KEY}`, { method: "POST", body: JSON.stringify({ returnSecureToken: true }) });
  const { idToken } = r;
  return {
    idToken,
    apagar: () => pedir("apagar usuário anônimo", `${AUTH}:delete?key=${API_KEY}`, { method: "POST", body: JSON.stringify({ idToken }) }),
  };
}

const comToken = (idToken) => ({ headers: { Authorization: `Bearer ${idToken}` } });

export async function lerDoc(idToken, caminho) {
  const d = await pedir(`ler ${caminho}`, `${BASE}/${caminho}`, comToken(idToken));
  return d ? decodificarDoc(d) : null;
}

export async function lerColecao(idToken, nome) {
  const lista = [];
  let pagina = "";
  do {
    const r = await pedir(`ler ${nome}`, `${BASE}/${nome}?pageSize=300${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ""}`, comToken(idToken));
    (r?.documents || []).forEach((d) => lista.push({ ...decodificarDoc(d), slug: d.name.split("/").pop() }));
    pagina = r?.nextPageToken || "";
  } while (pagina);
  return lista;
}
