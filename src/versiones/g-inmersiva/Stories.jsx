import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ProxiedImg, Poster } from "../../components/BlThumb";
import { SaveButton } from "../../components/BassFeed";
import { CicloFila } from "../../components/Ciclos";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { DAYS_LONG, MONTHS_ABBR, monthAbbrLocale, eventStamp } from "../../i18n/strings";
import { eventSlug } from "../../utils/slug";
import { setAmbiente } from "./Ambiente";
import { ambienteDe, claveDia, diaDe, hoyBA, sinTBA } from "./noche";

/* La Agenda Inmersiva. Mobile: stories — una fiesta por pantalla, con snap
   vertical, el flyer nítido al centro y su propio color de ambiente detrás.
   Desktop: cine — el flyer grande a la izquierda y la lista de la noche a la
   derecha; pasar por una fila cambia el flyer y el ambiente. Arriba, en
   vidrio: cuándo (Hoy · Mañana · Finde · Semana · Todo) y la tira de días. */

const WHENS = ["hoy", "manana", "finde", "semana", ""];

function Flyer({ ev, width, fill }) {
  const [falla, setFalla] = useState(false);
  if (ev.image && !falla) return <ProxiedImg src={ev.image} width={width} className={`vg-flyer-img${fill ? " fill" : ""}`} onFail={() => setFalla(true)} />;
  return <div className="vg-flyer-poster"><div className="bl-thumb bl-thumb-poster"><Poster text={(ev.artists && ev.artists[0]) || ev.name} family={ev.family} seed={ev.name} /></div></div>;
}

