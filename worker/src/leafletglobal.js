// leaflet-rotate (12.12.2026) hooks into the global L: set it before the plugin module runs (imports run in order)
import L from 'leaflet';
globalThis.L = L;
export default L;
