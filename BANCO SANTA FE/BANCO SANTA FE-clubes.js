// Catálogo compartido de escudos de BANCO SANTA FE.
// Para agregar un club, cargar su imagen en CLUBES y sumar aquí [archivo, nombre].
window.cargarCatalogoClubes = function () {
  return [["ATLANTIC.jpg","Atlantic"],["BELGRANO.jpg","Belgrano"],["CARMELO.jpg","Carmelo"],["CARRIEGO.jpg","Carriego"],["CENTRAL.png","Central"],["CUBA LIBRE.jpg","Cuba Libre"],["FABRIKA.jpg","Fabrika"],["FISHERTON.jpg","Fisherton"],["GODOY.jpg","Godoy"],["NAUTICO.png","Náutico"],["NEWELLS.png","Newell's Old Boys"],["NUEVA ERA.jpg","Nueva Era"],["PEREZ.jpg","Pérez"],["PUMAS.jpg","Pumas"],["REGATAS.png","Regatas"],["SAN MARTIN.png","San Martín"],["SOCIAL.png","Social"],["VELOCIDAD.png","Velocidad"]].map(([archivo, nombre]) => ({
    nombre,
    ruta: "CLUBES/" + encodeURIComponent(archivo)
  }));
};
