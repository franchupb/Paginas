// Configuración y contratos compartidos del procesador local TORITO.
window.TORITO_PITCH_REPLAY = Object.freeze({
  apiBaseUrl: "http://127.0.0.1:8765",
  schemaVersion: 1,
  jobStatuses: Object.freeze(["queued", "processing", "completed", "failed", "cancelled", "interrupted"]),
  statisticsSchemaVersion: 1
});
// Alias temporal para compatibilidad con módulos que todavía usan el nombre anterior.
window.TORITO_PITCH_REPLAY_API = window.TORITO_PITCH_REPLAY.apiBaseUrl;
