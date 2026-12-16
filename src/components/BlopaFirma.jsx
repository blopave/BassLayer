// Firma de autor: «Diseñado por ◆ blopa», enlaza al portfolio (blopavela.com).
// La gema es la misma piedra del home de blopavela.com, animada en WebGL (src/utils/blopa-gema.js);
// el SVG queda de respaldo si no hay WebGL.
import { useEffect, useRef } from "react";
import "../utils/blopa-gema.js";

export function BlopaFirma({ t, className = "" }) {
  const ref = useRef(null);
  useEffect(() => (window.blopaGema ? window.blopaGema(ref.current) : undefined), []);
  return (
    <a ref={ref} className={`blopa-firma ${className}`.trim()} href="https://www.blopavela.com/?ref=basslayer" target="_blank" rel="noopener">
      <span>{t("credit.designedBy")}</span>
      <svg className="blopa-gema" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <path d="M32 3 55 17v30L32 61 9 47V17Z" fill="#101016" />
        <path d="M32 3 9 17l23 13z" fill="#16161e" />
        <path d="M32 3 55 17 32 30z" fill="#0d0d13" />
        <path d="M32 3 9 17v30" fill="none" stroke="#24e2e8" strokeWidth="3" strokeLinejoin="round" />
        <path d="M32 3 55 17v30" fill="none" stroke="#ff3a54" strokeWidth="3" strokeLinejoin="round" />
        <path d="M9 47 32 61 55 47" fill="none" stroke="#5a5a68" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
      <span className="blopa-nombre">blopa</span>
    </a>
  );
}
