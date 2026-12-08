import { useEffect, useMemo, useRef, useState } from "react";
import { BlThumb } from "../../components/BlThumb";
import { OnTour } from "../../components/OnTour";
import { Finde, SemanaLinea } from "../../components/Finde";
import { CicloFila } from "../../components/Ciclos";
import { EventSkeleton } from "../../components/SkeletonLoader";
import { SaveButton } from "../../components/BassFeed";
import { useLocale } from "../../hooks/useLocale";
import { DAYS_LONG, getEventDate, eventStamp } from "../../i18n/strings";
import { eventSlug } from "../../utils/slug";
import { noOrphanSep } from "../../utils/format";
import { todayInBA, weekendBounds, EndOfSet } from "./BassFeed";

// Versión B · "Noche a noche" (dic 2026). La Agenda deja de ser una lista
// infinita mezclada: se elige UNA noche y se ve solo esa — título, resumen,
// la fiesta destacada y el resto en una grilla pareja por hora. Arriba, las
// noches como pestañas con cuántas fiestas hay (escrito, sin barritas); en
// mobile, además, se pasa de noche deslizando.

const MESES = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const MES_CORTO = {
  es: ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"],
  en: ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"],
};
const DIA_CORTO = {
  es: ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"],
  en: ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"],
};

const keyOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const sinTBA = (v) => (v && !/^\s*tba\s*$/i.test(v) ? v : "");
// Orden de una noche como se vive: la madrugada (antes de las 7) va al final.
const minutoDeNoche = (e) => { const [h, m] = (e.time || "23:00").split(":").map(Number); return ((h < 7 ? h + 24 : h) * 60) + (m || 0); };
const reduceMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function fiestas(n, en) {
  if (en) return n === 1 ? "1 party" : `${n} parties`;
  return n === 1 ? "1 fiesta" : `${n} fiestas`;
}

