// Campeões dos anos antes do painel (passados pelo Diego). Só campeões — sem
// vices nem tabela. Mesmo formato dos docs de "temporadas", com antiga: true.
// Os nomes têm que ser iguais aos dos times (ex.: "Man City", "RB Bragantino").
const t = (ano, divisoes, mataMata) => ({ ano, antiga: true, campeoesPorDivisao: divisoes, ...(mataMata ? { mataMata } : {}) });

export const TEMPORADAS_ANTIGAS = [
  t("2025", { "Brasil-A": "Flamengo", "Brasil-B": "Coritiba", "Mundo-A": "PSG" }),
  t("2024", { "Brasil-A": "Botafogo", "Brasil-B": "Santos", "Mundo-A": "Real Madrid" }),
  t("2023", { "Brasil-A": "Palmeiras", "Brasil-B": "Vitória", "Mundo-A": "Man City" }),
  t("2022", { "Brasil-A": "Palmeiras", "Brasil-B": "Cruzeiro", "Mundo-A": "Real Madrid" }),
  t("2021", { "Brasil-A": "Atlético-MG", "Brasil-B": "Botafogo", "Mundo-A": "Man City" }),
  t("2020", { "Brasil-A": "Flamengo", "Brasil-B": "Chapecoense", "Mundo-A": "Bayern" }),
  t("2019", { "Brasil-A": "Flamengo", "Brasil-B": "RB Bragantino", "Mundo-A": "Liverpool" }, { brasil: "Figueirense" }),
];
