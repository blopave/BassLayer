import { useMemo, useState } from "react";
import { useLocale } from "../../hooks/useLocale";
import { BlThumb } from "../../components/BlThumb";
import { SaveButton } from "../../components/BassFeed";
import { OnTour } from "../../components/OnTour";
import { Finde, SemanaLinea } from "../../components/Finde";
import { getEventDate, eventStamp } from "../../i18n/strings";
import { eventSlug } from "../../utils/slug";

/* ══════════════════════════════════════════════════════════════
   Rave — la Agenda como timetable de festival (diseño f-rave).
   Arriba, los atajos de tiempo como bloques; abajo, cada día es una banda
   con el número gigante y las fiestas en filas duras, por hora de noche.
   La cronología no se corta: De gira, el finde y La Semana van al final.
   ══════════════════════════════════════════════════════════════ */

const DIAS = {
  es: ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};
const MESES = {
  es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
  en: ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"],
};

// Hasta las 7 de la mañana la noche de ayer sigue siendo "hoy" (igual que el original).
const BA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" });
function hoyBA() {
  const p = BA.formatToParts(new Date(Date.now() - 7 * 36e5)).reduce((a, x) => (a[x.type] = x.value, a), {});
  return new Date(+p.year, +p.month - 1, +p.day);
}
const soloDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dif = (d, hoy) => Math.round((soloDia(d) - hoy) / 864e5);
const clave = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
// Viernes a domingo de este finde (si ya es finde, el que está corriendo).
function finde(hoy) {
  const dow = hoy.getDay();
  const off = dow === 5 ? 0 : dow === 6 ? -1 : dow === 0 ? -2 : 5 - dow;
  return [off, off + 2];
}
// Orden de una noche: la madrugada (antes de las 7) va al final.
const deNoche = (e) => { const [h, m] = (e.time || "23:00").split(":").map(Number); return (h < 7 ? h + 24 : h) * 60 + (m || 0); };
const venueReal = (v) => (v && !/^\s*tba\b/i.test(v) ? v.replace(/^TBA\s*[-–·]\s*/i, "") : "");
const artistas = (ev) => (ev.artists || []).filter((a) => a && !/^\s*(artists\s+)?tba\s*$/i.test(a));

const CUANDO = ["hoy", "manana", "finde", "semana", ""];
// Rango de días (desde hoy) de cada atajo.
function rango(w, hoy) {
  if (w === "hoy") return [0, 0];
  if (w === "manana") return [1, 1];
  if (w === "finde") return finde(hoy);
  if (w === "semana") return [0, 6];
  return [0, Infinity];
}

/* ── Portada de Bass: tres bloques que llevan a cada sección ───── */
export function RavePortada({ events, ciclos, onCue }) {
  const { locale } = useLocale();
  const en = locale === "en";
  const hoy = hoyBA();
  const n = useMemo(() => {
    const c = { hoy: 0, semana: 0 };
    for (const e of events) {
      const d = getEventDate(e); if (!d) continue;
      const x = dif(d, hoy);
      if (x === 0) c.hoy++;
      if (x >= 0 && x <= 6) c.semana++;
    }
    return c;
  }, [events]); // eslint-disable-line react-hooks/exhaustive-deps
  const bloques = [
    { k: "eventos", t: en ? "Agenda" : "Agenda", sub: en ? `${n.hoy} tonight · ${n.semana} this week` : `${n.hoy} esta noche · ${n.semana} esta semana`, big: true },
    { k: "noticias", t: en ? "News" : "Noticias", sub: en ? "The scene, today" : "La escena, hoy" },
    { k: "festivales", t: en ? "Festivals" : "Festivales", sub: en ? "What's coming" : "Lo que viene" },
  ];
  return (
    <div className="vf-portada">
      <div className="vf-portada-grid">
        {bloques.map((b, i) => (
          <button key={b.k} type="button" className={`vf-bloque${b.big ? " is-big" : ""}`} onClick={() => onCue(b.k)}>
            <span className="vf-bloque-n">0{i + 1}</span>
            <span className="vf-bloque-t">{b.t}</span>
            <span className="vf-bloque-sub">{b.sub}</span>
            <span className="vf-bloque-go" aria-hidden="true">→</span>
          </button>
        ))}
      </div>
      {ciclos.length > 0 && (
        <p className="vf-portada-nota">{en ? `+ ${ciclos.length} weekly residencies` : `+ ${ciclos.length} ciclos fijos todas las semanas`}</p>
      )}
    </div>
  );
}

// Cinta de texto que corre (quieta con reduced-motion, vía CSS).
export function Cinta({ items, acid = true }) {
  const fila = items.map((x, i) => <span key={i} className="vf-cinta-item">{x}<span className="vf-cinta-sep" aria-hidden="true">✶</span></span>);
  return (
    <div className={`vf-cinta${acid ? " is-acid" : ""}`} aria-hidden="true">
      <div className="vf-cinta-track">{fila}{fila}</div>
    </div>
  );
}

