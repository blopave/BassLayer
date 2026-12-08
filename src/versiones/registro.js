// Lista de versiones para el selector de preview.html: cada carpeta trae su meta.js
// ({ label, desc, orden }). Agregar una versión = crear la carpeta; nada más.
const METAS = import.meta.glob("./*/meta.js", { eager: true, import: "default" });

export const VERSIONES = Object.entries(METAS)
  .map(([path, meta]) => ({ slug: path.split("/")[1], ...meta }))
  .sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));
