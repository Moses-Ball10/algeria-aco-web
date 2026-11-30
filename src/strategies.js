// Same 5 strategies as engine/dynamic.py, with a color and a one-line explanation.
export const STRATEGY_INFO = {
  keep: { color: "#8a94a6", label: "Keep", text: "Never re-plans. Follows the old route." },
  restart: { color: "#ff6fb5", label: "Restart", text: "Forgets everything, explores from zero." },
  reuse: { color: "#4da3ff", label: "Reuse", text: "Keeps all the pheromone as it is." },
  local: { color: "#3ddc97", label: "Local", text: "Forgets only around the broken roads." },
  smooth: { color: "#c08cff", label: "Smooth", text: "Forgets half of everything." },
};

export const fmtKm = (x) => (x == null ? "—" : `${Math.round(x).toLocaleString("en-US")} km`);
