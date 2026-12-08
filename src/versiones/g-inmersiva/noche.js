// Utilidades de la noche para el diseño Inmersiva: fechas en BsAs, la fiesta
// destacada y la URL chica del flyer para el ambiente.
import { getEventDate } from "../../i18n/strings";
import { imgUrl } from "../../utils/img";
import { hashStr } from "../../utils/slug";

const BA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" });
// Hasta las 7 de la mañana la fiesta de anoche sigue siendo "hoy" (mismo corte que el original).
export function hoyBA() {
  const p = BA.formatToParts(new Date(Date.now() - 7 * 36e5)).reduce((a, x) => (a[x.type] = x.value, a), {});
  return new Date(+p.year, +p.month - 1, +p.day);
}
export const claveDia = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
export const diaDe = (ev) => { const d = getEventDate(ev); return d ? new Date(d.getFullYear(), d.getMonth(), d.getDate()) : null; };
// Minutos dentro de la noche: la madrugada (antes de las 7) va al final.
export const minutoNoche = (ev) => { const [h, m] = (ev.time || "23:00").split(":").map(Number); return ((h < 7 ? h + 24 : h) * 60) + (m || 0); };

export const sinTBA = (v) => (v && !/^tba\b/i.test(String(v).trim()) ? String(v).replace(/^TBA\s*-\s*/i, "") : "");

// La de la noche: la marcada featured; si no, la de line-up más largo; si no, la primera.
export function destacada(evs) {
  if (!evs.length) return null;
  return evs.find((e) => e.featured) || [...evs].sort((a, b) => (b.artists?.length || 0) - (a.artists?.length || 0) || minutoNoche(a) - minutoNoche(b))[0];
}

// Las fiestas de la próxima noche con algo (hoy, si hay).
export function proximaNoche(events) {
  const hoy = hoyBA().getTime();
  const porDia = new Map();
  for (const e of events || []) {
    const d = diaDe(e); if (!d || d.getTime() < hoy) continue;
    const k = d.getTime(); if (!porDia.has(k)) porDia.set(k, []); porDia.get(k).push(e);
  }
  const k = [...porDia.keys()].sort((a, b) => a - b)[0];
  return k === undefined ? null : { dia: new Date(k), eventos: porDia.get(k).sort((a, b) => minutoNoche(a) - minutoNoche(b)) };
}

// Flyer chico para desenfocar: 160 px por el proxy alcanza (lo agranda el blur).
export const ambienteDe = (ev) => (ev?.image ? imgUrl(ev.image, 80) : ev?.artistImage || null);
// Degradé propio y estable por evento: el fallback cuando no hay imagen o falla.
export function tonoDe(seed) {
  const h = (hashStr(String(seed || "bass")) % 360 + 360) % 360;
  return `radial-gradient(120% 90% at 30% 20%, hsl(${h} 55% 28%), transparent 60%), radial-gradient(100% 80% at 80% 90%, hsl(${(h + 40) % 360} 50% 18%), transparent 60%), #08070a`;
}
