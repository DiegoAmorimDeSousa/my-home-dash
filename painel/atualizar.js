// O painel fica dias aberto na Alexa. Quando sai versão nova (versao.json
// diferente da VERSAO deste código), recarrega a página assim que estiver no
// Início sem nada aberto. A cada publicação, atualize VERSAO aqui E versao.json
// com o mesmo valor.
// ?versaoSeg=N na URL encurta os intervalos (só pra teste).
export const VERSAO = "2026-12-07T15:45";

const seg = Number(new URLSearchParams(location.search).get("versaoSeg")) || 0;
const CHECAR_MS = seg ? seg * 1000 : 10 * 60 * 1000;
const TENTAR_MS = seg ? seg * 1000 : 30 * 1000;
// Se o recarregamento trouxer arquivos velhos do cache, não entra em laço:
// no máximo uma recarga automática a cada 15 minutos.
const INTERVALO_MIN_RECARGA_MS = 15 * 60 * 1000;
const CHAVE = "recarregadoEm";

async function lerVersao() {
  const r = await fetch(`versao.json?t=${Date.now()}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`versao.json ${r.status}`);
  return (await r.json()).versao;
}

function recarregouHaPouco() {
  const ultima = Number(sessionStorage.getItem(CHAVE)) || 0;
  return Date.now() - ultima < INTERVALO_MIN_RECARGA_MS;
}

export function vigiarVersao({ podeRecarregar }) {
  let tentando = null;
  const tentarRecarregar = () => {
    if (tentando) return;
    tentando = setInterval(() => {
      if (recarregouHaPouco() || !podeRecarregar()) return;
      sessionStorage.setItem(CHAVE, String(Date.now()));
      location.reload();
    }, TENTAR_MS);
  };
  const checar = async () => {
    try {
      if ((await lerVersao()) !== VERSAO) tentarRecarregar();
    } catch { /* sem rede: tenta na próxima */ }
  };
  checar();
  setInterval(checar, CHECAR_MS);
}
