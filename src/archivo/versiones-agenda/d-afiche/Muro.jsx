import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BlThumb } from "../../components/BlThumb";
import { imgUrl, imgSrcSet } from "../../utils/img";
import { useLocale } from "../../hooks/useLocale";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { monthAbbrLocale, monthLongLocale } from "../../i18n/strings";
import { noOrphanSep } from "../../utils/format";
import { eventSlug } from "../../utils/slug";

// Versión D · Afiche: la agenda como un muro de afiches de la ciudad. El flyer
// manda —en su proporción real, entero—; los días son titulares gigantes y los
// controles viven en un dock abajo, al alcance del pulgar.

const TBA = /^\s*(tba|tbc|a confirmar)\s*$/i;
const venueOk = (v) => v && !TBA.test(v);

const DIAS_CICLO = { es: ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"], en: ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"] };

// El flyer entero, a su proporción: el alto lo pone la imagen (por eso el muro
// es de columnas). Si no hay imagen o falla, el póster de la casa (BlThumb).
function Flyer({ ev, eager }) {
  const [fail, setFail] = useState(false);
  const [direct, setDirect] = useState(false);
  const [ready, setReady] = useState(false);
  if (!ev.image || fail) {
    return (
      <div className="vd-flyer vd-flyer-poster">
        <BlThumb image={null} artistImage={ev.artistImage} artistImageName={ev.artistImageName} poster={{ text: (ev.artists && ev.artists[0]) || ev.name, family: ev.family, seed: ev.name }} />
      </div>
    );
  }
  const proxied = imgUrl(ev.image, 360);
  const useDirect = direct || proxied === ev.image;
  return (
    <div className={`vd-flyer${ready ? " is-ready" : ""}`}>
      <img
        src={useDirect ? ev.image : proxied}
        srcSet={useDirect ? undefined : imgSrcSet(ev.image)}
        sizes="(max-width: 640px) 100vw, (max-width: 1100px) 33vw, 300px"
        alt=""
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        onLoad={() => setReady(true)}
        onError={() => { if (!useDirect) setDirect(true); else setFail(true); }}
      />
    </div>
  );
}

function Afiche({ ev, onSelect, SaveButton, eager, idx }) {
  const { locale } = useLocale();
  const artists = (ev.artists || []).filter(Boolean);
  const lineup = artists.length >= 2 ? artists.slice(0, 5).join(" · ") : null;
  const lugar = venueOk(ev.venue) ? ev.venue : null;
  const tag = ev.family === "festival" ? (locale === "en" ? "Festival" : "Festival") : (ev.genre && ev.genre !== "Electronic" ? ev.genre : null);
  return (
    <article className="vd-afiche vd-in" style={{ "--i": idx % 6 }} data-featured={ev.featured ? "" : undefined}>
      <Flyer ev={ev} eager={eager} />
      {ev.time && <span className="vd-time-chip" aria-hidden="true">{ev.time}</span>}
      {/* Panel de info: en desktop aparece sobre el afiche al pasar o enfocar;
          en táctil queda siempre debajo. */}
      <div className="vd-info">
        <div className="vd-info-top">
          {ev.time && <span className="vd-time">{ev.time}</span>}
          {tag && <span className="vd-tag">{tag}</span>}
        </div>
        <h3 className="vd-name">{noOrphanSep(ev.name)}</h3>
        {lugar && <p className="vd-venue">{lugar}</p>}
        {lineup && <p className="vd-lineup">{lineup}</p>}
      </div>
      <button
        type="button"
        className="vd-open"
        onClick={() => onSelect(ev)}
        aria-label={`${ev.name}${ev.time ? `, ${ev.time}` : ""}${lugar ? `, ${lugar}` : ""}`}
      />
      <SaveButton slug={eventSlug(ev)} className="vd-save" />
    </article>
  );
}

function CicloAfiche({ c, idx }) {
  const { locale } = useLocale();
  const l = locale === "en" ? "en" : "es";
  const d = DIAS_CICLO[l][c.dia];
  const cuando = l === "en" ? (c.frecuencia === "casi semanal" ? `most ${d}` : `every ${d.slice(0, -1)}`) : (c.frecuencia === "casi semanal" ? `casi todos los ${d}` : `todos los ${d}`);
  return (
    <a className="vd-afiche vd-ciclo vd-in" style={{ "--i": idx % 6 }} href={c.link} target="_blank" rel="noopener noreferrer">
      <span className="vd-ciclo-k">{l === "en" ? "Weekly" : "Fijo"} · {cuando}</span>
      <span className="vd-ciclo-name">{c.nombre}</span>
      <span className="vd-ciclo-meta">{[c.venue, c.hora, c.estilo].filter(Boolean).join(" · ")}</span>
      <span className="vd-ciclo-go" aria-hidden="true">↗</span>
    </a>
  );
}

