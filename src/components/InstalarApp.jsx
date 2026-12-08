// La invitación a instalar la app: UNA línea abajo, una sola vez.
// Aparece en la segunda visita (o más), después de un rato adentro de un mundo;
// la ✕ la cierra para siempre. Nunca adentro de la app instalada. Sola aparece
// cuando el navegador ofrece instalar o en iPhone; desde el menú ⋯ se puede abrir
// en cualquier momento (`pedida`) y, si no hay cuadro nativo, explica el camino.
// En iPhone (dic 2026, Pablo: "en iPhone no cumple la función de agregar a inicio"):
// Apple no deja que una página se agregue sola, así que el camino se muestra en
// una hoja con los tres pasos dibujados con los íconos de Safari (GuiaIphone).
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocale } from "../hooks/useLocale";
import { useOnline } from "../hooks/useOnline";
import { useFocusTrap } from "../hooks/useFocusTrap";

// Los íconos tal como se ven en iOS (dibujados acá: nada externo).
const IcoCompartir = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M7 11H5.5A1.5 1.5 0 0 0 4 12.5v7A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const IcoAgregar = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M12 8.5v7M8.5 12h7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
);

function GuiaIphone({ safari, onCerrar }) {
  const { t } = useLocale();
  const ref = useFocusTrap(true, onCerrar);
  return createPortal(
    <div className="bl-sheet-overlay bl-guia-app-fondo" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="bl-sheet bl-guia-app" ref={ref} role="dialog" aria-modal="true" aria-labelledby="bl-guia-app-t">
        <div className="bl-sheet-grip" aria-hidden="true" />
        <div className="bl-guia-app-head">
          <img src="/icon-192.png" alt="" width="48" height="48" className="bl-guia-app-ico" />
          <div>
            <h2 id="bl-guia-app-t" className="bl-sheet-title">{t("app.guiaTitulo")}</h2>
            <p className="bl-guia-app-baj">{t("app.guiaBajada")}</p>
          </div>
        </div>
        <ol className="bl-guia-app-pasos">
          <li>
            <span className="bl-guia-app-n">1</span>
            <span className="bl-guia-app-txt"><b>{t("app.guiaPaso1")}</b><small>{t(safari ? "app.guiaPaso1Safari" : "app.guiaPaso1Otro")}</small></span>
            <span className="bl-guia-app-chip"><IcoCompartir /></span>
          </li>
          <li>
            <span className="bl-guia-app-n">2</span>
            <span className="bl-guia-app-txt"><b>{t("app.guiaPaso2")}</b></span>
            <span className="bl-guia-app-chip"><IcoAgregar /></span>
          </li>
          <li>
            <span className="bl-guia-app-n">3</span>
            <span className="bl-guia-app-txt"><b>{t("app.guiaPaso3")}</b><small>{t("app.guiaListo")}</small></span>
            <span className="bl-guia-app-chip bl-guia-app-chip-txt">{t("app.guiaAgregar")}</span>
          </li>
        </ol>
        <button type="button" className="bl-sheet-apply" onClick={onCerrar}>{t("app.guiaOk")}</button>
        {/* En Safari la barra (y el Compartir) está abajo: una flecha la señala. */}
        {safari && <p className="bl-guia-app-abajo" aria-hidden="true">{t("app.guiaAbajo")} <span>↓</span></p>}
      </div>
    </div>,
    document.body
  );
}

// tiempo adentro de un mundo antes de invitar (en el modo de prueba de desarrollo, 3 s)
const espera = () => (import.meta.env.DEV && window.__blPrueba ? 3000 : 15000);

export function InstalarApp({ app, view, pedida, onCerrar }) {
  const { t } = useLocale();
  const [madura, setMadura] = useState(false);
  const [como, setComo] = useState(false);
  const online = useOnline();

  // la señal de interés: un rato en las secciones, en esta visita
  useEffect(() => {
    if (view !== "sections" || madura) return undefined;
    const id = setTimeout(() => setMadura(true), espera());
    return () => clearTimeout(id);
  }, [view, madura]);

  const sola = (app.modo === "aviso" || app.ios) && !app.descartada && app.visitas >= 2 && madura && view === "sections";
  const visible = !!app.modo && (sola || pedida) && online;
  if (!visible) return null;

  const cerrar = () => { if (!pedida) app.descartar(); setComo(false); onCerrar?.(); };
  const instalar = async () => {
    if (app.modo === "pasos") { setComo(true); return; }
    const r = await app.instalar();
    if (r === "error") { setComo(true); return; }  // sin cuadro nativo: se explica el camino
    if (r === "dismissed" && !pedida) app.descartar();
    onCerrar?.();
  };
  const pasos = app.modo === "pasos" && (como || pedida);

  // iPhone: los pasos van en la hoja dibujada, no en una línea de texto.
  if (pasos && app.ios) return <GuiaIphone safari={app.pasos === "app.ios"} onCerrar={cerrar} />;

  return (
    <div className="bl-pill-line bl-app-line" role="status">
      <span className="bl-app-txt">{pasos ? t(app.pasos) : t("app.line")}</span>
      {!pasos && <button className="bl-app-go" onClick={instalar}>{app.modo === "pasos" ? t("app.how") : t("app.install")}</button>}
      <button className="bl-app-x" onClick={cerrar} aria-label={t("common.close")}>×</button>
    </div>
  );
}
