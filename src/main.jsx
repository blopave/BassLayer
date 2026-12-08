import React from "react";
import ReactDOM from "react-dom/client";
import { Suspense } from "react";
import { lazyNamed } from "./utils/lazy";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { LocaleProvider } from "./hooks/useLocale";
// Las dos únicas familias del sistema, auto-hospedadas y variables: un archivo
// por familia cubre todo el rango 100–900. Van antes de styles.css para que
// nuestros tokens ganen. Reemplazan a las siete que se pedían a Google Fonts.
// Fuentes: self-hosted en public/fonts (solo subset latin, que es el único que
// el sitio pide) con nombres estables para poder precargarlas desde index.html.
// Las @font-face viven al principio de styles.css.
import "./styles.css";
import { aplicarPrueba } from "./dev/prueba";

// Solo en desarrollo: ?prueba=invitar|iphone|app simula los estados de la app instalable.
if (import.meta.env.DEV) aplicarPrueba();

// /semana es una página aparte (el resumen semanal): su propio chunk, sin el home.
const Semana = lazyNamed(() => import("./components/Semana"), "Semana");

const render = (Raiz) => ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <LocaleProvider>
        {/^\/semana\/?$/.test(window.location.pathname)
          ? <Suspense fallback={null}><Semana /></Suspense>
          : <Raiz />}
      </LocaleProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

// Solo en desarrollo: un diseño en prueba (?v=<slug>, src/versiones) puede
// reemplazar el sitio entero exportando App. En producción no existe.
if (import.meta.env.DEV) import("./versiones/cargar.js").then((m) => m.cargarVersion()).then((v) => render(v?.App || App), () => render(App));
else render(App);

// Register service worker for PWA
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