/* ── Agenda ──────────────────────────────────────────────────── */
export function RaveAgenda({ events, ciclos, loading, error, onRetry, filter, onFilter, onSelect, search, onSearch, when, setWhen, saved, savedOnly, setSavedOnly }) {
  const { t, locale } = useLocale();
  const en = locale === "en";
  const L = en ? "en" : "es";
  const [zona, setZona] = useState("amba");
  const hoy = hoyBA();

  // Base: zona, guardados y búsqueda (todo menos cuándo y tipo).
  const base = useMemo(() => {
    let xs = events.filter((e) => (zona === "amba" ? e.area === "amba" : (e.region || "AR") === "AR"));
    if (savedOnly) { const s = new Set(saved); xs = xs.filter((e) => s.has(eventSlug(e))); }
    if (search) {
      const q = search.toLowerCase();
      xs = xs.filter((e) => (e.name || "").toLowerCase().includes(q) || (e.venue || "").toLowerCase().includes(q) || (e.artists || []).some((a) => (a || "").toLowerCase().includes(q)));
    }
    return xs.map((e) => ({ e, d: getEventDate(e) })).filter((x) => x.d && dif(x.d, hoy) >= 0);
  }, [events, zona, savedOnly, saved, search]); // eslint-disable-line react-hooks/exhaustive-deps

  const enRango = (x, w) => { const [a, b] = rango(w, hoy); const k = dif(x.d, hoy); return k >= a && k <= b; };
  const conteos = useMemo(() => Object.fromEntries(CUANDO.map((w) => [w, base.filter((x) => enRango(x, w)).length])), [base]); // eslint-disable-line react-hooks/exhaustive-deps

  const lista = useMemo(() => base
    .filter((x) => enRango(x, when))
    .filter((x) => filter === "All" || !filter || x.e.family === filter)
    .sort((a, b) => soloDia(a.d) - soloDia(b.d) || deNoche(a.e) - deNoche(b.e)), [base, when, filter]); // eslint-disable-line react-hooks/exhaustive-deps

  // Días: fiestas + ciclos fijos (solo sin búsqueda ni guardados, y fuera de "solo festivales").
  const dias = useMemo(() => {
    const m = new Map();
    for (const x of lista) {
      const k = clave(x.d);
      if (!m.has(k)) m.set(k, { d: soloDia(x.d), evs: [], ciclos: [] });
      m.get(k).evs.push(x.e);
    }
    if (ciclos.length && !search && !savedOnly && filter !== "festival" && zona === "amba") {
      const [a, b] = rango(when, hoy);
      for (let i = a; i <= Math.min(b, 20); i++) {
        const d = new Date(hoy); d.setDate(hoy.getDate() + i);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const cs = ciclos.filter((c) => c.dia === d.getDay() && !(c.publicadas || []).includes(iso));
        if (!cs.length) continue;
        const k = clave(d);
        if (!m.has(k)) m.set(k, { d, evs: [], ciclos: [] });
        m.get(k).ciclos.push(...cs);
      }
    }
    return [...m.values()].sort((x, y) => x.d - y.d);
  }, [lista, ciclos, search, savedOnly, filter, zona, when]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = dias.reduce((n, x) => n + x.evs.length + x.ciclos.length, 0);
  const etiqueta = {
    hoy: en ? "Today" : "Hoy", manana: en ? "Tomorrow" : "Mañana", finde: en ? "Weekend" : "Finde",
    semana: en ? "7 days" : "7 días", "": en ? "All" : "Todo",
  };
  const tipos = [["All", en ? "All" : "Todo"], ["club", "Club"], ["festival", en ? "Festival" : "Festival"]];

  return (
    <div className="vf-agenda">
      {/* Cuándo: cinco bloques. Es lo primero que se decide. */}
      <div className="vf-cuando" role="group" aria-label={en ? "When" : "Cuándo"}>
        {CUANDO.map((w) => (
          <button key={w || "todo"} type="button" className={`vf-cuando-b${when === w ? " on" : ""}`} aria-pressed={when === w} onClick={() => setWhen(w)}>
            <span className="vf-cuando-t">{etiqueta[w]}</span>
            <span className="vf-cuando-n">{conteos[w] ?? 0}</span>
          </button>
        ))}
      </div>

      {/* Qué y dónde: tipo, zona, búsqueda, guardados. Una fila. */}
      <div className="vf-ctrl">
        <div className="vf-tipo" role="group" aria-label={en ? "Type" : "Tipo"}>
          {tipos.map(([k, l]) => (
            <button key={k} type="button" className={`vf-tipo-b${(filter || "All") === k ? " on" : ""}`} aria-pressed={(filter || "All") === k} onClick={() => onFilter(k)}>{l}</button>
          ))}
        </div>
        <label className="vf-zona">
          <span className="vf-sr">{en ? "Area" : "Zona"}</span>
          <select value={zona} onChange={(e) => setZona(e.target.value)}>
            <option value="amba">{en ? "Buenos Aires" : "Buenos Aires"}</option>
            <option value="AR">Argentina</option>
          </select>
        </label>
        <label className="vf-buscar">
          <span className="vf-sr">{t("filter.searchPlaceholder")}</span>
          <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={en ? "ARTIST, CLUB, PARTY" : "ARTISTA, CLUB, FIESTA"} />
        </label>
        {(saved.length > 0 || savedOnly) && (
          <button type="button" className={`vf-tipo-b vf-guardados${savedOnly ? " on" : ""}`} aria-pressed={savedOnly} onClick={() => setSavedOnly((v) => !v)}>
            {en ? "Saved" : "Guardadas"} {saved.length}
          </button>
        )}
      </div>

      <div className="vf-total">
        <span className="vf-total-n">{loading ? "—" : total}</span>
        <span className="vf-total-l">{en ? (total === 1 ? "party" : "parties") : (total === 1 ? "fiesta" : "fiestas")}{search ? ` · “${search}”` : ""}</span>
      </div>

      {loading ? (
        <div className="vf-cargando" aria-busy="true">{Array.from({ length: 6 }, (_, i) => <div key={i} className="vf-fila vf-fila-skel" />)}</div>
      ) : error ? (
        <button type="button" className="vf-vacio" onClick={onRetry}>{error}</button>
      ) : dias.length === 0 ? (
        <div className="vf-vacio">
          {search ? (en ? `Nothing for “${search}”.` : `Nada para “${search}”.`) : (en ? "No parties in this range." : "No hay fiestas en este rango.")}
          {(search || when) && <button type="button" className="vf-vacio-b" onClick={() => { onSearch(""); setWhen(""); }}>{en ? "See everything" : "Ver todo"}</button>}
        </div>
      ) : (
        <div className="vf-dias" role="region" aria-label={t("section.events")}>
          {dias.map((dia) => {
            const k = dif(dia.d, hoy);
            const nombre = k === 0 ? (en ? "Today" : "Hoy") : k === 1 ? (en ? "Tomorrow" : "Mañana") : DIAS[L][dia.d.getDay()];
            const n = dia.evs.length + dia.ciclos.length;
            return (
              <section className="vf-dia" key={clave(dia.d)} aria-label={`${nombre} ${dia.d.getDate()}`}>
                <h2 className="vf-banda">
                  <span className="vf-banda-num">{String(dia.d.getDate()).padStart(2, "0")}</span>
                  <span className="vf-banda-txt">
                    <span className="vf-banda-dia">{nombre}</span>
                    <span className="vf-banda-mes">{DIAS[L][dia.d.getDay()].slice(0, 3)} · {MESES[L][dia.d.getMonth()]}</span>
                  </span>
                  <span className="vf-banda-n">{n} {en ? (n === 1 ? "party" : "parties") : (n === 1 ? "fiesta" : "fiestas")}</span>
                </h2>
                <ol className="vf-filas">
                  {dia.evs.map((ev) => {
                    const v = venueReal(ev.venue);
                    const as = artistas(ev);
                    const stamp = eventStamp(ev, t);
                    return (
                      <li key={`${ev.day}-${ev.month}-${ev.venue}-${ev.name}`} className="vf-fila" onClick={() => onSelect(ev)}>
                        <span className="vf-hora">{ev.time || "—"}</span>
                        <span className="vf-flyer"><BlThumb image={ev.image} artistImage={ev.artistImage} artistImageName={ev.artistImageName} sizes="96px" poster={{ text: as[0] || ev.name, family: ev.family, seed: ev.name }} /></span>
                        <span className="vf-cuerpo">
                          <button type="button" className="vf-nombre" onClick={(e) => { e.stopPropagation(); onSelect(ev); }}>{ev.name}</button>
                          <span className="vf-meta">
                            {v ? v : (en ? "Venue TBC" : "Lugar a confirmar")}
                            {as.length > 0 && <span className="vf-line"> · {as.slice(0, 4).join(" / ")}</span>}
                          </span>
                        </span>
                        {stamp && <span className="vf-stamp">{stamp}</span>}
                        <SaveButton slug={eventSlug(ev)} className="vf-save" />
                      </li>
                    );
                  })}
                  {dia.ciclos.map((c) => (
                    <li key={c.id} className="vf-fila vf-fila-ciclo">
                      <span className="vf-hora">{c.hora}</span>
                      <span className="vf-flyer vf-flyer-ciclo" aria-hidden="true">↻</span>
                      <span className="vf-cuerpo">
                        <a className="vf-nombre" href={c.link} target="_blank" rel="noopener noreferrer">{c.nombre}</a>
                        <span className="vf-meta">{c.venue} · {c.estilo}</span>
                      </span>
                      <span className="vf-stamp vf-stamp-fijo">{en ? "Weekly" : "Fijo"}</span>
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
      )}

      {/* Después de la cronología, nunca en el medio. */}
      {!loading && !error && (
        <div className="vf-ademas">
          <h2 className="vf-ademas-t">{en ? "Also" : "Además"}</h2>
          {!search && zona === "amba" && <OnTour events={events} onSelect={onSelect} compact />}
          {!savedOnly && <><Finde events={events} onSelect={onSelect} /><SemanaLinea /></>}
          <a className="vf-cal" href={`webcal://${typeof window !== "undefined" ? window.location.host : "basslayer.io"}/agenda.ics`}>{t("feed.subscribeCal")} →</a>
        </div>
      )}
    </div>
  );
}
