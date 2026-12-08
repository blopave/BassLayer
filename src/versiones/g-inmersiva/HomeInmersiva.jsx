import { useMemo, useState } from "react";
import { DAYS_LONG, MONTHS_ABBR, monthAbbrLocale } from "../../i18n/strings";
import { ProxiedImg } from "../../components/BlThumb";
import { proximaNoche, destacada, ambienteDe, tonoDe, sinTBA, hoyBA } from "./noche";

/* Home Inmersiva: dos mundos a pantalla completa. Bass es la noche que viene
   (su flyer, enorme y desenfocado, de ambiente); Layer es el frío de la curva
   real de BTC de 7 días. Un toque en cualquiera de los dos entra. */

function Curva({ serie }) {
  if (!serie || serie.length < 2) return null;
  const min = Math.min(...serie), max = Math.max(...serie), r = max - min || 1;
  const pts = serie.map((v, i) => [(i / (serie.length - 1)) * 100, 92 - ((v - min) / r) * 70]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  return (
    <svg className="vg-h-curva" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="vg-h-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6CB8C8" stopOpacity=".32" />
          <stop offset="1" stopColor="#6CB8C8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L100,100 L0,100 Z`} fill="url(#vg-h-area)" />
      <path d={d} fill="none" stroke="#9ED6E2" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function HomeInmersiva({ events = [], prices = [], t, locale, onEnter }) {
  const en = locale === "en";
  const [img, setImg] = useState(true);
  const noche = useMemo(() => proximaNoche(events), [events]);
  const ev = noche ? destacada(noche.eventos) : null;
  const btc = useMemo(() => (prices || []).find((p) => String(p.sym || "").toUpperCase() === "BTC"), [prices]);
  const amb = ambienteDe(ev);

  const esHoy = noche && noche.dia.getTime() === hoyBA().getTime();
  const dias = DAYS_LONG[locale] || DAYS_LONG.es;
  const cuando = noche ? (esHoy ? (en ? "Tonight" : "Esta noche") : `${dias[noche.dia.getDay()]} ${noche.dia.getDate()} ${monthAbbrLocale(MONTHS_ABBR.es[noche.dia.getMonth()], locale)}`) : "";
  const n = noche?.eventos.length || 0;
  const cambio = btc?.change;

  return (
    <div className="vg-home">
      <button type="button" className="vg-h-mundo vg-h-bass" onClick={(e) => onEnter(e, 0)} aria-label={t("home.bassAria")}>
        <span className="vg-h-fondo" style={{ background: tonoDe(ev?.name) }} aria-hidden="true">
          {amb && img && <span className="vg-h-fondo-img" style={{ backgroundImage: `url("${amb}")` }} />}
        </span>
        {ev?.image && img && (
          <span className="vg-h-flyer" aria-hidden="true">
            <ProxiedImg src={ev.image} width={320} className="vg-h-flyer-img" onFail={() => setImg(false)} />
          </span>
        )}
        <span className="vg-h-texto">
          <span className="vg-h-kicker">{cuando}{n ? ` · ${n} ${n === 1 ? (en ? "party" : "fiesta") : (en ? "parties" : "fiestas")}` : ""}</span>
          <span className="vg-h-palabra">Bass</span>
          {ev && <span className="vg-h-ev">{ev.name}{sinTBA(ev.venue) ? <em> — {sinTBA(ev.venue)}</em> : null}</span>}
          <span className="vg-h-go">{en ? "Enter the night" : "Entrar a la noche"} <span aria-hidden="true">→</span></span>
        </span>
      </button>

      <button type="button" className="vg-h-mundo vg-h-layer" onClick={(e) => onEnter(e, 1)} aria-label={t("home.layerAria")}>
        <span className="vg-h-fondo vg-h-fondo-frio" aria-hidden="true" />
        <Curva serie={btc?.sparkline} />
        <span className="vg-h-texto">
          <span className="vg-h-kicker">{btc ? <>BTC · US$ {Math.round(btc.usd).toLocaleString(en ? "en-US" : "es-AR")}{typeof cambio === "number" && <b className={cambio >= 0 ? "up" : "down"}> {cambio >= 0 ? "+" : ""}{cambio.toFixed(1)}%</b>}</> : t("home.blockchain")}</span>
          <span className="vg-h-palabra">Layer</span>
          <span className="vg-h-ev">{t("home.blockchain")}</span>
          <span className="vg-h-go">{en ? "Enter the market" : "Entrar al mercado"} <span aria-hidden="true">→</span></span>
        </span>
      </button>
    </div>
  );
}
