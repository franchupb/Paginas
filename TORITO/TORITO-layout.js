/* =========================================================
   TORITO FEMENINO · NAVEGACIÓN COMPARTIDA
   Barra superior y lateral unificadas desde la página principal.
   No modifica los módulos ni sus datos.
========================================================= */
(function () {
  "use strict";

  if (window.TORITO_LAYOUT_INICIALIZADO) return;
  window.TORITO_LAYOUT_INICIALIZADO = true;

  const ARCHIVO_ACTUAL = (location.pathname.split("/").pop() || "").toLowerCase();
  const PRINCIPAL = "TORITO-Pagina Principal.html";

  const grupos = [
    {
      id: "grupoPlantel",
      nombre: "PLANTEL",
      paginas: [
        ["TORITO-jugadoras.html", "Jugadoras", false],
        ["TORITO-asistencia.html", "Asistencia", false]
      ]
    },
    {
      id: "grupoEntrenamiento",
      nombre: "ENTRENAMIENTO",
      paginas: [
        ["TORITO-calendario.html", "Calendario", false],
        ["TORITO-planificacion.html", "Planificación", true],
        ["TORITO-biblioteca.html", "Biblioteca Ejercicios", true],
        ["TORITO-gimnasio.html", "Gimnasio", false],
        ["TORITO-calculadora.html", "Calculadora", true]
      ]
    },
    {
      id: "grupoCompetencia",
      nombre: "COMPETENCIA",
      paginas: [
        ["TORITO-Partidos.html", "Partidos", false],
        ["TORITO-informes.html", "Informes", true],
        ["TORITO-estadisticas.html", "Estadísticas", true],
        ["TORITO-video-analisis.html", "Video Análisis", true],
        ["TORITO-pizarra.html", "Pizarra táctica", true]
      ]
    },
    {
      id: "grupoRendimientos",
      nombre: "RENDIMIENTOS",
      paginas: [
        ["TORITO-encuestas.html", "Encuestas", false],
        ["TORITO-tiempos.html", "Tiempos", false],
        ["TORITO-testeos.html", "Planilla de testeos", false],
        ["TORITO-lesiones.html", "Lesiones", false],
        ["TORITO-psicologia.html", "Psicología", true]
      ]
    },
    {
      id: "grupoConfiguracion",
      nombre: "GESTIÓN",
      paginas: [
        ["TORITO-multimedia.html", "Multimedia", false],
        ["TORITO-configuracion.html", "Configuración", true]
      ]
    }
  ];

  const equivalencias = {
    "torito-pruebas.html": "torito-testeos.html"
  };

  const normalizarArchivo = nombre =>
    (equivalencias[nombre] || nombre).toLowerCase();

  // Tema global: la preferencia de Configuración se aplica en todas las páginas y pestañas.
  const aplicarTemaGlobal = () => {
    let tema = "claro";
    try { tema = localStorage.getItem("toritoTema") === "oscuro" ? "oscuro" : "claro"; } catch (_) {}
    document.documentElement.dataset.toritoTema = tema;
    document.documentElement.style.colorScheme = tema;
    return tema;
  };
  aplicarTemaGlobal();
  window.addEventListener("storage", event => { if (event.key === "toritoTema") aplicarTemaGlobal(); });
  window.addEventListener("torito-tema-cambio", aplicarTemaGlobal);
  const estilo = document.createElement("style");
  estilo.id = "torito-layout-compartido";
  estilo.textContent = `

    /* Paleta nocturna común: prevalece sobre los estilos claros particulares de cada módulo. */
    html[data-torito-tema="oscuro"] {
      color-scheme:dark;--torito-fondo:var(--bg-app);--torito-superficie:var(--bg-surface);
      --torito-superficie-2:var(--bg-surface-elevated);--torito-borde:var(--border-subtle);
      --torito-texto:var(--text-primary);--torito-texto-suave:var(--text-secondary);
      --torito-control:var(--bg-canvas);--torito-acento:var(--accent);
    }
    html[data-torito-tema="oscuro"] body { background:var(--torito-fondo)!important; color:var(--torito-texto)!important; color-scheme:dark; }
    html[data-torito-tema="oscuro"] .barra-superior,
    html[data-torito-tema="oscuro"] #sidebar.sidebar,
    html[data-torito-tema="oscuro"] #sidebar.barra-lateral {
      background:var(--torito-superficie)!important; color:var(--torito-texto)!important; border-color:var(--torito-borde)!important;
    }
    html[data-torito-tema="oscuro"] .barra-superior .boton-menu,
    html[data-torito-tema="oscuro"] .barra-superior .menu-boton,
    html[data-torito-tema="oscuro"] .barra-superior .perfil,
    html[data-torito-tema="oscuro"] .barra-superior .menu-perfil,
    html[data-torito-tema="oscuro"] .barra-superior .accion-cerrar-perfil {
      background:var(--torito-superficie-2)!important; color:var(--torito-texto)!important; border-color:var(--torito-borde)!important;
    }
    html[data-torito-tema="oscuro"] .barra-superior .titulo-superior h1,
    html[data-torito-tema="oscuro"] .barra-superior .textos-club h1,
    html[data-torito-tema="oscuro"] .barra-superior .nombre-perfil,
    html[data-torito-tema="oscuro"] #sidebar .titulo-grupo,
    html[data-torito-tema="oscuro"] #sidebar .menu-inicio { color:var(--torito-texto)!important; }
    html[data-torito-tema="oscuro"] .barra-superior .titulo-superior p,
    html[data-torito-tema="oscuro"] .barra-superior .textos-club p,
    html[data-torito-tema="oscuro"] .barra-superior .rol-perfil,
    html[data-torito-tema="oscuro"] #sidebar .submenu a,
    html[data-torito-tema="oscuro"] main p,
    html[data-torito-tema="oscuro"] main small,
    html[data-torito-tema="oscuro"] main label,
    html[data-torito-tema="oscuro"] main .texto-secundario,
    html[data-torito-tema="oscuro"] main .subtitulo { color:var(--torito-texto-suave)!important; }
    html[data-torito-tema="oscuro"] #sidebar .submenu a:hover,
    html[data-torito-tema="oscuro"] #sidebar .titulo-grupo:hover,
    html[data-torito-tema="oscuro"] #sidebar .menu-inicio:hover { background:#2a394b!important; color:#fff!important; }
    html[data-torito-tema="oscuro"] main,
    html[data-torito-tema="oscuro"] .contenido,
    html[data-torito-tema="oscuro"] .contenedor-principal,
    html[data-torito-tema="oscuro"] .panel,
    html[data-torito-tema="oscuro"] .card,
    html[data-torito-tema="oscuro"] .tarjeta,
    html[data-torito-tema="oscuro"] .modal-content,
    html[data-torito-tema="oscuro"] .modal,
    html[data-torito-tema="oscuro"] .seccion,
    html[data-torito-tema="oscuro"] .bloque,
    html[data-torito-tema="oscuro"] .widget,
    html[data-torito-tema="oscuro"] .contenedor-tabla,
    html[data-torito-tema="oscuro"] .estadistica-card,
    html[data-torito-tema="oscuro"] .stat-card,
    html[data-torito-tema="oscuro"] .item-lista,
    html[data-torito-tema="oscuro"] .fila-dato,
    html[data-torito-tema="oscuro"] .ejercicio-card,
    html[data-torito-tema="oscuro"] .actividad-card,
    html[data-torito-tema="oscuro"] .detalle-dia,
    html[data-torito-tema="oscuro"] .actividad-detalle {
      background-color:var(--torito-superficie)!important; color:var(--torito-texto)!important; border-color:var(--torito-borde)!important;
    }
    html[data-torito-tema="oscuro"] main h1,
    html[data-torito-tema="oscuro"] main h2,
    html[data-torito-tema="oscuro"] main h3,
    html[data-torito-tema="oscuro"] main h4,
    html[data-torito-tema="oscuro"] main strong,
    html[data-torito-tema="oscuro"] main b,
    html[data-torito-tema="oscuro"] main td,
    html[data-torito-tema="oscuro"] main th { color:var(--torito-texto); }
    html[data-torito-tema="oscuro"] main button,
    html[data-torito-tema="oscuro"] main input,
    html[data-torito-tema="oscuro"] main select,
    html[data-torito-tema="oscuro"] main textarea {
      background-color:var(--torito-control); color:var(--torito-texto); border-color:var(--torito-borde);
    }
    html[data-torito-tema="oscuro"] main button:not([class*="primario"]):not([class*="principal"]):not([class*="guardar"]):not([class*="naranja"]) {
      background-color:var(--torito-superficie-2); color:var(--torito-texto);
    }
    html[data-torito-tema="oscuro"] main input::placeholder,
    html[data-torito-tema="oscuro"] main textarea::placeholder { color:#8290a3; }
    html[data-torito-tema="oscuro"] main table,
    html[data-torito-tema="oscuro"] main th,
    html[data-torito-tema="oscuro"] main td { border-color:var(--torito-borde)!important; }
    html[data-torito-tema="oscuro"] main tr:nth-child(even) { background-color:#1b2531; }
    html[data-torito-tema="oscuro"] main a:not([class*="boton"]):not([class*="btn"]) { color:#9fc7ff; }
    html[data-torito-tema="oscuro"] .capa-sidebar,
    html[data-torito-tema="oscuro"] .fondo-sidebar { background:rgba(0,0,0,.72)!important; }
    html[data-torito-tema="oscuro"] .sin-datos,
    html[data-torito-tema="oscuro"] .mensaje-vacio,
    html[data-torito-tema="oscuro"] .estado-vacio { background:#1b2531!important; color:var(--torito-texto-suave)!important; border-color:var(--torito-borde)!important; }

    /* Transiciones entre documentos: rápidas y respetan accesibilidad. */
    @view-transition { navigation: auto; }
    ::view-transition-old(root),
    ::view-transition-new(root) {
      animation-duration: 160ms;
      animation-timing-function: cubic-bezier(.2,.7,.2,1);
    }
    ::view-transition-old(root) { animation-name: torito-vista-salida; }
    ::view-transition-new(root) { animation-name: torito-vista-entrada; }
    @keyframes torito-vista-salida {
      from { opacity: 1; }
      to { opacity: .94; }
    }
    @keyframes torito-vista-entrada {
      from { opacity: .94; }
      to { opacity: 1; }
    }
    body.torito-navegando {
      opacity: 0;
      transition: opacity 110ms ease-out;
    }
    body.torito-entrada {
      animation: torito-entrada 145ms ease-out both;
    }
    @keyframes torito-entrada {
      from { opacity: 0; transform: translateY(3px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @media (prefers-reduced-motion: reduce) {
      body.torito-entrada { animation: none; }
      ::view-transition-old(root),
      ::view-transition-new(root) { animation-duration: 1ms; }
      body.torito-navegando { transition: none; }
    }

    .barra-superior {
      position: sticky !important;
      top: 0 !important;
      z-index: 200 !important;
      display: flex !important;
      align-items: center !important;
      gap: 15px !important;
      min-height: 84px !important;
      padding: 12px 25px !important;
      background: #fff !important;
      border-bottom: 1px solid var(--borde, #e8e8e8) !important;
      box-sizing: border-box !important;
    }
    .barra-superior .boton-menu,
    .barra-superior .menu-boton {
      display: grid !important;
      place-items: center !important;
      width: 42px !important;
      height: 42px !important;
      flex: 0 0 42px !important;
      border: 0 !important;
      border-radius: 9px !important;
      background: #fff !important;
      color: var(--negro, #171717) !important;
      font-size: 27px !important;
      cursor: pointer !important;
    }
    .barra-superior .boton-menu:hover,
    .barra-superior .menu-boton:hover { background: var(--gris, #f4f5f7) !important; }
    .barra-superior .logo-superior,
    .barra-superior .logo-club,
    .barra-superior .identidad-club img {
      display: block !important;
      width: 55px !important;
      height: 55px !important;
      flex: 0 0 55px !important;
      object-fit: contain !important;
      border-radius: 50% !important;
      padding: 2px !important;
      background: #fff !important;
      box-sizing: border-box !important;
    }
    .barra-superior .identidad-club {
      display: flex !important;
      align-items: center !important;
      gap: 12px !important;
      flex: 1 1 auto !important;
      min-width: 0 !important;
    }
    .barra-superior .textos-club { min-width: 0 !important; }
    .barra-superior .titulo-superior {
      flex: 1 1 auto !important;
      min-width: 0 !important;
    }
    .barra-superior .titulo-superior h1,
    .barra-superior .textos-club h1 {
      margin: 0 0 5px !important;
      color: var(--negro, #171717) !important;
      font-size: 23px !important;
      font-weight: 900 !important;
      letter-spacing: .5px !important;
      line-height: 1.2 !important;
    }
    .barra-superior .titulo-superior p,
    .barra-superior .textos-club p {
      margin: 0 !important;
      color: var(--gris-texto, #747474) !important;
      font-size: 13px !important;
      line-height: 1.4 !important;
    }
    .barra-superior .perfil {
      display: flex !important;
      align-items: center !important;
      gap: 10px !important;
      flex: 0 0 auto !important;
      min-width: 0 !important;
      margin-left: auto !important;
      padding: 4px 7px !important;
      border: 0 !important;
      border-radius: 9px !important;
      background: transparent !important;
      color: var(--negro, #171717) !important;
      text-align: left !important;
      cursor: pointer !important;
    }
    .barra-superior .perfil:hover { background: #f7f7f7 !important; }
    .barra-superior .avatar {
      display: grid !important;
      place-items: center !important;
      width: 42px !important;
      height: 42px !important;
      flex: 0 0 42px !important;
      border-radius: 50% !important;
      background: var(--negro, #171717) !important;
      color: #fff !important;
      font-size: 14px !important;
      font-weight: 900 !important;
    }
    .barra-superior .informacion-perfil {
      display: flex !important;
      flex-direction: column !important;
      gap: 0 !important;
      min-width: 0 !important;
    }
    .barra-superior .nombre-perfil {
      display: block !important;
      max-width: 150px !important;
      overflow: hidden !important;
      color: var(--negro, #171717) !important;
      font-size: 13px !important;
      font-weight: 800 !important;
      text-overflow: ellipsis !important;
      white-space: nowrap !important;
    }
    .barra-superior .rol-perfil {
      display: block !important;
      margin-top: 4px !important;
      color: var(--gris-texto, #747474) !important;
      font-size: 11px !important;
    }
    .barra-superior .menu-perfil {
      position: absolute !important;
      top: calc(100% + 7px) !important;
      right: 20px !important;
      z-index: 500 !important;
      min-width: 190px !important;
      padding: 7px !important;
      border: 1px solid #e8e8e8 !important;
      border-radius: 11px !important;
      background: #fff !important;
      box-shadow: 0 10px 30px #00000018 !important;
    }
    .barra-superior .menu-perfil[hidden] { display: none !important; }
    .barra-superior .accion-cerrar-perfil {
      display: flex !important;
      align-items: center !important;
      gap: 10px !important;
      width: 100% !important;
      min-height: 42px !important;
      padding: 10px 12px !important;
      border: 0 !important;
      border-radius: 8px !important;
      background: #fff !important;
      color: #c0392b !important;
      font-size: 13px !important;
      font-weight: 750 !important;
      text-align: left !important;
      cursor: pointer !important;
    }
    .barra-superior .accion-cerrar-perfil:hover { background: #fff2f1 !important; }

    .contenedor {
      display: flex !important;
      min-height: calc(100vh - 84px) !important;
      align-items: stretch !important;
    }
    .contenedor > main.main { margin-left: 0 !important; flex: 1 1 auto !important; min-width: 0 !important; }
    #sidebar.sidebar,
    #sidebar.barra-lateral {
      position: relative !important;
      top: auto !important;
      left: auto !important;
      bottom: auto !important;
      z-index: 150 !important;
      display: flex !important;
      flex: 0 0 258px !important;
      flex-direction: column !important;
      width: 258px !important;
      height: auto !important;
      min-height: calc(100vh - 84px) !important;
      max-height: none !important;
      padding: 20px 13px !important;
      margin: 0 !important;
      overflow-x: hidden !important;
      overflow-y: auto !important;
      background: #fff !important;
      border-right: 1px solid var(--borde, #e8e8e8) !important;
      box-shadow: none !important;
      transition: margin-left .25s ease, transform .25s ease !important;
      box-sizing: border-box !important;
    }
    #sidebar.sidebar.oculto,
    #sidebar.barra-lateral.oculto { margin-left: -258px !important; }
    #sidebar .menu-inicio {
      display: flex !important;
      align-items: center !important;
      gap: 12px !important;
      padding: 13px 14px !important;
      margin: 0 0 16px !important;
      border-radius: 11px !important;
      background: #fff !important;
      color: var(--negro, #171717) !important;
      font-size: 13px !important;
      font-weight: 850 !important;
      text-decoration: none !important;
    }
    #sidebar .menu-inicio:hover { background: #f8f8f8 !important; }
    #sidebar .menu-inicio.activo {
      background: var(--naranja-claro, #fff0e6) !important;
      color: var(--naranja-oscuro, #dc5e0b) !important;
    }
    #sidebar .icono-inicio {
      width: 15px !important;
      flex: 0 0 15px !important;
      text-align: center !important;
      font-size: 17px !important;
    }
    #sidebar .grupo-menu { margin: 0 0 8px !important; }
    #sidebar .titulo-grupo {
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 10px !important;
      width: 100% !important;
      min-height: 46px !important;
      padding: 12px 13px !important;
      border: 0 !important;
      border-radius: 8px !important;
      background: transparent !important;
      color: #171717 !important;
      font-family: Arial, Helvetica, sans-serif !important;
      font-size: 11px !important;
      font-weight: 850 !important;
      letter-spacing: .8px !important;
      text-align: left !important;
      cursor: pointer !important;
      box-sizing: border-box !important;
    }
    #sidebar .titulo-grupo:hover { background: #f8f8f8 !important; }
    #sidebar .flecha {
      display: inline-block !important;
      font-size: 16px !important;
      font-weight: 700 !important;
      line-height: 1 !important;
      transition: transform .2s !important;
    }
    #sidebar .grupo-menu.cerrado .flecha { transform: rotate(0deg) !important; }
    #sidebar .grupo-menu:not(.cerrado) .flecha { transform: rotate(90deg) !important; }
    #sidebar .submenu {
      display: flex !important;
      flex-direction: column !important;
      gap: 3px !important;
      padding: 0 0 5px !important;
    }
    #sidebar .grupo-menu.cerrado .submenu { display: none !important; }
    #sidebar .submenu a {
      display: flex !important;
      align-items: center !important;
      gap: 10px !important;
      padding: 10px 12px !important;
      border-radius: 9px !important;
      background: transparent !important;
      color: #656872 !important;
      font-size: 13px !important;
      text-decoration: none !important;
      transition: background .15s, color .15s !important;
    }
    #sidebar .submenu a:hover { background: #f6f6f6 !important; color: #181818 !important; }
    #sidebar .submenu a.activo {
      background: var(--naranja-claro, #fff0e6) !important;
      color: var(--naranja-oscuro, #dc5e0b) !important;
      font-weight: 800 !important;
    }
    #sidebar .nav-punto {
      width: 6px !important;
      height: 6px !important;
      flex: 0 0 6px !important;
      border-radius: 50% !important;
      background: #d7d9de !important;
    }
    #sidebar .submenu a.activo .nav-punto { background: var(--naranja, #f47721) !important; }
    #sidebar .separador-sesion {
      margin: auto 0 0 !important;
      padding-top: 12px !important;
      border-top: 1px solid #e8e8e8 !important;
    }
    #sidebar .enlace-cerrar-sesion {
      display: flex !important;
      align-items: center !important;
      gap: 10px !important;
      padding: 12px !important;
      border-radius: 9px !important;
      color: #c0392b !important;
      font-size: 13px !important;
      font-weight: 700 !important;
      text-decoration: none !important;
    }
    #sidebar .enlace-cerrar-sesion:hover { background: #fff2f1 !important; color: #a93226 !important; }
    #sidebar .icono-salir { font-size: 17px !important; }
    .capa-sidebar, .fondo-sidebar { display: none; }

    @media (max-width: 760px) {
      .barra-superior {
        min-height: 72px !important;
        padding: 10px 13px !important;
        gap: 9px !important;
      }
      .barra-superior .boton-menu,
      .barra-superior .menu-boton {
        width: 38px !important;
        height: 38px !important;
        flex-basis: 38px !important;
        font-size: 24px !important;
      }
      .barra-superior .logo-superior,
      .barra-superior .logo-club,
      .barra-superior .identidad-club img {
        width: 44px !important;
        height: 44px !important;
        flex-basis: 44px !important;
      }
      .barra-superior .titulo-superior h1,
      .barra-superior .textos-club h1 { font-size: 16px !important; }
      .barra-superior .titulo-superior p,
      .barra-superior .textos-club p { font-size: 11px !important; }
      .barra-superior .nombre-perfil { max-width: 80px !important; font-size: 12px !important; }
      .barra-superior .rol-perfil { display: none !important; }
      .barra-superior .avatar { width: 36px !important; height: 36px !important; flex-basis: 36px !important; }
      .contenedor { min-height: calc(100vh - 72px) !important; }
      #sidebar.sidebar, #sidebar.barra-lateral {
        position: fixed !important;
        top: 72px !important;
        bottom: 0 !important;
        left: 0 !important;
        z-index: 300 !important;
        width: 258px !important;
        max-width: 86vw !important;
        height: auto !important;
        min-height: 0 !important;
        max-height: none !important;
        margin: 0 !important;
        overflow-y: auto !important;
        box-shadow: 5px 0 25px #00000012 !important;
        transform: translateX(0) !important;
        transition: transform .25s ease !important;
      }
      #sidebar.sidebar.oculto, #sidebar.barra-lateral.oculto {
        margin: 0 !important;
        transform: translateX(-110%) !important;
      }
      .capa-sidebar.visible, .fondo-sidebar.visible {
        display: block !important;
        position: fixed !important;
        inset: 72px 0 0 !important;
        z-index: 290 !important;
        background: rgba(0,0,0,.32) !important;
      }
    }
    @media (max-width: 380px) {
      .barra-superior .titulo-superior h1,
      .barra-superior .textos-club h1 { font-size: 14px !important; }
      .barra-superior .nombre-perfil { max-width: 60px !important; }
    }

    /* CONTRASTE WCAG: estados interactivos coherentes con el tema oscuro. */
    html[data-torito-tema="oscuro"] #sidebar .menu-inicio,
    html[data-torito-tema="oscuro"] #sidebar .menu-inicio.activo,
    html[data-torito-tema="oscuro"] #sidebar .submenu a.activo {
      background:#f47721!important;
      color:#ffffff!important;
      border:1px solid #ff9a52!important;
      box-shadow:0 2px 8px rgba(244,119,33,.2)!important;
    }
    html[data-torito-tema="oscuro"] #sidebar .menu-inicio:hover,
    html[data-torito-tema="oscuro"] #sidebar .menu-inicio.activo:hover,
    html[data-torito-tema="oscuro"] #sidebar .submenu a.activo:hover {
      background:#dc5e0b!important;
      color:#ffffff!important;
      border-color:#ffad70!important;
    }
    html[data-torito-tema="oscuro"] #sidebar .menu-inicio:focus-visible,
    html[data-torito-tema="oscuro"] #sidebar .submenu a:focus-visible,
    html[data-torito-tema="oscuro"] #sidebar .titulo-grupo:focus-visible {
      outline:3px solid #ffad70!important;
      outline-offset:3px!important;
    }
    html[data-torito-tema="oscuro"] #sidebar .submenu a:not(.activo) {
      background:transparent!important;
      color:#d4dbe5!important;
    }
    html[data-torito-tema="oscuro"] #sidebar .submenu a:not(.activo):hover,
    html[data-torito-tema="oscuro"] #sidebar .titulo-grupo:hover {
      background:#2a3544!important;
      color:#ffffff!important;
    }

    /* Secundarios claros pasan a outline oscuro; texto siempre claro. */
    html[data-torito-tema="oscuro"] main .boton-secundario,
    html[data-torito-tema="oscuro"] main .btn-secondary,
    html[data-torito-tema="oscuro"] main button.btn-secondary,
    html[data-torito-tema="oscuro"] main a.btn-secondary,
    html[data-torito-tema="oscuro"] main .boton-outline,
    html[data-torito-tema="oscuro"] main .btn-outline {
      background:#1e242d!important;
      color:#f3f4f6!important;
      border:1px solid #3a4352!important;
      box-shadow:none!important;
    }
    html[data-torito-tema="oscuro"] main .boton-secundario:hover,
    html[data-torito-tema="oscuro"] main .btn-secondary:hover,
    html[data-torito-tema="oscuro"] main .boton-outline:hover,
    html[data-torito-tema="oscuro"] main .btn-outline:hover {
      background:#303a49!important;
      color:#ffffff!important;
      border-color:#f47721!important;
    }

    /* Controles, chips y botones comunes: sin combinaciones claro-sobre-claro. */
    html[data-torito-tema="oscuro"] main button,
    html[data-torito-tema="oscuro"] main [role="button"],
    html[data-torito-tema="oscuro"] main a[class*="boton"],
    html[data-torito-tema="oscuro"] main a[class*="btn"],
    html[data-torito-tema="oscuro"] main .chip,
    html[data-torito-tema="oscuro"] main .badge,
    html[data-torito-tema="oscuro"] main .tag,
    html[data-torito-tema="oscuro"] main .pill {
      color:#f3f4f6;
    }
    html[data-torito-tema="oscuro"] main button:not(.btn-primary):not(.btn-danger):not(.btn-success):not(.btn-warning):not(.btn-naranja):not([class*="primario"]):not([class*="guardar"]):not([class*="eliminar"]),
    html[data-torito-tema="oscuro"] main [role="button"]:not(.btn-primary):not(.btn-danger),
    html[data-torito-tema="oscuro"] main .chip:not(.activo):not(.selected),
    html[data-torito-tema="oscuro"] main .badge:not(.activo):not(.selected),
    html[data-torito-tema="oscuro"] main .tag:not(.activo):not(.selected),
    html[data-torito-tema="oscuro"] main .pill:not(.activo):not(.selected) {
      background-color:#1e242d!important;
      color:#f3f4f6!important;
      border-color:#3a4352!important;
    }
    html[data-torito-tema="oscuro"] main button:hover:not(:disabled),
    html[data-torito-tema="oscuro"] main [role="button"]:hover,
    html[data-torito-tema="oscuro"] main .chip:hover,
    html[data-torito-tema="oscuro"] main .badge:hover,
    html[data-torito-tema="oscuro"] main .tag:hover,
    html[data-torito-tema="oscuro"] main .pill:hover {
      border-color:#f47721!important;
    }
    html[data-torito-tema="oscuro"] main button:focus-visible,
    html[data-torito-tema="oscuro"] main a:focus-visible,
    html[data-torito-tema="oscuro"] main [role="button"]:focus-visible,
    html[data-torito-tema="oscuro"] main input:focus-visible,
    html[data-torito-tema="oscuro"] main select:focus-visible,
    html[data-torito-tema="oscuro"] main textarea:focus-visible {
      outline:3px solid #ffad70!important;
      outline-offset:2px!important;
    }
    html[data-torito-tema="oscuro"] main button:active:not(:disabled),
    html[data-torito-tema="oscuro"] main [role="button"]:active {
      background-color:#394657!important;
      color:#ffffff!important;
      border-color:#f47721!important;
    }
    html[data-torito-tema="oscuro"] main button:disabled,
    html[data-torito-tema="oscuro"] main button[aria-disabled="true"],
    html[data-torito-tema="oscuro"] main [role="button"][aria-disabled="true"] {
      background:#252d38!important;
      color:#aab6c6!important;
      border-color:#3a4352!important;
      opacity:1!important;
      cursor:not-allowed!important;
      box-shadow:none!important;
    }
    html[data-torito-tema="oscuro"] main .btn-primary,
    html[data-torito-tema="oscuro"] main .btn-naranja,
    html[data-torito-tema="oscuro"] main [class*="primario"],
    html[data-torito-tema="oscuro"] main [class*="guardar"] {
      background:#f47721!important;
      color:#ffffff!important;
      border-color:#f47721!important;
    }
    html[data-torito-tema="oscuro"] main .btn-primary:hover,
    html[data-torito-tema="oscuro"] main .btn-naranja:hover,
    html[data-torito-tema="oscuro"] main [class*="primario"]:hover,
    html[data-torito-tema="oscuro"] main [class*="guardar"]:hover {
      background:#dc5e0b!important;
      color:#ffffff!important;
      border-color:#ffad70!important;
    }
    html[data-torito-tema="oscuro"] main .btn-danger,
    html[data-torito-tema="oscuro"] main [class*="eliminar"],
    html[data-torito-tema="oscuro"] main [class*="danger"] {
      color:#ffffff!important;
    }


    /* Tokens centralizados de tema: todos los módulos consumen la misma paleta. */
    :root {
      --torito-fondo:#f4f6f9; --torito-superficie:#ffffff; --torito-superficie-2:#eef2f6;
      --torito-borde:#d8dee8; --torito-texto:#17202c; --torito-texto-suave:#566273;
      --torito-muted:#596779; --torito-control:#ffffff; --torito-acento:#f47721;
      --torito-exito:#168451; --torito-alerta:#a96500; --torito-error:#c63838;
    }
    html[data-torito-tema="oscuro"] {
      --torito-fondo:var(--bg-app);--torito-superficie:var(--bg-surface);--torito-superficie-2:var(--bg-surface-elevated);
      --torito-borde:var(--border-subtle);--torito-texto:var(--text-primary);--torito-texto-suave:var(--text-secondary);
      --torito-muted:var(--text-muted);--torito-control:var(--bg-canvas);--torito-acento:var(--accent);
      --torito-exito:var(--state-success-text);--torito-alerta:var(--state-warning-text);--torito-error:var(--state-danger-text);
    }
    html[data-torito-tema="oscuro"],
    html[data-torito-tema="oscuro"] body,
    html[data-torito-tema="oscuro"] body > div,
    html[data-torito-tema="oscuro"] main {
      background:var(--torito-fondo)!important;
      background-image:none!important;
      color:var(--torito-texto)!important;
    }
    /* Pintura automática: tapa superficies casi blancas detectadas en cualquier módulo,
       sin tocar fotografías, videos, canvas, SVG, canchas ni acentos semánticos. */
    html[data-torito-tema="oscuro"] .torito-pintura-oscura {
      background-color:#151d28!important;
      background-image:none!important;
      border-color:#3a485b!important;
      box-shadow:0 2px 10px rgba(0,0,0,.16)!important;
    }
    html[data-torito-tema="oscuro"] .torito-pintura-texto {
      color:#f1f5fb!important;
    }

    /* Superficies claras heredadas o declaradas inline en módulos antiguos. */
    html[data-torito-tema="oscuro"] body :is(
      .bg-white,.bg-light,.bg-gray-50,.bg-gray-100,.bg-slate-50,.bg-slate-100,
      .table-light,.list-group-item,.dropdown-menu,.popover,.tooltip,.offcanvas,
      .modal-content,.modal-header,.modal-footer,.accordion-item,.accordion-body,
      .card,.card-body,.card-header,.panel,.panel-body,.panel-header,.toolbar,
      .tool-bar,.tools-bar,.toolbar-group,.tool-group,.toolbox,.tool-panel,
      .tab-content,.nav-tabs,.tabs-content,.table-responsive,.contenedor-tabla,
      .fila-vacia,.empty-state,.empty-message,.estado-vacio,.mensaje-vacio,
      .sin-datos,.contenedor-vacio,.form-control,.form-select
    ),
    html[data-torito-tema="oscuro"] body [style*="background:#fff" i],
    html[data-torito-tema="oscuro"] body [style*="background: #fff" i],
    html[data-torito-tema="oscuro"] body [style*="background-color:#fff" i],
    html[data-torito-tema="oscuro"] body [style*="background-color: #fff" i],
    html[data-torito-tema="oscuro"] body [style*="background" i][style*="#ffffff" i],
    html[data-torito-tema="oscuro"] body [style*="background" i][style*="#fefefe" i],
    html[data-torito-tema="oscuro"] body [style*="background" i][style*="#fdfdfd" i],
    html[data-torito-tema="oscuro"] body [style*="background" i][style*="#fafafa" i],
    html[data-torito-tema="oscuro"] body [style*="background" i][style*="#f8f9fa" i],
    html[data-torito-tema="oscuro"] body [style*="background" i][style*="#f5f5f5" i],
    html[data-torito-tema="oscuro"] body [style*="background: white" i],
    html[data-torito-tema="oscuro"] body [style*="background-color: white" i],
    html[data-torito-tema="oscuro"] body [style*="background" i][style*="rgb(255, 255, 255)" i] {
      background-color:var(--torito-superficie)!important;
      color:var(--torito-texto)!important;border-color:var(--torito-borde)!important;
      box-shadow:0 1px 2px rgba(0,0,0,.18);
    }

    /* Wrappers frecuentes de planillas, biblioteca, pizarra y paneles dinámicos. */
    html[data-torito-tema="oscuro"] body :is(
      .planilla,.planilla-mensual,.tabla-asistencia,.grilla-asistencia,.calendario-grid,
      .calendar-grid,.contenedor-planilla,.panel-principal,.panel-lateral,.panel-secundario,
      .seccion-card,.card-panel,.surface,.surface-card,.toolbar-container,.barra-herramientas,
      .grupo-herramientas,.grupo-botones,.tabs,.tab-panel,.drawer,.drawer-content,
      [role="dialog"],[role="menu"],[role="listbox"],[role="tooltip"]
    ) {
      background-color:var(--torito-superficie)!important;color:var(--torito-texto)!important;
      border-color:var(--torito-borde)!important;
    }

    /* Texto oscuro fijado por estilos inline/clases utilitarias en superficies nocturnas. */
    html[data-torito-tema="oscuro"] body [style*="color:#111" i],
    html[data-torito-tema="oscuro"] body [style*="color: #111" i],
    html[data-torito-tema="oscuro"] body [style*="color:#222" i],
    html[data-torito-tema="oscuro"] body [style*="color: #222" i],
    html[data-torito-tema="oscuro"] body [style*="color:#333" i],
    html[data-torito-tema="oscuro"] body [style*="color: #333" i],
    html[data-torito-tema="oscuro"] body [style*="color:#444" i],
    html[data-torito-tema="oscuro"] body [style*="color: #444" i],
    html[data-torito-tema="oscuro"] body [style*="color:#555" i],
    html[data-torito-tema="oscuro"] body [style*="color: #555" i],
    html[data-torito-tema="oscuro"] body [style*="color:#666" i],
    html[data-torito-tema="oscuro"] body [style*="color: #666" i],
    html[data-torito-tema="oscuro"] body .text-dark,
    html[data-torito-tema="oscuro"] body .text-black,
    html[data-torito-tema="oscuro"] body .text-gray-900,
    html[data-torito-tema="oscuro"] body .text-gray-800,
    html[data-torito-tema="oscuro"] body .text-slate-900,
    html[data-torito-tema="oscuro"] body .text-slate-800 {
      color:var(--torito-texto)!important;
    }
    html[data-torito-tema="oscuro"] body :is(p,small,label,.muted,.text-muted,.subtitulo,.texto-secundario,.ayuda,.form-text,.hint,.placeholder) {
      color:var(--torito-texto-suave)!important;
    }
    html[data-torito-tema="oscuro"] body :is(h1,h2,h3,h4,h5,h6,strong,b,th,td,legend,caption) {
      color:var(--torito-texto);
    }
    html[data-torito-tema="oscuro"] body [style*="color:rgb(0, 0, 0)" i],
    html[data-torito-tema="oscuro"] body [style*="color: rgb(0, 0, 0)" i] {
      color:var(--torito-texto)!important;
    }

    /* Tablas y grillas: sin franjas blancas, manteniendo los estados semánticos. */
    html[data-torito-tema="oscuro"] body :is(table,thead,tbody,tfoot,tr,th,td) {
      border-color:var(--torito-borde)!important;
    }
    html[data-torito-tema="oscuro"] body :is(thead,th) {
      background-color:#202b39!important;color:#f1f5fb!important;
    }
    html[data-torito-tema="oscuro"] body tbody tr:nth-child(odd) {background-color:#151d28;}
    html[data-torito-tema="oscuro"] body tbody tr:nth-child(even) {background-color:#1b2633;}
    html[data-torito-tema="oscuro"] body :is(td,th) {background-clip:padding-box;}

    /* Controles nativos y personalizados, estados interactivos y foco visible. */
    html[data-torito-tema="oscuro"] body :is(input,textarea,select,option,.form-control,.form-select) {
      color:var(--torito-texto)!important;background-color:var(--torito-control)!important;
      border-color:var(--torito-borde)!important;accent-color:var(--torito-acento);
    }
    html[data-torito-tema="oscuro"] body :is(input,textarea,select)::placeholder {
      color:#aebaca!important;opacity:1;
    }
    html[data-torito-tema="oscuro"] body select option,
    html[data-torito-tema="oscuro"] body optgroup {
      background:#151d28!important;color:#f1f5fb!important;
    }
    html[data-torito-tema="oscuro"] body :is(button,.btn,[role="button"],.chip,.badge,.tab):not(.btn-primary):not(.btn-naranja):not(.btn-danger):not([class*="estado-"]) {
      border-color:var(--torito-borde);
    }
    html[data-torito-tema="oscuro"] body :is(button,.btn,[role="button"]):hover:not(:disabled) {
      filter:brightness(1.12);
    }
    html[data-torito-tema="oscuro"] body :is(button,.btn,input,textarea,select,[tabindex]):focus-visible {
      outline:2px solid #ffad70!important;outline-offset:2px!important;
    }
    html[data-torito-tema="oscuro"] body :is(button,input,textarea,select):disabled,
    html[data-torito-tema="oscuro"] body [aria-disabled="true"] {
      opacity:.62;cursor:not-allowed;
    }

    /* Capas flotantes y menús que se montan directamente sobre body. */
    html[data-torito-tema="oscuro"] body :is(
      .modal,.modal-dialog,.modal-content,.modal-header,.modal-footer,.dropdown-menu,
      .popover,.tooltip,.offcanvas,.drawer,.menu-desplegable,.select2-dropdown,
      .choices__list--dropdown,.flatpickr-calendar,[role="dialog"],[role="menu"],[role="listbox"],[role="tooltip"]
    ) {
      background-color:var(--torito-superficie)!important;color:var(--torito-texto)!important;
      border-color:var(--torito-borde)!important;
    }
    html[data-torito-tema="oscuro"] body :is(.modal-backdrop,.offcanvas-backdrop) {
      background:rgba(0,0,0,.76)!important;
    }


    /* Ajustes explícitos de las dos vistas detectadas en la auditoría visual. */
    html[data-torito-tema="oscuro"] body :is(
      .selector-categoria-panel,.panel-asistencia,.cabecera-mes,.configuracion-dias,
      .leyenda-asistencia,.planilla-cabecera,.tabla-contenedor,.pie-planilla,
      .estado-guardado,.selector-orden,.planilla-mensaje-vacio,.mensaje-sin-jugadoras,
      .tactical-toolbox,.tool-group,.tool-group-buttons,.tactical-tools-heading,
      .tactical-board-heading,.workspace,.tabview,.exercise-form,.form-save-status
    ) {
      background-color:var(--torito-superficie)!important;color:var(--torito-texto)!important;
      border-color:var(--torito-borde)!important;
    }
    html[data-torito-tema="oscuro"] body :is(.dia-semana,.tool,.btn.light,.btn-secondary,.boton-mes) {
      background-color:var(--torito-superficie-2)!important;color:var(--torito-texto)!important;
      border-color:var(--torito-borde)!important;
    }
    html[data-torito-tema="oscuro"] body :is(.dia-semana.activo,.tool.active,.tab.active) {
      background:#49301f!important;color:#ffd0ad!important;border-color:#a85a28!important;
    }
    html[data-torito-tema="oscuro"] body :is(.tool-group-label,.tactical-tools-heading,.leyenda-titulo) {
      color:#c0cad8!important;
    }
    html[data-torito-tema="oscuro"] body :is(.muestra-presente,.estado-presente) {
      background:#123d2c!important;color:#8ff0bd!important;border-color:#287a55!important;
    }
    html[data-torito-tema="oscuro"] body :is(.muestra-ausente,.estado-ausente) {
      background:#482323!important;color:#ffaaaa!important;border-color:#8e4141!important;
    }
    html[data-torito-tema="oscuro"] body :is(.muestra-tarde,.estado-tarde) {
      background:#493719!important;color:#ffe09a!important;border-color:#92702c!important;
    }
    html[data-torito-tema="oscuro"] body :is(.muestra-justificada,.estado-justificada) {
      background:#30284c!important;color:#d2c5ff!important;border-color:#6655a1!important;
    }
    html[data-torito-tema="oscuro"] body :is(.muestra-sin-entreno,.estado-sin-entreno) {
      background:#303a47!important;color:#d0d8e3!important;border-color:#536174!important;
    }


    /* Barrido ampliado: superficies reales que los módulos antiguos declaran en blanco. */
    html[data-torito-tema="oscuro"] body :is(
      .phys-editor,.phys-editor-toolbar,.phys-tool-group,.phys-properties,
      .phys-editor-actions,.physical-background-actions,.tactical-actions,
      .pitch-choices,.pitch-choice,.board-color,.player-color-control,
      .saved-summary-card,.saved-summary-icon,.saved-filters,.saved-card,
      .saved-card-tags span,.saved-card-actions,.saved-empty,.saved-panel,
      .saved-results-line,.saved-results-hint,.saved-card-area,
      .tactico-tools,.tactico-tools .tool,.favorite-filter,
      .form,.filters,.filter-panel,.filter-bar,.filter-row,
      .stats-card,.stat-card,.metric-card,.summary-card,.info-card,
      .content-card,.data-card,.section-card,.list-card,.item-card,
      .table-card,.table-wrapper,.table-container,.grid-container,
      .empty,.empty-state,.empty-placeholder,.no-data,.sin-registros,
      .toolbar-actions,.action-toolbar,.action-bar,.actions-bar,
      .button-group,.button-toolbar,.control-group,.control-panel,
      .field-group,.form-section,.form-actions,.form-footer,
      .calendar-toolbar,.calendar-header,.calendar-cell,.day-cell,
      .attendance-toolbar,.attendance-legend,.attendance-grid,
      .month-header,.month-navigation,.days-selector,.weekday-selector,
      .exercise-card,.exercise-panel,.exercise-toolbar,.exercise-actions,
      .media-card,.media-toolbar,.media-filters,.media-empty,
      .report-card,.report-toolbar,.report-filters,
      .modal-card,.dialog-card,.drawer-panel,.side-panel,
      .accordion,.accordion-header,.accordion-content
    ) {
      background-color:var(--torito-superficie)!important;
      background-image:none!important;
      color:var(--torito-texto)!important;
      border-color:var(--torito-borde)!important;
      box-shadow:0 2px 8px rgba(0,0,0,.18);
    }
    html[data-torito-tema="oscuro"] body :is(
      .phys-tool-group>strong,.phys-editor-head small,.phys-properties label,
      .phys-editor-status,.phys-editor-status b,.saved-filters label,
      .saved-summary-card small,.saved-card p,.saved-card-area,
      .saved-results-hint,.saved-empty,.saved-empty strong,.saved-empty span,
      .tactical-actions .board-help,.pitch-choices>span,.favorite-filter,
      .form-save-status,.muted,.text-muted
    ) {color:var(--torito-texto-suave)!important}
    html[data-torito-tema="oscuro"] body :is(
      .phys-tool-group,.phys-properties,.phys-editor-actions,
      .physical-background-actions,.tactical-actions,.saved-filters,
      .saved-card,.saved-summary-card,.saved-empty,.pitch-choices,
      .board-color,.player-color-control,.favorite-filter
    ) {background-color:#151d28!important}
    html[data-torito-tema="oscuro"] body :is(
      .phys-editor .tool,.phys-editor-actions button,.pitch-choice,
      .tactical-actions .btn.light,.tactico-tools .tool,
      .saved-card .btn,.saved-filters input,.saved-filters select
    ) {
      background-color:#202b39!important;color:#f1f5fb!important;
      border-color:#46566b!important;
    }
    html[data-torito-tema="oscuro"] body :is(
      .phys-editor .tool.active,.pitch-choice.active,
      .tactico-tools .tool.active
    ) {background:#49301f!important;color:#ffd0ad!important;border-color:#ff8a3d!important}
    html[data-torito-tema="oscuro"] body :is(
      .saved-card-tags span,.saved-summary-icon
    ) {background:#29384a!important;color:#dbe7f6!important}
    html[data-torito-tema="oscuro"] body :is(
      .saved-card-actions,.saved-card-actions button
    ) {border-color:#3a485b!important}
    /* El lienzo táctico conserva el verde; el wrapper físico deja de ser una franja blanca. */
    html[data-torito-tema="oscuro"] body .physical-board-wrap {
      background-color:#151d28!important;border-color:#3a485b!important;
    }
    html[data-torito-tema="oscuro"] body .tactical-board-panel .board-wrap {
      background-color:#397b4b!important;
    }

    /* No intervenir en el lienzo táctico, imágenes, video ni el relleno de la cancha. */
    html[data-torito-tema="oscuro"] canvas,
    html[data-torito-tema="oscuro"] video,
    html[data-torito-tema="oscuro"] img,
    html[data-torito-tema="oscuro"] svg,
    html[data-torito-tema="oscuro"] svg * {
      forced-color-adjust:none;
    }
    html[data-torito-tema="oscuro"] body :is(.estado-presente,.presente,.asistencia-presente) {color:#75e6ad!important;}
    html[data-torito-tema="oscuro"] body :is(.estado-ausente,.ausente,.asistencia-ausente) {color:#ff9292!important;}
    html[data-torito-tema="oscuro"] body :is(.estado-tarde,.tarde,.asistencia-tarde) {color:#ffda80!important;}
    html[data-torito-tema="oscuro"] body :is(.estado-justificada,.justificada,.asistencia-justificada) {color:#c5b7ff!important;}


  `;

  document.head.appendChild(estilo);

  // Capa adaptativa de pintura oscura para superficies claras heredadas.
  // Detecta colores neutros luminosos por estilo calculado (incluye gradientes blancos),
  // por lo que no depende de nombres de clases ni de cómo cada página construya su CSS.
  const TORITO_PINTURA_EXCLUIR = /(?:accent|primary|primario|guardar|success|exito|warning|alerta|error|danger|presente|ausente|tarde|justific|sin-entreno|avatar|cancha|pitch|board|field|court|heatmap|chart|grafico|mapa|gps|toast)/i;
  const TORITO_PINTURA_TAGS = new Set(["IMG","VIDEO","CANVAS","SVG","IFRAME","PICTURE","SOURCE","SCRIPT","STYLE","PATH","USE"]);
  const TORITO_PINTURA_CLASE = "torito-pintura-oscura";
  const TORITO_PINTURA_TEXTO = "torito-pintura-texto";
  const toritoLeerColores = valor => {
    const texto = String(valor || "");
    const encontrados = [];
    const rgb = /rgba?\(([^)]+)\)/gi;
    let match;
    while ((match = rgb.exec(texto))) {
      const partes = match[1].replace(/\s*\/\s*/g, " ").split(/[ ,]+/).filter(Boolean);
      const r = Number(partes[0]), g = Number(partes[1]), b = Number(partes[2]);
      const a = partes[3] === undefined ? 1 : Number(partes[3]);
      if ([r,g,b,a].every(Number.isFinite) && a > .08) encontrados.push({r,g,b,a});
    }
    // Los gradientes antiguos usan hex y el parser anterior solo reconocía rgb().
    const hex = /#([0-9a-f]{3,8})\b/gi;
    while ((match = hex.exec(texto))) {
      let h = match[1];
      if (h.length === 3 || h.length === 4) h = h.split("").map(ch => ch + ch).join("");
      if (h.length !== 6 && h.length !== 8) continue;
      const r = parseInt(h.slice(0,2),16), g = parseInt(h.slice(2,4),16), b = parseInt(h.slice(4,6),16);
      const a = h.length === 8 ? parseInt(h.slice(6,8),16) / 255 : 1;
      if (a > .08) encontrados.push({r,g,b,a});
    }
    if (/\bwhite\b/i.test(texto)) encontrados.push({r:255,g:255,b:255,a:1});
    return encontrados;
  };
  const toritoEsNeutroClaro = color => {
    const max = Math.max(color.r,color.g,color.b), min = Math.min(color.r,color.g,color.b);
    const luminancia = (.2126*color.r + .7152*color.g + .0722*color.b) / 255;
    return max-min <= 25 && luminancia >= .82;
  };
  const toritoEsNeutroOscuro = color => {
    const max = Math.max(color.r,color.g,color.b), min = Math.min(color.r,color.g,color.b);
    const luminancia = (.2126*color.r + .7152*color.g + .0722*color.b) / 255;
    return max-min <= 42 && luminancia <= .34;
  };
  function toritoElementoProtegido(elemento) {
    if (!elemento || TORITO_PINTURA_TAGS.has(elemento.tagName)) return true;
    const clases = typeof elemento.className === "string" ? elemento.className : "";
    return TORITO_PINTURA_EXCLUIR.test(clases) ||
      elemento.hasAttribute("data-torito-preservar-fondo") ||
      elemento.closest("svg,canvas,video,img,picture,[data-torito-preservar-fondo]");
  }
  function toritoFondoEsClaro(elemento) {
    if (toritoElementoProtegido(elemento)) return false;
    const estiloCalculado = getComputedStyle(elemento);
    const imagen = estiloCalculado.backgroundImage;
    if (imagen && imagen !== "none") {
      if (/url\(/i.test(imagen)) return false;
      const colores = toritoLeerColores(imagen);
      return colores.length > 0 && colores.every(toritoEsNeutroClaro);
    }
    const colores = toritoLeerColores(estiloCalculado.backgroundColor);
    return colores.length > 0 && toritoEsNeutroClaro(colores[0]);
  }
  function toritoPintarSuperficies() {
    const oscuro = document.documentElement.dataset.toritoTema === "oscuro";
    const elementos = document.body ? Array.from(document.body.querySelectorAll("*")) : [];
    if (!oscuro) {
      elementos.forEach(elemento => {
        elemento.classList.remove(TORITO_PINTURA_CLASE,TORITO_PINTURA_TEXTO);
      });
      return;
    }
    elementos.forEach(elemento => {
      if (toritoFondoEsClaro(elemento)) elemento.classList.add(TORITO_PINTURA_CLASE);
      if (elemento.classList.contains(TORITO_PINTURA_CLASE) && toritoEsNeutroOscuro(toritoLeerColores(getComputedStyle(elemento).color)[0] || {r:0,g:0,b:0})) {
        elemento.classList.add(TORITO_PINTURA_TEXTO);
      }
    });
    elementos.forEach(elemento => {
      if (!elemento.closest("." + TORITO_PINTURA_CLASE) || toritoElementoProtegido(elemento)) return;
      const color = toritoLeerColores(getComputedStyle(elemento).color)[0];
      if (color && toritoEsNeutroOscuro(color)) elemento.classList.add(TORITO_PINTURA_TEXTO);
    });
  }
  let toritoPinturaPendiente = false;
  function toritoProgramarPintura() {
    if (toritoPinturaPendiente) return;
    toritoPinturaPendiente = true;
    requestAnimationFrame(() => {
      toritoPinturaPendiente = false;
      toritoPintarSuperficies();
    });
  }
  toritoPintarSuperficies();
  const toritoPinturaObserver = new MutationObserver(toritoProgramarPintura);
  if (document.body) toritoPinturaObserver.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["style","class"]});
  window.addEventListener("torito-tema-cambio",toritoProgramarPintura);
  window.addEventListener("pageshow",toritoProgramarPintura);


  // Cabecera compartida por página: reemplaza el título original y unifica
  // la selección de categoría. La página principal queda expresamente excluida.
  if (ARCHIVO_ACTUAL !== PRINCIPAL.toLowerCase()) {
    const paginas = {
      "torito-biblioteca.html": {
        controlesCategoria: ["selectorCategoria"],
        ocultarSelectores: [".selector-categoria"],
        selector: ".page-heading",
        eyebrow: "ENTRENAMIENTO · BIBLIOTECA",
        titulo: "Biblioteca de ejercicios",
        descripcion: "Creá, representá y reutilizá tareas técnico-tácticas y de preparación física por categoría."
      },
      "torito-video-analisis.html": {
        controlesCategoria: ["selectorCategoria"],
        ocultarSelectores: ["#selectorCategoria"],
        selector: ".page-heading",
        eyebrow: "COMPETENCIA · ANÁLISIS",
        titulo: "Análisis de video",
        descripcion: "Organizá partidos, clips, observaciones y dibujos tácticos para analizar el juego."
      },
      "torito-psicologia.html": {
        controlesCategoria: ["categoria", "categoriaFiltro"],
        ocultarSelectores: ["#categoria", ".filters label:last-child"],
        selector: ".page-heading",
        eyebrow: "SEGUIMIENTO · PSICOLOGÍA",
        titulo: "Psicología deportiva",
        descripcion: "Registrá actividades y seguimientos deportivos con acceso limitado al personal autorizado."
      },
      "torito-jugadoras.html": {
        controlesCategoria: ["categoriaPrincipal"],
        ocultarSelectores: [".selector-categoria-principal"],
        selector: ".encabezado-pagina",
        eyebrow: "PLANTEL · EQUIPO",
        titulo: "Plantel de jugadoras",
        descripcion: "Administrá la información personal y deportiva de TORITO FEMENINO."
      },
      "torito-asistencia.html": {
        controlesCategoria: ["filtroCategoria"],
        ocultarSelectores: [".selector-categoria-panel"],
        selector: ".cabecera-pagina",
        eyebrow: "PLANTEL · ASISTENCIA",
        titulo: "Asistencia mensual",
        descripcion: "Registrá la asistencia por categoría y consultá el seguimiento individual de cada jugadora al final de la página."
      },
      "torito-calendario.html": {
        controlesCategoria: ["categoria"],
        ocultarSelectores: [".selector-categoria"],
        selector: ".encabezado-calendario",
        eyebrow: "ENTRENAMIENTO · CALENDARIO",
        titulo: "Calendario de actividades",
        descripcion: "Organizá y consultá las actividades de cada categoría en un solo lugar."
      },
      "torito-planificacion.html": {
        controlesCategoria: ["selectCategoria"],
        ocultarSelectores: [".panel-semanal"],
        selector: ".cabecera-pagina",
        eyebrow: "ENTRENAMIENTO · PLANIFICACIÓN",
        titulo: "Planificación de microciclos",
        descripcion: "Organizá las sesiones semanales y consultá los contenidos técnicos y físicos de cada categoría."
      },
      "torito-gimnasio.html": {
        controlesCategoria: ["division"],
        ocultarSelectores: [".selector-categoria-superior"],
        selector: ".cabecera-pagina",
        eyebrow: "ENTRENAMIENTO · FUERZA",
        titulo: "Gimnasio",
        descripcion: "Creá, organizá y consultá las rutinas de fuerza del plantel."
      },
      "torito-calculadora.html": {
        controlesCategoria: ["division"],
        ocultarSelectores: [".field.campo-categoria"],
        selector: ".cabecera-pagina",
        eyebrow: "ENTRENAMIENTO · CARGAS",
        titulo: "Calculadora de cargas y volúmenes",
        descripcion: "Calculadora atemporal para registrar distancias, pasadas y tiempos de trabajo."
      },
      "torito-partidos.html": {
        controlesCategoria: ["filtroDivision"],
        ocultarSelectores: [".filters .field:nth-child(2)"],
        selector: ".page-heading",
        eyebrow: "COMPETENCIA · FIXTURE",
        titulo: "Fixture de competencia",
        descripcion: "Organizá los partidos por división, competición y fecha del torneo."
      },
      "torito-informes.html": {
        controlesCategoria: ["division","filtroDivisionPartidos","filtroDivisionEstadisticas"],
        ocultarSelectores: [".selector-categoria-general, #filtroDivisionPartidos, #filtroDivisionEstadisticas"],
        selector: ".page-heading",
        eyebrow: "COMPETENCIA · INFORMES",
        titulo: "Informes de partidos",
        descripcion: "Una planilla más simple para registrar cada encuentro, organizar la formación y mantener el seguimiento de minutos, goles y tarjetas de cada jugadora."
      },
      "torito-estadisticas.html": {
        controlesCategoria: ["selectorCategoria"],
        ocultarSelectores: ["#selectorCategoria"],
        selector: ".encabezado-seccion",
        eyebrow: "COMPETENCIA · ANÁLISIS",
        titulo: "Estadísticas del club",
        descripcion: "Consultá el rendimiento general y la evolución de cada jugadora a partir de los registros de competencia, asistencia, testeos, tiempos y lesiones."
      },
      "torito-testeos.html": {
        controlesCategoria: ["selectDivision"],
        ocultarSelectores: [".selector-categoria"],
        selector: ".encabezado",
        eyebrow: "RENDIMIENTOS · TESTEOS",
        titulo: "Testeos y evaluaciones físicas",
        descripcion: "Registrá los resultados y consultá la evolución física de cada jugadora."
      },
      "torito-tiempos.html": {
        controlesCategoria: ["selectorCategoriaGlobal"],
        ocultarSelectores: [".selector-categoria-principal"],
        selector: ".page-heading",
        eyebrow: "RENDIMIENTOS · TIEMPOS",
        titulo: "Tiempos y rendimiento físico",
        descripcion: "Consultá las pasadas, analizá los resultados y registrá la evolución física de cada jugadora en un solo lugar."
      },
      "torito-encuestas.html": {
        controlesCategoria: ["filtroCategoria"],
        ocultarSelectores: ["#bloqueCategoria"],
        selector: ".cabecera-pagina",
        eyebrow: "RENDIMIENTOS · SEGUIMIENTO DIARIO",
        titulo: "Encuestas del plantel",
        descripcion: "Publicá encuestas, consultá respuestas y hacé el seguimiento del bienestar y la carga de entrenamiento."
      },
      "TORITO-lesiones.html": {
        controlesCategoria: ["selectorCategoriaGlobal"],
        ocultarSelectores: [".selector-categoria-principal"],
        selector: ".page-heading",
        eyebrow: "SALUD DEPORTIVA · SEGUIMIENTO",
        titulo: "Salud y disponibilidad deportiva",
        descripcion: "Centralizá los incidentes, el estado de recuperación, los controles pendientes y la disponibilidad deportiva de cada jugadora."
      }
    };
    const configPagina = paginas[ARCHIVO_ACTUAL];
    const panelEstilo = document.createElement("style");
    panelEstilo.id = "torito-panel-compartido-estilos";
    panelEstilo.textContent = `
      .torito-panel-compartido{position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:center;justify-content:space-between;gap:22px;min-height:154px;padding:25px 30px;margin:0 0 22px;border-radius:20px;background:linear-gradient(112deg,#191919 0%,#282828 65%,#3b2a20 100%);color:#fff;box-shadow:0 12px 30px #17171712}
      .torito-panel-compartido:after{content:"";position:absolute;z-index:-1;width:300px;height:300px;right:170px;top:-190px;border:1px solid #ffffff20;border-radius:50%;box-shadow:0 0 0 35px #ffffff08,0 0 0 75px #ffffff06}
      .torito-panel-texto{min-width:0;flex:1 1 auto}.torito-panel-eyebrow{display:flex;align-items:center;gap:8px;margin-bottom:10px;color:#ffb17d;font-size:10px;font-weight:850;letter-spacing:1.6px}.torito-panel-eyebrow:before{content:"";width:22px;height:2px;background:#f47721}.torito-panel-titulo{margin:0 0 7px;color:#fff;font-family:Manrope,'DM Sans',Arial,sans-serif;font-size:27px;font-weight:850;letter-spacing:-.5px}.torito-panel-descripcion{max-width:760px;margin:0;color:#d0d0d0;font-size:12px;line-height:1.6}
      .torito-panel-control{position:relative;z-index:1;flex:0 0 235px;min-width:210px;padding:13px 15px;border:1px solid #ffffff29;border-radius:13px;background:#ffffff0d}.torito-panel-control label{display:block;margin:0 0 7px;color:#ffbd91;font-size:9px;font-weight:850;letter-spacing:1px}.torito-panel-control select{width:100%;min-height:42px;padding:9px 32px 9px 11px;border:1px solid #ffffff32;border-radius:9px;outline:none;background:#fff;color:#202020;font-size:12px;font-weight:800}.torito-panel-control select:focus{box-shadow:0 0 0 3px #f4772140}.torito-categoria-integrada{display:none!important}
      .torito-panel-acciones{position:relative;z-index:1;flex:0 0 auto;display:flex;align-items:center;justify-content:flex-end;gap:8px}
      @media(max-width:760px){.torito-panel-compartido{align-items:stretch;flex-direction:column;gap:14px;min-height:0;padding:21px 18px;margin-bottom:16px;border-radius:16px}.torito-panel-titulo{font-size:23px}.torito-panel-descripcion{font-size:11px}.torito-panel-control{flex:0 0 auto;min-width:0;width:100%;padding:11px 12px}.torito-panel-acciones{justify-content:flex-start;flex-wrap:wrap}}
    `;
    document.head.appendChild(panelEstilo);
    const zonaPrincipal = document.querySelector("main.contenido, main.main, main, .contenido, .contenido-principal");
    if (zonaPrincipal && configPagina) {
      const panel = document.createElement("section");
      panel.className = "torito-panel-compartido";
      panel.id = "toritoPanelCompartido";
      panel.innerHTML = `
        <div class="torito-panel-texto">
          <div class="torito-panel-eyebrow">${configPagina.eyebrow}</div>
          <h2 class="torito-panel-titulo">${configPagina.titulo}</h2>
          <p class="torito-panel-descripcion">${configPagina.descripcion}</p>
        </div>
        <div class="torito-panel-control">
          <label for="toritoCategoriaGlobal">CATEGORÍA DEL PLANTEL</label>
          <select id="toritoCategoriaGlobal" aria-label="Seleccionar categoría"></select>
        </div>`;
      const controlesOriginales = (configPagina.controlesCategoria || []).map(id => document.getElementById(id)).filter(Boolean);
      const depositoControles = document.createElement("div");
      depositoControles.hidden = true;
      depositoControles.className = "torito-controles-categoria-ocultos";
      zonaPrincipal.appendChild(depositoControles);
      controlesOriginales.forEach(select => depositoControles.appendChild(select));
      const encabezadoOriginal = zonaPrincipal.querySelector(configPagina.selector);
      if (encabezadoOriginal) {
        const bloquesConAcciones = Array.from(encabezadoOriginal.children).filter(nodo => nodo.matches("button, a.boton-principal, a.btn") || (nodo.querySelector && nodo.querySelector("button, a.boton-principal, a.btn")));
        if (bloquesConAcciones.length) {
          const acciones = document.createElement("div");
          acciones.className = "torito-panel-acciones";
          bloquesConAcciones.forEach(nodo => acciones.appendChild(nodo));
          panel.appendChild(acciones);
        }
        encabezadoOriginal.remove();
      }
      zonaPrincipal.insertBefore(panel, zonaPrincipal.firstChild);
      const categorias = ["Sub 10","Sub 12","Sub 14","Sub 16","Primera"];
      const idsCategoria = new Set(["categoriaPrincipal","filtroCategoria","categoria","selectCategoria","division","filtroDivision","filtroDivisionPartidos","filtroDivisionEstadisticas","selectDivision","selectorCategoriaGlobal","selectorCategoria","filtroCategoriaEstadisticas"]);
      const normalizarCategoriaGlobal = valor => String(valor || "").normalize("NFD").split("").filter(caracter => { const codigo = caracter.charCodeAt(0); return codigo < 0x0300 || codigo > 0x036f; }).join("").toLowerCase().replace(/[^a-z0-9]/g,"");
      const categoriaEnOpciones = select => Array.from(select.options || []).some(option => categorias.some(cat => normalizarCategoriaGlobal(option.value || option.textContent) === normalizarCategoriaGlobal(cat)));
      const selectorGlobal = panel.querySelector("#toritoCategoriaGlobal");
      (configPagina.ocultarSelectores || []).forEach(selector => {
        document.querySelectorAll(selector).forEach(nodo => {
          if (nodo !== panel && !nodo.contains(panel)) nodo.classList.add("torito-categoria-integrada");
        });
      });
      function categoriasAutorizadas() {
        const p = window.TORITO_PERMISOS;
        if (p && p.rol !== "admin") {
          const permitidas = new Set((p.categorias || []).map(normalizarCategoriaGlobal));
          return categorias.filter(c => permitidas.has(normalizarCategoriaGlobal(c)));
        }
        return categorias;
      }
      function controlesCategoria() {
        return controlesOriginales.filter(select => select.isConnected && select !== selectorGlobal);
      }
      function ocultarControlOriginal(select) {
        select.classList.add("torito-categoria-integrada");
        const etiqueta = select.id ? document.querySelector('label[for="' + CSS.escape(select.id) + '"]') : null;
        if (etiqueta) {
          const campo = etiqueta.closest(".campo,.field,.selector-campo,.filtro-item");
          const otrosControles = campo ? campo.querySelectorAll("input,select,textarea,button") : [];
          if (campo && otrosControles.length === 0) campo.classList.add("torito-categoria-integrada");
          etiqueta.classList.add("torito-categoria-integrada");
        }
      }
      function sincronizarControlesCategoria() {
        const categoria = selectorGlobal.value;
        controlesCategoria().forEach(select => {
          ocultarControlOriginal(select);
          const opcion = Array.from(select.options || []).find(option => normalizarCategoriaGlobal(option.value || option.textContent) === normalizarCategoriaGlobal(categoria));
          if (!opcion || select.value === opcion.value) return;
          select.value = opcion.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
        });
      }
      function configurarSelectorGlobal() {
        const disponibles = categoriasAutorizadas();
        const anterior = selectorGlobal.value || localStorage.getItem("toritoCategoriaGlobal") || "";
        selectorGlobal.replaceChildren(...disponibles.map(c => new Option(c,c)));
        const elegida = disponibles.find(c => normalizarCategoriaGlobal(c) === normalizarCategoriaGlobal(anterior));
        selectorGlobal.value = elegida || disponibles[0] || "";
        selectorGlobal.disabled = disponibles.length <= 1;
        if (!selectorGlobal.value) { selectorGlobal.innerHTML = '<option value="">Sin categorías disponibles</option>'; selectorGlobal.disabled = true; }
        sincronizarControlesCategoria();
      }
      selectorGlobal.addEventListener("change", () => {
        try { localStorage.setItem("toritoCategoriaGlobal", selectorGlobal.value); } catch (_) {}
        sincronizarControlesCategoria();
      });
      const observerCategorias = new MutationObserver(() => sincronizarControlesCategoria());
      observerCategorias.observe(zonaPrincipal, { childList: true, subtree: true });
      window.addEventListener("torito-permisos-listos", configurarSelectorGlobal);
      configurarSelectorGlobal();
    }
  }

  const barra = document.querySelector(".barra-superior");
  const sidebar = document.getElementById("sidebar");
  if (!barra || !sidebar) {
    console.error("TORITO: no se encontró la barra superior o el contenedor lateral.");
    return;
  }

  // Algunas páginas antiguas (como la pizarra) no tenían un contenedor flex.
  // Se crea solo cuando la barra lateral y el contenido principal son hermanos.
  if (!document.querySelector(".contenedor")) {
    const principal = document.querySelector("main");
    const padre = sidebar.parentElement;
    if (principal && padre && principal.parentElement === padre) {
      const contenedor = document.createElement("div");
      contenedor.className = "contenedor";
      padre.insertBefore(contenedor, sidebar);
      contenedor.appendChild(sidebar);
      contenedor.appendChild(principal);
    }
  }

  // Elimina los controladores antiguos de cada página. Todas las páginas
  // quedan bajo un único controlador central para evitar dobles toggles.
  const botonOriginal = document.getElementById("botonMenu");
  let botonMenu = botonOriginal;
  if (botonOriginal) {
    botonMenu = botonOriginal.cloneNode(true);
    botonMenu.removeAttribute("onclick");
    botonOriginal.replaceWith(botonMenu);
  }

  // El overlay también se reemplaza para quitar eventos duplicados antiguos.
  const overlayOriginal = document.getElementById("capaSidebar") || document.getElementById("fondoSidebar");
  let overlay = overlayOriginal;
  if (overlayOriginal) {
    overlay = overlayOriginal.cloneNode(false);
    overlay.classList.add("capa-sidebar");
    overlayOriginal.replaceWith(overlay);
  }

  // Unifica el logotipo, sin tocar los elementos de perfil ni sus eventos.
  const logo = barra.querySelector(".logo-superior, .logo-club, .identidad-club img");
  if (logo) {
    logo.src = "./TORITO%20-%20Logo.png";
    logo.alt = "Escudo TORITO";
    logo.classList.add("logo-superior");
  }

  // Unifica las clases visuales conservando el nodo y los listeners existentes.
  sidebar.classList.add("sidebar");
  sidebar.classList.remove("barra-lateral");
  sidebar.innerHTML = "";
