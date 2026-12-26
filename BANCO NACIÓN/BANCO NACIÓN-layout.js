/* =========================================================
   BANCO_NACION · NAVEGACIÓN COMPARTIDA
   Barra superior y lateral unificadas desde la página principal.
   No modifica los módulos ni sus datos.
========================================================= */
(function () {
  "use strict";

  if (window.BANCO_NACION_LAYOUT_INICIALIZADO) return;
  window.BANCO_NACION_LAYOUT_INICIALIZADO = true;

  // pathname conserva los espacios como %20 en muchos navegadores.
  // Decodificar antes de comparar evita que fallen el banner y el selector global.
  const ARCHIVO_ACTUAL = (() => {
    const archivo = location.pathname.split("/").pop() || "";
    try { return decodeURIComponent(archivo).toLowerCase(); }
    catch (_) { return archivo.toLowerCase(); }
  })();
  const PRINCIPAL = "BANCO NACIÓN - Página principal.html";

  const grupos = [
    {
      id: "grupoPlantel",
      nombre: "PLANTEL",
      paginas: [
        ["BANCO NACIÓN - Jugadoras.html", "Jugadores", false],
        ["BANCO NACIÓN - Asistencias.html", "Asistencia", false]
      ]
    },
    {
      id: "grupoEntrenamiento",
      nombre: "ENTRENAMIENTO",
      paginas: [
        ["BANCO NACIÓN - Calendario.html", "Calendario", false],
        ["BANCO NACIÓN - Planificación.html", "Planificación", true],
        ["BANCO NACIÓN - Biblioteca.html", "Biblioteca Ejercicios", true],
        ["BANCO NACIÓN - Gimnasio.html", "Gimnasio", false],
        ["BANCO NACIÓN - Calculadora.html", "Calculadora", true]
      ]
    },
    {
      id: "grupoCompetencia",
      nombre: "COMPETENCIA",
      paginas: [
        ["BANCO NACIÓN - Partidos.html", "Partidos", false],
        ["BANCO NACIÓN - Estadísticas.html", "Estadísticas", true],
        ["BANCO NACIÓN - Pizarra.html", "Pizarra táctica", true]
      ]
    },
    {
      id: "grupoRendimientos",
      nombre: "RENDIMIENTOS",
      paginas: [
        ["BANCO NACIÓN - Encuestas.html", "Encuestas", false],
        ["BANCO NACIÓN - Tiempos.html", "Tiempos", false],
        ["BANCO NACIÓN - Testeos.html", "Planilla de testeos", false],
        ["BANCO NACIÓN - Lesiones.html", "Lesiones", false],
        ["BANCO NACIÓN - Psicología.html", "Psicología", true]
      ]
    },
    {
      id: "grupoAdministracion",
      nombre: "ADMINISTRACIÓN",
      paginas: [
        ["BANCO NACIÓN - Usuarios.html", "Usuarios", false]
      ]
    }
  ];

  const equivalencias = {
    "banco santa fe - pruebas.html": "banco santa fe - testeos.html"
  };

  const normalizarArchivo = nombre =>
    (equivalencias[nombre] || nombre).toLowerCase();

  const estilo = document.createElement("style");
  estilo.id = "banco_santa_fe-layout-compartido";
  estilo.textContent = `
    :root {
      --naranja: #1269A8 !important;
      --naranja-oscuro: #123B68 !important;
      --naranja-claro: #E3F4FC !important;
      --azul-marino: #123B68 !important;
      --celeste: #5ABDE2 !important;
    }
    .barra-superior {
      position: sticky !important;
      top: 0 !important;
      z-index: 200 !important;
      display: flex !important;
      align-items: center !important;
      gap: 14px !important;
      min-height: 88px !important;
      padding: 8px 24px !important;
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
      width: 66px !important;
      height: 66px !important;
      flex: 0 0 66px !important;
      object-fit: contain !important;
      border-radius: 0 !important;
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
    .barra-superior .textos-club,
    .barra-superior .marca { min-width: 0 !important; }
    .barra-superior .marca { flex: 1 1 auto !important; }
    .barra-superior .titulo-superior {
      flex: 1 1 auto !important;
      min-width: 0 !important;
    }
    .barra-superior .titulo-superior h1,
    .barra-superior .textos-club h1,
    .barra-superior .marca h1 {
      margin: 0 0 5px !important;
      color: var(--negro, #171717) !important;
      font-size: 23px !important;
      font-weight: 900 !important;
      letter-spacing: .5px !important;
      line-height: 1.2 !important;
    }
    .barra-superior .titulo-superior p,
    .barra-superior .textos-club p,
    .barra-superior .marca p {
      margin: 0 !important;
      color: var(--gris-texto, #747474) !important;
      font-size: 13px !important;
      line-height: 1.4 !important;
    }
    .barra-superior .perfil,
    .barra-superior .perfil-superior {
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
    .barra-superior .perfil:hover,
    .barra-superior .perfil-superior:hover { background: #f7f7f7 !important; }
    .barra-superior .avatar {
      display: grid !important;
      place-items: center !important;
      width: 42px !important;
      height: 42px !important;
      flex: 0 0 42px !important;
      border-radius: 50% !important;
      background: #1269A8 !important;
      color: #ffffff !important;
      font-size: 14px !important;
      font-weight: 900 !important;
    }
    .barra-superior .informacion-perfil {
      display: flex !important;
      flex-direction: column !important;
      gap: 0 !important;
      min-width: 0 !important;
    }
    .barra-superior .nombre-perfil,
    .barra-superior #nombrePerfil {
      display: block !important;
      max-width: 150px !important;
      overflow: hidden !important;
      color: #1269A8 !important;
      font-size: 13px !important;
      font-weight: 800 !important;
      text-overflow: ellipsis !important;
      white-space: nowrap !important;
    }
    .barra-superior .rol-perfil,
    .barra-superior #rolPerfil {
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
      background: var(--naranja-claro, #E3F4FC) !important;
      color: var(--naranja-oscuro, #123B68) !important;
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
      background: var(--naranja-claro, #E3F4FC) !important;
      color: var(--naranja-oscuro, #123B68) !important;
      font-weight: 800 !important;
    }
    #sidebar .nav-punto {
      width: 6px !important;
      height: 6px !important;
      flex: 0 0 6px !important;
      border-radius: 50% !important;
      background: #d7d9de !important;
    }
    #sidebar .submenu a.activo .nav-punto { background: var(--naranja, #1269A8) !important; }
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
        padding: 6px 12px !important;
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
        width: 54px !important;
        height: 54px !important;
        flex-basis: 54px !important;
      }
      .barra-superior .titulo-superior h1,
      .barra-superior .textos-club h1,
      .barra-superior .marca h1 { font-size: 16px !important; }
      .barra-superior .titulo-superior p,
      .barra-superior .textos-club p,
      .barra-superior .marca p { font-size: 11px !important; }
      .barra-superior .nombre-perfil,
      .barra-superior #nombrePerfil { max-width: 70px !important; font-size: 12px !important; }
      .barra-superior .rol-perfil,
      .barra-superior #rolPerfil { display: none !important; }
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
    @media (max-width: 370px) {
      .barra-superior .titulo-superior h1,
      .barra-superior .textos-club h1,
      .barra-superior .marca h1 { font-size: 14px !important; }
      .barra-superior .nombre-perfil,
      .barra-superior #nombrePerfil { max-width: 60px !important; }
    }
  `;
  document.head.appendChild(estilo);

  // Cabecera compartida por página: reemplaza el título original y unifica
  // la selección de categoría. La página principal queda expresamente excluida.
  if (ARCHIVO_ACTUAL !== PRINCIPAL.toLowerCase()) {
    const paginas = {
      "banco santa fe - jugadoras.html": {
        controlesCategoria: ["categoriaPrincipal"],
        ocultarSelectores: [".selector-categoria-principal"],
        selector: ".encabezado-pagina",
        eyebrow: "PLANTEL · EQUIPO",
        titulo: "Plantel de jugadores",
        descripcion: "Administrá la información personal y deportiva de BANCO_NACION."
      },
      "banco santa fe - asistencias.html": {
        controlesCategoria: ["filtroCategoria"],
        ocultarSelectores: [".selector-categoria-panel"],
        selector: ".cabecera-pagina",
        eyebrow: "PLANTEL · ASISTENCIA",
        titulo: "Asistencia mensual",
        descripcion: "Registrá la asistencia por categoría y consultá el seguimiento individual de cada jugador al final de la página."
      },
      "banco santa fe - calendario.html": {
        controlesCategoria: ["categoria"],
        ocultarSelectores: [".selector-categoria"],
        selector: ".encabezado-calendario",
        eyebrow: "ENTRENAMIENTO · CALENDARIO",
        titulo: "Calendario de actividades",
        descripcion: "Organizá y consultá las actividades de cada categoría en un solo lugar."
      },
      "banco santa fe - planificación.html": {
        controlesCategoria: ["selectCategoria"],
        ocultarSelectores: [".panel-semanal"],
        selector: ".cabecera-pagina",
        eyebrow: "ENTRENAMIENTO · PLANIFICACIÓN",
        titulo: "Planificación de microciclos",
        descripcion: "Organizá las sesiones semanales y consultá los contenidos técnicos y físicos de cada categoría."
      },
      "banco santa fe - gimnasio.html": {
        controlesCategoria: ["division"],
        ocultarSelectores: [".selector-categoria-superior"],
        selector: ".cabecera-pagina",
        eyebrow: "ENTRENAMIENTO · FUERZA",
        titulo: "Gimnasio",
        descripcion: "Creá, organizá y consultá las rutinas de fuerza del plantel."
      },
      "banco santa fe - calculadora.html": {
        controlesCategoria: ["division"],
        ocultarSelectores: [".field.campo-categoria"],
        selector: ".cabecera-pagina",
        eyebrow: "ENTRENAMIENTO · CARGAS",
        titulo: "Calculadora de cargas y volúmenes",
        descripcion: "Calculadora atemporal para registrar distancias, pasadas y tiempos de trabajo."
      },
      "banco santa fe - partidos.html": {
        controlesCategoria: ["filtroDivision"],
        ocultarSelectores: [".filters .field:nth-child(2)"],
        selector: ".page-heading",
        eyebrow: "COMPETENCIA · FIXTURE",
        titulo: "Fixture de competencia",
        descripcion: "Organizá los partidos por división, competición y fecha del torneo."
      },
      "banco santa fe - estadísticas.html": {
        controlesCategoria: ["selectorCategoria"],
        ocultarSelectores: ["#selectorCategoria"],
        selector: ".encabezado-seccion",
        eyebrow: "COMPETENCIA · ANÁLISIS",
        titulo: "Estadísticas del club",
        descripcion: "Consultá el rendimiento general y la evolución de cada jugador a partir de los registros de competencia, asistencia, testeos, tiempos y lesiones."
      },

      "banco santa fe - testeos.html": {
        controlesCategoria: ["selectDivision"],
        ocultarSelectores: [".selector-categoria"],
        selector: ".encabezado",
        eyebrow: "RENDIMIENTOS · TESTEOS",
        titulo: "Testeos y evaluaciones físicas",
        descripcion: "Registrá los resultados y consultá la evolución física de cada jugador."
      },
      "banco santa fe - tiempos.html": {
        controlesCategoria: ["selectorCategoriaGlobal"],
        ocultarSelectores: [".selector-categoria-principal"],
        selector: ".page-heading",
        eyebrow: "RENDIMIENTOS · TIEMPOS",
        titulo: "Tiempos y rendimiento físico",
        descripcion: "Consultá las pasadas, analizá los resultados y registrá la evolución física de cada jugador en un solo lugar."
      },
      "banco santa fe - encuestas.html": {
        controlesCategoria: ["filtroCategoria"],
        ocultarSelectores: ["#bloqueCategoria"],
        selector: ".cabecera-pagina",
        eyebrow: "RENDIMIENTOS · SEGUIMIENTO DIARIO",
        titulo: "Encuestas del plantel",
        descripcion: "Publicá encuestas, consultá respuestas y hacé el seguimiento del bienestar y la carga de entrenamiento."
      },
      "banco santa fe - biblioteca.html": {
        controlesCategoria: ["categoria"],
        ocultarSelectores: [],
        selector: ".page-heading",
        eyebrow: "ENTRENAMIENTO · PREPARACIÓN",
        titulo: "Biblioteca de ejercicios",
        descripcion: "Creá, clasificá y conservá ejercicios para la preparación física y el trabajo técnico del plantel."
      },
      "banco santa fe - psicología.html": {
        controlesCategoria: ["categoria"],
        ocultarSelectores: [],
        selector: ".page-heading",
        eyebrow: "RENDIMIENTOS · PSICOLOGÍA",
        titulo: "Psicología deportiva",
        descripcion: "Registrá seguimientos individuales, informes grupales y actividades para acompañar el bienestar del plantel."
      },
      "banco santa fe - pruebas.html": {
        controlesCategoria: ["selectDivision"],
        ocultarSelectores: [],
        selector: ".encabezado-seccion",
        eyebrow: "RENDIMIENTOS · TESTEOS",
        titulo: "Planilla de testeos físicos",
        descripcion: "Seleccioná la categoría para cargar y consultar los resultados de evaluación física."
      },
      "banco santa fe - lesiones.html": {
        controlesCategoria: ["selectorCategoriaGlobal"],
        ocultarSelectores: [".selector-categoria-principal"],
        selector: ".page-heading",
        eyebrow: "SALUD DEPORTIVA · SEGUIMIENTO",
        titulo: "Salud y disponibilidad deportiva",
        descripcion: "Centralizá los incidentes, el estado de recuperación, los controles pendientes y la disponibilidad deportiva de cada jugador."
      }
    };
    const configPagina = paginas[normalizarArchivo(ARCHIVO_ACTUAL)];
    const panelEstilo = document.createElement("style");
    panelEstilo.id = "banco_santa_fe-panel-compartido-estilos";
    panelEstilo.textContent = `
      .banco_santa_fe-panel-compartido{position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:center;justify-content:space-between;gap:22px;min-height:154px;padding:25px 30px;margin:0 0 22px;border-radius:20px;background:linear-gradient(112deg,#102b4e 0%,#17457b 52%,#c8102e 100%);color:#fff;box-shadow:0 12px 30px #17171718}
      .banco_santa_fe-panel-compartido:after{content:"";position:absolute;z-index:-1;width:300px;height:300px;right:170px;top:-190px;border:1px solid #ffffff20;border-radius:50%;box-shadow:0 0 0 35px #ffffff08,0 0 0 75px #ffffff06}
      .banco_santa_fe-panel-texto{min-width:0;flex:1 1 auto}.banco_santa_fe-panel-eyebrow{display:flex;align-items:center;gap:8px;margin-bottom:10px;color:#e5c77a;font-size:10px;font-weight:850;letter-spacing:1.6px}.banco_santa_fe-panel-eyebrow:before{content:"";width:22px;height:2px;background:#c8a24a}.banco_santa_fe-panel-titulo{margin:0 0 7px;color:#fff;font-family:Manrope,'DM Sans',Arial,sans-serif;font-size:27px;font-weight:850;letter-spacing:-.5px}.banco_santa_fe-panel-descripcion{max-width:760px;margin:0;color:#d0d0d0;font-size:12px;line-height:1.6}
      .banco_santa_fe-panel-control{position:relative;z-index:1;flex:0 0 235px;min-width:210px;padding:13px 15px;border:1px solid #ffffff29;border-radius:13px;background:#ffffff0d}.banco_santa_fe-panel-control label{display:block;margin:0 0 7px;color:#d9eff6;font-size:9px;font-weight:850;letter-spacing:1px}.banco_santa_fe-panel-control select{width:100%;min-height:42px;padding:9px 32px 9px 11px;border:1px solid #ffffff32;border-radius:9px;outline:none;background:#fff;color:#202020;font-size:12px;font-weight:800}.banco_santa_fe-panel-control select:focus{box-shadow:0 0 0 3px #58b9d640}.banco_santa_fe-categoria-integrada{display:none!important}
      .banco_santa_fe-panel-acciones{position:relative;z-index:1;flex:0 0 auto;display:flex;align-items:center;justify-content:flex-end;gap:8px}

      /* Identidad visual BANCO NACIÓN: azul institucional + rojo */
      :root{
        --naranja:#17457b!important;--naranja-oscuro:#102b4e!important;--naranja-claro:#eaf0f8!important;
        --accent:#17457b!important;--dark:#102b4e!important;--soft:#eaf0f8!important;
        --azul:#17457b!important;--azul-oscuro:#102b4e!important;--azul-fondo:#eaf0f8!important;
        --rojo:#c8102e!important;--rojo-oscuro:#a20c25!important;
      }
      .banco_santa_fe-panel-compartido:after{border-color:#ffffff35;box-shadow:0 0 0 35px #ffffff10,0 0 0 75px #ffffff08}
      .banco_santa_fe-panel-eyebrow{color:#ffe0e5}
      .banco_santa_fe-panel-eyebrow:before{background:#c8102e}
      .banco_santa_fe-panel-control{border-color:#ffffff55;background:#ffffff12}
      .banco_santa_fe-panel-control label{color:#ffe0e5}
      .banco_santa_fe-panel-control select:focus{border-color:#c8102e;box-shadow:0 0 0 3px #c8102e40}

      /* Cabeceras y pequeños acentos de todas las páginas internas */
      main .eyebrow-pagina,main .etiqueta-seccion,main .eyebrow,main .page-eyebrow,
      main .modal-eyebrow{color:#c8102e!important}
      main .encabezado-pagina h2,main .cabecera-pagina h2,main .cabecera-pagina h1,
      main .page-heading h1,main .page-heading h2,main .encabezado-seccion h1,
      main .encabezado-seccion h2{text-decoration-color:#c8102e}
      main .boton-principal,main .btn.primary,main .primary,main .btn-primary,
      main button.primary,main a.primary{background:#17457b!important;border-color:#17457b!important;color:#fff!important}
      main .boton-principal:hover,main .btn.primary:hover,main .primary:hover,
      main .btn-primary:hover,main button.primary:hover,main a.primary:hover{background:#102b4e!important;border-color:#102b4e!important}
      main .tab.active,main .tabs .tab.active,main .segmento.active,main .filtro.active{
        background:#17457b!important;border-color:#17457b!important;color:#fff!important
      }
      main .tab.active{box-shadow:inset 0 -3px 0 #c8102e,0 4px 12px #17457b20}
      main input:focus,main select:focus,main textarea:focus,
      main .campo-control input:focus,main .campo-control select:focus{
        border-color:#17457b!important;box-shadow:0 0 0 3px #17457b18!important;outline:none
      }
      main .badge,main .chip,main .etiqueta-bloque,main .count,main .tag{
        border-color:#d9e3f0
      }
      main .badge-rojo,main .estado-alerta,main .tag-rojo{background:#fff0f2;color:#a20c25;border-color:#f1c7cf}
      main .badge-azul,main .estado-info,main .tag-azul{background:#eaf0f8;color:#102b4e;border-color:#cbd9eb}
      main .separador-acento,main .linea-acento{background:#c8102e}
      @media(max-width:760px){.banco_santa_fe-panel-compartido{align-items:stretch;flex-direction:column;gap:14px;min-height:0;padding:21px 18px;margin-bottom:16px;border-radius:16px}.banco_santa_fe-panel-titulo{font-size:23px}.banco_santa_fe-panel-descripcion{font-size:11px}.banco_santa_fe-panel-control{flex:0 0 auto;min-width:0;width:100%;padding:11px 12px}.banco_santa_fe-panel-acciones{justify-content:flex-start;flex-wrap:wrap}}
    `;
    document.head.appendChild(panelEstilo);
    const zonaPrincipal = document.querySelector("main.contenido, main.main, main, .contenido, .contenido-principal");
    if (zonaPrincipal && configPagina) {
      const panel = document.createElement("section");
      panel.className = "banco_santa_fe-panel-compartido";
      panel.id = "banco_santa_fePanelCompartido";
      panel.innerHTML = `
        <div class="banco_santa_fe-panel-texto">
          <div class="banco_santa_fe-panel-eyebrow">${configPagina.eyebrow}</div>
          <h2 class="banco_santa_fe-panel-titulo">${configPagina.titulo}</h2>
          <p class="banco_santa_fe-panel-descripcion">${configPagina.descripcion}</p>
        </div>
        <div class="banco_santa_fe-panel-control">
          <label for="banco_santa_feCategoriaGlobal">CATEGORÍA DEL PLANTEL</label>
          <select id="banco_santa_feCategoriaGlobal" aria-label="Seleccionar categoría"></select>
        </div>`;
      const controlesOriginales = (configPagina.controlesCategoria || []).map(id => document.getElementById(id)).filter(Boolean);
      const depositoControles = document.createElement("div");
      depositoControles.hidden = true;
      depositoControles.className = "banco_santa_fe-controles-categoria-ocultos";
      zonaPrincipal.appendChild(depositoControles);
      controlesOriginales.forEach(select => depositoControles.appendChild(select));
      const encabezadoOriginal = zonaPrincipal.querySelector(configPagina.selector);
      if (encabezadoOriginal) {
        const bloquesConAcciones = Array.from(encabezadoOriginal.children).filter(nodo => nodo.matches("button, a.boton-principal, a.btn") || (nodo.querySelector && nodo.querySelector("button, a.boton-principal, a.btn")));
        if (bloquesConAcciones.length) {
          const acciones = document.createElement("div");
          acciones.className = "banco_santa_fe-panel-acciones";
          bloquesConAcciones.forEach(nodo => acciones.appendChild(nodo));
          panel.appendChild(acciones);
        }
        encabezadoOriginal.remove();
      }
      zonaPrincipal.insertBefore(panel, zonaPrincipal.firstChild);
      const categorias = ["PRIMERA","C17","C15","C13","C11","C9"];
      const valoresInternosCategoria = { PRIMERA:"Primera", C17:"C17", C15:"Sub 16", C13:"Sub 14", C11:"Sub 12", C9:"Sub 10" };
      const equivalenciasCategoria = { primera:"PRIMERA", primerafemenina:"PRIMERA", c17:"C17", c15:"C15", c13:"C13", c11:"C11", c9:"C9", sub16:"C15", sub14:"C13", sub12:"C11", sub10:"C9" };
      const idsCategoria = new Set(["categoriaPrincipal","filtroCategoria","categoria","selectCategoria","division","filtroDivision","filtroDivisionPartidos","filtroDivisionEstadisticas","selectDivision","selectorCategoriaGlobal","selectorCategoria","filtroCategoriaEstadisticas"]);
      const normalizarCategoriaGlobal = valor => {
        const clave = String(valor || "").normalize("NFD").split("").filter(caracter => { const codigo = caracter.charCodeAt(0); return codigo < 0x0300 || codigo > 0x036f; }).join("").toLowerCase().replace(/[^a-z0-9]/g,"");
        return equivalenciasCategoria[clave] || clave.toUpperCase();
      };
      const categoriaEnOpciones = select => Array.from(select.options || []).some(option => categorias.includes(normalizarCategoriaGlobal(option.value) || normalizarCategoriaGlobal(option.textContent)));
      function asegurarOpcionesCategoria(select) {
        categorias.forEach(categoria => {
          const clave = normalizarCategoriaGlobal(categoria);
          let opcion = Array.from(select.options || []).find(option =>
            normalizarCategoriaGlobal(option.value) === clave || normalizarCategoriaGlobal(option.textContent) === clave
          );
          if (!opcion) {
            opcion = new Option(categoria, valoresInternosCategoria[categoria]);
            select.add(opcion);
          } else if (opcion.textContent !== categoria) {
            opcion.textContent = categoria;
          }
        });
      }
      function actualizarSelectoresCategoria(root = document) {
        const selects = [
          ...(root.matches?.("select") ? [root] : []),
          ...(root.closest?.("select") ? [root.closest("select")] : []),
          ...(root.querySelectorAll ? Array.from(root.querySelectorAll("select")) : [])
        ];
        selects.forEach(select => {
          const esCategoria = Array.from(select.options || []).some(option =>
            categorias.includes(normalizarCategoriaGlobal(option.value)) ||
            categorias.includes(normalizarCategoriaGlobal(option.textContent))
          );
          if (esCategoria) asegurarOpcionesCategoria(select);
        });
      }
      const selectorGlobal = panel.querySelector("#banco_santa_feCategoriaGlobal");
      actualizarSelectoresCategoria(document);
      const observerTodosLosSelectoresCategoria = new MutationObserver(mutaciones => {
        mutaciones.forEach(mutacion => mutacion.addedNodes.forEach(nodo => {
          if (nodo.nodeType === 1) actualizarSelectoresCategoria(nodo);
        }));
      });
      observerTodosLosSelectoresCategoria.observe(document.body, { childList: true, subtree: true });
      (configPagina.ocultarSelectores || []).forEach(selector => {
        document.querySelectorAll(selector).forEach(nodo => {
          if (nodo !== panel && !nodo.contains(panel)) nodo.classList.add("banco_santa_fe-categoria-integrada");
        });
      });
      function categoriasAutorizadas() {
        const p = window.BANCO_NACION_PERMISOS;
        if (p && ["jugadora","cuerpo_tecnico"].includes(p.rol)) {
          const permitidas = new Set((p.categorias || []).map(normalizarCategoriaGlobal));
          return categorias.filter(c => permitidas.has(normalizarCategoriaGlobal(c)));
        }
        return categorias;
      }
      function controlesCategoria() {
        return controlesOriginales.filter(select => select.isConnected && select !== selectorGlobal);
      }
      function ocultarControlOriginal(select) {
        select.classList.add("banco_santa_fe-categoria-integrada");
        const etiqueta = select.id ? document.querySelector('label[for="' + CSS.escape(select.id) + '"]') : null;
        if (etiqueta) {
          const campo = etiqueta.closest(".campo,.field,.selector-campo,.filtro-item");
          const otrosControles = campo ? campo.querySelectorAll("input,select,textarea,button") : [];
          if (campo && otrosControles.length === 0) campo.classList.add("banco_santa_fe-categoria-integrada");
          etiqueta.classList.add("banco_santa_fe-categoria-integrada");
        }
      }
      function sincronizarControlesCategoria() {
        const categoria = selectorGlobal.value;
        controlesCategoria().forEach(select => {
          ocultarControlOriginal(select);
          asegurarOpcionesCategoria(select);
          const opcion = Array.from(select.options || []).find(option =>
            normalizarCategoriaGlobal(option.value) === normalizarCategoriaGlobal(categoria) ||
            normalizarCategoriaGlobal(option.textContent) === normalizarCategoriaGlobal(categoria)
          );
          if (!opcion || select.value === opcion.value) return;
          select.value = opcion.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
        });
      }
      function configurarSelectorGlobal() {
        const disponibles = categoriasAutorizadas();
        const anterior = selectorGlobal.value || localStorage.getItem("banco_santa_feCategoriaGlobal") || "";
        selectorGlobal.replaceChildren(...disponibles.map(c => new Option(c,c)));
        const elegida = disponibles.find(c => normalizarCategoriaGlobal(c) === normalizarCategoriaGlobal(anterior));
        selectorGlobal.value = elegida || disponibles[0] || "";
        selectorGlobal.disabled = disponibles.length <= 1;
        if (!selectorGlobal.value) { selectorGlobal.innerHTML = '<option value="">Sin categorías disponibles</option>'; selectorGlobal.disabled = true; }
        sincronizarControlesCategoria();
      }
      selectorGlobal.addEventListener("change", () => {
        try { localStorage.setItem("banco_santa_feCategoriaGlobal", selectorGlobal.value); } catch (_) {}
        sincronizarControlesCategoria();
      });
      // Evitar sincronizar ante cualquier cambio del contenido: las páginas reconstruyen
      // tarjetas, calendarios y listas constantemente. Eso generaba trabajo repetido.
      // Solo reaccionamos cuando se agrega, quita o modifica un selector de categoría.
      let sincronizacionCategoriasPendiente = false;
      const observerCategorias = new MutationObserver(mutaciones => {
        const cambioDeSelector = mutaciones.some(mutacion => {
          const nodos = [...mutacion.addedNodes, ...mutacion.removedNodes];
          if (nodos.some(nodo => nodo.nodeType === 1 &&
            (nodo.matches?.("select") || nodo.querySelector?.("select")))) return true;
          return mutacion.target?.nodeType === 1 &&
            (mutacion.target.matches?.("select") || mutacion.target.closest?.("select"));
        });
        if (!cambioDeSelector || sincronizacionCategoriasPendiente) return;
        sincronizacionCategoriasPendiente = true;
        queueMicrotask(() => {
          sincronizacionCategoriasPendiente = false;
          sincronizarControlesCategoria();
        });
      });
      observerCategorias.observe(zonaPrincipal, { childList: true, subtree: true });
      window.addEventListener("banco_santa_fe-permisos-listos", configurarSelectorGlobal);
      configurarSelectorGlobal();
    }
  }

  const barra = document.querySelector(".barra-superior");
  const sidebar = document.getElementById("sidebar");
  if (!barra || !sidebar) {
    console.error("BANCO_NACION: no se encontró la barra superior o el contenedor lateral.");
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

  // En la barra superior, mostrar únicamente el nombre corto del club.
  const tituloClub = barra.querySelector(".titulo-superior h1, .textos-club h1, .marca h1");
  if (tituloClub) tituloClub.textContent = "BANCO";

  // Unifica el logotipo, sin tocar los elementos de perfil ni sus eventos.
  const logo = barra.querySelector(".logo-superior, .logo-club, .identidad-club img");
  if (logo) {
    logo.src = "BANCO NACIÓN - Logo.jpg";
    logo.alt = "Escudo oficial de BANCO_NACION";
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
  inicio.textContent = "INICIO";
  if (normalizarArchivo(PRINCIPAL.toLowerCase()) === actual) {
    inicio.classList.add("activo");
    inicio.setAttribute("aria-current", "page");
  }
  sidebar.appendChild(inicio);

  grupos.forEach(grupo => {
    const coincide = grupo.paginas.some(p => normalizarArchivo(p[0].toLowerCase()) === actual);
    const bloque = document.createElement("div");
    bloque.className = "grupo-menu" + (coincide ? "" : " cerrado");
    bloque.id = grupo.id;

    const titulo = document.createElement("button");
    titulo.type = "button";
    titulo.className = "titulo-grupo";
    titulo.dataset.grupo = grupo.id;
    titulo.setAttribute("aria-expanded", String(coincide));
    titulo.innerHTML = '<span>' + grupo.nombre + '</span><span class="flecha" aria-hidden="true">›</span>';
    titulo.addEventListener("click", event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      bloque.classList.toggle("cerrado");
      titulo.setAttribute("aria-expanded", String(!bloque.classList.contains("cerrado")));
    }, true);
    bloque.appendChild(titulo);

    const submenu = document.createElement("div");
    submenu.className = "submenu";
    grupo.paginas.forEach(([href, texto, restringido]) => {
      const link = document.createElement("a");
      link.href = href === "BANCO NACIÓN - Pizarra.html" ? "BANCO NACIÓN - Pizarra.html?v=20261128-futsal2" : href;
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

  // La sección de usuarios solo se muestra a administradores.
  const grupoAdministracion = sidebar.querySelector("#grupoAdministracion");
  const actualizarAccesoAdministracion = () => {
    const permisos = window.BANCO_NACION_PERMISOS;
    if (grupoAdministracion) grupoAdministracion.hidden = permisos?.rol !== "admin";
  };
  actualizarAccesoAdministracion();
  window.addEventListener("banco_santa_fe-permisos-listos", actualizarAccesoAdministracion);

  // Ancla oculta de compatibilidad: algunas páginas antiguas todavía buscan
  // #cerrarSesion al inicializar sus scripts. El cierre visible vive en el perfil.
  const cierreCompatibilidad = document.createElement("a");
  cierreCompatibilidad.id = "cerrarSesion";
  cierreCompatibilidad.href = "#";
  cierreCompatibilidad.hidden = true;
  cierreCompatibilidad.setAttribute("aria-hidden", "true");
  sidebar.appendChild(cierreCompatibilidad);

  async function importarCerrarSesionBANCO_NACION() {
    try {
      const modulo = await import("./BANCO%20NACI%C3%93N-auth.js?v=20261204-estabilidad3");
      await modulo.cerrarSesionBANCO_NACION();
      window.location.href = "BANCO NACIÓN - Login.html";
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
      if (window.confirm("¿Querés cerrar la sesión de BANCO_NACION?")) importarCerrarSesionBANCO_NACION();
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
  // En todas las demás páginas inicia cerrado, siguiendo el estándar TORITO.
  const archivoActual = decodeURIComponent((window.location.pathname || "").split("/").pop() || "").toLowerCase();
  const esPaginaPrincipal = archivoActual === "banco santa fe - página principal.html";

  function ajustarPantalla() {
    // Página Principal: abierta en computadoras y cerrada en celulares.
    // El resto de las páginas conserva el menú cerrado al ingresar.
    if (esPaginaPrincipal && window.innerWidth > 760) sidebar.classList.remove("oculto");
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
  window.addEventListener("resize", ajustarPantalla);

  // Señala que la barra lateral común ya está construida.
  window.BANCO_NACION_LAYOUT_LISTO = true;
  window.dispatchEvent(new Event("banco_santa_fe-layout-listo"));
})();