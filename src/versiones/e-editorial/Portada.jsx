// Diseño 1 · Editorial — el home como tapa de revista de la noche porteña.
// Mancheta, fecha y número; dos notas de tapa con datos reales: Bass (la
// fiesta de tapa de esta noche o el finde, con su flyer) y Layer (BTC y el
// titular del día). Nada se inventa: lo que no llegó de la API no se muestra.
import { useEffect, useMemo, useState } from "react";
import { BlThumb } from "../../components/BlThumb";
import { api, shared } from "../../utils/api";
import { getEventDate } from "../../i18n/strings";

const DIAS = { es: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"], en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] };
const MESES = { es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"], en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] };

// Hoy en Buenos Aires, a medianoche (la noche termina a las 7).
function hoyBA() {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false }).formatToParts(new Date());
  const g = (k) => Number(p.find((x) => x.type === k).value);
  const d = new Date(g("year"), g("month") - 1, g("day"));
  if (g("hour") < 7) d.setDate(d.getDate() - 1);
  return d;
}
// Número de semana ISO: el "N°" de la edición.
function semanaISO(d) {
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dia = x.getUTCDay() || 7;
  x.setUTCDate(x.getUTCDate() + 4 - dia);
  return Math.ceil(((x - Date.UTC(x.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
}
export function fechaLarga(d, locale) {
  const en = locale === "en";
  const L = en ? "en" : "es";
  return en ? `${DIAS.en[d.getDay()]}, ${MESES.en[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
    : `${DIAS.es[d.getDay()]} ${d.getDate()} de ${MESES[L][d.getMonth()]} de ${d.getFullYear()}`;
}
const tba = (v) => !v || /^tba\b/i.test(String(v).trim());
const usd = (n) => (n == null ? "" : "$" + Math.round(n).toLocaleString("es-AR"));
const pct = (n) => (n == null ? "" : `${n > 0 ? "+" : ""}${n.toFixed(1).replace(".", ",")}%`);

// Cabezal fijo de las secciones: la mancheta chica con el número de la edición.
export function Mancheta({ locale }) {
  const d = hoyBA();
  return (
    <div className="ve-mancheta" aria-hidden="true">
      <span className="ve-mancheta-n">N° {semanaISO(d)}</span>
      <span className="ve-mancheta-fecha">{fechaLarga(d, locale)}</span>
      <span className="ve-mancheta-ciudad">Buenos Aires</span>
    </div>
  );
}

export function Portada({ events = [], prices = [], news = [], locale, onEnter }) {
  const en = locale === "en";
  const hoy = hoyBA();

  // Titular de Layer: si App todavía no bajó las noticias (se piden al entrar), las pedimos acá.
  const [notas, setNotas] = useState(news);
  useEffect(() => { if (news?.length) setNotas(news); }, [news]);
  useEffect(() => {
    if (news?.length) return;
    shared("news", api.news).then((n) => Array.isArray(n) && setNotas(n)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const titular = notas?.[0];

  // Sumario: cuántas fiestas hay en cada una de las próximas 7 noches.
  const { sumario, tapa, total } = useMemo(() => {
    const porDia = new Map();
    const prox = [];
    for (const ev of events) {
      const d = getEventDate(ev);
      if (!d) continue;
      const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const dif = Math.round((dd - hoy) / 86400000);
      if (dif < 0) continue;
      if (dif < 7) { porDia.set(dif, (porDia.get(dif) || 0) + 1); prox.push({ ev, dif }); }
    }
    const sumario = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(hoy); d.setDate(hoy.getDate() + i);
      const nom = i === 0 ? (en ? "Tonight" : "Hoy") : i === 1 ? (en ? "Tomorrow" : "Mañana") : (en ? DIAS.en : DIAS.es)[d.getDay()];
      sumario.push({ i, nom, n: porDia.get(i) || 0, dia: d.getDate() });
    }
    // Fiesta de tapa: la destacada del server; si no hay, la de line-up más largo de la semana (con flyer).
    const conFlyer = prox.filter((x) => x.ev.image);
    const pick = conFlyer.find((x) => x.ev.featured)
      || [...conFlyer].sort((a, b) => (b.ev.artists?.length || 0) - (a.ev.artists?.length || 0) || a.dif - b.dif)[0];
    return { sumario, tapa: pick, total: events.length };
  }, [events, en]); // eslint-disable-line react-hooks/exhaustive-deps

  const btc = prices.find((p) => String(p.sym).toUpperCase() === "BTC");
  const otros = prices.filter((p) => ["ETH", "SOL", "USDT"].includes(String(p.sym).toUpperCase())).slice(0, 3);
  const ev = tapa?.ev;
  const cuandoTapa = tapa ? (tapa.dif === 0 ? (en ? "Tonight" : "Esta noche") : tapa.dif === 1 ? (en ? "Tomorrow" : "Mañana") : (en ? DIAS.en : DIAS.es)[getEventDate(ev).getDay()]) : "";
  const tituloNota = titular ? (en ? titular.title : (titular.titleEs || titular.title)) : "";

  return (
    <div className="ve-tapa">
      <header className="ve-tapa-head">
        <div className="ve-tapa-meta">
          <span>N° {semanaISO(hoy)}</span>
          <span>{fechaLarga(hoy, locale)}</span>
          <span>Buenos Aires</span>
        </div>
        <h2 className="ve-tapa-logo">Bass<span>Layer</span></h2>
        <p className="ve-tapa-bajada">{en ? "The night and the blockchain, from Buenos Aires" : "La noche y la blockchain, desde Buenos Aires"}</p>
      </header>

      <div className="ve-tapa-grid">
        <article className="ve-nota ve-nota-bass">
          <div className="ve-kicker"><span>Bass</span> {en ? "Cover story" : "Nota de tapa"} · {cuandoTapa}</div>
          {ev ? (
            <button type="button" className="ve-nota-btn" onClick={(e) => onEnter?.(e, 0)} aria-label={en ? `Enter Bass: ${ev.name}` : `Entrar a Bass: ${ev.name}`}>
              <div className="ve-nota-flyer">
                <BlThumb image={ev.image} artistImage={ev.artistImage} artistImageName={ev.artistImageName} sizes="(max-width: 768px) 100vw, 520px" poster={{ text: ev.artists?.[0] || ev.name, family: ev.family, seed: ev.name }} />
              </div>
              <div className="ve-nota-texto">
                <h3 className="ve-nota-titulo">{ev.name}</h3>
                {ev.artists?.length > 1 && <p className="ve-nota-lineup">{ev.artists.slice(0, 6).join(" · ")}{ev.artists.length > 6 ? ` +${ev.artists.length - 6}` : ""}</p>}
                <p className="ve-nota-dato">{[ev.time, !tba(ev.venue) && ev.venue].filter(Boolean).join(" · ")}</p>
              </div>
            </button>
          ) : <div className="ve-nota-vacia">{en ? "Loading the agenda…" : "Cargando la agenda…"}</div>}
          <div className="ve-sumario" aria-label={en ? "This week" : "Esta semana"}>
            <div className="ve-sumario-k">{en ? "In this issue" : "En este número"} · {total} {en ? "parties" : "fiestas"}</div>
            <ol>
              {sumario.map((s) => (
                <li key={s.i} className={s.n ? "" : "is-vacio"}>
                  <span className="ve-sumario-nom">{s.nom}</span>
                  <span className="ve-sumario-dot" aria-hidden="true" />
                  <span className="ve-sumario-n">{s.n}</span>
                </li>
              ))}
            </ol>
          </div>
          <button type="button" className="ve-cta" onClick={(e) => onEnter?.(e, 0)}>{en ? "Read the agenda" : "Leer la agenda"} <span aria-hidden="true">→</span></button>
        </article>

        <article className="ve-nota ve-nota-layer">
          <div className="ve-kicker"><span>Layer</span> {en ? "Markets" : "Mercados"}</div>
          {btc && (
            <div className="ve-btc">
              <div className="ve-btc-k">Bitcoin</div>
              <div className="ve-btc-v">{usd(btc.usd)}</div>
              <div className={`ve-btc-c${btc.change < 0 ? " is-down" : ""}`}>{pct(btc.change)} · 24 h</div>
            </div>
          )}
          {otros.length > 0 && (
            <ul className="ve-precios">
              {otros.map((p) => (
                <li key={p.sym}><span>{p.sym}</span><span>{usd(p.usd)}</span><span className={p.change < 0 ? "is-down" : ""}>{pct(p.change)}</span></li>
              ))}
            </ul>
          )}
          {tituloNota && (
            <div className="ve-titular">
              <div className="ve-kicker ve-kicker-s">{en ? "Headline" : "Titular del día"}{titular.source ? ` · ${titular.source}` : ""}</div>
              <p>{tituloNota}</p>
            </div>
          )}
          <button type="button" className="ve-cta ve-cta-layer" onClick={(e) => onEnter?.(e, 1)}>{en ? "Go to Layer" : "Ir a Layer"} <span aria-hidden="true">→</span></button>
        </article>
      </div>
    </div>
  );
}
