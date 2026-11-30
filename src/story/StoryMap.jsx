import { memo, useEffect } from "react";
import { MapContainer, TileLayer, Polyline, CircleMarker, Tooltip, useMap } from "react-leaflet";

// Draws whatever the current story beat asks for.
// A beat returns a "layers" object:
//   baseRoads  how many of the 115 grey roads to show (for the drawing animation)
//   cities     "all" or how many cities to show (in code order)
//   cityStyle  { cityId: { color, fill, r } }        special colors for some cities
//   cityLabels [{ id, text }]                        permanent labels
//   pher       [[roadId, strength 0..1]]             pheromone
//   roads      [{ id, color, weight, opacity, dash }] highlighted roads
//   lines      [{ a, b, color, weight, dash, opacity }] straight lines (an ant's options...)
//   polylines  [{ points, color, weight }]           free shapes (truck path)
//   markers    [{ pos, color, r, label }]            truck / ant
//   texts      [{ pos, text }]                       floating labels
function heat(s) {
  const a = [255, 170, 60], b = [255, 245, 210];
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * s)).join(",")})`;
}

function FlyTo({ view }) {
  const map = useMap();
  useEffect(() => {
    if (view) map.flyTo(view.center, view.zoom, { duration: 1.2 });
  }, [view?.center[0], view?.center[1], view?.zoom]);
  return null;
}

const BaseRoads = memo(function BaseRoads({ roads, count }) {
  return roads.slice(0, count).map((r) => (
    <Polyline key={r.id} positions={r.shape} interactive={false}
      pathOptions={{ color: "#4b5568", weight: 2.5, opacity: 0.85 }} />
  ));
});

export default function StoryMap({ network, layers, view }) {
  const L = layers || {};
  const nCities = L.cities === "all" || L.cities == null ? network.cities.length : L.cities;
  const labelSet = new Map((L.cityLabels || []).map((c) => [c.id, c.text]));

  return (
    <MapContainer center={[30, 2.6]} zoom={5} minZoom={4} zoomSnap={0.25} className="map" zoomControl={true}>
      <TileLayer
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
        attribution="Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ" maxZoom={16} />
      <FlyTo view={view} />

      <BaseRoads roads={network.roads} count={L.baseRoads ?? network.roads.length} />

      {(L.pher || []).map(([id, s]) => (
        <Polyline key={`p${id}`} positions={network.roads[id].shape} interactive={false}
          pathOptions={{ color: heat(s), weight: 2 + 7 * s, opacity: 0.2 + 0.6 * s, lineCap: "round" }} />
      ))}

      {(L.roads || []).map((r, k) => (
        <Polyline key={`r${r.id}-${k}`} positions={network.roads[r.id].shape} interactive={false}
          pathOptions={{ color: r.color, weight: r.weight ?? 4, opacity: r.opacity ?? 1, dashArray: r.dash }}>
          {r.label && <Tooltip permanent direction="center" className="map-label">{r.label}</Tooltip>}
        </Polyline>
      ))}

      {(L.lines || []).map((l, k) => (
        <Polyline key={`l${k}`} positions={[l.a, l.b]} interactive={false}
          pathOptions={{ color: l.color, weight: l.weight ?? 2, opacity: l.opacity ?? 1, dashArray: l.dash }} />
      ))}

      {(L.polylines || []).map((p, k) => (
        <Polyline key={`pl${k}`} positions={p.points} interactive={false}
          pathOptions={{ color: p.color, weight: p.weight ?? 4, opacity: p.opacity ?? 1 }} />
      ))}

      {network.cities.slice(0, nCities).map((c) => {
        const st = (L.cityStyle || {})[c.id] || {};
        const label = labelSet.get(c.id);
        return (
          // the key changes with the label, so an old permanent label is really removed
          <CircleMarker key={`c${c.id}-${label ?? "-"}`} center={[c.lat, c.lon]} radius={st.r ?? 3.5}
            pathOptions={{ color: st.color ?? "#cfd6e4", fillColor: st.fill ?? "#1b2230", fillOpacity: 1, weight: 1.5 }}>
            {label != null
              ? <Tooltip permanent direction="top" offset={[0, -4]} className="map-label">{label || c.name}</Tooltip>
              : <Tooltip direction="top" offset={[0, -4]}>{c.name}</Tooltip>}
          </CircleMarker>
        );
      })}

      {(L.texts || []).map((t, k) => (
        <CircleMarker key={`t${k}-${t.text}`} center={t.pos} radius={0.1} pathOptions={{ opacity: 0, fillOpacity: 0 }}>
          <Tooltip permanent direction="center" className={`map-label ${t.cls || ""}`}>{t.text}</Tooltip>
        </CircleMarker>
      ))}

      {(L.markers || []).map((m, k) => (
        <CircleMarker key={`m${k}`} center={m.pos} radius={m.r ?? 8}
          pathOptions={{ color: "#0b0f17", weight: 2, fillColor: m.color, fillOpacity: 1 }}>
          {m.label && <Tooltip permanent direction="right" offset={[8, 0]}>{m.label}</Tooltip>}
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
