import { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { FilterBar } from "../../components/FilterBar";
import { EventSkeleton } from "../../components/SkeletonLoader";
import { BlThumb } from "../../components/BlThumb";
import { OnTour } from "../../components/OnTour";
import { Finde, SemanaLinea } from "../../components/Finde";
import { SaveButton } from "../../components/BassFeed";
import { useLocale } from "../../hooks/useLocale";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { DAYS_LONG, MONTHS_ABBR, monthAbbrLocale, getEventDate } from "../../i18n/strings";
import { eventSlug } from "../../utils/slug";
import { noOrphanSep } from "../../utils/format";

// Versión C · Semana (dic 2026): la Agenda como calendario. Siete noches de
// hoy en adelante, una al lado de la otra en escritorio (las columnas bajan
// juntas con la página) y apiladas en el celular con una tira de días fija
// arriba. Se ve la semana entera de un vistazo y se comparan noches.

const FAMILIAS = ["All", "club", "festival"];
const TOPE = 8;                       // fiestas por noche antes de "+N más"
const NO_VENUE = /^(tba|tbc|tbd|secret|secreto)$/i;
const key = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// La noche como se vive: 22 → 23 → 23:59 → 02 (la madrugada va al final).
const noche = (e) => { const [h, m] = (e.time || "23:00").split(":").map(Number); return ((h < 7 ? h + 24 : h) * 60) + (m || 0); };
const venueDe = (ev) => { const v = (ev.venue || "").trim().replace(/^(tba|tbc|tbd)\s*[-–·,]\s*/i, ""); return v && !NO_VENUE.test(v) ? v : null; };

// El scroller real de la página (el panel de Bass), para saltar a una noche.
function scrollerDe(el) {
  let sc = el?.parentElement;
  while (sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
  return sc && sc !== document.body ? sc : null;
}
const reducido = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function Fiesta({ ev, lead, onSelect, en }) {
  const venue = venueDe(ev);
  const lineup = (ev.artists || []).filter(Boolean);
  return (
    <article className={`vc-card${lead ? " is-lead" : ""}`} data-featured={ev.featured ? "true" : undefined}>
      <button type="button" className="vc-card-open" onClick={() => onSelect(ev)}
        aria-label={`${ev.name}${ev.time ? `, ${ev.time}` : ""}${venue ? `, ${en ? "at" : "en"} ${venue}` : ""}`} />
      <div className="vc-card-img">
        <BlThumb image={ev.image} artistImage={ev.artistImage} artistImageName={ev.artistImageName}
          width={lead ? 360 : 120} sizes={lead ? "(max-width: 768px) 92vw, 200px" : "56px"}
          poster={{ text: lineup[0] || ev.name, family: ev.family, seed: ev.name }} />
      </div>
      <div className="vc-card-body">
        <span className="vc-card-time">{ev.time || "—"}{ev.family === "festival" && <em> · {en ? "Festival" : "Festival"}</em>}</span>
        <span className="vc-card-name">{noOrphanSep(ev.name)}</span>
        {lead && lineup.length >= 2 && <span className="vc-card-lineup">{lineup.slice(0, 4).join(" · ")}</span>}
        {venue && <span className="vc-card-venue">{venue}</span>}
      </div>
      <SaveButton slug={eventSlug(ev)} className="vc-save" />
    </article>
  );
}

function Fijo({ c, en }) {
  return (
    <a className="vc-fijo" href={c.link} target="_blank" rel="noopener noreferrer">
      <span className="vc-fijo-k">{en ? "Weekly" : "Fijo"}</span>
      <span className="vc-fijo-name">{c.nombre}</span>
      <span className="vc-fijo-meta">{[c.venue, c.hora].filter(Boolean).join(" · ")}</span>
    </a>
  );
}

export function SemanaGrid({
  base, loading, error, onRetry, onSelect, events,
  filter, onFilter, familyLabels, whereSeg, searchSeg, isMobile,
  activeFilterCount, clearFilters, when, setWhen, search, onSearch,
  savedOnly, setSavedOnly, saved, ciclos, conCiclos, regionFilter, todayInBA,
}) {
  const { t, locale } = useLocale();
  const en = locale === "en";
  const dias = DAYS_LONG[locale] || DAYS_LONG.es;
  const [semana, setSemana] = useState(0);            // 0 = de hoy a +6
  const [abiertas, setAbiertas] = useState(() => new Set());
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetRef = useFocusTrap(sheetOpen, () => setSheetOpen(false));
  const rootRef = useRef(null);
  const [activo, setActivo] = useState(null);
  const lock = useRef(0);

  const hoy = todayInBA();
  const hoyKey = key(hoy);

  // Todas las fiestas de la lista base, por noche (sin familia: los conteos la necesitan).
  const porDia = useMemo(() => {
    const m = new Map();
    for (const ev of base) {
      const d = getEventDate(ev);
      if (!d) continue;
      const k = key(d);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(ev);
    }
    for (const l of m.values()) l.sort((a, b) => noche(a) - noche(b) || (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    return m;
  }, [base]);

  // Hasta dónde hay fiestas: el tope de semanas para adelante.
  const ultimaSemana = useMemo(() => {
    let max = 0;
    for (const ev of base) { const d = getEventDate(ev); if (d) max = Math.max(max, Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - hoy) / 864e5)); }
    return Math.max(0, Math.floor(max / 7));
  }, [base]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (semana > ultimaSemana) setSemana(ultimaSemana); }, [ultimaSemana, semana]);

  // Las siete noches visibles, con sus fiestas (y ciclos fijos) ya filtradas por familia.
  const noches = useMemo(() => {
    const out = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(hoy); d.setDate(hoy.getDate() + semana * 7 + i);
      const k = key(d);
      const todas = porDia.get(k) || [];
      const lista = filter === "All" ? todas : todas.filter((e) => (e.family || "") === filter);
      const fijos = conCiclos && filter !== "festival" ? ciclos.filter((c) => c.dia === d.getDay() && !(c.publicadas || []).includes(iso(d))) : [];
      out.push({ d, k, todas, lista, fijos, finde: [5, 6, 0].includes(d.getDay()), offset: semana * 7 + i });
    }
    return out;
  }, [porDia, semana, filter, ciclos, conCiclos, hoyKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const conteos = useMemo(() => {
    const c = { all: 0 };
    for (const n of noches) {
      c.all += n.todas.length + n.fijos.length;
      for (const e of n.todas) { const f = e.family || "other"; c[f] = (c[f] || 0) + 1; }
      if (n.fijos.length) c.club = (c.club || 0) + n.fijos.length;
    }
    return c;
  }, [noches]);
  const total = noches.reduce((s, n) => s + n.lista.length + n.fijos.length, 0);

  // Con búsqueda (o guardados) y nada esta semana: la próxima semana con coincidencias.
  const proxima = useMemo(() => {
    if (total || !(search || savedOnly)) return null;
    for (let w = 0; w <= ultimaSemana; w++) {
      if (w === semana) continue;
      for (let i = 0; i < 7; i++) {
        const d = new Date(hoy); d.setDate(hoy.getDate() + w * 7 + i);
        const l = (porDia.get(key(d)) || []).filter((e) => filter === "All" || e.family === filter);
        if (l.length) return { w, d };
      }
    }
    return null;
  }, [total, search, savedOnly, ultimaSemana, semana, porDia, filter]); // eslint-disable-line react-hooks/exhaustive-deps

  // Rótulos de la semana.
  const dIni = noches[0].d, dFin = noches[6].d;
  const mes = (d) => monthAbbrLocale(MONTHS_ABBR.es[d.getMonth()], locale);
  const rango = dIni.getMonth() === dFin.getMonth()
    ? `${dIni.getDate()}–${dFin.getDate()} ${mes(dFin)}`
    : `${dIni.getDate()} ${mes(dIni)} – ${dFin.getDate()} ${mes(dFin)}`;
  const titulo = semana === 0 ? (en ? "This week" : "Esta semana") : semana === 1 ? (en ? "Next week" : "La semana que viene") : (en ? `In ${semana} weeks` : `En ${semana} semanas`);
  const nombreDia = (n) => (n.offset === 0 ? t("day.today") : n.offset === 1 ? t("day.tomorrow") : dias[n.d.getDay()]);
  const corto = (n) => (n.offset === 0 ? (en ? "TODAY" : "HOY") : n.offset === 1 ? (en ? "TMRW" : "MAÑ") : dias[n.d.getDay()].slice(0, 3).toUpperCase());
  const fiestas = (n) => (n === 1 ? (en ? "1 party" : "1 fiesta") : en ? `${n} parties` : `${n} fiestas`);

  // Saltar a una noche (la tira del celular). Deja el encabezado justo debajo de la tira.
  const irA = (k, suave = true) => {
    const sec = rootRef.current?.querySelector(`[data-noche="${k}"]`);
    if (!sec) return;
    setActivo(k);
    lock.current = Date.now() + 1500;
    const sc = scrollerDe(sec);
    const zona = sc || window;
    const go = (behavior) => {
      const tira = rootRef.current?.querySelector(".vc-strip");
      const delta = sec.getBoundingClientRect().top - ((tira?.getBoundingClientRect().bottom || 0) + 4);
      if (Math.abs(delta) > 2) zona.scrollBy({ top: delta, behavior });
    };
    go(suave && !reducido() ? "smooth" : "auto");
    // Los flyers que terminan de cargar en el camino corren la lista: se
    // realinea unos segundos, y se suelta apenas la persona desplaza.
    soltar.current();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => go("auto")) : null;
    const timers = [];
    const fin = () => { timers.forEach(clearTimeout); ro?.disconnect(); zona.removeEventListener("wheel", fin); zona.removeEventListener("touchstart", fin); soltar.current = () => {}; };
    zona.addEventListener("wheel", fin, { passive: true }); zona.addEventListener("touchstart", fin, { passive: true });
    timers.push(setTimeout(() => { go("auto"); ro?.observe(rootRef.current.querySelector(".vc-grid")); }, suave ? 650 : 60), setTimeout(fin, 2800));
    soltar.current = fin;
  };
  const soltar = useRef(() => {});
  useEffect(() => () => soltar.current(), []);

  // La tira marca la noche que se está leyendo.
  useEffect(() => {
    if (!isMobile || !rootRef.current) return undefined;
    const secs = [...rootRef.current.querySelectorAll("[data-noche]")];
    const tira = rootRef.current.querySelector(".vc-strip");
    const io = new IntersectionObserver((ents) => {
      const vis = ents.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (vis && Date.now() > lock.current) setActivo(vis.target.dataset.noche);
    }, { rootMargin: `-${Math.round((tira?.getBoundingClientRect().height || 70) + 60)}px 0px -55% 0px` });
    secs.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [isMobile, noches]);

  // Deep link / atajo "Este finde": en el celular, salta al viernes.
  const findeKey = noches.find((n) => n.d.getDay() === 5)?.k;
  useEffect(() => {
    if (when === "finde" && isMobile && findeKey && !loading) {
      const id = setTimeout(() => irA(findeKey, false), 80);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [when, isMobile, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const cambiarSemana = (w) => {
    setSemana(w); setAbiertas(new Set());
    if (w !== 0 && when) setWhen("");
    // Vuelve al principio de la grilla.
    const el = rootRef.current?.querySelector(".vc-weekbar");
    const sc = scrollerDe(el);
    if (el && sc && el.getBoundingClientRect().top < 0) sc.scrollBy({ top: el.getBoundingClientRect().top - 8 });
  };
  const foco = (modo) => { if (when === modo) setWhen(""); else { setWhen(modo); if (semana) setSemana(0); } };

  // Filtros puestos (Hoy / Este finde no cuentan: viven en la barra de la semana).
  const nFiltros = activeFilterCount - (when ? 1 : 0) + (filter !== "All" ? 1 : 0);

  const expandir = (k) => setAbiertas((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });

  const savedBtn = (saved.length > 0 || savedOnly) && (
    <button type="button" className={`vc-chip vc-chip-saved${savedOnly ? " is-on" : ""}`} onClick={() => setSavedOnly((v) => !v)} aria-pressed={savedOnly}>
      <svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21V3z" fill={savedOnly ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
      {t("saved.label")} {saved.length}
    </button>
  );

  return (
    <div className={`vc${when ? ` is-${when}` : ""}`} ref={rootRef}>
      {/* Una fila de control: familia · dónde · buscar (en el celular, buscar + Filtros). */}
      <div className="vc-controls">
        {isMobile ? (
          <div className="bl-ctrl-bar bl-ctrl-bar-compact vc-ctrl">
            {searchSeg}
            <button type="button" className={`bl-ctrl-filters-btn${nFiltros ? " has-filters" : ""}`} onClick={() => setSheetOpen(true)} aria-haspopup="dialog" aria-expanded={sheetOpen}>
              {t("filter.filters")}
              {nFiltros > 0 && <span className="bl-ctrl-filters-count">{nFiltros}</span>}
            </button>
          </div>
        ) : (
          <div className="vc-controls-d">
            <FilterBar items={FAMILIAS} active={filter} onChange={onFilter} className="vc-fam" labels={familyLabels} counts={conteos} />
            <div className="bl-ctrl-bar vc-ctrl">{whereSeg}{searchSeg}</div>
          </div>
        )}
      </div>

      {sheetOpen && createPortal(
        <div className="bl-sheet-overlay" onClick={(e) => { if (e.target === e.currentTarget) setSheetOpen(false); }}>
          <div className="bl-sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={t("filter.sheetTitle")}>
            <div className="bl-sheet-grip" aria-hidden="true" />
            <div className="bl-sheet-head">
              <h2 className="bl-sheet-title">{t("filter.sheetTitle")}</h2>
              {(activeFilterCount > 0 || filter !== "All") && (
                <button type="button" className="bl-sheet-clear" onClick={() => { clearFilters(); onFilter("All"); }}>{t("filter.clear")}</button>
              )}
            </div>
            <div className="bl-sheet-body">
              <div className="bl-ctrl-seg">
                <span className="bl-ctrl-k">{en ? "Type" : "Tipo"}</span>
                <FilterBar items={FAMILIAS} active={filter} onChange={onFilter} className="vc-fam" labels={familyLabels} counts={conteos} />
              </div>
              {whereSeg}
            </div>
            <button type="button" className="bl-sheet-apply" onClick={() => setSheetOpen(false)}>{t("filter.apply", { n: total })}</button>
          </div>
        </div>,
        document.body
      )}

      {/* La semana: cuál es, cuántas hay, para dónde ir. */}
      <div className="vc-weekbar">
        <button type="button" className="vc-nav" onClick={() => cambiarSemana(semana - 1)} disabled={semana === 0} aria-label={en ? "Previous week" : "Semana anterior"}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className="vc-week-t" aria-live="polite">
          <span className="vc-week-name">{titulo}</span>
          <span className="vc-week-range">{rango}{!loading && <> · <b>{fiestas(total)}</b></>}</span>
        </div>
        <button type="button" className="vc-nav" onClick={() => cambiarSemana(semana + 1)} disabled={semana >= ultimaSemana} aria-label={en ? "Next week" : "Semana siguiente"}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className="vc-chips">
          <button type="button" className={`vc-chip${when === "hoy" ? " is-on" : ""}`} onClick={() => foco("hoy")} aria-pressed={when === "hoy"}>{t("day.today")}</button>
          <button type="button" className={`vc-chip${when === "finde" ? " is-on" : ""}`} onClick={() => foco("finde")} aria-pressed={when === "finde"}>{t("filter.thisWeekend")}</button>
          {savedBtn}
        </div>
      </div>

      {loading ? <EventSkeleton />
        : error ? <div className="vc-empty"><button type="button" className="vc-chip" onClick={onRetry}>{error}</button></div>
        : (
          <>
            {/* Celular: la tira de las siete noches, fija arriba. */}
            {isMobile && (
              <nav className="vc-strip" aria-label={en ? "Nights of the week" : "Noches de la semana"}>
                {noches.map((n) => {
                  const c = n.lista.length + n.fijos.length;
                  const on = (activo || noches[0].k) === n.k;
                  return (
                    <button key={n.k} type="button" className={`vc-strip-d${on ? " is-on" : ""}${n.k === hoyKey ? " is-hoy" : ""}${c ? "" : " is-zero"}${n.finde ? " is-finde" : ""}`}
                      onClick={() => irA(n.k)} aria-current={on ? "true" : undefined} aria-label={`${nombreDia(n)} ${n.d.getDate()}: ${fiestas(c)}`}>
                      <span className="vc-strip-l">{corto(n)}</span>
                      <span className="vc-strip-n">{n.d.getDate()}</span>
                      <span className="vc-strip-c">{c || "–"}</span>
                    </button>
                  );
                })}
              </nav>
            )}

            {proxima && (
              <div className="vc-empty">
                {en ? "Nothing this week." : "Nada esta semana."}{" "}
                <button type="button" className="vc-chip is-on" onClick={() => cambiarSemana(proxima.w)}>
                  {en ? "Next match" : "Próxima coincidencia"}: {dias[proxima.d.getDay()].slice(0, 3)} {proxima.d.getDate()} {mes(proxima.d)} →
                </button>
              </div>
            )}

            <div className="vc-grid" role="region" aria-label={en ? "Week calendar" : "Calendario de la semana"}>
              {noches.map((n) => {
                const c = n.lista.length + n.fijos.length;
                const abierta = abiertas.has(n.k);
                const vis = abierta ? n.lista : n.lista.slice(0, TOPE);
                const resto = n.lista.length - vis.length;
                const enFoco = (when === "hoy" && n.k === hoyKey) || (when === "finde" && n.finde);
                const dim = when && !enFoco;
                return (
                  <section key={n.k} data-noche={n.k}
                    className={`vc-col${n.k === hoyKey ? " is-hoy" : ""}${n.finde ? " is-finde" : ""}${enFoco ? " is-foco" : ""}${dim ? " is-dim" : ""}${c ? "" : " is-zero"}`}
                    aria-label={`${nombreDia(n)} ${n.d.getDate()} ${mes(n.d)}: ${fiestas(c)}`}>
                    <h2 className="vc-col-head">
                      <span className="vc-col-day">{nombreDia(n)}</span>
                      <span className="vc-col-date">{n.d.getDate()} <small>{mes(n.d)}</small></span>
                      <span className="vc-col-n">{c ? fiestas(c) : (en ? "No parties" : "Sin fiestas")}</span>
                    </h2>
                    <div className="vc-col-body">
                      {vis.map((ev, i) => <Fiesta key={`${ev.name}-${ev.venue}-${ev.time}`} ev={ev} lead={i === 0} onSelect={onSelect} en={en} />)}
                      {resto > 0 && (
                        <button type="button" className="vc-more" onClick={() => expandir(n.k)} aria-expanded={false}>
                          +{resto} {en ? "more" : "más"}
                        </button>
                      )}
                      {abierta && n.lista.length > TOPE && (
                        <button type="button" className="vc-more" onClick={() => expandir(n.k)} aria-expanded={true}>{en ? "Show less" : "Ver menos"}</button>
                      )}
                      {n.fijos.map((cf) => <Fijo key={cf.id} c={cf} en={en} />)}
                      {!c && <span className="vc-col-vacia" aria-hidden="true">—</span>}
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Lo que no es la semana va abajo, nunca en el medio. */}
            <div className="vc-after">
              {!search && regionFilter === "amba" && <OnTour events={events} onSelect={onSelect} compact />}
              {!savedOnly && <><Finde events={events} onSelect={onSelect} /><SemanaLinea /></>}
              <div className="bl-end-of-set">
                <a className="bl-end-of-set-cal" href={`webcal://${window.location.host}/agenda.ics`}>{t("feed.subscribeCal")}</a>
              </div>
            </div>
          </>
        )}
    </div>
  );
}
