import { memo, useEffect, useMemo, useRef } from "react";
import { MapContainer, TileLayer, Polyline, CircleMarker, Tooltip, Popup, useMap } from "react-leaflet";
import { STRATEGY_INFO, fmtKm } from "../strategies.js";

// pheromone strength 0..1 -> color from dim amber to hot orange-white
function heat(s) {
  const a = [255, 170, 60], b = [255, 245, 210];
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * s));
  return `rgb(${c.join(",")})`;
}

const FOCUS_KM = 250;   // around the watched truck, show everything; further away, fade it

// rough distance in km between two [lat, lon] points (good enough to decide "near / far")
function km(a, b) {
  const dy = (a[0] - b[0]) * 111, dx = (a[1] - b[1]) * 111 * Math.cos((a[0] * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

export default function MapView({ network, state, send, focusNonce }) {
  const roadState = useMemo(() => Object.fromEntries(state.roads.map((r) => [r.id, r.factor])), [state.roads]);
  const shown = state.trucks.find((t) => t.strategy === state.show);
  const routeRoads = state.phase === "planning" ? state.planning?.route : shown?.route;
  const visited = new Set(shown ? shown.plan?.slice(0, shown.visited + 1) : []);

  // a few points of each road, to measure "is this road near the watched truck?"
  const samples = useMemo(() => network.roads.map((r) => r.shape.filter((_, k) => k % 4 === 0).concat([r.shape[r.shape.length - 1]])), [network]);
  const focusing = !!shown && state.phase !== "planning";
  const near = (id) => !focusing || samples[id].some((p) => km(p, shown.pos) < FOCUS_KM);

  return (
    <MapContainer center={[34.6, 3.2]} zoom={6} minZoom={4} zoomSnap={0.25} className="map" preferCanvas={false}>
      <TileLayer
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
        attribution="Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ"
        maxZoom={16}
      />
      <FollowTruck truck={shown} focusNonce={focusNonce} show={state.show} active={focusing} />

      <BaseRoads roads={network.roads} cities={network.cities} roadState={roadState} send={send} />

      {/* pheromone of the watched truck's colony: bright near the truck, faded far away */}
      {state.pheromone.map(([id, s]) => {
        const n = near(id);
        return (
          <Polyline key={`p${id}`} positions={network.roads[id].shape} interactive={false}
            pathOptions={n
              ? { color: heat(s), weight: 2 + 7 * s, opacity: 0.25 + 0.6 * s, lineCap: "round" }
              : { color: heat(s), weight: 1.5, opacity: 0.07 }} />
        );
      })}

      {/* planned route of the watched truck */}
      {routeRoads?.map((id) => (
        <Polyline key={`r${id}`} positions={network.roads[id].shape} interactive={false}
          pathOptions={{ color: "#5ce1ff", weight: 2.2, opacity: near(id) ? 0.95 : 0.22 }} />
      ))}

      {/* broken roads on top */}
      {state.roads.map((r) => (
        <Polyline key={`d${r.id}`} positions={network.roads[r.id].shape} interactive={false}
          pathOptions={r.factor === null
            ? { color: "#ff3b3b", weight: 6, dashArray: "3 9", opacity: 1 }
            : { color: "#ff7a1a", weight: 6, dashArray: "12 6", opacity: 1 }} />
      ))}

      {network.cities.map((c) => {
        const home = c.id === network.home;
        const done = visited.has(c.id);
        return (
          <CircleMarker key={`c${c.id}`} center={[c.lat, c.lon]} radius={home ? 7 : 3.5}
            pathOptions={{
              color: home ? "#ffd166" : done ? "#3ddc97" : "#cfd6e4",
              fillColor: home ? "#ffd166" : done ? "#3ddc97" : "#1b2230",
              fillOpacity: 1, weight: home ? 2 : 1.5,
            }}>
            <Tooltip direction="top" offset={[0, -4]}>{c.name}{home ? " · start/end" : ""}</Tooltip>
          </CircleMarker>
        );
      })}

      {/* the trucks: the watched one is big, with its label or its thinking cloud */}
      {state.trucks.map((t) => {
        const sel = t.strategy === state.show;
        const info = STRATEGY_INFO[t.strategy];
        return (
          <CircleMarker key={`t${t.strategy}-${sel ? "s" : ""}-${t.think ? "th" : ""}`} center={t.pos} radius={sel ? 9 : 5}
            pathOptions={{ color: "#0b0f17", weight: 2, fillColor: info.color, fillOpacity: sel ? 1 : 0.55, opacity: sel ? 1 : 0.6 }}>
            {sel && t.think ? (
              <Tooltip permanent direction="top" offset={[0, -12]} className="think-cloud" interactive={false}>
                <ThinkSteps t={t} />
              </Tooltip>
            ) : sel ? (
              <Tooltip permanent direction="right" offset={[8, 0]}>{info.label}</Tooltip>
            ) : t.think ? (
              <Tooltip permanent direction="right" offset={[6, 0]} className="think-mini">{info.label} · thinking…</Tooltip>
            ) : (
              <Tooltip direction="right" offset={[6, 0]}>{info.label}</Tooltip>
            )}
          </CircleMarker>
        );
      })}

      <Legend readOnly={!send} />
    </MapContainer>
  );
}

// Camera: fly to the watched truck when you select it, then follow it as it drives.
// If you drag the map yourself, it stops following until you click a truck card again.
function FollowTruck({ truck, focusNonce, show, active }) {
  const map = useMap();
  const following = useRef(true);
  useEffect(() => {
    const stop = () => { following.current = false; };
    map.on("dragstart", stop);
    return () => map.off("dragstart", stop);
  }, [map]);
  const hasTruck = !!truck;
  useEffect(() => {                                    // selected (again): fly there
    if (!active || !truck) return;
    following.current = true;
    map.flyTo(truck.pos, Math.max(map.getZoom(), 7), { duration: 1.2 });
  }, [focusNonce, show, active, hasTruck]);
  useEffect(() => {                                    // follow: keep the truck in the middle part
    if (!active || !truck || !following.current) return;
    const p = map.latLngToContainerPoint(truck.pos), size = map.getSize();
    const mx = size.x * 0.3, my = size.y * 0.3;
    if (p.x < mx || p.x > size.x - mx || p.y < my || p.y > size.y - my) {
      map.panTo(truck.pos, { animate: true, duration: 0.8 });
    }
  }, [truck?.pos[0], truck?.pos[1]]);
  return null;
}

// The thinking cloud: the steps appear one after another, automatically.
const MEMORY_TEXT = {
  restart: "I erase ALL my memory (pheromone). I'll explore from zero.",
  reuse: "I keep ALL my memory, even where roads changed.",
  local: "I erase my memory only around the broken roads.",
  smooth: "I erase HALF of my memory, everywhere.",
};
function ThinkSteps({ t }) {
  const th = t.think, info = STRATEGY_INFO[t.strategy];
  const line = (step) => {
    switch (step) {
      case "broken": return <>🚧 <b>Roads closed:</b> {th.closed.slice(0, 3).join(", ")}{th.closed.length > 3 ? "…" : ""}. I stop in <b>{th.city}</b> to think.</>;
      case "memory": return <>🧠 <b>My memory:</b> {MEMORY_TEXT[t.strategy]}</>;
      case "thinking": return <>🎡 <b>Thinking:</b> 58 ants spin their wheels… iteration {th.iter}/{th.budget}{th.best ? <> · rest of the trip {fmtKm(th.best)}</> : null}</>;
      case "decision": return th.after != null && th.after < th.before - 1
        ? <>✅ <b>Decision:</b> new plan {fmtKm(th.after)} (old list with detours: {fmtKm(th.before)}, <b>−{fmtKm(th.before - th.after)}</b>)</>
        : <>✅ <b>Decision:</b> no better order found, I keep my route ({fmtKm(th.after ?? th.before)}).</>;
      case "keep": return <>🙈 <b>Keep:</b> I don't re-plan. I follow my old list and take detours: {fmtKm(th.before)}.</>;
      default: return null;
    }
  };
  return (
    <div className="think-box" style={{ "--c": info.color }}>
      <div className="think-title">{info.label} is thinking…</div>
      {th.steps.slice(0, th.k + 1).map((step, i) => (
        <div key={step} className={`think-step ${i < th.k ? "past" : "now"}`}>
          {line(step)}
          {i === th.k && <span className="think-progress"><span style={{ width: `${th.progress * 100}%` }} /></span>}
        </div>
      ))}
    </div>
  );
}

// The 115 roads: drawn once (memo), clickable to close / slow / repair them.
const BaseRoads = memo(function BaseRoads({ roads, cities, roadState, send }) {
  if (!send) {   // static version: read-only map (no server to break roads)
    return roads.map((r) => (
      <Polyline key={`b${r.id}`} positions={r.shape} interactive={false} pathOptions={{ color: "#4b5568", weight: 3, opacity: 0.8 }} />
    ));
  }
  return roads.map((r) => {
    const status = r.id in roadState ? (roadState[r.id] === null ? "closed" : `×${roadState[r.id]} slower`) : "open";
    return (
      <Polyline key={`b${r.id}`} positions={r.shape}
        pathOptions={{ color: "#4b5568", weight: 3, opacity: 0.8 }}
        eventHandlers={{
          mouseover: (e) => e.target.setStyle({ color: "#9aa7bd", weight: 6 }),
          mouseout: (e) => e.target.setStyle({ color: "#4b5568", weight: 3 }),
        }}>
        <Popup>
          <div className="road-popup">
            <b>{cities[r.a].name} — {cities[r.b].name}</b>
            <span className="muted">{r.km} km · {status}</span>
            {r.critical ? (
              <span className="muted">Only road to a city: it can be slowed, not closed.</span>
            ) : null}
            <div className="btn-row">
              {!r.critical && <button className="btn danger" onClick={() => send({ type: "road", id: r.id, factor: null })}>Close</button>}
              <button className="btn warn" onClick={() => send({ type: "road", id: r.id, factor: 2 })}>Slow ×2</button>
              <button className="btn" onClick={() => send({ type: "road", id: r.id, factor: 1 })}>Repair</button>
            </div>
          </div>
        </Popup>
      </Polyline>
    );
  });
}, (a, b) => a.roadState === b.roadState);

function Legend({ readOnly }) {
  return (
    <div className="legend leaflet-bottom leaflet-left">
      <div className="leaflet-control">
        <div><i className="sw heat" /> pheromone (memory) of the watched truck</div>
        <div><i className="sw route" /> its planned route</div>
        <div><i className="sw closed" /> closed road</div>
        <div><i className="sw slow" /> slower road</div>
        <div className="muted">Bright = near the watched truck.{readOnly ? "" : " Click a road to break it."}</div>
      </div>
    </div>
  );
}
