// Diseño 4 · Vanguardia porteña (exploración, solo dev: ?v=h-madi). Base: la Cartelera archivada.
// La Agenda como un horario: una fila de "cuándo" arriba, encabezados de día
// fijos mientras se lee ese día y filas iguales para todos (hora · flyer ·
// fiesta · lugar). Lo que no es la cronología (De gira, el finde por mail, la
// semana) va al final. Portada, Noticias, Festivales y rutas: como el original.
import { useState, useEffect, useMemo, useRef } from "react";
import { useTranslatedTitle } from "../../components/TranslatedTitle";
import { createPortal } from "react-dom";
import { FilterBar } from "../../components/FilterBar";
import { EventSkeleton, NewsSkeleton } from "../../components/SkeletonLoader";
import { BlThumb } from "../../components/BlThumb";
import { OnTour } from "../../components/OnTour";
import { SectionHead } from "../../components/SectionHead";
import { BassTrack } from "../../components/BassTrack";
import { Finde, SemanaLinea } from "../../components/Finde";
import { useCiclos } from "../../components/Ciclos";
import { SaveButton } from "../../components/BassFeed";
import { useScrollReveal } from "../../hooks/useScrollReveal";
import { useLocale } from "../../hooks/useLocale";
import { api, shared } from "../../utils/api";
import { useIsMobile } from "../../utils/constants";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { DAYS_LONG, MONTHS_ABBR, monthAbbrLocale, monthLongLocale, getEventDate, eventStamp } from "../../i18n/strings";
import { useSavedEvents } from "../../hooks/useSavedEvents";
import { eventSlug } from "../../utils/slug";
import { seccionDeRuta, rutaDeSeccion, esRutaDeBass, navegar } from "../../utils/rutas";
import { noOrphanSep, haceCuanto } from "../../utils/format";
import { notasPorDia } from "../../utils/notas";


const FAMILY_FILTER_ITEMS = ["All", "club", "festival"];
function EndOfSet() {
  const { t } = useLocale();
  return (
    <div className="bl-end-of-set">
      {/* webcal: suscripción viva (iOS/macOS la abren en Calendario; Google
          Calendar la acepta como "agregar por URL"). Nadie más lo ofrece
          en la escena BA. */}
      <a className="bl-end-of-set-cal" href={`webcal://${typeof window !== "undefined" ? window.location.host : "basslayer.io"}/agenda.ics`}>
        {t("feed.subscribeCal")}
      </a>
    </div>
  );
}

function getDayLabel(eventDate, t, dayNames) {
  if (!eventDate) return t("day.upcoming");
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const evDay = new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate());
  const diff = Math.round((evDay - today) / 86400000);
  if (diff === 0) return t("day.today");
  if (diff === 1) return t("day.tomorrow");
  // Solo el nombre del día: la fecha ya la dice el encabezado al lado
  // (antes salía dos veces, "Domingo 04/10 · 04 Oct", oct 2026).
  return dayNames[evDay.getDay()];
}

// Fecha "hoy" en BsAs (America/Argentina/Buenos_Aires, offset fijo -03:00).
// Retorna un Date en la medianoche local del cliente que representa el YMD
// actual en BsAs — así comparaciones de igualdad por fecha son directas
// con getEventDate() (que también usa horario local del cliente).
// El formatter vive a nivel módulo: construir Intl.DateTimeFormat es caro y
// estos chequeos corren una vez por evento en listas de ~150.
const BA_YMD_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Buenos_Aires",
  year: "numeric", month: "2-digit", day: "2-digit",
});
// La noche (oct 2026): hasta las 7 de la mañana la fiesta de anoche sigue
// siendo "hoy" — igual que el corte de pasados del server.
const NIGHT_END_H = 7;
const nightNow = () => new Date(Date.now() - NIGHT_END_H * 36e5);
function todayInBA() {
  const parts = BA_YMD_FORMAT.formatToParts(nightNow())
    .reduce((acc, p) => (acc[p.type] = p.value, acc), {});
  return new Date(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
}

// `today`/`bounds` aceptan el valor precomputado: los filtros por lista lo
// calculan una vez y lo pasan, en vez de rehacerlo por evento.
function isToday(eventDate, today = todayInBA()) {
  if (!eventDate) return false;
  return eventDate.getFullYear() === today.getFullYear()
    && eventDate.getMonth() === today.getMonth()
    && eventDate.getDate() === today.getDate();
}

function weekendBounds() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = today.getDay(); // 0=Sun
  // Find next Friday (or today if it's Fri/Sat/Sun)
  let fridayOffset;
  if (dow === 5) fridayOffset = 0;      // Friday
  else if (dow === 6) fridayOffset = -1; // Saturday → go back to Friday
  else if (dow === 0) fridayOffset = -2; // Sunday → go back to Friday
  else fridayOffset = 5 - dow;           // Mon-Thu → forward to Friday
  const friday = new Date(today);
  friday.setDate(friday.getDate() + fridayOffset);
  const monday = new Date(friday);
  monday.setDate(monday.getDate() + 3); // Monday after weekend
  return { friday, monday };
}

function isThisWeekend(eventDate, bounds = weekendBounds()) {
  if (!eventDate) return false;
  const evDay = new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate());
  return evDay >= bounds.friday && evDay < bounds.monday;
}


