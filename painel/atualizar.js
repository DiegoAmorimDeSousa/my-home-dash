// O painel fica dias aberto na Alexa. Quando sai versão nova (versao.json muda),
// recarrega a página assim que estiver no Início sem nada aberto.
// ?versaoSeg=N na URL encurta os intervalos (só pra teste).
const seg = Number(new URLSearchParams(location.search).get("versaoSeg")) || 0;
const CHECAR_MS = seg ? seg * 1000 : 10 * 60 * 1000;
const TENTAR_MS = seg ? seg * 1000 : 30 * 1000;

async function lerVersao() {
  const r = await fetch(`versao.json?t=${Date.now()}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`versao.json ${r.status}`);
  return (await r.json()).versao;
}

export function vigiarVersao({ podeRecarregar }) {
  let atual = null;
  let tentando = null;
  const tentarRecarregar = () => {
    if (tentando) return;
    tentando = setInterval(() => { if (podeRecarregar()) location.reload(); }, TENTAR_MS);
  };
  const checar = async () => {
    try {
      const v = await lerVersao();
      if (atual === null) atual = v;
      else if (v !== atual) tentarRecarregar();
    } catch { /* sem rede: tenta na próxima */ }
  };
  checar();
  setInterval(checar, CHECAR_MS);
}