// El scroller real de la Agenda (el panel de Bass tiene overflow propio).
function scrollerDe(el) {
  let sc = el?.parentElement;
  while (sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
  return sc && sc !== document.body ? sc : null;
}

export function AgendaNoche({ events, list, ciclos, loading, error, onRetry, onSelect, search, onSearch, when, setWhen, savedOnly, setSavedOnly, saved, regionFilter, emptyMessage, filtros }) {
  const { t, locale } = useLocale();
  const en = locale === "en";
  const dayNames = DAYS_LONG[locale] || DAYS_LONG.es;
  const hoy = useMemo(() => todayInBA(), []);
  const hoyKey = keyOf(hoy);

  // Todas las noches de hoy a la última fiesta (mínimo una semana), con sus
  // eventos ordenados por hora y los ciclos fijos que caen ese día.
  const noches = useMemo(() => {
    const porDia = new Map();
    let ultima = new Date(hoy); ultima.setDate(hoy.getDate() + 6);
    for (const ev of list) {
      const d = getEventDate(ev);
      if (!d) continue;
      const dia = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      if (dia < hoy) continue;
      const k = keyOf(dia);
      if (!porDia.has(k)) porDia.set(k, []);
      porDia.get(k).push(ev);
      if (dia > ultima) ultima = dia;
    }
    const out = [];
    const d = new Date(hoy);
    for (let i = 0; d <= ultima && i < 400; i++, d.setDate(d.getDate() + 1)) {
      const k = keyOf(d);
      const evs = (porDia.get(k) || []).sort((a, b) => minutoDeNoche(a) - minutoDeNoche(b));
      // Ciclos: las próximas 3 semanas, salvo el día en que la fecha real ya está publicada.
      const fijos = i < 21 ? ciclos.filter((c) => c.dia === d.getDay() && !(c.publicadas || []).includes(isoOf(d))) : [];
      out.push({ key: k, date: new Date(d), i, evs, fijos, n: evs.length + fijos.length });
    }
    return out;
  }, [list, ciclos, hoy]);

  const conFiestas = useMemo(() => noches.filter((n) => n.n > 0), [noches]);
  const finde = useMemo(() => {
    const b = weekendBounds();
    return noches.filter((n) => n.date >= b.friday && n.date < b.monday);
  }, [noches]);

  // La noche elegida. null = automática: hoy si hay algo, si no la próxima con fiestas.
  const [elegida, setElegida] = useState(null);
  const modoFinde = when === "finde" && !search;
  useEffect(() => { if (when === "hoy") setElegida(hoyKey); }, [when, hoyKey]);
  const actual = noches.find((n) => n.key === elegida) || conFiestas[0] || noches[0];
  const visibles = modoFinde ? finde : actual ? [actual] : [];

  const stripRef = useRef(null);
  const nocheRef = useRef(null);
  const [anim, setAnim] = useState("");

  // Lleva la pestaña activa a la vista dentro de la tira (sin mover la página).
  useEffect(() => {
    const el = stripRef.current;
    const b = el?.querySelector('[aria-selected="true"]') || el?.querySelector(".vb-tab.is-finde-on");
    if (!el || !b) return;
    const l = b.offsetLeft - el.offsetLeft;
    if (l < el.scrollLeft + 40 || l + b.offsetWidth > el.scrollLeft + el.clientWidth - 40) {
      el.scrollTo({ left: l - el.clientWidth / 3, behavior: reduceMotion() ? "auto" : "smooth" });
    }
  }, [actual?.key, modoFinde, noches.length]);

  // Al cambiar de noche, si ya se había bajado, se vuelve al título de la noche.
  const subirALaNoche = () => {
    const n = nocheRef.current;
    const sc = scrollerDe(n);
    if (!n || !sc) return;
    const tope = (stripRef.current?.closest(".vb-strip-wrap")?.getBoundingClientRect().bottom || 120) + 8;
    const delta = n.getBoundingClientRect().top - tope;
    if (delta < 0) sc.scrollBy({ top: delta, behavior: "auto" });
  };

  const elegir = (key, dir = 0) => {
    const n = noches.find((x) => x.key === key);
    if (!n) return;
    setElegida(key);
    setWhen(key === hoyKey ? "hoy" : "");
    setAnim(dir > 0 ? "vb-in-next" : dir < 0 ? "vb-in-prev" : "vb-in");
    requestAnimationFrame(subirALaNoche);
  };
  const elegirFinde = () => {
    if (modoFinde) { setWhen(""); return; }
    setWhen("finde");
    setAnim("vb-in");
    requestAnimationFrame(subirALaNoche);
  };

  // Vecinas con fiestas (el swipe y "Siguiente noche" saltan las vacías).
  const ultimaVisible = visibles[visibles.length - 1];
  const siguiente = ultimaVisible ? conFiestas.find((n) => n.date > ultimaVisible.date) : null;
  const anterior = visibles[0] ? [...conFiestas].reverse().find((n) => n.date < visibles[0].date) : null;

  // Teclado en la tira (patrón tabs): flechas, Inicio y Fin.
  const onTabKey = (e) => {
    const idx = conFiestas.findIndex((n) => n.key === actual?.key);
    let to = null;
    if (e.key === "ArrowRight") to = conFiestas[Math.min(conFiestas.length - 1, idx + 1)];
    if (e.key === "ArrowLeft") to = conFiestas[Math.max(0, idx - 1)];
    if (e.key === "Home") to = conFiestas[0];
    if (e.key === "End") to = conFiestas[conFiestas.length - 1];
    if (!to) return;
    e.preventDefault();
    elegir(to.key, to.date > actual.date ? 1 : -1);
    requestAnimationFrame(() => stripRef.current?.querySelector(`[data-key="${to.key}"]`)?.focus());
  };

  // Swipe de noche (mobile). Se decide antes que el swipe de mundos de App
  // (8px contra 12px) y, si el gesto es horizontal, no lo deja subir: el
  // panel Bass/Layer no se entera. Si es vertical, pasa de largo (scroll y
  // pull-to-refresh siguen andando).
  const [arrastre, setArrastre] = useState(0);
  const swipe = useRef(null);
  useEffect(() => {
    const el = nocheRef.current;
    if (!el || search || modoFinde) return undefined;
    const start = (e) => { const p = e.touches[0]; swipe.current = { x: p.clientX, y: p.clientY, mio: null }; };
    const move = (e) => {
      const s = swipe.current; if (!s) return;
      const p = e.touches[0], dx = p.clientX - s.x, dy = p.clientY - s.y;
      if (s.mio === null) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        s.mio = Math.abs(dx) > Math.abs(dy) * 1.2;
      }
      if (!s.mio) return;
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
      s.dx = dx;
      if (!reduceMotion()) setArrastre(dx);
    };
    const end = (e) => {
      const s = swipe.current; swipe.current = null;
      if (!s?.mio) return;
      e.stopPropagation();
      setArrastre(0);
      const dx = s.dx || 0;
      if (dx < -60 && siguiente) elegir(siguiente.key, 1);
      else if (dx > 60 && anterior) elegir(anterior.key, -1);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start); el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end); el.removeEventListener("touchcancel", end);
    };
  }); // se re-engancha en cada render: las vecinas cambian con la noche

  const etiquetaCorta = (n) => (n.i === 0 ? (en ? "TODAY" : "HOY") : n.i === 1 ? (en ? "TMRW" : "MAÑ") : DIA_CORTO[en ? "en" : "es"][n.date.getDay()]);
  const tituloNoche = (d) => (en
    ? `${dayNames[d.getDay()]}, ${MESES.en[d.getMonth()]} ${d.getDate()}`
    : `${dayNames[d.getDay()]} ${d.getDate()} de ${MESES.es[d.getMonth()]}`);
  const anteTitulo = (n) => (n.i === 0 ? (en ? "Tonight" : "Esta noche") : n.i === 1 ? (en ? "Tomorrow" : "Mañana") : "");

  if (loading) return <>{filtros}<EventSkeleton /></>;
  if (error) {
    return (
      <>{filtros}
        <div className="bl-ev-list"><div className="bl-error" onClick={onRetry} role="button" tabIndex={0} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onRetry())}>{error}</div></div>
      </>
    );
  }

  // ── Búsqueda: resultados de todas las noches, agrupados por noche ──
  if (search) {
    const conResultados = noches.filter((n) => n.evs.length);
    const total = conResultados.reduce((s, n) => s + n.evs.length, 0);
    return (
      <div className="vb-agenda">
        {filtros}
        <div className="vb-busqueda-head">
          <span className="vb-busqueda-n">{total}</span>
          <span className="vb-busqueda-t">{en ? `results for “${search}”` : `resultados para “${search}”`}</span>
          <button type="button" className="vb-chip" onClick={() => onSearch("")}>{en ? "Clear search" : "Borrar búsqueda"} <span aria-hidden="true">✕</span></button>
        </div>
        {total === 0
          ? <div className="vb-vacio">{emptyMessage()}</div>
          : conResultados.map((n) => (
            <section className="vb-noche vb-noche-busqueda" key={n.key} aria-label={tituloNoche(n.date)}>
              <h2 className="vb-titulo vb-titulo-chico">
                {anteTitulo(n) && <span className="vb-ante">{anteTitulo(n)}</span>}
                {tituloNoche(n.date)}
              </h2>
              <div className="vb-grilla">{n.evs.map((ev) => <Tarjeta key={eventSlug(ev)} ev={ev} onSelect={onSelect} t={t} />)}</div>
            </section>
          ))}
      </div>
    );
  }

  const meses = [];
  for (const n of noches) {
    const m = `${n.date.getFullYear()}-${n.date.getMonth()}`;
    if (!meses.length || meses[meses.length - 1].m !== m) meses.push({ m, mes: n.date.getMonth(), noches: [] });
    meses[meses.length - 1].noches.push(n);
  }
  const hayFinde = finde.some((n) => n.n > 0);
  const step = (dir) => stripRef.current?.scrollBy({ left: dir * stripRef.current.clientWidth * 0.7, behavior: reduceMotion() ? "auto" : "smooth" });

  return (
    <div className="vb-agenda">
      {filtros}

      {/* Las noches: pestañas grandes con cuántas fiestas hay, escrito. */}
      <div className="vb-strip-wrap">
        <button type="button" className="vb-strip-arrow is-prev" onClick={() => step(-1)} aria-label={en ? "Earlier nights" : "Noches anteriores"} tabIndex={-1}>‹</button>
        <div className="vb-strip" ref={stripRef} role="tablist" aria-label={en ? "Nights" : "Noches"} onKeyDown={onTabKey}>
          {hayFinde && (
            <button type="button" className={`vb-tab vb-tab-finde${modoFinde ? " is-finde-on" : ""}`} aria-pressed={modoFinde} onClick={elegirFinde}>
              <span className="vb-tab-dia">{en ? "THIS" : "ESTE"}</span>
              <span className="vb-tab-num">{en ? "Wknd" : "Finde"}</span>
              <span className="vb-tab-n">{fiestas(finde.reduce((s, n) => s + n.n, 0), en)}</span>
            </button>
          )}
          {meses.map((m, mi) => (
            <div className="vb-strip-mes" key={m.m} role="presentation">
              {mi > 0 && <span className="vb-strip-mes-l" aria-hidden="true">{MES_CORTO[en ? "en" : "es"][m.mes]}</span>}
              {m.noches.map((n) => {
                const on = !modoFinde && actual?.key === n.key;
                const enFinde = modoFinde && finde.includes(n);
                return (
                  <button
                    key={n.key}
                    type="button"
                    role="tab"
                    data-key={n.key}
                    aria-selected={on}
                    aria-controls="vb-noche-panel"
                    tabIndex={on || (!actual && n.i === 0) ? 0 : -1}
                    disabled={!n.n}
                    className={`vb-tab${on ? " is-on" : ""}${enFinde ? " is-finde" : ""}${n.n ? "" : " is-vacia"}`}
                    onClick={() => elegir(n.key, actual && n.date > actual.date ? 1 : -1)}
                    aria-label={`${tituloNoche(n.date)}: ${n.n ? fiestas(n.n, en) : (en ? "nothing listed" : "sin fiestas")}`}
                  >
                    <span className="vb-tab-dia">{etiquetaCorta(n)}</span>
                    <span className="vb-tab-num">{n.date.getDate()}</span>
                    <span className="vb-tab-n">{n.n ? fiestas(n.n, en) : "—"}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <button type="button" className="vb-strip-arrow is-next" onClick={() => step(1)} aria-label={en ? "Later nights" : "Noches siguientes"} tabIndex={-1}>›</button>
      </div>

      {(saved.length > 0 || savedOnly) && (
        <div className="vb-mi-agenda">
          <button type="button" className={`vb-chip${savedOnly ? " on" : ""}`} onClick={() => setSavedOnly((v) => !v)} aria-pressed={savedOnly}>
            <svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21V3z" fill={savedOnly ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
            {t("saved.label")} {saved.length}
          </button>
        </div>
      )}

      <div
        id="vb-noche-panel"
        role="tabpanel"
        ref={nocheRef}
        className={`vb-noches ${anim}`}
        key={modoFinde ? "finde" : actual?.key}
        style={arrastre ? { transform: `translateX(${arrastre * 0.35}px)`, opacity: 1 - Math.min(0.35, Math.abs(arrastre) / 600) } : undefined}
      >
        {/* Pista del swipe: hacia dónde se va al soltar. */}
        {arrastre !== 0 && (
          <div className={`vb-swipe-pista ${arrastre < 0 ? "is-next" : "is-prev"}${Math.abs(arrastre) > 60 ? " is-listo" : ""}`} aria-hidden="true">
            {arrastre < 0 ? (siguiente ? `${etiquetaCorta(siguiente)} ${siguiente.date.getDate()} →` : "") : (anterior ? `← ${etiquetaCorta(anterior)} ${anterior.date.getDate()}` : "")}
          </div>
        )}

        {visibles.length === 0 || visibles.every((n) => !n.n)
          ? <div className="vb-vacio">{savedOnly ? emptyMessage() : (en ? "Nothing listed for this night." : "No hay fiestas cargadas para esta noche.")}</div>
          : visibles.filter((n) => n.n).map((n) => <Noche key={n.key} n={n} titulo={tituloNoche(n.date)} ante={anteTitulo(n)} en={en} t={t} onSelect={onSelect} />)}

        {siguiente && (
          <button type="button" className="vb-siguiente" onClick={() => elegir(siguiente.key, 1)}>
            <span className="vb-siguiente-k">{en ? "Next night" : "Siguiente noche"}</span>
            <span className="vb-siguiente-v">{tituloNoche(siguiente.date)} · {fiestas(siguiente.n, en)}</span>
            <span className="vb-siguiente-a" aria-hidden="true">→</span>
          </button>
        )}
      </div>

      {/* Lo que no es la noche va después de la noche, no en el medio. */}
      <div className="vb-despues">
        {regionFilter === "amba" && !savedOnly && <OnTour events={events} onSelect={onSelect} compact />}
        {!savedOnly && <><Finde events={events} onSelect={onSelect} /><SemanaLinea /></>}
        <EndOfSet />
      </div>
    </div>
  );
}

// Una noche: título grande, resumen, la destacada y la grilla por hora.
function Noche({ n, titulo, ante, en, t, onSelect }) {
  // Destacada: la que el backend marca featured; si no, la de line-up más
  // largo (a igualdad, la más temprana). No se inventa nada.
  const lead = n.evs.find((e) => e.featured) || [...n.evs].sort((a, b) => (b.artists?.length || 0) - (a.artists?.length || 0))[0];
  const resto = n.evs.filter((e) => e !== lead);
  const lugares = new Set(n.evs.map((e) => sinTBA(e.venue)).filter(Boolean)).size;
  const horas = n.evs.map((e) => e.time).filter(Boolean);
  const desde = horas[0], hasta = horas[horas.length - 1];
  const resumen = [
    fiestas(n.n, en),
    lugares > 1 ? (en ? `${lugares} venues` : `${lugares} lugares`) : null,
    desde && hasta && desde !== hasta ? `${desde} → ${hasta}` : desde || null,
  ].filter(Boolean).join(" · ");

  return (
    <section className="vb-noche" aria-label={titulo}>
      <header className="vb-noche-head">
        {ante && <span className="vb-ante">{ante}</span>}
        <h2 className="vb-titulo">{titulo}</h2>
        <p className="vb-resumen">{resumen}</p>
      </header>

      {lead && <Destacada ev={lead} en={en} t={t} onSelect={onSelect} />}

      {resto.length > 0 && (
        <div className="vb-grilla">
          {resto.map((ev) => <Tarjeta key={eventSlug(ev) + ev.time} ev={ev} onSelect={onSelect} t={t} />)}
        </div>
      )}

      {n.fijos.length > 0 && (
        <div className="vb-fijos">
          <span className="vb-label">{en ? "Regulars · every week" : "Fijos · todas las semanas"}</span>
          {n.fijos.map((c) => <CicloFila key={c.id} c={c} />)}
        </div>
      )}
    </section>
  );
}

function Destacada({ ev, en, t, onSelect }) {
  const venue = sinTBA(ev.venue);
  const stamp = eventStamp(ev, t);
  const lineup = (ev.artists || []).slice(0, 8);
  return (
    <article className="vb-lead">
      <button type="button" className="vb-open" onClick={() => onSelect(ev)} aria-label={`${ev.name}${venue ? ` — ${venue}` : ""}${ev.time ? `, ${ev.time}` : ""}`} />
      <div className="vb-lead-fly">
        <BlThumb image={ev.image} artistImage={ev.artistImage} artistImageName={ev.artistImageName} width={640} sizes="(max-width: 768px) 100vw, 440px" poster={{ text: (ev.artists && ev.artists[0]) || ev.name, family: ev.family, seed: ev.name }} />
      </div>
      <div className="vb-lead-body">
        <span className="vb-label vb-lead-k">{en ? "Pick of the night" : "La de la noche"}</span>
        {ev.time && <span className="vb-lead-hora">{ev.time}</span>}
        <h3 className="vb-lead-name">{noOrphanSep(ev.name)}</h3>
        {lineup.length > 0 && <p className="vb-lead-lineup">{lineup.join(" · ")}{ev.artists.length > lineup.length ? ` +${ev.artists.length - lineup.length}` : ""}</p>}
        <p className="vb-lead-lugar">{[venue, ev.city && ev.city !== venue ? ev.city : ""].filter(Boolean).join(" · ")}</p>
        <div className="vb-lead-pie">
          {stamp && <span className="vb-badge">{stamp}</span>}
          <span className="vb-lead-cta" aria-hidden="true">{en ? "See party →" : "Ver fiesta →"}</span>
        </div>
      </div>
      <SaveButton slug={eventSlug(ev)} className="vb-save" />
    </article>
  );
}

function Tarjeta({ ev, onSelect, t }) {
  const venue = sinTBA(ev.venue);
  const stamp = eventStamp(ev, t);
  const artistas = (ev.artists || []).filter((a) => a && !(ev.name || "").toLowerCase().includes(a.toLowerCase())).slice(0, 3);
  return (
    <article className="vb-card">
      <button type="button" className="vb-open" onClick={() => onSelect(ev)} aria-label={`${ev.name}${venue ? ` — ${venue}` : ""}${ev.time ? `, ${ev.time}` : ""}`} />
      <div className="vb-card-fly">
        <BlThumb image={ev.image} artistImage={ev.artistImage} artistImageName={ev.artistImageName} width={400} sizes="(max-width: 768px) 50vw, 260px" poster={{ text: (ev.artists && ev.artists[0]) || ev.name, family: ev.family, seed: ev.name }} />
        {ev.time && <span className="vb-hora">{ev.time}</span>}
      </div>
      <SaveButton slug={eventSlug(ev)} className="vb-save" />
      <div className="vb-card-body">
        <h3 className="vb-card-name">{noOrphanSep(ev.name)}</h3>
        {artistas.length > 0 && <p className="vb-card-art">{artistas.join(" · ")}</p>}
        {(venue || stamp) && (
          <p className="vb-card-lugar">
            {venue}
            {stamp && <span className="vb-card-stamp">{venue ? " · " : ""}{stamp}</span>}
          </p>
        )}
      </div>
    </article>
  );
}