// ── Cartelera ──────────────────────────────────────────────────────────────
const keyOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const fromKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const sinLugar = (v) => !v || /^tba\b/i.test(v.trim());
// Orden de una noche: la madrugada (antes de las 7) va al final.
const minutosDeNoche = (e) => { const [h, m] = (e.time || "23:00").split(":").map(Number); return ((h < 7 ? h + 24 : h) * 60) + (m || 0); };

// ¿El día `d` (medianoche) entra en el "cuándo" elegido?
function enCuando(d, when, hoy, finde) {
  if (!d) return when === "";
  const k = keyOf(d);
  if (when === "hoy") return k === keyOf(hoy);
  if (when === "manana") return k === keyOf(addDays(hoy, 1));
  if (when === "finde") return d >= finde.friday && d < finde.monday;
  if (when === "semana") return d >= hoy && d < addDays(hoy, 7);
  if (when.startsWith("dia:")) return k === when.slice(4);
  return true;
}

const TXT = {
  es: { hoy: "Hoy", manana: "Mañana", finde: "Este finde", semana: "Esta semana", todo: "Todo", filtros: "Filtros", fiesta: "fiesta", fiestas: "fiestas", fijo: "Fijo", zona: "Zona", ciudad: "Ciudad", tipo: "Tipo", fecha: "Elegí un día", guardados: "Solo mis guardados", limpiar: "Limpiar", ver: (n) => `Ver ${n} ${n === 1 ? "fiesta" : "fiestas"}`, ademas: "Además", cuandoAria: "Cuándo", sinLugar: "Lugar a confirmar", quitarDia: "Quitar el día", prevMes: "Mes anterior", sigMes: "Mes siguiente", todas: "Todas", calAria: "Calendario de fiestas", hayN: (n) => `${n} ${n === 1 ? "fiesta" : "fiestas"}` },
  en: { hoy: "Today", manana: "Tomorrow", finde: "This weekend", semana: "This week", todo: "All", filtros: "Filters", fiesta: "event", fiestas: "events", fijo: "Weekly", zona: "Area", ciudad: "City", tipo: "Type", fecha: "Pick a day", guardados: "Only my saved", limpiar: "Clear", ver: (n) => `Show ${n} ${n === 1 ? "event" : "events"}`, ademas: "Also", cuandoAria: "When", sinLugar: "Venue TBA", quitarDia: "Clear day", prevMes: "Previous month", sigMes: "Next month", todas: "All", calAria: "Events calendar", hayN: (n) => `${n} ${n === 1 ? "event" : "events"}` },
};
const DIAS_CORTOS = { es: ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] };
const DIAS_CAL = { es: ["L", "M", "M", "J", "V", "S", "D"], en: ["M", "T", "W", "T", "F", "S", "S"] };
const CUANDO_CICLO = { es: ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"], en: ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"] };

// Mini-calendario: un mes por vez, los días con fiestas marcados y tocables.
function Calendario({ porDia, activo, onPick, hoy, locale, tx }) {
  const meses = useMemo(() => {
    const ks = Object.keys(porDia).map(fromKey).sort((a, b) => a - b);
    const out = [new Date(hoy.getFullYear(), hoy.getMonth(), 1)];
    const ult = ks[ks.length - 1];
    while (ult && (out[out.length - 1].getFullYear() < ult.getFullYear() || out[out.length - 1].getMonth() < ult.getMonth()) && out.length < 12) {
      const p = out[out.length - 1]; out.push(new Date(p.getFullYear(), p.getMonth() + 1, 1));
    }
    return out;
  }, [porDia, hoy]);
  const [i, setI] = useState(0);
  const mes = meses[Math.min(i, meses.length - 1)];
  const nombre = monthLongLocale(MONTHS_ABBR.es[mes.getMonth()], locale);
  const blancos = (mes.getDay() + 6) % 7;
  const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
  const celdas = [];
  for (let b = 0; b < blancos; b++) celdas.push(<span key={`b${b}`} className="vh-cal-cell is-blank" aria-hidden="true" />);
  for (let d = 1; d <= ultimo; d++) {
    const f = new Date(mes.getFullYear(), mes.getMonth(), d), k = keyOf(f), n = porDia[k] || 0;
    const pasado = f < hoy, esHoy = k === keyOf(hoy), on = activo === `dia:${k}`;
    celdas.push(n && !pasado
      ? <button key={k} type="button" className={`vh-cal-cell has${on ? " is-on" : ""}${esHoy ? " is-today" : ""}`} onClick={() => onPick(on ? "" : `dia:${k}`)} aria-pressed={on} aria-label={`${d} ${nombre}: ${tx.hayN(n)}`}>
          <span className="vh-cal-d">{d}</span><span className="vh-cal-n" aria-hidden="true">{n}</span>
        </button>
      : <span key={k} className={`vh-cal-cell${pasado ? " is-past" : ""}${esHoy ? " is-today" : ""}`} aria-hidden="true"><span className="vh-cal-d">{d}</span></span>);
  }
  return (
    <div className="vh-cal" role="group" aria-label={tx.calAria}>
      <div className="vh-cal-head">
        <button type="button" className="vh-cal-nav" onClick={() => setI((x) => Math.max(0, x - 1))} disabled={i === 0} aria-label={tx.prevMes}>‹</button>
        <span className="vh-cal-mes">{nombre} {mes.getFullYear()}</span>
        <button type="button" className="vh-cal-nav" onClick={() => setI((x) => Math.min(meses.length - 1, x + 1))} disabled={i >= meses.length - 1} aria-label={tx.sigMes}>›</button>
      </div>
      <div className="vh-cal-grid">
        {DIAS_CAL[locale === "en" ? "en" : "es"].map((d, j) => <span key={j} className="vh-cal-dow" aria-hidden="true">{d}</span>)}
        {celdas}
      </div>
    </div>
  );
}

