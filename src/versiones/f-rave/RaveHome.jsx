import { useMemo } from "react";
import { getEventDate } from "../../i18n/strings";
import { Cinta } from "./RaveAgenda";

/* Home del diseño f-rave: dos mitades sólidas, BASS y LAYER, con un dato vivo
   cada una (fiestas de esta noche / BTC). Tocar una mitad entra a ese mundo. */

const BA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" });
function hoyBA() {
  const p = BA.formatToParts(new Date(Date.now() - 7 * 36e5)).reduce((a, x) => (a[x.type] = x.value, a), {});
  return new Date(+p.year, +p.month - 1, +p.day);
}

export function RaveHome({ events = [], prices = [], locale, onEnter }) {
  const en = locale === "en";
  const hoy = hoyBA();
  const { esta, semana, nombres } = useMemo(() => {
    let esta = 0, semana = 0; const nombres = [];
    for (const e of events) {
      const d = getEventDate(e); if (!d) continue;
      const k = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - hoy) / 864e5);
      if (k === 0) esta++;
      if (k >= 0 && k <= 6) { semana++; const a = (e.artists || []).find((x) => x && !/tba/i.test(x)); if (a) nombres.push(a.toUpperCase()); }
    }
    return { esta, semana, nombres: [...new Set(nombres)].slice(0, 20) };
  }, [events]); // eslint-disable-line react-hooks/exhaustive-deps
  const btc = prices.find((p) => String(p.sym || "").toUpperCase() === "BTC");
  const precio = btc?.usd ? `$${Math.round(btc.usd).toLocaleString("en-US")}` : "—";
  const cambio = typeof btc?.change === "number" ? btc.change : null;
  const monedas = prices.slice(0, 8).filter((p) => p.usd).map((p) => `${p.sym} ${p.usd >= 1 ? Math.round(p.usd).toLocaleString("en-US") : p.usd} ${p.change >= 0 ? "▲" : "▼"}${Math.abs(p.change ?? 0).toFixed(1)}%`);

  return (
    <div className="vf-home">
      <button type="button" className="vf-mitad vf-mitad-bass" onClick={(e) => onEnter(e, 0)} aria-label={en ? `Enter Bass: ${esta} parties tonight` : `Entrar a Bass: ${esta} fiestas esta noche`}>
        <span className="vf-mitad-top">
          <span>{en ? "Electronic music · Buenos Aires" : "Música electrónica · Buenos Aires"}</span>
          <span>01</span>
        </span>
        <span className="vf-mitad-word">BASS</span>
        <span className="vf-mitad-dato">
          <span className="vf-mitad-num">{events.length ? esta : "—"}</span>
          <span className="vf-mitad-lbl">{en ? "parties tonight" : "fiestas esta noche"}<br />{events.length ? semana : "—"} {en ? "this week" : "esta semana"}</span>
        </span>
        <span className="vf-mitad-go">{en ? "Enter →" : "Entrar →"}</span>
      </button>
      <button type="button" className="vf-mitad vf-mitad-layer" onClick={(e) => onEnter(e, 1)} aria-label={en ? `Enter Layer: Bitcoin ${precio}` : `Entrar a Layer: Bitcoin ${precio}`}>
        <span className="vf-mitad-top">
          <span>{en ? "Crypto · markets · LATAM" : "Cripto · mercados · LATAM"}</span>
          <span>02</span>
        </span>
        <span className="vf-mitad-word">LAYER</span>
        <span className="vf-mitad-dato">
          <span className="vf-mitad-num">{precio}</span>
          <span className="vf-mitad-lbl">BTC / USD<br />{cambio === null ? "—" : `${cambio >= 0 ? "▲" : "▼"} ${Math.abs(cambio).toFixed(1)}% 24h`}</span>
        </span>
        <span className="vf-mitad-go">{en ? "Enter →" : "Entrar →"}</span>
      </button>
      <div className="vf-home-cintas">
        {nombres.length > 0 && <Cinta items={nombres} />}
        {monedas.length > 0 && <Cinta items={monedas} acid={false} />}
      </div>
    </div>
  );
}
