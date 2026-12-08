import { tickerItemA11y } from "../utils/constants";
import { memo, useMemo, useState, useEffect, useLayoutEffect, useRef } from "react";
import { useLocale } from "../hooks/useLocale";
import { DAYS_LONG, getEventDate } from "../i18n/strings";
import { cleanVenue } from "../utils/format";

// Marquesina de line-ups — hermano del PriceTicker de Layer.
// Barre los artistas que tocan en los próximos días (venue + badge vivo),
// clickable → abre el evento. Motivo Bass: ecualizador en vez de sparkline.

// Artistas reales del line-up — descarta placeholders (TBA / "ARTISTS TBA").
// La marquesina es artist-first: si no hay line-up real, el evento no entra.
function realArtists(ev) {
  return (ev.artists || []).filter((a) => a && !/^\s*(artists\s+)?tba\s*$/i.test(a));
}


// Badge de tiempo del evento. Depende de "ahora", por eso se calcula en render
// (no en el memo): así el tick de cada minuto refresca los countdown "en Xh/Xm".
function dayBadge(d, now, t, dayNames) {
  const today = new Date(now);
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const evDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((evDay - t0) / 86400000);
  if (diffDays === 0) {
    const ms = d - now;
    if (ms <= 0) return { text: t("day.today"), live: true };
    const hrs = Math.floor(ms / 3600000);
    const mins = Math.floor((ms % 3600000) / 60000);
    return { text: hrs > 0 ? `en ${hrs}h` : `en ${mins}m`, live: true };
  }
  if (diffDays === 1) return { text: t("day.tomorrow"), live: false };
  return { text: dayNames[evDay.getDay()].slice(0, 3).toUpperCase(), live: false };
}

// Velocidad de lectura (dic 2026, Pablo: "más lenta para una mejor
// legibilidad"). Antes la vuelta duraba 80 s fijos y la velocidad dependía de
// cuánto texto entraba: 69 px/s en mobile, 89 en desktop. Ahora es la misma
// en las dos y se lee un nombre entero antes de que se vaya.
const PX_POR_SEGUNDO = 34;

function Equalizer() {
  // 4 barras con fase distinta — energía viva incluso cuando el scroll pausa.
  return (
    <span className="bl-lineup-eq" aria-hidden="true">
      <span /><span /><span /><span />
    </span>
  );
}

export const LineupTicker = memo(function LineupTicker({ events, onSelect, region = "AR", loading }) {
  const { t, locale } = useLocale();
  const dayNames = DAYS_LONG[locale] || DAYS_LONG.es;
  const trackRef = useRef(null);

  // Countdown vivo: re-render cada minuto para refrescar los badges "en Xh/Xm".
  const [, setTick] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setTick((n) => n + 1), 60000);
    return () => clearInterval(iv);
  }, []);

  // Datos memoizados: región → artist-first → ventana → orden → cap. El badge NO
  // va acá (depende de "ahora"); se resuelve en render para que el tick lo mantenga vivo.
  const items = useMemo(() => {
    if (!events?.length) return [];
    const now = Date.now();
    const horizon = now + 21 * 86400000; // próximas ~3 semanas (combustible artist-first)

    return events
      .filter((ev) => (ev.region || "AR") === region)
      .map((ev) => ({ ev, date: getEventDate(ev), artists: realArtists(ev) }))
      // Artist-first: solo entra lo que tiene line-up real y cae en la ventana.
      .filter((x) => x.artists.length > 0 && x.date && x.date.getTime() >= now - 3600000 && x.date.getTime() <= horizon)
      // Por día ascendente; dentro del mismo día, featured primero y luego por hora.
      .sort((a, b) => {
        const dayA = Math.floor(a.date / 86400000), dayB = Math.floor(b.date / 86400000);
        if (dayA !== dayB) return a.date - b.date;
        return (Number(!!b.ev.featured) - Number(!!a.ev.featured)) || (a.date - b.date);
      })
      .slice(0, 18)
      .map((x) => ({ ev: x.ev, label: x.artists.slice(0, 2).join(", "), venue: cleanVenue(x.ev.venue), date: x.date }));
  }, [events, region]);

  // La vuelta dura lo que tarda en pasar media pista (la otra mitad es la copia).
  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return undefined;
    const medir = () => { el.style.animationDuration = `${Math.max(20, el.scrollWidth / 2 / PX_POR_SEGUNDO)}s`; };
    medir();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(medir) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [items, locale]);

  // Mientras cargan los eventos reservamos la barra con un item invisible: la
  // altura sale de las mismas reglas que la barra real (si aparece después,
  // empuja tabs y filtros hacia abajo: CLS 0,40 medido).
  if (items.length < 3) {
    return loading ? (
      <div className="bl-lineup-bar" aria-hidden="true">
        <div className="bl-lineup-viewport">
          <div className="bl-lineup-item bl-skel-invisible"><Equalizer /><span className="bl-lineup-act">&nbsp;</span><span className="bl-lineup-when">&nbsp;</span></div>
        </div>
      </div>
    ) : null;
  }

  const now = Date.now();
  const renderItem = (it, suffix) => {
    const badge = dayBadge(it.date, now, t, dayNames);
    return (
      <div
        className="bl-lineup-item"
        key={`${it.ev.day}-${it.ev.month}-${it.ev.venue}-${it.label}-${suffix}`}
        onClick={() => onSelect?.(it.ev)}
        {...tickerItemA11y(suffix === "b")}
        onKeyDown={(e) => e.key === "Enter" && onSelect?.(it.ev)}
      >
        <Equalizer />
        <span className="bl-lineup-act">{it.label}</span>
        <span className="bl-lineup-at">@</span>
        <span className="bl-lineup-venue">{it.venue}</span>
        <span className={`bl-lineup-when${badge.live ? " is-live" : ""}`}>{badge.text}</span>
      </div>
    );
  };

  return (
    <div className="bl-lineup-bar" role="marquee" aria-label={t("lineup.aria")}>
      <div className="bl-lineup-sign" aria-hidden="true">
        <span className="bl-lineup-dot" />
        <span className="bl-lineup-sign-label">{t("lineup.live")}</span>
      </div>
      <div className="bl-lineup-viewport">
        <div className="bl-lineup-track" ref={trackRef}>
          {items.map((it) => renderItem(it, "a"))}
          {items.map((it) => renderItem(it, "b"))}
        </div>
      </div>
    </div>
  );
});