function Fila({ ev, onSelect, t, tx }) {
  const stamp = eventStamp(ev, t);
  const artistas = (ev.artists || []).filter(Boolean);
  const nombre = (ev.name || "").toLowerCase();
  const lineup = artistas.length && !nombre.includes(String(artistas[0]).toLowerCase()) ? artistas.slice(0, 3).join(" · ") : artistas.length > 1 ? artistas.slice(1, 4).join(" · ") : "";
  const lugar = sinLugar(ev.venue) ? null : ev.venue;
  const ciudad = ev.city && ev.city !== "CABA" ? ev.city : null;
  return (
    <li className={`vh-row${ev.featured ? " is-featured" : ""}`}>
      <button type="button" className="vh-row-open" onClick={() => onSelect(ev)} aria-label={`${ev.name}${ev.time ? `, ${ev.time}` : ""}${lugar ? `, ${lugar}` : ""}`} />
      <span className="vh-row-time">{ev.time || "—"}</span>
      <span className="vh-row-thumb">
        <BlThumb image={ev.image} artistImage={ev.artistImage} artistImageName={ev.artistImageName} width={128} sizes="64px" poster={{ text: artistas[0] || ev.name, family: ev.family, seed: ev.name }} />
      </span>
      <span className="vh-row-body">
        <span className="vh-row-name">{noOrphanSep(ev.name)}</span>
        <span className="vh-row-where">
          {lugar ? <span className="vh-row-venue">{lugar}</span> : <span className="vh-row-venue is-tba">{tx.sinLugar}</span>}
          {ciudad && <span className="vh-row-city">{ciudad}</span>}
          {stamp && <span className="vh-row-stamp">{stamp}</span>}
        </span>
        {lineup && <span className="vh-row-lineup">{lineup}</span>}
      </span>
      <SaveButton slug={eventSlug(ev)} className="vh-row-save" />
    </li>
  );
}

function FilaCiclo({ c, tx, locale }) {
  const l = locale === "en" ? "en" : "es";
  const cuando = l === "en" ? `Every ${CUANDO_CICLO.en[c.dia].slice(0, -1)}` : `todos los ${CUANDO_CICLO.es[c.dia]}`;
  return (
    <li className="vh-row vh-row-ciclo">
      <a className="vh-row-open" href={c.link} target="_blank" rel="noopener noreferrer" aria-label={`${c.nombre}, ${c.venue}, ${cuando}`} />
      <span className="vh-row-time">{c.hora || "—"}</span>
      <span className="vh-row-thumb vh-ciclo-mark" aria-hidden="true">↻</span>
      <span className="vh-row-body">
        <span className="vh-row-name">{c.nombre}</span>
        <span className="vh-row-where"><span className="vh-row-venue">{c.venue}</span>{c.estilo && <span className="vh-row-stamp">{c.estilo}</span>}</span>
      </span>
      <span className="vh-ciclo-tag">{tx.fijo} · {cuando}</span>
    </li>
  );
}

