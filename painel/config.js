// Ajustes do painel que dependem da casa de vocês.

// Local da previsão do tempo (Open-Meteo, grátis e sem cadastro).
// Coordenadas fixas: "São José" sozinho existe em vários estados.
export const LOCAL_CLIMA = { nome: "São José - SC", lat: -27.6136, lon: -48.6366 };

// Depois de quantos minutos sem tocar na tela o painel volta pro Início.
export const VOLTAR_INICIO_MIN = 3;

// Divisão do futebol mostrada no Início.
export const FUTEBOL_RESUMO = { pais: "Brasil", divisao: "A", quantos: 4 };
export const VALORANT_RESUMO = { quantos: 4 }; // destaque do Valorant no Início

// Coisas que vencem (tokens etc.): vêm da lista de Integrações — troque a data lá.
import { INTEGRACOES, vencimentosDe } from "./integracoes/lista.js";
export const VENCIMENTOS = vencimentosDe(INTEGRACOES);
