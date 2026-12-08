import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { tonoDe } from "./noche";

// El ambiente: detrás de todo, el flyer de lo que estás mirando, enorme,
// desenfocado y oscurecido. Un solo blur por pantalla, con dos capas para el
// crossfade. Cualquier componente lo cambia con setAmbiente(url, semilla).
let actual = { url: null, seed: "bass" };
const oyentes = new Set();
export function setAmbiente(url, seed) {
  if (actual.url === url && actual.seed === seed) return;
  actual = { url, seed };
  oyentes.forEach((f) => f(actual));
}

// Precarga: si la imagen falla, queda el degradé propio del evento.
function useImagenOk(url) {
  const [ok, setOk] = useState(null);
  useEffect(() => {
    if (!url) { setOk(false); return undefined; }
    let vivo = true; const im = new Image();
    im.onload = () => vivo && setOk(true); im.onerror = () => vivo && setOk(false);
    im.src = url;
    return () => { vivo = false; };
  }, [url]);
  return ok;
}

function Capa({ url, seed, on }) {
  const ok = useImagenOk(url);
  return (
    <div className={`vg-amb-capa${on ? " on" : ""}`} style={{ background: tonoDe(seed) }}>
      {ok && <div className="vg-amb-img" style={{ backgroundImage: `url("${url}")` }} />}
    </div>
  );
}

// El mundo que se está viendo (data-section de .bl-root): en Layer el ambiente es frío.
function useMundo() {
  const [m, setM] = useState("bass");
  useEffect(() => {
    const root = document.querySelector(".bl-root");
    if (!root) return undefined;
    const lee = () => setM(root.dataset.section || "bass");
    lee();
    const mo = new MutationObserver(lee);
    mo.observe(root, { attributes: true, attributeFilter: ["data-section"] });
    return () => mo.disconnect();
  }, []);
  return m;
}

export function Ambiente() {
  const mundo = useMundo();
  const [capas, setCapas] = useState([{ ...actual, k: 0 }]);
  useEffect(() => {
    const f = (a) => setCapas((cs) => [...cs.slice(-1), { ...a, k: (cs.at(-1)?.k || 0) + 1 }]);
    oyentes.add(f);
    return () => oyentes.delete(f);
  }, []);
  return createPortal(
    <div className="vg-amb" aria-hidden="true">
      {capas.map((c, i) => <Capa key={c.k} url={c.url} seed={c.seed} on={i === capas.length - 1} />)}
      <div className={`vg-amb-frio${mundo === "layer" ? " on" : ""}`} />
      <div className="vg-amb-velo" />
    </div>,
    document.body
  );
}