// Cuántas columnas entran (afiches de ~250 px de mínimo; en el celular, dos).
function useCols(ref) {
  const [cols, setCols] = useState(() => (typeof window !== "undefined" && window.innerWidth < 640 ? 2 : 5));
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => {
      const w = e.contentRect.width;
      setCols(w < 640 ? 2 : Math.max(3, Math.min(6, Math.floor((w + 20) / 270))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return cols;
}

// Un día: el titular gigante + su versión reducida, fija arriba mientras se
// recorre ese día (aparece cuando el titular sale de vista).
function Dia({ dia, cols, nodes }) {
  const { locale } = useLocale();
  const headRef = useRef(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const el = headRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const n = dia.count;
  const word = locale === "en" ? (n === 1 ? "party" : "parties") : (n === 1 ? "fiesta" : "fiestas");
  const num = parseInt(dia.day, 10);
  const fecha = `${num} ${monthAbbrLocale(dia.month, locale)}`;
  // En el celular el primero del día va a lo ancho (cartel); el resto, de a dos.
  const lead = cols === 2 && nodes.length > 2 ? nodes[0] : null;
  const rest = lead ? nodes.slice(1) : nodes;
  // En desktop la grilla no se achica con pocos afiches (si no, uno solo ocupaba todo el ancho y se pixelaba).
  const columnas = Array.from({ length: cols === 2 ? Math.min(cols, Math.max(1, rest.length)) : cols }, () => []);
  rest.forEach((node, i) => columnas[i % columnas.length].push(node));
  const len = String(dia.label).length + String(num).length + 1;
  return (
    <section className="vd-dia" aria-labelledby={`vd-d-${dia.key}`}>
      <div className={`vd-dia-pin${stuck ? " is-on" : ""}`} aria-hidden="true">
        <div className="vd-dia-pin-in">
          <span className="vd-dia-pin-l">{dia.label}</span>
          <span className="vd-dia-pin-d">{fecha}</span>
          <span className="vd-dia-pin-n">{n} {word}</span>
        </div>
      </div>
      <h2 className="vd-dia-head" id={`vd-d-${dia.key}`} ref={headRef} style={{ "--len": len }}>
        <span className="vd-dia-big">
          <span className="vd-dia-label">{dia.label}</span>{" "}
          <span className="vd-dia-num">{num}</span>
        </span>
        <span className="vd-dia-meta">
          <span>{monthLongLocale(dia.month, locale)}</span>
          <span className="vd-dia-n">{n} {word}</span>
        </span>
      </h2>
      {lead && <div className="vd-lead">{lead}</div>}
      <div className="vd-muro" style={{ "--cols": columnas.length }}>
        {columnas.map((c, i) => <div className="vd-col" key={i}>{c}</div>)}
      </div>
    </section>
  );
}

// Arma los días a partir de la lista agrupada del feed (header / event / ciclo).
export function diasDe(grouped) {
  const out = [];
  for (const g of grouped) {
    if (g.type === "header") out.push({ key: g.key, label: g.label, day: g.day, month: g.month, items: [], count: 0 });
    else if ((g.type === "event" || g.type === "ciclo") && out.length) { out[out.length - 1].items.push(g); out[out.length - 1].count++; }
  }
  return out;
}

export function Muro({ dias, onSelect, SaveButton }) {
  const ref = useRef(null);
  const cols = useCols(ref);
  // Aparición escalonada al entrar en pantalla (una sola vez por afiche).
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const els = [...root.querySelectorAll(".vd-in:not(.is-in)")];
    if (typeof IntersectionObserver === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      els.forEach((el) => el.classList.add("is-in"));
      return undefined;
    }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -4% 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [dias, cols]);
  let i = 0;
  return (
    <div className="vd-dias" ref={ref}>
      {dias.map((dia, di) => (
        <Dia dia={dia} key={dia.key} cols={cols} nodes={dia.items.map((it) => {
          const idx = i++;
          if (it.type === "ciclo") return <CicloAfiche c={it.c} key={it.key} idx={idx} />;
          const ev = it.data;
          return <Afiche ev={ev} key={`${ev.day}-${ev.month}-${ev.venue}-${ev.name}`} onSelect={onSelect} SaveButton={SaveButton} eager={di === 0 && idx < 6} idx={idx} />;
        })} />
      ))}
    </div>
  );
}

// ¿Se ve la Agenda de Bass? (el dock no puede quedar sobre el home ni sobre Layer)
function useBassVisible() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const root = document.querySelector(".bl-root");
    if (!root) return undefined;
    const check = () => setOn(root.dataset.section === "bass" && !root.classList.contains("view-home"));
    check();
    const mo = new MutationObserver(check);
    mo.observe(root, { attributes: true, attributeFilter: ["class", "data-section"] });
    return () => mo.disconnect();
  }, []);
  return on;
}