export function Stories({ eventos, ciclos, conteos, when, setWhen, isMobile, locale, t, onSelect, buscar, filtros, nFiltros, extras, vacio }) {
  const en = locale === "en";
  const dias = DAYS_LONG[locale] || DAYS_LONG.es;
  const hoy = hoyBA();
  const etiquetaDia = (d) => {
    const dif = Math.round((d - hoy) / 864e5);
    if (dif === 0) return en ? "Today" : "Hoy";
    if (dif === 1) return en ? "Tomorrow" : "Mañana";
    return dias[d.getDay()];
  };
  const corto = (d) => etiquetaDia(d).slice(0, 3).toUpperCase();
  const mes = (d) => monthAbbrLocale(MONTHS_ABBR.es[d.getMonth()], locale);

  // Noches: eventos + ciclos agrupados por día, en orden.
  const noches = useMemo(() => {
    const m = new Map();
    for (const ev of eventos) {
      const d = diaDe(ev); if (!d) continue;
      const k = claveDia(d);
      if (!m.has(k)) m.set(k, { k, d, evs: [], ciclos: [] });
      m.get(k).evs.push(ev);
    }
    for (const c of ciclos) {
      if (!m.has(c.key)) m.set(c.key, { k: c.key, d: new Date(c.d.getFullYear(), c.d.getMonth(), c.d.getDate()), evs: [], ciclos: [] });
      m.get(c.key).ciclos.push(...c.filas.map((f) => f.c));
    }
    return [...m.values()].sort((a, b) => a.d - b.d);
  }, [eventos, ciclos]);

  const total = eventos.length;
  const etiquetasWhen = { hoy: en ? "Today" : "Hoy", manana: en ? "Tomorrow" : "Mañana", finde: en ? "Weekend" : "Finde", semana: en ? "Week" : "Semana", "": en ? "All" : "Todo" };

  // Día visible (marca la tira) y fiesta en foco (manda el flyer y el ambiente).
  const [diaActivo, setDiaActivo] = useState(null);
  const [foco, setFoco] = useState(null);
  const lista = useRef(null);
  const tira = useRef(null);
  const primera = noches[0]?.evs[0] || null;
  const enFoco = foco || primera;

  useEffect(() => { setFoco(null); }, [eventos]);
  useEffect(() => { setAmbiente(ambienteDe(enFoco), enFoco?.name || "bass"); }, [enFoco]);

  // Observador: en mobile, la story que ocupa la pantalla; en desktop, el
  // encabezado de noche que pasa por arriba.
  useEffect(() => {
    const root = lista.current; if (!root) return undefined;
    const els = [...root.querySelectorAll("[data-vg-obs]")];
    const io = new IntersectionObserver((ents) => {
      const vis = ents.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!vis) return;
      setDiaActivo(vis.target.dataset.vgDia);
      if (isMobile && vis.target.dataset.vgEv) {
        const n = noches.find((x) => x.k === vis.target.dataset.vgDia);
        const ev = n?.evs[+vis.target.dataset.vgEv];
        if (ev) setFoco(ev);
      }
    }, isMobile ? { threshold: [0.55, 0.8] } : { rootMargin: "-20% 0px -60% 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [noches, isMobile]);

  // Alto de cada story = el panel que scrollea menos la barra de vidrio fija.
  const raiz = useRef(null);
  useEffect(() => {
    const r = raiz.current; if (!r) return undefined;
    const panel = r.closest(".bl-swipe-panel"); const bar = r.querySelector(".vg-barra");
    if (!panel || !bar) return undefined;
    const mide = () => { r.style.setProperty("--vg-ph", panel.clientHeight + "px"); r.style.setProperty("--vg-bh", bar.offsetHeight + "px"); };
    mide();
    const ro = new ResizeObserver(mide); ro.observe(panel); ro.observe(bar);
    return () => ro.disconnect();
  }, [isMobile, noches.length > 0]);

  // La pestaña activa de la tira siempre a la vista.
  useEffect(() => {
    const b = tira.current?.querySelector(`[data-k="${diaActivo}"]`);
    if (b && tira.current) tira.current.scrollTo({ left: b.offsetLeft - tira.current.clientWidth / 2 + b.clientWidth / 2, behavior: "smooth" });
  }, [diaActivo]);

  const saltar = (k) => {
    const el = lista.current?.querySelector(`[data-vg-dia="${k}"]`);
    if (!el) return;
    setDiaActivo(k);
    el.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  // Filtros (dónde, tipo, buscar) en una hoja: mobile desde abajo, desktop al centro.
  const [hoja, setHoja] = useState(false);
  const hojaRef = useFocusTrap(hoja, () => setHoja(false));

  const barra = (
    <div className="vg-barra">
      <div className="vg-fila1">
      <div className="vg-whens" role="group" aria-label={en ? "When" : "Cuándo"}>
        {WHENS.map((w) => (
          <button key={w || "todo"} type="button" className={`vg-when${when === w ? " on" : ""}`} aria-pressed={when === w} onClick={() => setWhen(w)}>
            {etiquetasWhen[w]}<span className="vg-when-n">{conteos[w || "todo"] ?? 0}</span>
          </button>
        ))}
      </div>
        <button type="button" className={`vg-filtros${nFiltros ? " on" : ""}`} onClick={() => setHoja(true)} aria-haspopup="dialog" aria-label={en ? "Search and filter" : "Buscar y filtrar"}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M15 15l5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          {nFiltros > 0 && <span className="vg-filtros-n">{nFiltros}</span>}
        </button>
      </div>
      {noches.length > 1 && (
        <div className="vg-tira" ref={tira} role="tablist" aria-label={en ? "Nights" : "Noches"}>
          {noches.map((n) => {
            const c = n.evs.length || n.ciclos.length;
            return (
              <button key={n.k} data-k={n.k} type="button" role="tab" aria-selected={diaActivo === n.k} className={`vg-dia${diaActivo === n.k ? " on" : ""}`} onClick={() => saltar(n.k)}>
                <span className="vg-dia-d">{corto(n.d)}</span>
                <span className="vg-dia-n">{n.d.getDate()}</span>
                <span className="vg-dia-c">{c}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const hojaNodo = hoja && createPortal(
    <div className="vg-hoja-velo" onClick={(e) => { if (e.target === e.currentTarget) setHoja(false); }}>
      <div className="vg-hoja" ref={hojaRef} role="dialog" aria-modal="true" aria-label={en ? "Search and filter" : "Buscar y filtrar"}>
        <div className="vg-hoja-head">
          <h2>{en ? "Search and filter" : "Buscar y filtrar"}</h2>
          <button type="button" className="vg-hoja-x" onClick={() => setHoja(false)} aria-label={t("common.close")}>✕</button>
        </div>
        <div className="vg-hoja-body">{buscar}{filtros}</div>
        <button type="button" className="vg-hoja-ver" onClick={() => setHoja(false)}>{en ? `Show ${total}` : `Ver ${total} ${total === 1 ? "fiesta" : "fiestas"}`}</button>
      </div>
    </div>,
    document.body
  );

  const meta = (ev, d) => [etiquetaDia(d), ev.time].filter(Boolean).join(" · ");
  const lineup = (ev, n = 4) => (ev.artists || []).filter(Boolean).slice(0, n).join(" · ");
  const ciclosNodo = (cs) => cs.length > 0 && (
    <div className="vg-fijos">
      <span className="vg-fijos-k">{en ? "Every week" : "Fijos · todas las semanas"}</span>
      {cs.map((c) => <CicloFila key={c.id} c={c} />)}
    </div>
  );

  if (!noches.length) {
    return (<div className="vg-agenda" ref={raiz}>{barra}<div className="vg-vacio">{vacio}</div>{hojaNodo}</div>);
  }

  // ── Mobile: stories ──
  if (isMobile) {
    return (
      <div className="vg-agenda vg-st-m" ref={raiz}>
        {barra}
        <div className="vg-stories" ref={lista}>
          {noches.map((n) => {
            if (!n.evs.length) return (
              <section key={n.k} className="vg-story vg-story-fijos" data-vg-obs data-vg-dia={n.k}>
                <p className="vg-st-kicker">{etiquetaDia(n.d)} · {n.d.getDate()} {mes(n.d)}</p>
                {ciclosNodo(n.ciclos)}
              </section>
            );
            return n.evs.map((ev, i) => (
              <article key={`${n.k}-${i}-${ev.name}`} className="vg-story" data-vg-obs data-vg-dia={n.k} data-vg-ev={i}>
                <p className="vg-st-kicker">
                  <span>{meta(ev, n.d)}</span>
                  <span className="vg-st-pos">{i + 1}/{n.evs.length}</span>
                </p>
                <button type="button" className="vg-st-flyer" onClick={() => onSelect(ev)} aria-label={`${ev.name} — ${en ? "see party" : "ver fiesta"}`}>
                  <Flyer ev={ev} width={360} />
                </button>
                <div className="vg-st-info">
                  <h3 className="vg-st-nombre">{ev.name}</h3>
                  {sinTBA(ev.venue) && <p className="vg-st-venue">{sinTBA(ev.venue)}</p>}
                  {lineup(ev) && <p className="vg-st-lineup">{lineup(ev)}</p>}
                  <div className="vg-st-acciones">
                    <button type="button" className="vg-ver" onClick={() => onSelect(ev)}>{en ? "See party" : "Ver fiesta"} <span aria-hidden="true">→</span></button>
                    <SaveButton slug={eventSlug(ev)} className="vg-guardar" />
                  </div>
                  {i === n.evs.length - 1 && ciclosNodo(n.ciclos)}
                </div>
              </article>
            ));
          })}
          <div className="vg-extras">{extras}</div>
        </div>
        {hojaNodo}
      </div>
    );
  }

  // ── Desktop: cine ──
  return (
    <div className="vg-agenda vg-cine" ref={raiz}>
      {barra}
      <div className="vg-cine-grid">
        <div className="vg-pantalla" aria-live="polite">
          {enFoco && (
            <button type="button" key={enFoco.name + enFoco.day} className="vg-pantalla-flyer" onClick={() => onSelect(enFoco)} aria-label={`${enFoco.name} — ${en ? "see party" : "ver fiesta"}`}>
              <Flyer ev={enFoco} width={560} />
            </button>
          )}
          {enFoco && (
            <div className="vg-pantalla-info">
              <p className="vg-st-kicker">{meta(enFoco, diaDe(enFoco) || hoy)}{eventStamp(enFoco, t) ? ` · ${eventStamp(enFoco, t)}` : ""}</p>
              <h2 className="vg-pantalla-nombre">{enFoco.name}</h2>
              <p className="vg-st-venue">{sinTBA(enFoco.venue)}</p>
            </div>
          )}
        </div>
        <div className="vg-lista" ref={lista}>
          {noches.map((n) => (
            <section key={n.k} className="vg-noche">
              <h2 className="vg-noche-h" data-vg-obs data-vg-dia={n.k}>
                <span className="vg-noche-d">{etiquetaDia(n.d)}</span>
                <span className="vg-noche-f">{n.d.getDate()} {mes(n.d)}</span>
                <span className="vg-noche-c">{n.evs.length || n.ciclos.length} {(n.evs.length || n.ciclos.length) === 1 ? (en ? "party" : "fiesta") : (en ? "parties" : "fiestas")}</span>
              </h2>
              {n.evs.map((ev, i) => (
                <div key={`${i}-${ev.name}`} className={`vg-fila${enFoco === ev ? " on" : ""}`} onMouseEnter={() => setFoco(ev)}>
                  <button type="button" className="vg-fila-btn" onFocus={() => setFoco(ev)} onClick={() => onSelect(ev)}>
                    <span className="vg-fila-hora">{ev.time || "—"}</span>
                    <span className="vg-fila-thumb" aria-hidden="true"><Flyer ev={ev} width={64} fill /></span>
                    <span className="vg-fila-txt">
                      <span className="vg-fila-nombre">{ev.name}</span>
                      <span className="vg-fila-meta">{[sinTBA(ev.venue), lineup(ev, 3)].filter(Boolean).join(" — ")}</span>
                    </span>
                  </button>
                  <SaveButton slug={eventSlug(ev)} className="vg-guardar" />
                </div>
              ))}
              {ciclosNodo(n.ciclos)}
            </section>
          ))}
          <div className="vg-extras">{extras}</div>
        </div>
      </div>
      {hojaNodo}
    </div>
  );
}
