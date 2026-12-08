import { useMemo } from "react";
import { getEventDate } from "../../i18n/strings";

/* ══════════════════════════════════════════════════════════════
   HomeMadi — el home como una obra de arte concreto (Madí, Le Parc).
   Dos formas son las dos puertas: el semicírculo cobre que sale del
   horizonte es Bass (la noche); los escalones petróleo son Layer, y su
   altura es el BTC real de 7 días. Un marco irregular negro encierra la
   composición; el rojo es la única nota de tensión. Todo dato es real.
   ══════════════════════════════════════════════════════════════ */

const BA_YMD = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" });
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function HomeMadi({ events = [], prices = [], locale, isMobile, onEnter }) {
  const en = locale === "en";

  const hoy = useMemo(() => {
    const k = BA_YMD.format(new Date());
    return events.filter((e) => { const d = getEventDate(e); return d && ymd(d) === k; }).length;
  }, [events]);

  const btc = useMemo(() => (prices || []).find((p) => String(p.sym || "").toUpperCase() === "BTC"), [prices]);
  // Siete escalones = siete días de BTC (la serie que ya trae /api/prices).
  const escalones = useMemo(() => {
    const s = btc?.sparkline || [];
    if (s.length < 7) return [0.35, 0.45, 0.4, 0.55, 0.62, 0.7, 0.8];
    const n = 7, paso = s.length / n;
    const v = Array.from({ length: n }, (_, i) => s[Math.min(s.length - 1, Math.floor((i + 1) * paso) - 1)]);
    const lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || 1;
    return v.map((x) => 0.28 + 0.62 * ((x - lo) / r));
  }, [btc]);

  const precio = btc?.usd ? `$${Math.round(btc.usd).toLocaleString(en ? "en-US" : "es-AR")}` : "—";
  const cambio = typeof btc?.change === "number" ? `${btc.change > 0 ? "+" : ""}${btc.change.toFixed(1)}%` : "";
  const nAgenda = events.length;

  const tx = en
    ? { hoy: hoy === 1 ? "party tonight" : "parties tonight", agenda: "in the calendar", bass: "Electronic music in Buenos Aires", layer: "Crypto & markets from Latin America", ir: "Enter", btc: "BTC · 7 days", sub: "Buenos Aires — night & blockchain" }
    : { hoy: hoy === 1 ? "fiesta hoy" : "fiestas hoy", agenda: "en agenda", bass: "Música electrónica en Buenos Aires", layer: "Cripto y mercados desde LATAM", ir: "Entrar", btc: "BTC · 7 días", sub: "Buenos Aires — la noche y la cadena" };

  return (
    <div className={`vh-home${isMobile ? " is-m" : ""}`}>
      {/* Retícula visible: la obra muestra su estructura. */}
      <div className="vh-grid" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <span key={i} />)}</div>

      <header className="vh-home-mark">
        <span className="vh-home-logo"><b>Bass</b>Layer</span>
        <span className="vh-home-sub">{tx.sub}</span>
      </header>

      {/* Marco Madí: un polígono irregular que no es un rectángulo. */}
      <svg className="vh-frame" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon points="3,6 97,2 94,95 7,98" />
      </svg>

      <div className="vh-horizon" aria-hidden="true" />
      <span className="vh-red" aria-hidden="true" />

      <button type="button" className="vh-door vh-door-bass" onClick={(e) => onEnter(e, 0)} aria-label={`Bass — ${tx.bass}. ${hoy} ${tx.hoy}, ${nAgenda} ${tx.agenda}`}>
        <span className="vh-sun" aria-hidden="true"><span className="vh-sun-hatch" /></span>
        <svg className="vh-waves" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M0 ${8 + i * 11} Q 12.5 ${2 + i * 11} 25 ${8 + i * 11} T 50 ${8 + i * 11} T 75 ${8 + i * 11} T 100 ${8 + i * 11} T 125 ${8 + i * 11} T 150 ${8 + i * 11} T 175 ${8 + i * 11} T 200 ${8 + i * 11}`} />
          ))}
        </svg>
        {/* El nombre se apoya en el horizonte, adentro del sol. */}
        <span className="vh-door-name vh-sun-name">Bass</span>
        <span className="vh-door-txt">
          <span className="vh-door-data"><b>{hoy}</b> {tx.hoy} · {nAgenda} {tx.agenda}</span>
          <span className="vh-door-desc">{tx.bass}</span>
          <span className="vh-door-go">{tx.ir} <span aria-hidden="true">→</span></span>
        </span>
      </button>

      <button type="button" className="vh-door vh-door-layer" onClick={(e) => onEnter(e, 1)} aria-label={`Layer — ${tx.layer}. BTC ${precio} ${cambio}`}>
        <span className="vh-steps" aria-hidden="true">
          {escalones.map((h, i) => <span key={i} style={{ "--h": h, "--i": i }} />)}
        </span>
        <span className="vh-door-txt">
          <span className="vh-door-name">Layer</span>
          <span className="vh-door-data"><b>{precio}</b> {cambio && <em className={btc?.change < 0 ? "is-down" : "is-up"}>{cambio}</em>}</span>
          <span className="vh-door-desc">{tx.btc} · {tx.layer}</span>
          <span className="vh-door-go">{tx.ir} <span aria-hidden="true">→</span></span>
        </span>
      </button>
    </div>
  );
}
