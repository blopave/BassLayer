import { useState, useEffect, useMemo, useRef } from "react";
import { useTranslatedTitle } from "../../components/TranslatedTitle";
import { createPortal } from "react-dom";
import { FilterBar } from "../../components/FilterBar";
import { EventSkeleton, NewsSkeleton } from "../../components/SkeletonLoader";
import { BlThumb } from "../../components/BlThumb";
import { OnTour } from "../../components/OnTour";
import { SectionHead } from "../../components/SectionHead";
import { RavePortada, RaveAgenda } from "./RaveAgenda";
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

// Señalador de guardado — vive en cada card y en el modal. Para el feed con
// muchas filas conviene un componente chico: solo re-renderiza él al togglear.
export function SaveButton({ slug, className = "" }) {
  const { t } = useLocale();
  const { isSaved, toggle } = useSavedEvents();
  const on = isSaved(slug);
  return (
    <button
      type="button"
      className={`bl-save-btn${on ? " on" : ""} ${className}`}
      aria-pressed={on}
      aria-label={on ? t("saved.remove") : t("saved.add")}
      title={on ? t("saved.remove") : t("saved.add")}
      onClick={(e) => { e.stopPropagation(); toggle(slug); }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
        <path d="M6 3h12v18l-6-4.5L6 21V3z" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </button>
  );
}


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
const SIN_CICLOS = [];   // estable: no rehace grouped en cada render
function mezclarCiclos(groups, extras, header) {
  const fecha = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m, d); };
  const out = [];
  let k = 0;
  const antesDe = (d) => { while (k < extras.length && extras[k].d < d) { out.push(header(extras[k]), ...extras[k].filas); k++; } };
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    if (g.type === "month") { const prox = groups.slice(i + 1).find((x) => x.type === "header"); if (prox) antesDe(fecha(prox.key)); }
    if (g.type === "header") {
      antesDe(fecha(g.key));
      out.push(g);
      if (extras[k]?.key === g.key) {
        while (groups[i + 1]?.type === "event") out.push(groups[++i]);
        out.push(...extras[k++].filas);
      }
      continue;
    }
    out.push(g);
  }
  antesDe(new Date(8.64e15));   // los que quedan, al final
  return out;
}

function intercalar(grouped, bloque, nodos) {
  let vistos = 0;
  let i = grouped.findIndex((it) => it.type === "header" && ++vistos === 2);
  if (i > 0 && grouped[i - 1].type === "month") i--;
  const out = [...nodos];
  out.splice(i < 0 ? out.length : i, 0, bloque);
  return out;
}

// Agenda (oct 2026, Pablo): "Cuándo" lo resuelve la línea de días (DayRail);
// "Hoy" / "Este finde" quedan solo para los deep links, con un chip para salir.

