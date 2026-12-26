/* TORITO · EXPERIENCIA, NAVEGACIÓN Y RECUPERACIÓN
   Solo afecta al sitio TORITO. No modifica datos ni permisos de Firebase.
*/
(() => {
  "use strict";
  if (window.TORITO_EXPERIENCIA_INICIALIZADA) return;
  window.TORITO_EXPERIENCIA_INICIALIZADA = true;

  const pagina = (location.pathname.split("/").pop() || "inicio").toLowerCase();
  const usuario = (() => {
    try { return localStorage.getItem("usuarioTORITO") || "sesion"; }
    catch (_) { return "sesion"; }
  })();
  const claveVista = "torito:vista:" + usuario + ":" + pagina;
  const claveScroll = claveVista + ":scroll";
  const puedePersistir = (() => {
    try { const k = "__torito_test__"; sessionStorage.setItem(k, "1"); sessionStorage.removeItem(k); return true; }
    catch (_) { return false; }
  })();

  // Indicador real de conectividad del navegador; no confunde conexión con guardado.
  const estado = document.createElement("div");
  estado.id = "toritoEstadoConexion";
  estado.setAttribute("role", "status");
  estado.setAttribute("aria-live", "polite");
  estado.innerHTML = '<span class="punto"></span><span class="texto"></span>';
  const estilo = document.createElement("style");
  estilo.textContent = `
    #toritoEstadoConexion{position:fixed;right:14px;bottom:14px;z-index:9000;display:flex;align-items:center;gap:8px;padding:8px 12px;border:1px solid #e4e6e9;border-radius:999px;background:#fff;color:#343840;box-shadow:0 5px 22px #00000012;font:700 11px Arial,sans-serif;opacity:.94;transition:opacity .2s,transform .2s;pointer-events:none}
    #toritoEstadoConexion .punto{width:7px;height:7px;border-radius:50%;background:#239b62;box-shadow:0 0 0 3px #239b621c}
    #toritoEstadoConexion.sin-red .punto{background:#d94b43;box-shadow:0 0 0 3px #d94b431c}
    #toritoEstadoConexion.recuperando .punto{background:#e49a26;box-shadow:0 0 0 3px #e49a261c}
    #toritoEstadoConexion.oculto{opacity:0;transform:translateY(5px)}
    @media(max-width:600px){#toritoEstadoConexion{right:9px;bottom:9px;padding:7px 10px;font-size:10px}}
    @media(prefers-reduced-motion:reduce){#toritoEstadoConexion{transition:none}}
  `;
  document.head.appendChild(estilo);
  document.body.appendChild(estado);

  let temporizadorEstado = 0;
  function mostrarConexion(modo, mensaje, ocultarLuego = false) {
    estado.className = modo || "";
    estado.querySelector(".texto").textContent = mensaje;
    estado.classList.remove("oculto");
    clearTimeout(temporizadorEstado);
    if (ocultarLuego) temporizadorEstado = setTimeout(() => estado.classList.add("oculto"), 2600);
  }
  function actualizarConexion() {
    mostrarConexion(navigator.onLine ? "" : "sin-red",
      navigator.onLine ? "Conexión disponible" : "Sin conexión · verificá el guardado");
  }
  window.addEventListener("online", () => {
    mostrarConexion("recuperando", "Conexión recuperada · sincronizando…");
    window.dispatchEvent(new CustomEvent("torito-conexion-restablecida"));
    setTimeout(() => actualizarConexion(), 2200);
  });
  window.addEventListener("offline", actualizarConexion);
  actualizarConexion();

  // API común para que los módulos informen estados de guardado confirmados.
  // "guardado" debe emitirse únicamente después de que la escritura remota termine.
  window.TORITO_ESTADO_GUARDADO = (modo, mensaje) => {
    window.dispatchEvent(new CustomEvent("torito-estado-guardado", { detail: { modo, mensaje } }));
  };
  window.addEventListener("torito-estado-guardado", event => {
    const d = event.detail || {};
    const textos = { guardando: "Guardando…", guardado: "Guardado en la nube", local: "Respaldo local · falta sincronizar", error: "No se pudo guardar" };
    mostrarConexion(d.modo === "error" ? "sin-red" : d.modo === "local" ? "recuperando" : "", d.mensaje || textos[d.modo] || "Estado actualizado", d.modo === "guardado");
  });

  // Carga diferida de imágenes y contenido embebido que no está en el primer pantallazo.
  document.querySelectorAll("img").forEach(img => {
    const esMarca = img.matches(".logo-superior,.logo-club,.identidad-club img,[data-priority]");
    if (!esMarca && !img.hasAttribute("loading")) img.loading = "lazy";
    if (!img.hasAttribute("decoding")) img.decoding = "async";
  });
  document.querySelectorAll("iframe").forEach(frame => {
    if (!frame.hasAttribute("loading")) frame.loading = "lazy";
  });

  // Precarga de navegación con intención: solo enlaces internos del menú,
  // con conexión razonable y sin ahorro de datos. Evita descargar páginas
  // por simples movimientos del puntero o consumir datos móviles innecesarios.
  const precargadas = new Set();
  const esperasPrecarga = new WeakMap();
  function puedePrecargar() {
    const red = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return !document.hidden && !red?.saveData &&
      !["slow-2g", "2g"].includes(red?.effectiveType || "");
  }
  function precargar(enlace) {
    if (!puedePrecargar() || !enlace || enlace.hasAttribute("download") ||
        (enlace.target && enlace.target.toLowerCase() !== "_self")) return;
    let url;
    try { url = new URL(enlace.href, location.href); } catch (_) { return; }
    if (url.origin !== location.origin || !/\.html?$/i.test(url.pathname) ||
        url.pathname === location.pathname || precargadas.has(url.href)) return;
    precargadas.add(url.href);
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.href = url.href;
    link.as = "document";
    link.setAttribute("fetchpriority", "low");
    document.head.appendChild(link);
  }
  function programarPrecarga(enlace) {
    if (!enlace || !enlace.closest("#sidebar")) return;
    if (esperasPrecarga.has(enlace)) clearTimeout(esperasPrecarga.get(enlace));
    esperasPrecarga.set(enlace, setTimeout(() => precargar(enlace), 130));
  }
  document.addEventListener("pointerover", event => {
    if (event.pointerType === "touch") return;
    programarPrecarga(event.target.closest?.("#sidebar a[href]"));
  }, { passive: true });
  document.addEventListener("focusin", event => programarPrecarga(event.target.closest?.("#sidebar a[href]")));
  document.addEventListener("touchstart", event => {
    const enlace = event.target.closest?.("#sidebar a[href]");
    if (enlace) precargar(enlace);
  }, { passive: true });

  // Recuerda filtros de consulta (no formularios de alta/edición, contraseñas ni datos escritos).
  const selectorFiltro = [
    'input[type="search"]',
    'input[id*="busc" i]', 'input[name*="busc" i]',
    'input[id*="filtro" i]', 'input[name*="filtro" i]',
    'select[id*="filtro" i]', 'select[name*="filtro" i]',
    'select[id*="categoria" i]', 'select[name*="categoria" i]',
    'select[id*="division" i]', 'select[name*="division" i]',
    'select[id*="orden" i]', 'select[name*="orden" i]',
    'select[id*="temporada" i]', 'select[name*="temporada" i]'
  ].join(",");
  function controlesFiltro() {
    return Array.from(document.querySelectorAll(selectorFiltro)).filter(el =>
      !el.disabled && !el.closest("form") && el.type !== "password" &&
      !el.closest("[hidden]") && el.id !== "toritoCategoriaGlobal"
    );
  }
  function leerFiltros() {
    if (!puedePersistir) return;
    const datos = {};
    controlesFiltro().forEach((el, i) => {
      const id = el.id || el.name || el.getAttribute("aria-label") || ("control-" + i);
      datos[id] = el.type === "checkbox" || el.type === "radio" ? el.checked : el.value;
    });
    try { sessionStorage.setItem(claveVista, JSON.stringify(datos)); } catch (_) {}
  }
  function restaurarFiltros() {
    if (!puedePersistir) return;
    let datos;
    try { datos = JSON.parse(sessionStorage.getItem(claveVista) || "null"); } catch (_) { return; }
    if (!datos || typeof datos !== "object") return;
    controlesFiltro().forEach((el, i) => {
      const id = el.id || el.name || el.getAttribute("aria-label") || ("control-" + i);
      if (!Object.prototype.hasOwnProperty.call(datos, id)) return;
      const valor = datos[id];
      if (el.type === "checkbox" || el.type === "radio") el.checked = Boolean(valor);
      else if (Array.from(el.options || []).some(o => o.value === String(valor)) || el.tagName !== "SELECT") el.value = valor;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  let guardadoScroll = 0;
  function guardarScroll() {
    if (!puedePersistir) return;
    clearTimeout(guardadoScroll);
    guardadoScroll = setTimeout(() => {
      try { sessionStorage.setItem(claveScroll, String(window.scrollY)); } catch (_) {}
    }, 120);
  }
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.addEventListener("scroll", guardarScroll, { passive: true });
  window.addEventListener("pagehide", () => {
    leerFiltros();
    try { sessionStorage.setItem(claveScroll, String(window.scrollY)); } catch (_) {}
  });
  window.addEventListener("pageshow", () => {
    restaurarFiltros();
    let y = 0;
    try { y = Number(sessionStorage.getItem(claveScroll) || 0); } catch (_) {}
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
  });

  // Evita mostrar una página congelada al volver desde caché de navegación.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && !navigator.onLine) actualizarConexion();
  });
})();