export function BassFeed({ events, loading, error, onRetry, filter, onFilter, onSelect, search, onSearch, onOpenPicker, onSelectNews, onSelectFestival, presetWhen, presetSection, onSeccion }) {
  const { t, locale } = useLocale();
  const tx = TXT[locale === "en" ? "en" : "es"];
  const dayNames = DAYS_LONG[locale] || DAYS_LONG.es;
  const familyLabels = useMemo(() => ({ club: t("family.club"), festival: t("family.festival") }), [t]);
  const REGIONS = [{ label: t("region.ba"), code: "amba" }, { label: "Argentina", code: "AR" }];
  const IN_REGION = { amba: (e) => e.area === "amba", AR: (e) => (e.region || "AR") === "AR" };
  const [regionFilter, setRegionFilter] = useState("amba");
  const [cityFilter, setCityFilter] = useState("Todas");
  // "" (todo) | "hoy" | "manana" | "finde" | "semana" | "dia:Y-M-D"
  const [when, setWhen] = useState(presetWhen || "");
  useEffect(() => { if (presetWhen) setWhen(presetWhen); }, [presetWhen]);
  const isMobile = useIsMobile();
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetRef = useFocusTrap(sheetOpen, () => setSheetOpen(false));
  const [section, setSection] = useState(presetWhen ? "eventos" : presetSection || "track");
  const { saved } = useSavedEvents();
  const [savedOnly, setSavedOnly] = useState(false);

  const [bassNews, setBassNews] = useState([]);
  const [bassNewsLoading, setBassNewsLoading] = useState(false);
  const [bassNewsError, setBassNewsError] = useState(null);
  const newsLoadedRef = useRef(false);
  const loadBassNews = () => {
    setBassNewsLoading(true); setBassNewsError(null);
    shared("bassNews", api.bassNews)
      .then((items) => { setBassNews(items || []); })
      .catch(() => setBassNewsError(t("feed.bassNewsLoadError")))
      .finally(() => setBassNewsLoading(false));
  };
  const [festivals, setFestivals] = useState([]);
  const [festivalsLoading, setFestivalsLoading] = useState(false);
  const [festivalsError, setFestivalsError] = useState(null);
  const festivalsLoadedRef = useRef(false);
  const loadFestivals = () => {
    setFestivalsLoading(true); setFestivalsError(null);
    shared("festivals", () => api.festivals())
      .then((items) => { setFestivals(items || []); })
      .catch(() => setFestivalsError(t("feed.festivalsLoadError")))
      .finally(() => setFestivalsLoading(false));
  };
  useEffect(() => {
    if (section === "noticias" && !newsLoadedRef.current) { newsLoadedRef.current = true; loadBassNews(); }
    if (section === "festivales" && !festivalsLoadedRef.current) { festivalsLoadedRef.current = true; loadFestivals(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

  const regionEvents = useMemo(() => events.filter(IN_REGION[regionFilter]), [events, regionFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const availableRegions = useMemo(() => REGIONS.filter((r) => events.some(IN_REGION[r.code])), [events]); // eslint-disable-line react-hooks/exhaustive-deps
  const cities = useMemo(() => ["Todas", ...Array.from(new Set(regionEvents.map((e) => e.city).filter(Boolean))).sort()], [regionEvents]);
  const changeRegion = (code) => { setRegionFilter(code); setCityFilter("Todas"); };

  const hoy = todayInBA();
  const hoyKey = keyOf(hoy);
  const finde = useMemo(() => weekendBounds(), [hoyKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const ciclos = useCiclos();

  // Contexto: todo menos el "cuándo" y la familia (para los conteos de cada chip).
  const ctx = useMemo(() => {
    let c = regionEvents;
    if (savedOnly) { const set = new Set(saved); c = c.filter((e) => set.has(eventSlug(e))); }
    if (cityFilter !== "Todas") c = c.filter((e) => e.city === cityFilter);
    if (search) {
      const q = search.toLowerCase();
      c = c.filter((e) => (e.name || "").toLowerCase().includes(q) || (e.venue || "").toLowerCase().includes(q) || (e.artists || []).some((a) => (a || "").toLowerCase().includes(q)));
    }
    return c.map((e) => { const d = getEventDate(e); return { e, d: d ? new Date(d.getFullYear(), d.getMonth(), d.getDate()) : null }; });
  }, [regionEvents, savedOnly, saved, cityFilter, search]);

  // Ciclos fijos en los próximos 21 días (no con búsqueda, guardados u otra ciudad, ni con "solo festivales").
  const ciclosPorDia = useMemo(() => {
    const out = {};
    if (!ciclos.length || search || savedOnly || filter === "festival" || !(cityFilter === "Todas" || cityFilter === "CABA")) return out;
    for (let i = 0; i < 21; i++) {
      const d = addDays(hoy, i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const cs = ciclos.filter((c) => c.dia === d.getDay() && !(c.publicadas || []).includes(iso));
      if (cs.length) out[keyOf(d)] = cs;
    }
    return out;
  }, [ciclos, search, savedOnly, filter, cityFilter, hoyKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const porFamilia = (x) => filter === "All" || (x.e.family || "") === filter;
  const nCiclosEn = (w) => Object.keys(ciclosPorDia).reduce((n, k) => n + (enCuando(fromKey(k), w, hoy, finde) ? ciclosPorDia[k].length : 0), 0);
  const contar = (w) => ctx.filter((x) => porFamilia(x) && enCuando(x.d, w, hoy, finde)).length + nCiclosEn(w);
  // En mobile, la versión corta del rótulo: las cinco entran sin desplazar.
  const CORTO = locale === "en" ? { hoy: "Today", manana: "Tmrw", finde: "Wknd", semana: "7 days", "": "All" } : { hoy: "Hoy", manana: "Mañ", finde: "Finde", semana: "7 días", "": "Todo" };
  const chips = [["hoy", tx.hoy], ["manana", tx.manana], ["finde", tx.finde], ["semana", tx.semana], ["", tx.todo]].map(([k, label]) => ({ k, label, corto: CORTO[k], n: contar(k) }));
  // Conteos por familia dentro del cuándo (para el filtro de tipo).
  const familyCounts = useMemo(() => {
    const enW = ctx.filter((x) => enCuando(x.d, when, hoy, finde));
    const c = { all: enW.length };
    for (const x of enW) { const f = x.e.family || "other"; c[f] = (c[f] || 0) + 1; }
    const nc = filter === "festival" ? 0 : nCiclosEn(when);
    if (nc) { c.all += nc; c.club = (c.club || 0) + nc; }
    return c;
  }, [ctx, when, ciclosPorDia, hoyKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Días: cada uno con sus fiestas ordenadas como una noche y sus ciclos al final.
  const dias = useMemo(() => {
    const m = new Map();
    for (const x of ctx) {
      if (!porFamilia(x) || !enCuando(x.d, when, hoy, finde)) continue;
      const k = x.d ? keyOf(x.d) : "sin-fecha";
      if (!m.has(k)) m.set(k, { k, d: x.d, evs: [], cs: [] });
      m.get(k).evs.push(x.e);
    }
    for (const k of Object.keys(ciclosPorDia)) {
      const d = fromKey(k);
      if (!enCuando(d, when, hoy, finde)) continue;
      if (!m.has(k)) m.set(k, { k, d, evs: [], cs: [] });
      m.get(k).cs = ciclosPorDia[k];
    }
    const out = [...m.values()].sort((a, b) => (a.d ? a.d.getTime() : Infinity) - (b.d ? b.d.getTime() : Infinity));
    for (const g of out) g.evs.sort((a, b) => minutosDeNoche(a) - minutosDeNoche(b));
    return out;
  }, [ctx, when, filter, ciclosPorDia, hoyKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const nVisibles = dias.reduce((n, g) => n + g.evs.length + g.cs.length, 0);

  // Para el calendario: cuántas hay por día, sin el "cuándo".
  const porDia = useMemo(() => {
    const o = {};
    for (const x of ctx) if (x.d && porFamilia(x)) { const k = keyOf(x.d); o[k] = (o[k] || 0) + 1; }
    for (const k of Object.keys(ciclosPorDia)) o[k] = (o[k] || 0) + ciclosPorDia[k].length;
    return o;
  }, [ctx, filter, ciclosPorDia]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al cambiar el cuándo, si la lista ya se había corrido, vuelve arriba.
  const topRef = useRef(null);
  const elegir = (w) => {
    setWhen(w);
    const el = topRef.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const activeFilterCount = (regionFilter !== "amba" ? 1 : 0) + (cityFilter !== "Todas" ? 1 : 0) + (filter && filter !== "All" ? 1 : 0) + (savedOnly ? 1 : 0) + (when.startsWith("dia:") ? 1 : 0);
  const clearFilters = () => { changeRegion("amba"); onFilter?.("All"); setSavedOnly(false); if (when.startsWith("dia:")) setWhen(""); };

  const diaElegido = when.startsWith("dia:") ? fromKey(when.slice(4)) : null;
  const etiquetaDia = (d) => `${DIAS_CORTOS[locale === "en" ? "en" : "es"][d.getDay()]} ${d.getDate()}`;

  function emptyMessage() {
    if (savedOnly) return <>{t("feed.empty.saved")}</>;
    if (search) return <>{t("feed.empty.search")} &ldquo;{search}&rdquo;. <button type="button" className="bl-empty-action" onClick={() => onSearch?.("")}>{t("feed.clearSearch")}</button></>;
    // Sin nada en el día elegido: la próxima fecha con fiestas, para no quedar en un callejón.
    const prox = Object.keys(porDia).map(fromKey).filter((d) => d >= hoy).sort((a, b) => a - b)[0];
    if (when && prox) return <>{locale === "en" ? "Nothing here. Next date with events: " : "No hay nada acá. La próxima fecha con fiestas: "}<button type="button" className="bl-empty-action" onClick={() => elegir(`dia:${keyOf(prox)}`)}>{etiquetaDia(prox)}</button></>;
    return <>{t("feed.empty.filter")}</>;
  }

  useEffect(() => {
    if (when || search || (filter && filter !== "All")) setSection((s) => (s === "track" ? "eventos" : s));
  }, [when, search, filter]);

  const atPortada = section === "track";
  const scrollToTrack = useRef(false);
  const resetToTrack = () => { setSection("track"); setWhen(""); if (search) onSearch?.(""); scrollToTrack.current = true; };
  const resetRef = useRef(resetToTrack);
  resetRef.current = resetToTrack;
  // Las rutas solo conocen Hoy y Este finde; el resto del cuándo vive en /agenda.
  const seccionPath = rutaDeSeccion(section, when === "hoy" || when === "finde" ? when : "");
  useEffect(() => {
    onSeccion?.(seccionPath);
    const p = window.location.pathname;
    if (!atPortada && window.history.state?.bassTrack && esRutaDeBass(p) && p !== seccionPath) navegar(seccionPath + window.location.search, true);
  }, [seccionPath]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!atPortada && !window.history.state?.bassTrack) {
      navegar("/" + window.location.search, true);
      window.history.pushState({ bassTrack: 1 }, "", seccionPath + window.location.search);
    }
    if (atPortada && scrollToTrack.current) { scrollToTrack.current = false; document.querySelector(".bl-btrack")?.scrollIntoView({ block: "start" }); }
  }, [atPortada]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onPop = () => {
      if (!window.history.state?.bassTrack) return resetRef.current();
      const r = seccionDeRuta(window.location.pathname);
      if (r) { setSection(r.seccion); setWhen(r.when); }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const backToTrack = () => (window.history.state?.bassTrack ? window.history.back() : resetToTrack());

  // Para la portada (BassTrack): los ciclos de las 3 semanas y los de hoy.
  const nCiclosPortada = Object.values(ciclosPorDia).reduce((n, cs) => n + cs.length, 0);
  const ciclosHoy = (ciclosPorDia[hoyKey] || []).length;

  // El panel de filtros: mismo contenido en el sheet (mobile) y en el diálogo (desktop).
  const panelFiltros = (
    <div className="vh-sheet-body">
      {availableRegions.length > 1 && (
        <label className="vh-field"><span className="vh-field-k">{tx.zona}</span>
          <select className="vh-select" value={regionFilter} onChange={(e) => changeRegion(e.target.value)}>
            {availableRegions.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
          </select>
        </label>
      )}
      {cities.length > 2 && (
        <label className="vh-field"><span className="vh-field-k">{tx.ciudad}</span>
          <select className="vh-select" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)}>
            {cities.map((c) => <option key={c} value={c}>{c === "Todas" ? tx.todas : c}</option>)}
          </select>
        </label>
      )}
      <div className="vh-field"><span className="vh-field-k">{tx.tipo}</span>
        <FilterBar items={FAMILY_FILTER_ITEMS} active={filter} onChange={onFilter} className="vh-family" labels={familyLabels} counts={familyCounts} />
      </div>
      {isMobile && (
        <div className="vh-field"><span className="vh-field-k">{tx.fecha}</span>
          <Calendario porDia={porDia} activo={when} onPick={(w) => setWhen(w)} hoy={hoy} locale={locale} tx={tx} />
        </div>
      )}
      {(saved.length > 0 || savedOnly) && (
        <button type="button" className={`vh-toggle${savedOnly ? " is-on" : ""}`} aria-pressed={savedOnly} onClick={() => setSavedOnly((v) => !v)}>
          <span className="vh-toggle-box" aria-hidden="true" />{tx.guardados} <span className="vh-toggle-n">{saved.length}</span>
        </button>
      )}
    </div>
  );

  return (
    <>
      {!atPortada && (
      <div className="bl-bass-sections">
        <button type="button" className="bl-layer-back bl-bass-back" onClick={backToTrack} aria-label={t("track.back")} title={t("track.back")}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M13 8H3m4-4L3 8l4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button className={`bl-bass-section-btn${section === "eventos" ? " active" : ""}`} onClick={() => setSection("eventos")}><span className="bl-bass-section-label">{t("track.agenda")}</span></button>
        <button className={`bl-bass-section-btn${section === "noticias" ? " active" : ""}`} onClick={() => setSection("noticias")}><span className="bl-bass-section-label">{t("section.news")}</span></button>
        <button className={`bl-bass-section-btn${section === "festivales" ? " active" : ""}`} onClick={() => setSection("festivales")}><span className="bl-bass-section-label">{t("section.festivals")}</span></button>
      </div>
      )}

      {section === "festivales" ? (
        <FestivalsList festivals={festivals} loading={festivalsLoading} error={festivalsError} onRetry={loadFestivals} onSelect={onSelectFestival} />
      ) : section === "noticias" ? (
        <BassNewsList news={bassNews} loading={bassNewsLoading} error={bassNewsError} onRetry={loadBassNews} onSelect={onSelectNews} />
      ) : section === "track" ? (
        <BassTrack events={regionEvents} todayKey={BA_YMD_FORMAT.format(nightNow())} onCue={setSection} ciclos={nCiclosPortada} ciclosHoy={ciclosHoy} />
      ) : (
      <div className="vh-agenda" ref={topRef}>
        {/* Una sola fila de "cuándo": queda fija arriba mientras se lee. */}
        <div className="vh-bar">
          <nav className="vh-chips" aria-label={tx.cuandoAria}>
            {chips.map((c) => (
              <button key={c.k || "todo"} type="button" className={`vh-chip${when === c.k ? " is-on" : ""}`} aria-pressed={when === c.k} aria-label={`${c.label}: ${c.n}`} onClick={() => elegir(c.k)} disabled={!c.n && when !== c.k}>
                <span className="vh-chip-l">{c.label}</span><span className="vh-chip-s" aria-hidden="true">{c.corto}</span><span className="vh-chip-n">{c.n}</span>
              </button>
            ))}
            {diaElegido && (
              <button type="button" className="vh-chip is-on is-dia" aria-pressed="true" onClick={() => elegir("")} aria-label={`${etiquetaDia(diaElegido)} — ${tx.quitarDia}`}>
                <span>{etiquetaDia(diaElegido)}</span><span aria-hidden="true">✕</span>
              </button>
            )}
          </nav>
          {!isMobile && (
            <div className="vh-tools">
              <label className="vh-search"><span className="vh-search-mag" aria-hidden="true">&#8981;</span>
                <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={t("filter.searchPlaceholder")} aria-label={t("filter.searchPlaceholder")} />
              </label>
              <button type="button" className={`vh-filters-btn${activeFilterCount ? " has" : ""}`} onClick={() => setSheetOpen(true)} aria-haspopup="dialog" aria-expanded={sheetOpen}>
                {tx.filtros}{activeFilterCount > 0 && <span className="vh-filters-n">{activeFilterCount}</span>}
              </button>
            </div>
          )}
        </div>
        {isMobile && (
          <div className="vh-tools vh-tools-m">
            <label className="vh-search"><span className="vh-search-mag" aria-hidden="true">&#8981;</span>
              <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={t("filter.searchPlaceholder")} aria-label={t("filter.searchPlaceholder")} />
            </label>
            <button type="button" className={`vh-filters-btn${activeFilterCount ? " has" : ""}`} onClick={() => setSheetOpen(true)} aria-haspopup="dialog" aria-expanded={sheetOpen}>
              {tx.filtros}{activeFilterCount > 0 && <span className="vh-filters-n">{activeFilterCount}</span>}
            </button>
          </div>
        )}

        {sheetOpen && createPortal(
          <div className="vh-overlay" onClick={(e) => { if (e.target === e.currentTarget) setSheetOpen(false); }}>
            <div className="vh-sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={tx.filtros}>
              <div className="vh-sheet-grip" aria-hidden="true" />
              <div className="vh-sheet-head">
                <h2 className="vh-sheet-title">{tx.filtros}</h2>
                {activeFilterCount > 0 && <button type="button" className="vh-sheet-clear" onClick={clearFilters}>{tx.limpiar}</button>}
              </div>
              {panelFiltros}
              <button type="button" className="vh-sheet-apply" onClick={() => setSheetOpen(false)}>{tx.ver(nVisibles)}</button>
            </div>
          </div>,
          document.body
        )}

        <div className="vh-layout">
          <div className="vh-main">
            {loading ? <EventSkeleton />
              : error ? <div className="bl-ev-list"><div className="bl-error" onClick={onRetry} role="button" tabIndex={0} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onRetry())}>{error}</div></div>
              : dias.length === 0 ? <div className="vh-empty">{emptyMessage()}</div>
              : (
                <div className="vh-days" role="region" aria-label={t("section.events")}>
                  {dias.map((g) => {
                    const n = g.evs.length + g.cs.length;
                    const label = g.d ? getDayLabel(g.d, t, dayNames) : t("day.upcoming");
                    const esRel = g.d && (g.k === hoyKey || g.k === keyOf(addDays(hoy, 1)));
                    return (
                      <section className="vh-day" key={g.k} aria-labelledby={`vh-d-${g.k}`} data-dow={g.d ? g.d.getDay() : "x"}>
                        <h2 className="vh-day-head" id={`vh-d-${g.k}`}>
                          {/* Cada día de la semana tiene su forma y su color del sistema. */}
                          <span className="vh-day-shape" aria-hidden="true">{g.d ? g.d.getDate() : "·"}</span>
                          <span className="vh-day-name">{label}</span>
                          {g.d && <span className="vh-day-date">{esRel ? `${dayNames[g.d.getDay()].slice(0, 3)} ` : ""}{g.d.getDate()} {monthAbbrLocale(MONTHS_ABBR.es[g.d.getMonth()], locale)}</span>}
                          <span className="vh-day-n">{n} {n === 1 ? tx.fiesta : tx.fiestas}</span>
                        </h2>
                        <ol className="vh-rows">
                          {g.evs.map((ev) => <Fila key={`${ev.day}-${ev.month}-${ev.venue}-${ev.name}`} ev={ev} onSelect={onSelect} t={t} tx={tx} />)}
                          {g.cs.map((c) => <FilaCiclo key={c.id} c={c} tx={tx} locale={locale} />)}
                        </ol>
                      </section>
                    );
                  })}
                </div>
              )}

            {/* Lo que no es la cronología, después de la cronología. */}
            {!loading && !error && (
              <aside className="vh-extra" aria-label={tx.ademas}>
                <h2 className="vh-extra-k">{tx.ademas}</h2>
                {!search && regionFilter === "amba" && <OnTour events={events} onSelect={onSelect} compact />}
                {!savedOnly && <><Finde events={events} onSelect={onSelect} /><SemanaLinea /></>}
                <EndOfSet />
              </aside>
            )}
          </div>

          {!isMobile && (
            <aside className="vh-side">
              <div className="vh-side-sticky">
                <Calendario porDia={porDia} activo={when} onPick={elegir} hoy={hoy} locale={locale} tx={tx} />
                <p className="vh-side-note">{locale === "en" ? "Tap a marked day to see only that night." : "Tocá un día marcado para ver solo esa noche."}</p>
              </div>
            </aside>
          )}
        </div>
      </div>
      )}
    </>
  );
}


// Noticias con la pared de la Agenda (oct 2026, Pablo eligió "A · Pared"):
// filtros de tema en castellano, número de apertura, rótulo por día y la misma
// carta — el medio sobre la foto donde la Agenda pone la hora; abajo, el
// titular y "tema · cuándo". En mobile la primera de cada día va a lo ancho.
const NEWS_TAGS = ["Scene", "Music", "Clubs", "Tour", "Mix", "Festival", "Local"];

function BassNewsList({ news, loading, error, onRetry, onSelect }) {
  const { t, locale } = useLocale();
  const [tag, setTag] = useState("All");
  const all = Array.isArray(news) ? news : [];
  const tags = ["All", ...NEWS_TAGS.filter((x) => all.some((n) => n.tag === x))];
  const counts = { all: all.length, ...Object.fromEntries(tags.slice(1).map((x) => [x, all.filter((n) => n.tag === x).length])) };
  const labels = Object.fromEntries(["All", ...NEWS_TAGS].map((x) => [x, t(`newsTag.${x}`)]));
  const list = tag === "All" ? all : all.filter((n) => n.tag === tag);
  const listRef = useScrollReveal(loading, tag);
  // Por día, en hora del lector (como en la Agenda).
  const dias = useMemo(() => notasPorDia(list, t, locale), [list, locale, t]);

  if (loading) return <NewsSkeleton />;
  if (error) {
    return (
      <div className="bl-feed">
        <div className="bl-error" onClick={onRetry} role="button" tabIndex={0} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onRetry())}>
          {error}
        </div>
      </div>
    );
  }
  if (!all.length) {
    return (
      <div className="bl-feed">
        <div className="bl-empty">
          {t("feed.empty.bassNews")}
        </div>
      </div>
    );
  }

  let idx = 0;
  return (
    <>
      {tags.length > 2 && <FilterBar items={tags} active={tag} onChange={setTag} className="bass-filters" counts={counts} labels={labels} />}
      <SectionHead n={list.length} word={t("feed.newsWord")} />
      <div className="bl-ev-list bl-ev-wall bl-news-wall" role="region" aria-label={t("section.news")} ref={listRef}>
        {dias.flatMap((d) => [
          <h3 className="bl-day-header" key={`h-${d.key}`}>
            <span className="bl-day-label">{d.label}</span>
            <span className="bl-day-date">{d.fecha}</span>
            <span className="bl-day-line" aria-hidden="true" />
          </h3>,
          ...d.items.map((item, i) => (
            <BassNewsItem key={`${item.source_slug || item.source}-${item.url || item.title}`} item={item} idx={idx++} lead={i === 0} onSelect={onSelect} labels={labels} />
          )),
        ])}
      </div>
    </>
  );
}

function BassNewsItem({ item, idx, lead, onSelect, labels }) {
  const { t, locale } = useLocale();
  const tr = useTranslatedTitle(item, locale === "es");   // titulares en inglés/francés/alemán: traducidos y marcados
  const tema = labels[item.tag] || item.tag;
  return (
    <article
      className={`bl-ev-item bl-bass-news-item bl-reveal ${lead ? "bl-ev-lead" : "bl-ev-row"}`}
      data-time={item.source || ""}
      onClick={() => onSelect?.(item)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect?.(item))}
      tabIndex={0}
      role="button"
      aria-label={`${tr.title} — ${item.source}${tema ? `, ${tema}` : ""}`}
      style={{ cursor: "pointer", transitionDelay: `${Math.min(idx * 0.04, 0.3)}s` }}
    >
      {/* Sin foto: la onda de la nota y su tema (el medio ya va en la etiqueta y el titular, abajo). */}
      <BlThumb image={item.image} width={240} sizes={lead ? "(max-width: 768px) 100vw, 240px" : "(max-width: 768px) 50vw, 240px"} poster={{ text: tema || item.source, seed: item.url || item.title, family: "news" }} />
      <div className="bl-ev-body">
        <div className="bl-ev-name bl-news-title" lang={tr.lang}>{tr.title}</div>
        <div className="bl-ev-venue-line">{[tema, haceCuanto(item.time, t)].filter(Boolean).join(" · ")}</div>
      </div>
    </article>
  );
}

const FESTIVAL_REGIONS = ["All", "BA", "Sudamérica", "Europa", "Norteamérica", "Asia"];
const festMonths = (locale) => MONTHS_ABBR[locale] || MONTHS_ABBR.es;

function festivalDateRange(start, end, locale) {
  if (!start) return "—";
  const M = festMonths(locale);
  const s = new Date(start + "T00:00:00");
  const e = end ? new Date(end + "T00:00:00") : null;
  if (!e || e.getTime() === s.getTime()) return `${String(s.getDate()).padStart(2,"0")} ${M[s.getMonth()]}`;
  const sd = String(s.getDate()).padStart(2,"0");
  const ed = String(e.getDate()).padStart(2,"0");
  const sm = M[s.getMonth()];
  const em = M[e.getMonth()];
  return sm === em ? `${sd}–${ed} ${sm}` : `${sd} ${sm} → ${ed} ${em}`;
}

// Festivales con el lenguaje de la Agenda (oct 2026, "interiores unificados"):
// filtros de texto con conteo (solo las regiones que tienen algo), número de apertura,
// rótulos con filete y la pared de afiches con la fecha sobre el flyer.
function FestivalsList({ festivals, loading, error, onRetry, onSelect }) {
  const { t, locale } = useLocale();
  const [region, setRegion] = useState("All");
  const all = festivals || [];
  const regions = ["All", ...FESTIVAL_REGIONS.filter((r) => r !== "All" && all.some((f) => f.region === r))];
  const counts = { all: all.length, ...Object.fromEntries(regions.slice(1).map((r) => [r, all.filter((f) => f.region === r).length])) };
  const list = region === "All" ? all : all.filter((f) => f.region === region);
  const listRef = useScrollReveal(loading, region);
  if (loading) return <NewsSkeleton />;
  if (error) return <div className="bl-feed"><div className="bl-error" onClick={onRetry} role="button" tabIndex={0} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onRetry())}>{error}</div></div>;
  if (!all.length) return <div className="bl-feed"><div className="bl-empty">{t("feed.empty.festivals")}</div></div>;
  return (
    <>
      <FilterBar items={regions} active={region} onChange={setRegion} className="bass-filters" counts={counts} />
      <SectionHead n={list.length} word={t("feed.festivalsWord")} />
      <div className="bl-ev-list bl-ev-wall bl-fest-wall" role="region" aria-label={t("section.festivals")} ref={listRef}>
        {[["BA", t("fest.inBA")], ["world", t("fest.inWorld")]].flatMap(([key, label]) => {
          const group = list.filter((f) => (f.region === "BA") === (key === "BA"));
          if (!group.length) return [];
          return [
            <h3 className="bl-day-header" key={`h-${key}`}><span className="bl-day-label">{label}</span><span className="bl-day-line" aria-hidden="true" /></h3>,
            ...group.map((f, i) => (
              <article
                key={f.id}
                className={`bl-ev-item bl-reveal ${i === 0 ? "bl-ev-lead" : "bl-ev-row"}`}
                data-time={festivalDateRange(f.dates_start, f.dates_end, locale)}
                onClick={() => onSelect?.(f)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect?.(f))}
                tabIndex={0}
                role="button"
                aria-label={`${f.name} — ${f.city}, ${f.country}`}
                style={{ cursor: "pointer", transitionDelay: `${Math.min(i * 0.04, 0.3)}s` }}
              >
                {/* El flyer real siempre entero, sobre su propio fondo desenfocado (auditoría B7): ya no se recorta. */}
                <BlThumb image={f.image} fit="contain" width={240} poster={{ text: f.name, family: "festival" }} />
                <div className="bl-ev-body">
                  <div className="bl-ev-name">{f.name}</div>
                  <div className="bl-ev-venue-line">{f.city}, {f.country}</div>
                  {f.status === "live" && <div className="bl-ev-meta-row"><span className="bl-festival-live-dot">EN CURSO</span></div>}
                </div>
              </article>
            )),
          ];
        })}
      </div>
    </>
  );
}
