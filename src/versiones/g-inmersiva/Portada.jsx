import { useEffect, useMemo, useState } from "react";
import { ProxiedImg } from "../../components/BlThumb";
import { DAYS_LONG, MONTHS_ABBR, monthAbbrLocale } from "../../i18n/strings";
import { setAmbiente } from "./Ambiente";
import { proximaNoche, destacada, ambienteDe, sinTBA, hoyBA } from "./noche";

/* Portada de Bass: la noche que viene en grande (su flyer nítido, su color de
   ambiente) y tres puertas de vidrio: Agenda, Noticias, Festivales. */
export function Portada({ events, locale, onCue, onSelect }) {
  const en = locale === "en";
  const noche = useMemo(() => proximaNoche(events), [events]);
  const ev = noche ? destacada(noche.eventos) : null;
  const [falla, setFalla] = useState(false);
  useEffect(() => { setAmbiente(ambienteDe(ev), ev?.name || "bass"); }, [ev]);

  const esHoy = noche && noche.dia.getTime() === hoyBA().getTime();
  const dias = DAYS_LONG[locale] || DAYS_LONG.es;
  const cuando = noche ? (esHoy ? (en ? "Tonight" : "Esta noche") : `${dias[noche.dia.getDay()]} ${noche.dia.getDate()} ${monthAbbrLocale(MONTHS_ABBR.es[noche.dia.getMonth()], locale)}`) : "";
  const n = noche?.eventos.length || 0;
  const futuras = (events || []).length;

  const puertas = [
    { s: "eventos", k: en ? "Listings" : "Agenda", d: en ? `${futuras} parties ahead` : `${futuras} fiestas por venir` },
    { s: "noticias", k: en ? "News" : "Noticias", d: en ? "The scene, today" : "La escena, hoy" },
    { s: "festivales", k: en ? "Festivals" : "Festivales", d: en ? "Here and around the world" : "Acá y en el mundo" },
  ];

  return (
    <div className="vg-portada bl-btrack">
      {ev && (
        <div className="vg-p-hero">
          {ev.image && !falla && (
            <button type="button" className="vg-p-flyer" onClick={() => onSelect(ev)} aria-label={ev.name}>
              <ProxiedImg src={ev.image} width={420} className="vg-flyer-img" onFail={() => setFalla(true)} />
            </button>
          )}
          <div className="vg-p-txt">
            <p className="vg-p-kicker">{cuando}{n ? ` · ${n} ${n === 1 ? (en ? "party" : "fiesta") : (en ? "parties" : "fiestas")}` : ""}</p>
            <h2 className="vg-p-nombre">{ev.name}</h2>
            <p className="vg-p-venue">{[sinTBA(ev.venue), ev.time].filter(Boolean).join(" · ")}</p>
            <button type="button" className="vg-ver" onClick={() => onSelect(ev)}>{en ? "See party" : "Ver fiesta"} <span aria-hidden="true">→</span></button>
          </div>
        </div>
      )}
      <nav className="vg-puertas" aria-label="Bass">
        {puertas.map((p) => (
          <button key={p.s} type="button" className="vg-puerta" onClick={() => onCue(p.s)}>
            <span className="vg-puerta-k">{p.k}</span>
            <span className="vg-puerta-d">{p.d}</span>
            <span className="vg-puerta-go" aria-hidden="true">→</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
