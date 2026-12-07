// Ajustes do painel que dependem da casa de vocês.

// Local da previsão do tempo (Open-Meteo, grátis e sem cadastro).
// Coordenadas fixas: "São José" sozinho existe em vários estados.
export const LOCAL_CLIMA = { nome: "São José - SC", lat: -27.6136, lon: -48.6366 };

// Depois de quantos minutos sem tocar na tela o painel volta pro Início.
export const VOLTAR_INICIO_MIN = 3;

// Divisão do futebol mostrada no Início.
export const FUTEBOL_RESUMO = { pais: "Brasil", divisao: "A", quantos: 4 };

// Coisas que vencem: aparecem no topo do Início 30 dias antes (e no Telegram
// do Diego 14 dias antes). Ao renovar, troque a data aqui.
export const VENCIMENTOS = [
  {
    nome: "Token do GitHub (lembretes do Telegram)",
    vence: "2027-03-07",
    como: "Gerar outro token e trocar o Authorization nos 3 cronjobs do cron-job.org",
  },
];
