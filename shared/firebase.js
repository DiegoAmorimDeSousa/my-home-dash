// Conexão única com o Firebase, usada por todos os módulos que leem/gravam
// no Firestore (finanças, futebol). Pra trocar a versão do SDK ou o projeto,
// é só mexer aqui.
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-app.js";
import { getAuth, signInAnonymously, signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";

// Re-exporta as funções do Firestore (collection, doc, onSnapshot, ...) pra
// os módulos importarem tudo daqui, sem repetir a URL/versão do SDK.
export * from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCbsu_WD-7L-elljYBJ0j1naGiSGCnhDbE",
  authDomain: "my-home-dash-b554d.firebaseapp.com",
  projectId: "my-home-dash-b554d",
  storageBucket: "my-home-dash-b554d.firebasestorage.app",
  messagingSenderId: "225507144407",
  appId: "1:225507144407:web:833b14e322dca4c8b23692",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
export const db = getFirestore(app);

// Login com a conta da casa (e-mail e senha criados no Firebase). A apiKey
// acima é pública, então o login anônimo deixava qualquer pessoa ler o banco;
// as regras do Firestore passam a aceitar só a conta da casa.
// O login fica salvo no aparelho: a folha de login só aparece na primeira vez.
// Quem desenha a folha é o painel (definirPedidoDeLogin), porque este arquivo
// não sabe nada de tela. pedirLogin({ erro }) resolve { email, senha } ou null.
let pedirLogin = null;
export function definirPedidoDeLogin(fn) { pedirLogin = fn; }

let login = null;
export function entrar() {
  if (!login) login = entrarDeVerdade().catch((e) => { login = null; throw e; });
  return login;
}

async function entrarDeVerdade() {
  await auth.authStateReady();
  const atual = auth.currentUser;
  if (atual && !atual.isAnonymous) return atual;
  let erro = "";
  while (pedirLogin) {
    const conta = await pedirLogin({ erro });
    if (!conta) break; // "Agora não"
    try {
      return (await signInWithEmailAndPassword(auth, conta.email, conta.senha)).user;
    } catch (e) {
      console.error("Login:", e);
      erro = "E-mail ou senha não conferem. Tente de novo.";
    }
  }
  // Modo antigo: só funciona enquanto o login anônimo estiver ligado no Firebase.
  return atual || (await signInAnonymously(auth)).user;
}
