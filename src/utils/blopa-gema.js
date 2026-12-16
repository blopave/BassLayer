/* Gema de blopa — la misma piedra del home de blopavela.com (raymarcher de un icosaedro con BLOPA adentro),
   en miniatura y sin librerías. Reemplaza al <svg class="blopa-gema"> de cada .blopa-firma por un <canvas> animado.
   · Sólo dibuja cuando está a la vista (IntersectionObserver) y con la pestaña activa.
   · Con «reducir movimiento» queda quieta; sin WebGL queda el SVG.
   · Al pasar el mouse, el giro se acelera y vuelve a su ritmo al salir.
   Uso: <script src="blopa-gema.js" defer></script> (monta sola), o window.blopaGema(elemento) → devuelve un desmontar(). */
(function () {
  if (typeof window === 'undefined' || window.blopaGema) return;
  var WORD = 'data:image/png;base64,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';
  var VS = 'attribute vec2 p;varying vec2 vQ;void main(){vQ=p*1.425;gl_Position=vec4(p,0.,1.);}';
  var FS = [
    'precision highp float;',
    'uniform mat3 uRot;uniform mat3 uInv;uniform vec3 uCamR;uniform vec3 uCamU;uniform sampler2D uWord;uniform float uWordAmt;uniform float uSolid;',
    'varying vec2 vQ;',
    '#define PHI 1.61803398875',
    '#define KEY vec3(-0.5323,0.7259,0.4355)',
    'float smax(float a,float b,float k){float h=clamp(0.5+0.5*(a-b)/k,0.,1.);return mix(b,a,h)+k*h*(1.0-h);}',
    'float sdIco(vec3 p){p=abs(p);float k=0.018;float d=dot(p,normalize(vec3(1.,1.,1.)));',
    ' d=smax(d,dot(p,normalize(vec3(0.,1.,PHI+1.))),k);d=smax(d,dot(p,normalize(vec3(PHI+1.,0.,1.))),k);',
    ' d=smax(d,dot(p,normalize(vec3(1.,PHI+1.,0.))),k);return d-1.0;}',
    'vec3 nrm(vec3 p){vec2 e=vec2(0.004,0.);return normalize(vec3(sdIco(p+e.xyy)-sdIco(p-e.xyy),sdIco(p+e.yxy)-sdIco(p-e.yxy),sdIco(p+e.yyx)-sdIco(p-e.yyx)));}',
    'vec3 nrmC(vec3 p){vec2 e=vec2(0.05,0.);return normalize(vec3(sdIco(p+e.xyy)-sdIco(p-e.xyy),sdIco(p+e.yxy)-sdIco(p-e.yxy),sdIco(p+e.yyx)-sdIco(p-e.yyx)));}',
    'float box(vec3 d,vec3 c,vec3 up,vec2 sz,float soft){c=normalize(c);float k=dot(d,c);if(k<=0.)return 0.;',
    ' vec3 q=d/k-c;vec3 r=normalize(cross(up,c));vec3 u=cross(c,r);vec2 a=abs(vec2(dot(q,r),dot(q,u)));',
    ' return (1.0-smoothstep(sz.x-soft,sz.x,a.x))*(1.0-smoothstep(sz.y-soft,sz.y,a.y));}',
    // entorno del home: luz clave arriba-izquierda, filete frío de contra y los dos geles cian/rojo
    'vec3 env(vec3 d){vec3 c=mix(vec3(0.005,0.006,0.008),vec3(0.03,0.032,0.04),clamp(d.y*0.5+0.5,0.,1.));',
    ' c+=vec3(1.0,0.96,0.9)*2.6*box(d,KEY,vec3(0.,1.,0.),vec2(0.42,0.3),0.16);',
    ' c+=vec3(0.75,0.86,1.0)*0.55*box(d,vec3(0.8,0.1,-0.6),vec3(0.,1.,0.),vec2(0.05,0.9),0.04);',
    ' vec3 gel=mix(vec3(0.20,0.88,1.0),vec3(1.0,0.22,0.36),step(0.,d.x));',
    ' c+=gel*0.32*box(d,vec3(sign(d.x),0.0,0.2),vec3(0.,1.,0.),vec2(0.06,0.9),0.05);return c;}',
    'float wordAt(vec3 q){if(sdIco(q)>-0.02)return 0.;vec2 uv=vec2(dot(q,uCamR)*0.5684,dot(q,uCamU)*1.5347)+0.5;',
    ' if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)return 0.;return texture2D(uWord,vec2(uv.x,1.0-uv.y)).g;}',
    'float wordRay(vec3 o,vec3 d,float off){vec3 nP=normalize(cross(uCamR,uCamU));float dn=dot(d,nP);',
    ' if(abs(dn)<1e-3)return 0.;float t=(off-dot(o,nP))/dn;if(t<0.)return 0.;return wordAt(o+d*t);}',
    'vec3 toSRGB(vec3 c){return mix(c*12.92,1.055*pow(c,vec3(0.41666))-0.055,step(vec3(0.0031308),c));}',
    'void main(){',
    ' vec3 roW=vec3(0.,0.,12.);vec3 ro=uInv*roW;vec3 rd=normalize(uInv*(vec3(vQ,0.)-roW));',
    ' float b=dot(ro,rd),cc=dot(ro,ro)-1.7424,h=b*b-cc;if(h<0.){gl_FragColor=vec4(0.);return;}',
    ' float t=max(0.,-b-sqrt(h));float hit=-1.;',
    ' for(int i=0;i<72;i++){float d=sdIco(ro+rd*t);if(d<0.0006){hit=t;break;}t+=d*0.85;if(t>-b+sqrt(h)+0.05)break;}',
    ' if(hit<0.){gl_FragColor=vec4(0.);return;}',
    ' for(int i=0;i<3;i++){hit+=sdIco(ro+rd*hit)*0.85;}',
    ' vec3 po=ro+rd*hit;vec3 n=nrm(po);',
    ' float ci=clamp(dot(-rd,n),0.,1.);float fres=0.04+0.96*pow(1.0-ci,4.0);',
    ' float ior=1.55,disp=0.07;vec3 col;vec3 rin=refract(rd,n,1.0/ior);',
    ' if(length(rin)<0.5){col=env(uRot*reflect(rd,n));}else{',
    '  float ti=0.02;for(int i=0;i<36;i++){float d=sdIco(po+rin*ti);if(d>0.)break;ti+=max(0.01,-d)*0.9;if(ti>3.)break;}',
    '  vec3 pe=po+rin*ti;vec3 ne=-nrm(pe);',
    '  vec3 oR=refract(rin,ne,ior+disp),oG=refract(rin,ne,ior),oB=refract(rin,ne,ior-disp);',
    '  if(length(oR)<0.5)oR=reflect(rin,ne);if(length(oG)<0.5)oG=reflect(rin,ne);if(length(oB)<0.5)oB=reflect(rin,ne);',
    '  col=vec3(env(uRot*oR).r,env(uRot*oG).g,env(uRot*oB).b);col*=exp(-ti*vec3(0.30,0.22,0.16)*0.3)*1.15;',
    '  float dsp=0.035;vec3 rR=refract(rd,n,1.0/(ior-dsp)),rB=refract(rd,n,1.0/(ior+dsp));',
    '  vec3 w=vec3(wordRay(po,rR,0.),wordRay(po,rin,0.),wordRay(po,rB,0.))*1.05;',
    '  col=col*(1.0-0.35*clamp(max(w.r,max(w.g,w.b)),0.,1.)*uWordAmt)+w*uWordAmt;}',
    ' col=mix(col,env(uRot*reflect(rd,n)),fres*0.7);',
    ' float dnn=1.0-dot(n,nrmC(po));vec3 nw=uRot*n;',
    ' col*=0.82+0.3*max(dot(nw,KEY),0.0);',
    ' vec3 rimC=mix(vec3(0.13,0.85,1.0),vec3(1.0,0.22,0.35),smoothstep(-0.45,0.45,nw.x));',
    ' col+=pow(1.0-ci,3.0)*0.42*rimC;',
    ' col+=smoothstep(0.06,0.5,dnn)*smoothstep(0.0,0.25,ci)*0.24*vec3(1.0,0.97,0.92);',
    ' col=col/(1.0+col*0.45);',
    ' float al=clamp(0.42+fres*0.7+max(col.r,max(col.g,col.b))*0.5,0.,1.);',
    ' al=mix(al,max(al,0.94),uSolid);col=toSRGB(col);gl_FragColor=vec4(col*al,al);}'
  ].join('\n');

  var FACE_X = Math.atan(1 / (1.61803398875 * 1.61803398875));
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Euler XYZ de three.js: R = Rx·Ry·Rz (columna mayor para WebGL)
  function rotXYZ(a, b, c) {
    var ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
    var m00 = cb * cc, m01 = -cb * sc, m02 = sb;
    var m10 = ca * sc + sa * sb * cc, m11 = ca * cc - sa * sb * sc, m12 = -sa * cb;
    var m20 = sa * sc - ca * sb * cc, m21 = sa * cc + ca * sb * sc, m22 = ca * cb;
    return { col: [m00, m10, m20, m01, m11, m21, m02, m12, m22], inv: [m00, m01, m02, m10, m11, m12, m20, m21, m22],
      camR: [m00, m01, m02], camU: [m10, m11, m12] };   // ejes de la cámara llevados al espacio de la piedra (Rᵀ·x, Rᵀ·y)
  }

  // sobre fondo claro la piedra se vuelve sólida (si no, la transparencia la lava a gris)
  function fondoClaro(el) {
    for (; el && el.nodeType === 1; el = el.parentElement) {
      if (el.dataset && el.dataset.fondo) return el.dataset.fondo === 'claro';   // data-fondo="claro|oscuro" manda
      var st = getComputedStyle(el), m = st.backgroundColor.match(/[\d.]+/g);
      if (!(m && (m.length < 4 || +m[3] > 0.5))) { var g = st.backgroundImage.match(/rgba?\([^)]*\)/); m = g && g[0].match(/[\d.]+/g); }
      if (m && (m.length < 4 || +m[3] > 0.5)) return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 > 0.5;
    }
    return null;
  }
  // si ningún contenedor pinta el fondo (fondos fijos, capas aparte), se mira lo que hay debajo de la gema
  function fondoDebajo(cv) {
    var a = fondoClaro(cv.parentNode); if (a !== null) return a;
    var r = cv.getBoundingClientRect(), l = document.elementsFromPoint ? document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2) : [];
    for (var i = 0; i < l.length; i++) { if (cv.parentNode.contains(l[i])) continue; var b = fondoClaro(l[i]); if (b !== null) return b; }
    return false;
  }

  function montar(raiz) {
    var svg = raiz && (raiz.matches && raiz.matches('.blopa-gema') ? raiz : raiz.querySelector('.blopa-gema'));
    if (!svg || svg.dataset.vivo) return function () {};
    var cv = document.createElement('canvas'); cv.className = 'blopa-gema blopa-gema-viva'; cv.setAttribute('aria-hidden', 'true');
    var gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) return function () {};
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null; }
    var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS); if (!vs || !fs) return function () {};
    var pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return function () {};
    svg.dataset.vivo = '1'; svg.style.display = 'none'; svg.parentNode.insertBefore(cv, svg);
    gl.useProgram(pr);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var ap = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
    var U = {}; ['uRot', 'uInv', 'uCamR', 'uCamU', 'uWord', 'uWordAmt', 'uSolid'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
    var tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(U.uWord, 0);
    var palabra = 0; var img = new Image();
    img.onload = function () { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); palabra = 1; pintar(performance.now()); };
    img.src = WORD;

    // el mismo movimiento del home: nace de frente (BLOPA entero) y en 3,5 s se suelta a su giro lento con cabeceo
    var muerto = false, cuadro = 0, solido = 0, giro = 0, libre = 0, vel = 0.13, velObj = 0.13, prev = 0, raf = 0, visible = false, t0 = performance.now();
    function tam() {
      var r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, cv.width, cv.height);
    }
    function pintar(now) {
      if (muerto || !cv.parentNode) return;
      var dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0; prev = now;
      if (!reduce) {
        libre = Math.min(1, libre + dt / 3.5);
        vel += (velObj - vel) * Math.min(1, dt * 3);
      }
      var gfe = Math.sin(libre * Math.PI / 2), tt = now - t0;
      giro += dt * vel * gfe;
      var R = rotXYZ(FACE_X + (0.3 + Math.sin(tt * 0.00035) * 0.12 - FACE_X) * gfe, giro, Math.sin(tt * 0.00027) * 0.08 * gfe);
      tam();
      if (!(cuadro++ % 30)) solido = fondoDebajo(cv) ? 1 : 0;
      gl.uniform1f(U.uSolid, solido);
      gl.uniformMatrix3fv(U.uRot, false, R.col); gl.uniformMatrix3fv(U.uInv, false, R.inv);
      gl.uniform3fv(U.uCamR, R.camR); gl.uniform3fv(U.uCamU, R.camU); gl.uniform1f(U.uWordAmt, palabra);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function bucle(now) { raf = 0; if (muerto || !visible || document.hidden) { prev = 0; return; } pintar(now); if (!reduce) raf = requestAnimationFrame(bucle); }
    function arrancar() { if (!muerto && !raf && visible && !document.hidden) raf = requestAnimationFrame(bucle); }
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) arrancar(); }, { rootMargin: '120px' }) : null;
    if (io) io.observe(cv); else { visible = true; arrancar(); }
    function vis() { if (!document.hidden) arrancar(); }
    document.addEventListener('visibilitychange', vis);
    var link = cv.closest('a') || cv.parentNode;
    function enc() { velObj = 1.1; } function apa() { velObj = 0.13; }
    link.addEventListener('pointerenter', enc); link.addEventListener('pointerleave', apa);
    link.addEventListener('focus', enc); link.addEventListener('blur', apa);
    function rs() { if (reduce) pintar(performance.now()); }
    window.addEventListener('resize', rs);
    if (reduce) setTimeout(function () { visible = true; pintar(performance.now()); }, 0);
    return function () {
      muerto = true; cancelAnimationFrame(raf); if (io) io.disconnect(); document.removeEventListener('visibilitychange', vis); window.removeEventListener('resize', rs);
      link.removeEventListener('pointerenter', enc); link.removeEventListener('pointerleave', apa);
      link.removeEventListener('focus', enc); link.removeEventListener('blur', apa);
      var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      if (cv.parentNode) cv.parentNode.removeChild(cv); svg.style.display = ''; delete svg.dataset.vivo;
    };
  }
  window.blopaGema = montar;
  function auto() { var l = document.querySelectorAll('.blopa-firma'); for (var i = 0; i < l.length; i++) montar(l[i]); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
})();
