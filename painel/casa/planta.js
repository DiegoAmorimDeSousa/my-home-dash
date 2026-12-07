// Planta da casa para a maquete (só dados — corrija medidas e móveis aqui).
// Unidades ≈ metros, tiradas do desenho do Diego: x vai da cozinha (0) até o
// quarto (14,2); y vai do fundo (0) para a frente (4,6).

const MADEIRA = "#d6b688", GRANITO = "#2c2c30", MENTA = "#bcd9cf", CINZA = "#8b8f96", BRANCO = "#f3f1ec";

export const PLANTA = {
  // nomes: como o cômodo pode estar escrito nos itens (comparado sem acento/maiúscula).
  comodos: [
    { id: "cozinha", rotulo: "Cozinha", nomes: ["Cozinha"], r: [0, 0, 4.9, 1.35] },
    { id: "sala", rotulo: "Sala e jantar", nomes: ["Sala", "Jantar", "Sala de jantar", "Sala e jantar"], r: [4.9, 0, 8.05, 4.6] },
    { id: "corredor", rotulo: "Corredor", nomes: ["Corredor"], r: [8.05, 0, 11.6, 1.3] },
    { id: "banheiro", rotulo: "Banheiro", nomes: ["Banheiro"], r: [8.05, 1.3, 9.9, 4.6] },
    { id: "escritorio", rotulo: "Escritório", nomes: ["Escritório"], r: [9.9, 1.3, 11.65, 4.6] },
    { id: "quarto", rotulo: "Quarto", nomes: ["Quarto"], r: [11.6, 0, 14.2, 4.6] },
  ],
  // Contorno externo (sombra no chão).
  contorno: [[0, 0], [14.2, 0], [14.2, 4.6], [4.9, 4.6], [4.9, 1.35], [0, 1.35]],
  // Paredes [x0, y0, x1, y1]; os vãos são as portas.
  paredes: [
    [0, 0, 14.2, 0], [0, 0, 0, 0.3], [0, 1.0, 0, 1.35], [0, 1.35, 4.9, 1.35],
    [4.9, 1.35, 4.9, 1.7], [4.9, 2.5, 4.9, 4.6], [4.9, 4.6, 14.2, 4.6], [14.2, 0, 14.2, 4.6],
    [8.05, 1.3, 8.35, 1.3], [9.1, 1.3, 9.8, 1.3], [10.25, 1.3, 11.65, 1.3],
    [8.05, 1.3, 8.05, 4.6], [9.9, 1.3, 9.9, 4.6], [11.65, 1.3, 11.65, 4.6], [11.6, 0, 11.6, 0.9],
  ],
  // Móveis [x0, y0, x1, y1, altura, cor do topo, cor dos lados?, z inicial?]
  moveis: [
    // cozinha: bancadas, geladeira, máquina de lavar, armário alto
    [0.35, 0.05, 4.2, 0.55, 0.34, GRANITO, MENTA], [1.1, 0.85, 3.3, 1.3, 0.34, GRANITO, MENTA],
    [3.35, 0.85, 3.9, 1.3, 0.72, "#c5c9ce"], [3.95, 0.85, 4.45, 1.3, 0.3, "#55585e"], [4.3, 0.05, 4.85, 0.55, 0.78, MADEIRA],
    // sala: ripado, mesa e cadeiras, sofá, puffs, painel da TV
    ...[0.8, 0.92, 1.04, 1.16, 1.28].map((y) => [4.94, y, 5.02, y + 0.06, 0.8, "#c99d63"]),
    [5.5, 0.35, 6.4, 0.95, 0.3, MADEIRA], [5.65, 0.1, 5.9, 0.3, 0.2, "#e4dccf"], [6.0, 0.1, 6.25, 0.3, 0.2, "#e4dccf"],
    [5.65, 1.0, 5.9, 1.2, 0.2, "#e4dccf"], [6.0, 1.0, 6.25, 1.2, 0.2, "#e4dccf"],
    [5.0, 2.7, 5.25, 4.45, 0.42, "#a99e91"], [5.25, 2.7, 5.95, 4.45, 0.24, "#bdb2a5"],
    [6.25, 3.1, 6.55, 3.4, 0.2, "#efe9df"], [6.25, 3.55, 6.55, 3.85, 0.2, "#efe9df"],
    [7.5, 2.2, 7.95, 4.0, 0.2, MADEIRA], [7.88, 2.0, 7.98, 4.2, 0.85, "#cfa877"], [7.82, 2.55, 7.86, 3.65, 0.36, "#121214", null, 0.32],
    // banheiro: pia escura, vaso, box
    [8.12, 2.0, 8.55, 3.1, 0.32, GRANITO, MADEIRA], [9.25, 2.75, 9.75, 3.15, 0.2, "#ffffff"],
    [8.1, 3.75, 9.85, 4.55, 0.02, "#4a4644"], [8.1, 3.7, 9.85, 3.74, 0.6, "#cfe3ea"],
    // escritório: mesa em L, cadeiras gamer, monitores
    [10.0, 4.0, 11.55, 4.52, 0.3, CINZA], [11.05, 2.4, 11.55, 4.0, 0.3, CINZA],
    [10.35, 3.35, 10.72, 3.72, 0.38, "#2b2b3a"], [10.55, 2.75, 10.92, 3.12, 0.38, "#8cc63f", "#1f1f22"],
    [10.4, 4.3, 10.9, 4.34, 0.22, "#111111", null, 0.3], [11.3, 3.0, 11.34, 3.5, 0.22, "#111111", null, 0.3],
    // quarto: guarda-roupa espelhado, cama, cabeceira, criados-mudos
    [11.72, 1.35, 12.35, 4.5, 0.62, "#cdd7dd", "#b9c4cb"],
    [12.55, 2.05, 14.05, 3.5, 0.26, BRANCO, "#7d8188"], [14.02, 1.95, 14.14, 3.6, 0.6, "#7d8188"],
    [13.7, 1.55, 14.1, 1.92, 0.28, "#9a9387"], [13.7, 3.65, 14.1, 4.02, 0.28, "#9a9387"],
  ],
};