const TIEMPOS = [
  { k: "hoy", es: "Hoy", en: "Today" },
  { k: "manana", es: "Mañana", en: "Tmrw" },
  { k: "finde", es: "Finde", en: "Wknd" },
  { k: "semana", es: "Semana", en: "Week" },
  { k: "", es: "Todo", en: "All" },
];

// Dock inferior: cuándo (atajos) + buscar + filtros. Va por portal a <body>
// (el contenedor del swipe tiene transform y rompería el position:fixed).
export function Dock({ when, setWhen, search, onSearch, isMobile, activeCount, onOpenSheet, sheetOpen }) {
  const { locale } = useLocale();
  const visible = useBassVisible();
  if (!visible) return null;
  const en = locale === "en";
  return createPortal(
    <nav className={`vd-dock${sheetOpen ? " is-under" : ""}`} aria-label={en ? "Agenda: when and filters" : "Agenda: cuándo y filtros"}>
      <div className="vd-dock-when" role="group" aria-label={en ? "When" : "Cuándo"}>
        {TIEMPOS.map((x) => (
          <button key={x.k || "todo"} type="button" className={`vd-dock-btn${when === x.k ? " is-on" : ""}`} aria-pressed={when === x.k} onClick={() => setWhen(x.k)}>
            {en ? x.en : x.es}
          </button>
        ))}
      </div>
      {!isMobile && (
        <label className="vd-dock-search">
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M10.4 10.4 14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
          <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={en ? "Artist, club or party" : "Artista, club o fiesta"} aria-label={en ? "Search" : "Buscar"} />
        </label>
      )}
      <button type="button" className={`vd-dock-filt${activeCount ? " has" : ""}`} onClick={onOpenSheet} aria-haspopup="dialog" aria-expanded={sheetOpen} aria-label={isMobile ? (en ? "Search and filters" : "Buscar y filtrar") : (en ? "Filters" : "Filtros")}>
        {isMobile ? (
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M10.4 10.4 14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        ) : (
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2 4h12M4.5 8h7M7 12h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        )}
        {activeCount > 0 && <span className="vd-dock-badge">{activeCount}</span>}
      </button>
    </nav>,
    document.body
  );
}

export function Sheet({ open, onClose, isMobile, search, onSearch, whereSeg, familyItems, filter, onFilter, familyLabels, counts, nVisibles, activeCount, onClear }) {
  const { locale, t } = useLocale();
  const ref = useFocusTrap(open, onClose);
  if (!open) return null;
  const en = locale === "en";
  return createPortal(
    <div className="vd-sheet-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="vd-sheet" ref={ref} role="dialog" aria-modal="true" aria-label={en ? "Search and filters" : "Buscar y filtrar"}>
        <div className="vd-sheet-head">
          <h2 className="vd-sheet-title">{en ? "Search and filters" : "Buscar y filtrar"}</h2>
          {activeCount > 0 && <button type="button" className="vd-sheet-clear" onClick={onClear}>{t("filter.clear")}</button>}
        </div>
        {isMobile && (
          <label className="vd-sheet-search">
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M10.4 10.4 14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={en ? "Artist, club or party" : "Artista, club o fiesta"} aria-label={en ? "Search" : "Buscar"} enterKeyHint="search" onKeyDown={(e) => { if (e.key === "Enter") onClose(); }} />
          </label>
        )}
        <div className="vd-sheet-sec">
          <span className="vd-sheet-k">{en ? "Type" : "Tipo"}</span>
          <div className="vd-sheet-seg" role="group">
            {familyItems.map((f) => {
              const n = f === "All" ? counts.all : counts[f];
              return (
                <button key={f} type="button" className={`vd-sheet-opt${filter === f ? " is-on" : ""}`} aria-pressed={filter === f} onClick={() => onFilter(f)} disabled={f !== "All" && !n}>
                  {f === "All" ? t("common.all") : familyLabels[f]} <span className="vd-sheet-n">{n || 0}</span>
                </button>
              );
            })}
          </div>
        </div>
        {whereSeg && <div className="vd-sheet-sec vd-sheet-where">{whereSeg}</div>}
        <button type="button" className="vd-sheet-apply" onClick={onClose}>
          {en ? `See ${nVisibles} ${nVisibles === 1 ? "party" : "parties"}` : `Ver ${nVisibles} ${nVisibles === 1 ? "fiesta" : "fiestas"}`}
        </button>
      </div>
    </div>,
    document.body
  );
}
