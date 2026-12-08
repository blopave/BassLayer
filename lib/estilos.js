// Estilos de la Agenda (dic 2026, Pablo: "sumar un selector por estilos").
// RA etiqueta cada fiesta con sus géneros ("Techno", "Afro House", "IDM"…);
// acá se juntan en pocos estilos que se leen de un vistazo. Lo usan el server
// (arma `ev.styles`) y la Agenda (chips, conteos y el estilo de cada carta).
// El orden es el de los chips.
export const ESTILOS = [
  { key: "techno", label: "Techno", re: /techno|industrial|acid|hard ?groove|ebm|schranz|trance/i },
  { key: "house", label: "House", re: /^(house|tech house|deep house|afro house|minimal|minimal \/ deep tech|garage|uk garage|soulful house|funky house)$/i },
  { key: "melodico", label: "Melódico", re: /progressive|melodic|organic|indie dance/i },
  { key: "disco", label: "Disco", re: /disco|italo|^funk$|boogie|balearic/i },
  { key: "bass", label: "Bass", re: /drum ?(&|and|n) ?bass|dnb|jungle|dubstep|bass|breaks|breakbeat|dub|baile funk|dancehall|reggaeton|footwork|grime|electro\b/i },
  { key: "exp", label: "Experimental", re: /experimental|ambient|idm|electronica|downtempo|leftfield|noise|post-punk|live electronic/i },
];

// Los géneros de una fiesta (los de RA, o el que adivinó el título) → estilos,
// sin repetir y en el orden en que vinieron (el primero es el que se muestra).
export function estilosDe(generos) {
  const out = [];
  for (const g of generos || []) {
    const name = String(g || "").trim();
    if (!name || /^electronic$/i.test(name)) continue;
    // "Tech House" no es techno: se prueba house exacto antes que el resto.
    const e = ESTILOS.find((x) => x.key === "house" && x.re.test(name)) || ESTILOS.find((x) => x.re.test(name));
    if (e && !out.includes(e.key)) out.push(e.key);
  }
  return out;
}

export const ESTILO_LABEL = Object.fromEntries(ESTILOS.map((e) => [e.key, e.label]));