const actual = normalizarArchivo(ARCHIVO_ACTUAL);
  const inicio = document.createElement("a");
  inicio.className = "menu-inicio";
  inicio.href = PRINCIPAL;
  inicio.innerHTML = '<span class="icono-inicio" aria-hidden="true">⌂</span>INICIO';
  if (normalizarArchivo(PRINCIPAL.toLowerCase()) === actual) {
    inicio.classList.add("activo");
    inicio.setAttribute("aria-current", "page");
  }
  sidebar.appendChild(inicio);

  grupos.forEach(grupo => {
    const coincide = grupo.paginas.some(p => normalizarArchivo(p[0].toLowerCase()) === actual);
    const bloque = document.createElement("div");
    let preferenciaMenu = "";
    try { preferenciaMenu = localStorage.getItem("toritoMenu:" + grupo.id) || ""; } catch (_) {}
    const abiertoInicial = coincide || preferenciaMenu === "abierto";
    bloque.className = "grupo-menu" + (abiertoInicial ? "" : " cerrado");
    bloque.id = grupo.id;

    const titulo = document.createElement("button");
    titulo.type = "button";
    titulo.className = "titulo-grupo";
    titulo.dataset.grupo = grupo.id;
    titulo.setAttribute("aria-expanded", String(abiertoInicial));
    titulo.innerHTML = '<span>' + grupo.nombre + '</span><span class="flecha" aria-hidden="true">›</span>';
    titulo.addEventListener("click", event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      bloque.classList.toggle("cerrado");
      const abierto = !bloque.classList.contains("cerrado");
      titulo.setAttribute("aria-expanded", String(abierto));
      try { localStorage.setItem("toritoMenu:" + grupo.id, abierto ? "abierto" : "cerrado"); } catch (_) {}
    }, true);
    bloque.appendChild(titulo);

    const submenu = document.createElement("div");
    submenu.className = "submenu";
    grupo.paginas.forEach(([href, texto, restringido]) => {
      const link = document.createElement("a");
      link.href = href === "TORITO-pizarra.html" ? "TORITO-pizarra.html?v=20261124pizarra1" : href;
      link.innerHTML = '<span class="nav-punto" aria-hidden="true"></span>' + texto;
      if (restringido) link.setAttribute("data-ocultar-bianca", "");
      if (normalizarArchivo(href.toLowerCase()) === actual) {
        link.classList.add("activo");
        link.setAttribute("aria-current", "page");
      }
      link.addEventListener("click", () => {
        if (window.innerWidth <= 760) cerrarMenu();
      });
      submenu.appendChild(link);
    });
    bloque.appendChild(submenu);
    sidebar.appendChild(bloque);
  });

  // La navegación se ajusta al permiso real del perfil, no solo al nombre de usuario.
  // Para jugadoras se conserva la lista de páginas permitidas por TORITO-permisos.js.
  function aplicarRestriccionesNavegacion(perfil) {
    if (perfil?.rol !== "jugadora") return;
    const permitidas = new Set([
      "torito-pagina principal.html",
      "torito-jugadoras.html",
      "torito-asistencia.html",
      "torito-calendario.html",
      "torito-gimnasio.html",
      "torito-partidos.html",
      "torito-testeos.html",
      "torito-tiempos.html",
      "torito-pruebas.html",
      "torito-encuestas.html",
      "torito-estadisticas.html"
    ]);
    sidebar.querySelectorAll(".submenu a").forEach(link => {
      const destino = decodeURIComponent((link.getAttribute("href") || "").split("?")[0]).toLowerCase();
      if (!permitidas.has(destino)) link.remove();
    });
    sidebar.querySelectorAll(".grupo-menu").forEach(grupo => {
      if (!grupo.querySelector(".submenu a")) grupo.remove();
    });
  }
  if (window.TORITO_PERMISOS) aplicarRestriccionesNavegacion(window.TORITO_PERMISOS);
  window.addEventListener("torito-permisos-listos", event => aplicarRestriccionesNavegacion(event.detail), { once: true });

  // Configuración y reinicio de temporada: solo visible para administradores.
  function aplicarVisibilidadConfiguracion(perfil) {
    if (perfil?.rol === "admin") return;
    const enlace = sidebar.querySelector('a[href="TORITO-configuracion.html"]');
    enlace?.remove();
    const grupo = document.getElementById("grupoConfiguracion");
    if (grupo && !grupo.querySelector(".submenu a")) grupo.remove();
  }
  if (window.TORITO_PERMISOS) aplicarVisibilidadConfiguracion(window.TORITO_PERMISOS);
  window.addEventListener("torito-permisos-listos", event => aplicarVisibilidadConfiguracion(event.detail), { once: true });

  // Ancla oculta de compatibilidad: algunas páginas antiguas todavía buscan
  // #cerrarSesion al inicializar sus scripts. El cierre visible vive en el perfil.
  const cierreCompatibilidad = document.createElement("a");
  cierreCompatibilidad.id = "cerrarSesion";
  cierreCompatibilidad.href = "#";
  cierreCompatibilidad.hidden = true;
  cierreCompatibilidad.setAttribute("aria-hidden", "true");
  sidebar.appendChild(cierreCompatibilidad);

  async function importarCerrarSesionTORITO() {
    try {
      const modulo = await import("./TORITO-auth.js?v=20261224-auth2");
      await modulo.cerrarSesionTORITO();
      window.location.href = "TORITO-Loing.html";
    } catch (error) {
      console.error("No se pudo cerrar la sesión:", error);
      alert("No se pudo cerrar la sesión. Intentá nuevamente.");
    }
  }

  // El cierre de sesión queda asociado al perfil de la barra superior.
  const perfil = barra.querySelector(".perfil, .perfil-superior");
  let menuPerfil = document.getElementById("menuPerfil");
  if (perfil) {
    perfil.setAttribute("aria-haspopup", "menu");
    perfil.setAttribute("aria-expanded", "false");
    if (!perfil.matches("button, a, [tabindex]")) {
      perfil.setAttribute("role", "button");
      perfil.tabIndex = 0;
    }

    if (!menuPerfil) {
      menuPerfil = document.createElement("div");
      menuPerfil.id = "menuPerfil";
      menuPerfil.className = "menu-perfil";
      menuPerfil.hidden = true;
      menuPerfil.innerHTML = '<button type="button" class="accion-cerrar-perfil" id="cerrarSesionPerfil"><span aria-hidden="true">↪</span>Cerrar sesión</button>';
      perfil.insertAdjacentElement("afterend", menuPerfil);
    }

    const cerrarMenuPerfil = () => {
      menuPerfil.hidden = true;
      perfil.setAttribute("aria-expanded", "false");
    };
    const alternarMenuPerfil = () => {
      menuPerfil.hidden = !menuPerfil.hidden;
      perfil.setAttribute("aria-expanded", String(!menuPerfil.hidden));
    };

    perfil.addEventListener("click", event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      alternarMenuPerfil();
    }, true);
    if (!perfil.matches("button, a")) {
      perfil.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          alternarMenuPerfil();
        }
      });
    }
    menuPerfil.addEventListener("click", event => event.stopPropagation());
    menuPerfil.querySelector("#cerrarSesionPerfil")?.addEventListener("click", event => {
      event.preventDefault();
      if (window.confirm("¿Querés cerrar la sesión de TORITO?")) importarCerrarSesionTORITO();
    });
    document.addEventListener("click", event => {
      if (!perfil.contains(event.target) && !menuPerfil.contains(event.target)) cerrarMenuPerfil();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") cerrarMenuPerfil();
    });
  }

  if (overlay) {
    overlay.classList.add("capa-sidebar");
  } else {
    overlay = document.createElement("div");
    overlay.id = "capaSidebar";
    overlay.className = "capa-sidebar";
    barra.insertAdjacentElement("afterend", overlay);
  }
  overlay.addEventListener("click", event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    cerrarMenu();
  }, true);

  function actualizarEstado() {
    const abierto = !sidebar.classList.contains("oculto");
    if (botonMenu) {
      botonMenu.setAttribute("aria-expanded", String(abierto));
      botonMenu.setAttribute("aria-label", abierto ? "Cerrar menú" : "Abrir menú");
    }
    const capa = document.getElementById("capaSidebar") || document.getElementById("fondoSidebar");
    if (capa) capa.classList.toggle("visible", window.innerWidth <= 760 && abierto);
  }

  function cerrarMenu() {
    sidebar.classList.add("oculto");
    actualizarEstado();
  }

  // Control único: el botón fue clonado arriba para quitar cualquier
  // onclick o listener anterior de la página.
  if (botonMenu) {
    botonMenu.setAttribute("aria-controls", "sidebar");
    botonMenu.setAttribute("aria-expanded", String(!sidebar.classList.contains("oculto")));
    botonMenu.setAttribute("aria-label", sidebar.classList.contains("oculto") ? "Abrir menú" : "Cerrar menú");
    botonMenu.addEventListener("click", event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      sidebar.classList.toggle("oculto");
      const abierto = !sidebar.classList.contains("oculto");
      botonMenu.setAttribute("aria-expanded", String(abierto));
      botonMenu.setAttribute("aria-label", abierto ? "Cerrar menú" : "Abrir menú");
      actualizarEstado();
    }, true);
  }

  // La única excepción es Página Principal: allí el menú inicia abierto.
  // En todas las demás páginas (incluida Biblioteca) inicia cerrado.
  const archivoActual = decodeURIComponent((window.location.pathname || "").split("/").pop() || "").toLowerCase();
  const esPaginaPrincipal = archivoActual === "torito-pagina principal.html";

  function ajustarPantalla() {
    if (esPaginaPrincipal) sidebar.classList.remove("oculto");
    else sidebar.classList.add("oculto");
    actualizarEstado();
  }

  // Escape cierra el menú y sincroniza el overlay compartido, incluso en
  // páginas que todavía conservan manejadores antiguos de teclado.
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !sidebar.classList.contains("oculto")) {
      cerrarMenu();
    }
  });
  ajustarPantalla();
  window.addEventListener("resize", actualizarEstado);

  // No agregamos esperas artificiales al cambiar de página.
  // Los navegadores compatibles usan View Transitions; los demás navegan
  // inmediatamente y aplican solo una entrada visual breve al llegar.
  window.addEventListener("pageshow", () => {
    document.body?.classList.remove("torito-navegando");
    if (!window.CSS?.supports?.("view-transition-name: root") &&
        !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      document.body?.classList.add("torito-entrada");
    }
  });

  // Funciones transversales: filtros, scroll, estado de conexión y precarga.
  import("./TORITO-experiencia.js?v=20261224-experiencia1")
    .catch(error => console.warn("TORITO: no se pudo iniciar el módulo de experiencia.", error));

  // Gestor USB/SSD único: se carga desde el layout compartido en todos los módulos.
  // La Biblioteca conserva su integración específica, pero el acceso global vive aquí.
  const usbGlobal = document.createElement("script");
  usbGlobal.src = "./torito-usb-global.js?v=20270101-json-picker2";
  usbGlobal.async = true;
  usbGlobal.onerror = () => console.warn("TORITO: no se pudo cargar el administrador USB/SSD global.");
  usbGlobal.onload = () => {
    const catalog = document.createElement("script");
    catalog.src = "./torito-usb-catalog.js?v=20270101-catalog-ui2";
    catalog.async = true;
    catalog.onerror = () => console.warn("TORITO: no se pudo cargar el lector no destructivo del catálogo USB.");
    document.head.appendChild(catalog);
  };
  document.head.appendChild(usbGlobal);


  // Señala que la barra lateral común ya está construida.
  window.TORITO_LAYOUT_LISTO = true;
  window.dispatchEvent(new Event("torito-layout-listo"));
})();