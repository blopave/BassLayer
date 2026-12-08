// Versiones en prueba de la Agenda (solo desarrollo). ?v=<slug> carga
// src/versiones/<slug>/index.jsx; "original" o nada = la de siempre.
// No entra al build de producción: App solo lo importa dentro de import.meta.env.DEV.
const MODULOS = import.meta.glob("./*/index.jsx");

function versionActiva() {
  const q = new URLSearchParams(window.location.search).get("v");
  try {
    // La SPA reescribe la URL al navegar: la versión elegida sobrevive en la pestaña.
    if (q) sessionStorage.setItem("bl-version", q);
    return q || sessionStorage.getItem("bl-version") || "original";
  } catch { return q || "original"; }
}

// El módulo de la versión ({ BassFeed, Ticker? }) o null si es la original.
// Ticker: null la saca, sin exportar deja la original.
export async function cargarVersion() {
  const slug = versionActiva();
  const carga = MODULOS[`./${slug}/index.jsx`];
  if (!carga) return null;
  const m = await carga();
  document.documentElement.dataset.version = slug;
  return m;
}
