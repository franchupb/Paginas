// Catálogo compartido de escudos de BANCO NACIÓN.
window.cargarCatalogoClubes = function () {
  return [["NEWELLS.png","Newell's Old Boys"],["NAUTICO.png","Náutico"],["REGATAS.png","Regatas"],["SOCIAL.png","Social"]].map(([archivo, nombre]) => ({
    nombre,
    ruta: "CLUBES/" + archivo
  }));
};
