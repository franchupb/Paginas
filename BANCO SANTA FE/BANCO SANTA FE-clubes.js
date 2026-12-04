// Catálogo único de escudos para todas las páginas de BANCO SANTA FE.
window.cargarCatalogoClubes = async function () {
  const endpoint = "https://api.github.com/repos/franchupb/Paginas/contents/BANCO%20SANTA%20FE/CLUBES?ref=master";
  const respuesta = await fetch(endpoint, { cache: "no-store" });
  if (!respuesta.ok) throw new Error("No se pudo leer la carpeta CLUBES (" + respuesta.status + ")");
  const archivos = await respuesta.json();
  const alias = {
    "NEWELLS": "Newell's Old Boys",
    "NAUTICO": "Náutico",
    "PEREZ": "Pérez",
    "SAN MARTIN": "San Martín",
    "CUBA LIBRE": "Cuba Libre",
    "NUEVA ERA": "Nueva Era"
  };
  return archivos
    .filter(a => a.type === "file" && /\.(png|jpe?g|webp)$/i.test(a.name))
    .map(a => {
      const base = a.name.replace(/\.[^.]+$/, "");
      const nombre = alias[base.toUpperCase()] || base.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
      return { nombre, ruta: "CLUBES/" + encodeURIComponent(a.name).replace(/%2F/gi, "/") };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
};