// Riel de días: una línea de tiempo con TODOS los días, de hoy a la última
// fiesta, agrupados por mes. Cada día con fiestas es una barra de la misma onda
// de la portada (alto = cuántas hay) y se puede tocar; los días sin fiestas son
// una marca tenue. El nombre del mes queda fijo a la izquierda al desplazar
// (arrastrar, rueda o dedo), los bordes se desvanecen si hay más, y la línea
// acompaña al día que se está leyendo.
function DayRail({ months, active, onPick, t }) {
  const ref = useRef(null), drag = useRef(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const max = Math.max(1, ...months.flatMap((m) => m.days.map((d) => d.count)));
  const measure = () => { const el = ref.current; if (el) setEdge({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 }); };
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    measure();
    // Rueda vertical → desplazamiento horizontal (solo si hay para dónde ir).
    const onWheel = (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
      const before = el.scrollLeft; el.scrollLeft += e.deltaY;
      if (el.scrollLeft !== before) e.preventDefault();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", measure);
    return () => { el.removeEventListener("wheel", onWheel); window.removeEventListener("resize", measure); };
  }, [months]); // eslint-disable-line react-hooks/exhaustive-deps
  // El día que se está leyendo queda a la vista en la línea.
  useEffect(() => {
    const el = ref.current, b = el?.querySelector(`[data-rail="${active}"]`);
    if (!el || !b) return;
    const l = b.offsetLeft - el.offsetLeft, pad = 90;
    if (l < el.scrollLeft + pad || l + b.offsetWidth > el.scrollLeft + el.clientWidth - pad) el.scrollTo({ left: l - el.clientWidth / 3, behavior: "smooth" });
  }, [active]);
  // Arrastrar con el mouse (en táctil ya desplaza el dedo). Si se arrastró, el
  // soltar no cuenta como toque.
  const down = (e) => { if (e.pointerType !== "mouse") return; drag.current = { x: e.clientX, left: ref.current.scrollLeft, moved: false }; };
  const move = (e) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 4) { d.moved = true; ref.current.scrollLeft = d.left - dx; } };
  const up = () => { setTimeout(() => { drag.current = null; }, 0); };
  const pick = (key) => { if (!drag.current?.moved) onPick(key); };
  // La primera vez en la sesión, la línea se corre un poco y vuelve: avisa que
  // se mueve sin decirlo con texto.
  useEffect(() => {
    const el = ref.current;
    if (!el || el.scrollWidth <= el.clientWidth + 8 || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    let seen = false; try { seen = sessionStorage.getItem("bl-rail-nudge") === "1"; } catch { /* sin storage */ }
    if (seen) return undefined;
    // Se marca como vista recién cuando se mueve (si el efecto se cancela antes, no cuenta).
    const a = setTimeout(() => { try { sessionStorage.setItem("bl-rail-nudge", "1"); } catch { /* sin storage */ } el.scrollTo({ left: el.scrollLeft + 140, behavior: "smooth" }); }, 900);
    const b = setTimeout(() => el.scrollTo({ left: 0, behavior: "smooth" }), 1700);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  // Flechas: una semana para cada lado.
  const step = (dir) => { const el = ref.current; if (el) el.scrollBy({ left: dir * 7 * 40, behavior: "smooth" }); };
  return (
    <div className="bl-day-rail-wrap">
    <button type="button" className="bl-day-rail-arrow is-prev" onClick={() => step(-1)} disabled={edge.start} aria-label={t("agenda.prevWeek")}>‹</button>
    <button type="button" className="bl-day-rail-arrow is-next" onClick={() => step(1)} disabled={edge.end} aria-label={t("agenda.nextWeek")}>›</button>
    <nav ref={ref} className={`bl-day-rail${edge.start ? "" : " fade-l"}${edge.end ? "" : " fade-r"}`} aria-label={t("agenda.daysAria")}
      onScroll={measure} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up}>
      {months.map((m) => (
        <div className="bl-rail-seg" key={m.key}>
          <span className="bl-rail-seg-name">{m.name}</span>
          <div className="bl-rail-seg-days">
            {m.days.map((d) => (d.count
              ? (
                <button key={d.key} type="button" data-rail={d.key} className={`bl-day-rail-day${active === d.key ? " is-on" : ""}`} onClick={() => pick(d.key)} aria-label={`${d.label} ${d.day}: ${d.count}`} aria-current={active === d.key ? "true" : undefined}>
                  <span className="bl-day-rail-n">{d.count}</span>
                  <span className="bl-day-rail-bar" style={{ height: `${6 + 26 * (d.count / max)}px` }} aria-hidden="true" />
                  <span className="bl-day-rail-l">{d.short}</span>
                  <span className="bl-day-rail-d">{d.day}</span>
                </button>
              ) : (
                <span key={d.key} className="bl-day-rail-day is-empty" aria-hidden="true">
                  <span className="bl-day-rail-bar" />
                  <span className="bl-day-rail-l">{d.short}</span>
                  <span className="bl-day-rail-d">{d.day}</span>
                </span>
              )))}
          </div>
        </div>
      ))}
    </nav>
    </div>
  );
}

// El pie de la Agenda (oct 2026): sin colofón, solo lo útil — suscribirse.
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


export function RaveFeed({ events, loading, error, onRetry, filter, onFilter, onSelect, search, onSearch, onOpenPicker, onSelectNews, onSelectFestival, presetWhen, presetSection, onSeccion }) {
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


  // Portada y agenda usan la región porteña (AMBA), como el original.
  const regionEvents = useMemo(() => events.filter((e) => e.area === "amba"), [events]);
  const ciclos = useCiclos();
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

  let itemIdx = 0;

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
        <RavePortada events={regionEvents} ciclos={ciclos} onCue={setSection} />
      ) : (
        <RaveAgenda events={events} ciclos={ciclos} loading={loading} error={error} onRetry={onRetry}
          filter={filter} onFilter={onFilter} onSelect={onSelect} search={search} onSearch={onSearch}
          when={when} setWhen={setWhen} saved={saved} savedOnly={savedOnly} setSavedOnly={setSavedOnly} />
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
