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
import { useCiclos, CicloFila } from "../../components/Ciclos";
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
import { AgendaNoche } from "./Noche";
import "./noche.css";

import { SaveButton } from "../../components/BassFeed";
export { SaveButton };

// Taxonomía de familias (multi-género) — reemplaza el filtro solo-electrónico.
// La familia la asigna el backend (classifyFamily). Los items son KEYS estables
// (para estado/URL); el label visible sale de i18n (family.*), EN/ES.
const FAMILY_FILTER_ITEMS = ["All", "club", "festival"];   // solo escena electrónica (oct 2026)
// Agenda con el contenido primero (auditoría B4, oct 2026): De gira y El finde ya no van
// antes de la lista sino adentro, después del primer día — el primer evento entra en la
// primera pantalla. Si hay un solo día, al final. Antes de un cambio de mes, antes del divisor.
// Ciclos fijos en la lista agrupada, en orden de fecha: el día que ya tiene
// encabezado los suma después de sus eventos; el que no, lo crea (antes del
// divisor de mes si corresponde).
const SIN_CICLOS = [];

// El pie de la Agenda (oct 2026): sin colofón, solo lo útil — suscribirse.
export function EndOfSet() {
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

function useCountdown(targetDate) {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!targetDate) return;
    function update() {
      const diff = targetDate - Date.now();
      // Solo data, sin palabras: legible igual en ES y EN.
      if (diff <= 0) { setText("▶"); return; }
      const days = Math.floor(diff / 86400000);
      const hrs = Math.floor((diff % 86400000) / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      if (days > 0) setText(`${days}d ${hrs}h`);
      else if (hrs > 0) setText(`${hrs}h ${mins}m`);
      else setText(`${mins}m`);
    }
    update();
    const iv = setInterval(update, 60000);
    return () => clearInterval(iv);
  }, [targetDate]);
  return text;
}

function EventCountdown({ date }) {
  const countdown = useCountdown(date);
  if (!countdown) return null;
  return <span className="bl-ev-countdown">{countdown}</span>;
}

export function getDayLabel(eventDate, t, dayNames) {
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
export const NIGHT_END_H = 7;
const nightNow = () => new Date(Date.now() - NIGHT_END_H * 36e5);
export function todayInBA() {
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

export function weekendBounds() {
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


export function BassFeed({ events, loading, error, onRetry, filter, onFilter, onSelect, search, onSearch, onOpenPicker, onSelectNews, onSelectFestival, presetWhen, presetSection, onSeccion }) {
  const { t, locale } = useLocale();
  const dayNames = DAYS_LONG[locale] || DAYS_LONG.es;
  const familyLabels = useMemo(() => ({
    club: t("family.club"), festival: t("family.festival"),
  }), [t]);
  // Dónde: BassLayer es de Buenos Aires (Pablo, sept 2026). La agenda arranca
  // en el AMBA (CABA + GBA, campo `area` del server) y el resto del país queda
  // a un filtro. Lo del exterior no se lista: alimenta "De gira" (OnTour).
  const REGIONS = [{ label: t("region.ba"), code: "amba" }, { label: "Argentina", code: "AR" }];
  const IN_REGION = { amba: (e) => e.area === "amba", AR: (e) => (e.region || "AR") === "AR" };
  const [regionFilter, setRegionFilter] = useState("amba");
  const [cityFilter, setCityFilter] = useState("Todas");
  // "" | "hoy" | "finde" — filtro temporal; el deep link (/eventos/hoy,
  // /eventos/este-finde) lo presetea vía prop. Va por efecto y no por estado
  // inicial: el feed ya está montado cuando App resuelve el deep link (los
  // paneles viven en el DOM incluso en la vista home).
  const [when, setWhen] = useState(presetWhen || ""); // desde el deep-link en el primer paint: sin hero fantasma que después desaparece
  useEffect(() => { if (presetWhen) setWhen(presetWhen); }, [presetWhen]);
  // En mobile los tres segmentos de control se apilaban y empujaban el primer
  // evento a 548px de un viewport de 667. Pasan a un bottom sheet detrás de un
  // disparador compacto; en desktop la barra de una fila se queda como está.
  const isMobile = useIsMobile();
  const [sheetOpen, setSheetOpen] = useState(false);
  // Escape, bloqueo de scroll e inert del fondo: mismo contrato que los modales.
  const sheetRef = useFocusTrap(sheetOpen, () => setSheetOpen(false));
  const whenLabels = useMemo(() => ({ hoy: t("day.today"), finde: t("filter.thisWeekend") }), [t]);
  const hoyOnly = when === "hoy";
  const esteFinde = when === "finde";
  // "track" (portada: solo el índice) | "eventos" (Agenda) | "noticias" | "festivales"
  const [section, setSection] = useState(presetWhen ? "eventos" : presetSection || "track");
  // "Mi agenda": filtro por eventos guardados (localStorage, sin login).
  const { saved } = useSavedEvents();
  const [savedOnly, setSavedOnly] = useState(false);

  // Bass news — lazy loaded on first toggle to "noticias"
  const [bassNews, setBassNews] = useState([]);
  const [bassNewsLoading, setBassNewsLoading] = useState(false);
  const [bassNewsError, setBassNewsError] = useState(null);
  const newsLoadedRef = useRef(false);

  const loadBassNews = () => {
    setBassNewsLoading(true);
    setBassNewsError(null);
    // Mismo pedido (y caché) que la onda de la portada: no se baja dos veces.
    shared("bassNews", api.bassNews)
      .then((items) => { setBassNews(items || []); })
      .catch(() => setBassNewsError(t("feed.bassNewsLoadError")))
      .finally(() => setBassNewsLoading(false));
  };

  // Festivales — lazy loaded on first toggle to "festivales"
  const [festivals, setFestivals] = useState([]);
  const [festivalsLoading, setFestivalsLoading] = useState(false);
  const [festivalsError, setFestivalsError] = useState(null);
  const festivalsLoadedRef = useRef(false);

  const loadFestivals = () => {
    setFestivalsLoading(true);
    setFestivalsError(null);
    shared("festivals", () => api.festivals())
      .then((items) => { setFestivals(items || []); })
      .catch(() => setFestivalsError(t("feed.festivalsLoadError")))
      .finally(() => setFestivalsLoading(false));
  };

  useEffect(() => {
    if (section === "noticias" && !newsLoadedRef.current) {
      newsLoadedRef.current = true;
      loadBassNews();
    }
    if (section === "festivales" && !festivalsLoadedRef.current) {
      festivalsLoadedRef.current = true;
      loadFestivals();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);


  // Eventos de la región activa. Festivales quedan fuera del filtro de región
  // (son curados aparte y viven en su propia sección).
  const regionEvents = useMemo(
    () => events.filter(IN_REGION[regionFilter]),
    [events, regionFilter]
  );

  // Qué regiones tienen eventos (para no mostrar chips vacíos)
  const availableRegions = useMemo(() => {
    return REGIONS.filter((r) => events.some(IN_REGION[r.code]));
  }, [events]);

  // Ciudades disponibles dentro de la región activa
  const cities = useMemo(() => {
    const set = new Set(regionEvents.map(e => e.city).filter(Boolean));
    return ["Todas", ...Array.from(set).sort()];
  }, [regionEvents]);

  // Al cambiar de región, reseteamos la ciudad (una ciudad de AR no existe en Mundo)
  const changeRegion = (code) => { setRegionFilter(code); setCityFilter("Todas"); };

  // Contexto (todo menos familia) → conteos por familia → filtrado final.
  // Memoizado: sólo recomputa cuando cambia una entrada real, no en cada render.
  const { filtered, familyCounts } = useMemo(() => {
    let ctx = regionEvents;
    if (savedOnly) { const set = new Set(saved); ctx = ctx.filter((e) => set.has(eventSlug(e))); }
    if (cityFilter !== "Todas") ctx = ctx.filter((e) => e.city === cityFilter);
    if (search) {
      const q = search.toLowerCase();
      ctx = ctx.filter((e) =>
        (e.name || "").toLowerCase().includes(q) ||
        (e.venue || "").toLowerCase().includes(q) ||
        (e.artists || []).some((a) => (a || "").toLowerCase().includes(q))
      );
    }
    const counts = { all: ctx.length };
    for (const e of ctx) { const f = e.family || "other"; counts[f] = (counts[f] || 0) + 1; }
    let list = filter === "All" ? ctx : ctx.filter((e) => (e.family || "") === filter);
    // Dentro de cada día, por hora como se vive una noche — la
    // madrugada (antes de las 7) va al final: 22:00 → 23:00 → 23:59 → 02:00.
    {
      const night = (e) => { const [h, m] = (e.time || "23:00").split(":").map(Number); return ((h < 7 ? h + 24 : h) * 60) + (m || 0); };
      const dayOf = (e) => { const d = getEventDate(e); return d ? new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() : Infinity; };
      list = [...list].sort((a, b) => dayOf(a) - dayOf(b) || night(a) - night(b));
    }
    return { filtered: list, familyCounts: counts };
  }, [regionEvents, cityFilter, search, filter, savedOnly, saved]);

  // Ciclos fijos ("todos los martes"): van a su noche como fila "Fijo". Mismas
  // reglas que el original: de CABA y de la escena, no con búsqueda, Mi agenda,
  // otra ciudad ni "solo festivales".
  const ciclosTodos = useCiclos();
  const ciclosNoche = useMemo(
    () => (search || savedOnly || filter === "festival" || !(cityFilter === "Todas" || cityFilter === "CABA") ? SIN_CICLOS : ciclosTodos),
    [ciclosTodos, search, savedOnly, filter, cityFilter]
  );
  // Para la portada (la onda): los de las próximas 3 semanas y los de hoy.
  const { nCiclosPortada, ciclosHoy } = useMemo(() => {
    const hoy = todayInBA();
    let n = 0, h = 0;
    for (let i = 0; i < 21; i++) {
      const d = new Date(hoy); d.setDate(hoy.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const k = ciclosNoche.filter((c) => c.dia === d.getDay() && !(c.publicadas || []).includes(iso)).length;
      n += k; if (i === 0) h = k;
    }
    return { nCiclosPortada: when ? 0 : n, ciclosHoy: h };
  }, [ciclosNoche, when]);

  function emptyMessage() {
    if (savedOnly) {
      return <>{t("feed.empty.saved")}</>;
    }
    if (search) {
      return (
        <>
          {t("feed.empty.search")} &ldquo;{search}&rdquo;.
          <button type="button" className="bl-empty-action" onClick={() => onSearch?.("")}>{t("feed.clearSearch")}</button>
        </>
      );
    }
    if (hoyOnly) {
      // Con el chip "Hoy" activo pero sin eventos: mostramos la próxima fecha
      // con eventos para que el usuario no se quede en un dead end.
      const today = todayInBA();
      const upcoming = events
        .map((ev) => ({ ev, date: getEventDate(ev) }))
        .filter((x) => x.date && x.date >= today)
        .sort((a, b) => a.date - b.date)[0];
      if (!upcoming) return <>{t("feed.empty.todayNone")}</>;
      const dayName = (dayNames[upcoming.date.getDay()] || "").slice(0, 3).toUpperCase();
      const dd = String(upcoming.date.getDate()).padStart(2, "0");
      return <>{t("feed.empty.todayNext", { day: dayName, dd })}</>;
    }
    if (esteFinde) {
      return <>{t("feed.empty.weekend")}</>;
    }
    return <>{t("feed.empty.filter")}</>;
  }

  // Filtros compactos en una fila: género · dónde · buscar. En mobile, buscar +
  // un botón "Filtros" que abre un sheet con género y dónde.
  const whereSeg = (availableRegions.length > 1 || cities.length > 2) ? (
    <div className="bl-ctrl-seg" key="where">
      <span className="bl-ctrl-k">{t("filter.where")}</span>
      <div className="bl-ctrl-where">
        {availableRegions.length > 1 && (
          <select className="bl-ctrl-select" value={regionFilter} onChange={(e) => changeRegion(e.target.value)} aria-label={t("filter.where")}>
            {availableRegions.map((r) => (<option key={r.code} value={r.code}>{r.label}</option>))}
          </select>
        )}
        {cities.length > 2 && (
          <select className="bl-ctrl-select" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} aria-label={t("filter.allCities")}>
            {cities.map((c) => (<option key={c} value={c}>{c === "Todas" ? t("filter.allCities") : c}</option>))}
          </select>
        )}
      </div>
    </div>
  ) : null;

  const searchSeg = (
    <div className="bl-ctrl-seg bl-ctrl-search-seg vb-search" key="search">
      <span className="bl-ctrl-mag" aria-hidden="true">&#8981;</span>
      <input
        className="bl-ctrl-search"
        type="search"
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        placeholder={t("filter.searchPlaceholder")}
        aria-label={t("filter.searchPlaceholder")}
      />
    </div>
  );

  const generoSeg = <FilterBar items={FAMILY_FILTER_ITEMS} active={filter} onChange={onFilter} className="bass-filters vb-genero" labels={familyLabels} counts={familyCounts} />;
  const activeFilterCount = (filter && filter !== "All" ? 1 : 0) + (regionFilter !== "amba" ? 1 : 0) + (cityFilter !== "Todas" ? 1 : 0);
  const clearFilters = () => { onFilter("All"); changeRegion("amba"); };

  const filtros = isMobile ? (
    <div className="vb-filtros vb-filtros-m">
      {searchSeg}
      <button
        type="button"
        className={`vb-filtros-btn${activeFilterCount > 0 ? " has-filters" : ""}`}
        onClick={() => setSheetOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={sheetOpen}
      >
        {t("filter.filters")}
        {activeFilterCount > 0 && <span className="bl-ctrl-filters-count">{activeFilterCount}</span>}
      </button>
      {/* Por portal a <body>: el contenedor del swipe tiene transform (ver original). */}
      {sheetOpen && createPortal(
        <div className="bl-sheet-overlay" onClick={(e) => { if (e.target === e.currentTarget) setSheetOpen(false); }}>
          <div className="bl-sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={t("filter.sheetTitle")}>
            <div className="bl-sheet-grip" aria-hidden="true" />
            <div className="bl-sheet-head">
              <h2 className="bl-sheet-title">{t("filter.sheetTitle")}</h2>
              {activeFilterCount > 0 && (
                <button type="button" className="bl-sheet-clear" onClick={clearFilters}>{t("filter.clear")}</button>
              )}
            </div>
            <div className="bl-sheet-body">
              <div className="bl-ctrl-seg"><span className="bl-ctrl-k">{locale === "en" ? "Type" : "Tipo"}</span>{generoSeg}</div>
              {whereSeg}
            </div>
            <button type="button" className="bl-sheet-apply" onClick={() => setSheetOpen(false)}>
              {t("filter.apply", { n: filtered.length })}
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  ) : (
    <div className="vb-filtros">
      {generoSeg}
      {whereSeg && <div className="vb-filtros-where">{whereSeg}</div>}
      {searchSeg}
    </div>
  );

  // Tres secciones en la portada (Pablo, sept 2026): Noticias, Agenda y
  // Festivales; Hoy, el finde, De gira y la búsqueda viven dentro de la Agenda.
  // Lo que filtra la agenda desde afuera (deep link /eventos/hoy, género,
  // venue, búsqueda) abre la Agenda.
  useEffect(() => {
    if (when || search || (filter && filter !== "All")) setSection((s) => (s === "track" ? "eventos" : s));
  }, [when, search, filter]);

  // Siempre se vuelve al track (Pablo, sept 2026: "eso no puede suceder").
  // Fuera de la portada (otra sección, filtro temporal o búsqueda) hay flecha,
  // y salir de la portada deja una entrada en el historial: el atrás del
  // navegador o el gesto del celular también vuelven a la frecuencia.
  const atPortada = section === "track";
  const scrollToTrack = useRef(false);
  const resetToTrack = () => {
    setSection("track"); setWhen(""); if (search) onSearch?.("");
    scrollToTrack.current = true;
  };
  const resetRef = useRef(resetToTrack);
  resetRef.current = resetToTrack;
  // Cada sección tiene su dirección (oct 2026): /agenda, /noticias, /festivales
  // (con Hoy / Este finde, /eventos/hoy y /eventos/este-finde). Se puede
  // compartir, recargar y volver; en la portada, "/".
  const seccionPath = rutaDeSeccion(section, when);
  useEffect(() => {
    onSeccion?.(seccionPath);
    // Solo si la URL es de una sección (no pisar /eventos/<slug> de un modal abierto ni /layer).
    const p = window.location.pathname;
    // Entre secciones se reemplaza; la primera salida de la portada la resuelve el efecto de abajo.
    if (!atPortada && window.history.state?.bassTrack && esRutaDeBass(p) && p !== seccionPath) navegar(seccionPath + window.location.search, true);
  }, [seccionPath]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // La portada queda debajo en "/" (también si se entró directo a /noticias):
    // el atrás vuelve a la portada con su dirección.
    if (!atPortada && !window.history.state?.bassTrack) {
      navegar("/" + window.location.search, true);
      window.history.pushState({ bassTrack: 1 }, "", seccionPath + window.location.search);
    }
    // Después del commit: el track recién montado ya está en el DOM.
    if (atPortada && scrollToTrack.current) { scrollToTrack.current = false; document.querySelector(".bl-btrack")?.scrollIntoView({ block: "start" }); }
  }, [atPortada]);
  useEffect(() => {
    // Atrás → la portada. Adelante (o una sección del historial) → esa sección.
    const onPop = () => {
      if (!window.history.state?.bassTrack) return resetRef.current();
      const r = seccionDeRuta(window.location.pathname);
      if (r) { setSection(r.seccion); setWhen(r.when); }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const backToTrack = () => (window.history.state?.bassTrack ? window.history.back() : resetToTrack());


  return (
    <>
      {/* El track es el único índice de Bass (Pablo, sept 2026: "todas las
          secciones deben ir ahí"): en la portada no hay pestañas. Dentro de
          Noticias o Festivales, flecha para volver al track + pestañas, como
          dentro de una sección de Layer. */}
      {!atPortada && (
      <div className="bl-bass-sections">
        <button
          type="button"
          className="bl-layer-back bl-bass-back"
          onClick={backToTrack}
          aria-label={t("track.back")}
          title={t("track.back")}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M13 8H3m4-4L3 8l4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button
          className={`bl-bass-section-btn${section === "eventos" ? " active" : ""}`}
          onClick={() => setSection("eventos")}
        >
          <span className="bl-bass-section-label">{t("track.agenda")}</span>
        </button>
        <button
          className={`bl-bass-section-btn${section === "noticias" ? " active" : ""}`}
          onClick={() => setSection("noticias")}
        >
          <span className="bl-bass-section-label">{t("section.news")}</span>
        </button>
        <button
          className={`bl-bass-section-btn${section === "festivales" ? " active" : ""}`}
          onClick={() => setSection("festivales")}
        >
          <span className="bl-bass-section-label">{t("section.festivals")}</span>
        </button>
      </div>
      )}

      {section === "festivales" ? (
        <FestivalsList
          festivals={festivals}
          loading={festivalsLoading}
          error={festivalsError}
          onRetry={loadFestivals}
          onSelect={onSelectFestival}
        />
      ) : section === "noticias" ? (
        <BassNewsList
          news={bassNews}
          loading={bassNewsLoading}
          error={bassNewsError}
          onRetry={loadBassNews}
          onSelect={onSelectNews}
        />
      ) : section === "track" ? (
        /* Portada: la onda con las secciones hechas de onda (BassTrack). Mientras
           cargan los eventos se dibuja igual y reserva su alto (CLS). */
        <BassTrack events={regionEvents} todayKey={BA_YMD_FORMAT.format(nightNow())} onCue={setSection} ciclos={nCiclosPortada} ciclosHoy={ciclosHoy} />
      ) : (
        <>

      <AgendaNoche
        events={events}
        list={filtered}
        ciclos={ciclosNoche}
        loading={loading}
        error={error}
        onRetry={onRetry}
        onSelect={onSelect}
        search={search}
        onSearch={onSearch}
        when={when}
        setWhen={setWhen}
        savedOnly={savedOnly}
        setSavedOnly={setSavedOnly}
        saved={saved}
        regionFilter={regionFilter}
        cityFilter={cityFilter}
        emptyMessage={emptyMessage}
        filtros={filtros}
      />
        </>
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
