import { STRATEGY_INFO, fmtKm } from "../strategies.js";

// ---------------------------------------------------------------------------------
// The guided story. Each chapter has "beats". A beat =
//   duration   how long its animation lasts (ms); 0 = static
//   view       where the map looks ({center, zoom})
//   caption(t) the text shown ON TOP of the map (t = animation progress 0..1)
//   layers(t)  what the map draws at time t (see StoryMap.jsx)
// ---------------------------------------------------------------------------------

// Choose center + zoom so that all `pts` ([lat, lon]) fit on screen, BELOW the caption
// (the caption covers the top of the map, the chapter menu covers the bottom).
function viewFor(pts, maxZoom = 8.5, top = null) {
  const lats = pts.map((p) => p[0]), lons = pts.map((p) => p[1]);
  const la0 = Math.min(...lats), la1 = Math.max(...lats), lo0 = Math.min(...lons), lo1 = Math.max(...lons);
  const W = window.innerWidth, H = window.innerHeight - 60;          // map size (minus top bar)
  const TOP = top ?? Math.min(210, H * 0.3), BOTTOM = 56;                  // caption / chapter menu
  const usableH = H - TOP - BOTTOM;
  const latStretch = 1 / Math.cos(((la0 + la1) / 2) * Math.PI / 180);
  const zLon = Math.log2((W * 0.85 * 360) / (256 * (lo1 - lo0 + 0.2)));
  const zLat = Math.log2((usableH * 0.85 * 360) / (256 * (la1 - la0 + 0.2) * latStretch));
  const zoom = Math.min(maxZoom, Math.floor(Math.min(zLon, zLat) * 4) / 4);
  const pxPerDeg = (256 * 2 ** zoom) / 360 * latStretch;
  const shift = (TOP - BOTTOM) / 2 / pxPerDeg;                       // move the content down
  return { center: [(la0 + la1) / 2 + shift, (lo0 + lo1) / 2], zoom };
}

const pct = (p) => `${Math.round(p * 100)}%`;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const CYAN = "#5ce1ff", GOLD = "#ffd166", RED = "#ff3b3b", GREEN = "#3ddc97", ANT = "#ff8a3d", DONE = "#f4f6fb";

// point at fraction f along a polyline (by distance)
const cumCache = new WeakMap();
export function pointAlong(points, f) {
  let cum = cumCache.get(points);
  if (!cum) {
    cum = [0];
    for (let k = 1; k < points.length; k++) {
      const dx = points[k][0] - points[k - 1][0], dy = points[k][1] - points[k - 1][1];
      cum.push(cum[k - 1] + Math.hypot(dx, dy));
    }
    cumCache.set(points, cum);
  }
  const d = clamp01(f) * cum[cum.length - 1];
  let k = cum.findIndex((c) => c >= d);
  if (k <= 0) return { pos: points[0], index: 0 };
  const t = (d - cum[k - 1]) / (cum[k] - cum[k - 1] || 1);
  const a = points[k - 1], b = points[k];
  return { pos: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], index: k };
}

export function buildChapters(story, net) {
  const pos = (id) => [net.cities[id].lat, net.cities[id].lon];
  const name = (id) => net.cities[id].name;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const home = net.home;
  const { map, shortest, ant, colony, break: br } = story;
  const allPts = net.cities.map((c) => [c.lat, c.lon]);
  const ALL = viewFor(allPts);
  const NORTH = viewFor(allPts.filter((p) => p[0] > 34.3));
  // first steps of the ant: zoom on the cities it visits AND the options it considers
  const ANT_VIEW = viewFor(ant.steps.slice(0, 6).flatMap((s) => [s.from, s.to, ...s.options.slice(0, 3).map((o) => o[0])]).map(pos));
  const BREAK_VIEW = viewFor([...br.truck_path, ...br.broken.flatMap((b) => net.roads[b.id].shape)], 8.5, 320);
  const homeStyle = { [home]: { color: GOLD, fill: GOLD, r: 7 } };
  const visitedStyle = (ids, color = GREEN) =>
    Object.fromEntries([...ids.map((c) => [c, { color, fill: color, r: 4.5 }]), [home, homeStyle[home]]]);
  const orderLines = (order, upto, color, weight = 2) =>
    order.slice(0, upto).map((c, k) => k + 1 < upto ? { a: pos(c), b: pos(order[k + 1]), color, weight, opacity: 0.9 } : null).filter(Boolean);

  // ======================================================================= 1 map
  const ch1 = {
    id: "map", title: "Building the map",
    beats: [
      {
        duration: 4500, view: ALL,
        caption: () => (<>
          <b>58 cities.</b> Each wilaya capital becomes a point on the map.
          In computer science, a point is called a <b>node</b>.
        </>),
        layers: (t) => {
          const n = Math.max(1, Math.ceil(t * map.n_cities));
          return { baseRoads: 0, cities: n, cityStyle: { [n - 1]: { color: GOLD, fill: GOLD, r: 6 } },
                   cityLabels: [{ id: n - 1, text: `${n} · ${name(n - 1)}` }] };
        },
      },
      {
        duration: 5000, view: ALL,
        caption: () => (<>
          <b>{map.n_roads} roads</b> connect <b>neighbouring</b> wilayas. A road is an <b>edge</b>.
          Nodes + edges = a <b>graph</b>. There is no road from Oran to Tamanrasset directly — you must pass through other cities.
        </>),
        layers: (t) => {
          const n = Math.ceil(t * map.n_roads);
          const fresh = net.roads.slice(Math.max(0, n - 6), n).map((r) => ({ id: r.id, color: "#e8ecf4", weight: 3 }));
          return { baseRoads: n, roads: fresh };
        },
      },
      {
        duration: 3500, view: ALL,
        caption: () => (<>
          Each road gets its <b>real length</b> by car, from OpenStreetMap:
          from <b>{map.shortest_road} km</b> to <b>{map.longest_road} km</b> (in the Sahara).
        </>),
        layers: (t) => ({
          roads: map.km_labels.slice(0, Math.ceil(t * map.km_labels.length))
            .map((r) => ({ id: r.id, color: CYAN, weight: 5, label: `${Math.round(r.km)} km` })),
        }),
      },
      {
        duration: 2500, view: ALL,
        caption: () => (<>
          <b>4 roads</b> are the <b>only way</b> to reach a city (Tindouf, Djanet, In Guezzam, Bordj Badji Mokhtar).
          They can be slowed, but <b>never closed</b> — otherwise the tour becomes impossible.
        </>),
        layers: (t) => ({
          roads: map.critical.map((id) => ({ id, color: GOLD, weight: 4 + 3 * Math.abs(Math.sin(t * 10)) })),
        }),
      },
    ],
  };

  // ======================================================================= 2 shortest paths
  const m2 = shortest.main;
  const ch2 = {
    id: "shortest", title: "Shortest paths",
    beats: [
      {
        duration: 2500, view: ALL,
        caption: () => (<>
          The ants need the distance between <b>any two cities</b>.
          But there's <b>no direct road</b> from {name(m2.from)} to {name(m2.to)}. How far is it?
        </>),
        layers: () => ({
          cityStyle: { [m2.from]: { color: GOLD, fill: GOLD, r: 7 }, [m2.to]: { color: GOLD, fill: GOLD, r: 7 } },
          cityLabels: [{ id: m2.from, text: name(m2.from) }, { id: m2.to, text: name(m2.to) }],
          lines: [{ a: pos(m2.from), b: pos(m2.to), color: RED, weight: 2, dash: "6 8" }],
          texts: [{ pos: mid(pos(m2.from), pos(m2.to)), text: "no direct road ?" }],
        }),
      },
      {
        duration: 6500, view: ALL,
        caption: (t) => {
          const k = Math.min(m2.cities.length - 1, Math.floor(t * m2.cities.length));
          return (<>
            <b>Floyd–Warshall</b> finds the shortest way <b>through other cities</b>:
            for every city k, "is going i → k → j shorter?".
            <span className="cap-stat">{name(m2.cities[k])} · {Math.round(m2.cum[k]).toLocaleString("en-US")} km</span>
          </>);
        },
        layers: (t) => {
          const k = Math.min(m2.cities.length - 1, Math.floor(t * m2.cities.length));
          return {
            cityStyle: { ...visitedStyle(m2.cities.slice(0, k + 1), CYAN), [m2.to]: { color: GOLD, fill: GOLD, r: 7 } },
            cityLabels: m2.cities.slice(0, k + 1).map((c) => ({ id: c, text: name(c) })),
            roads: m2.roads.slice(0, k).map((id) => ({ id, color: CYAN, weight: 5 })),
            markers: [{ pos: pos(m2.cities[k]), color: CYAN, r: 7 }],
          };
        },
      },
      {
        duration: 3000, view: ALL,
        caption: () => (<>
          {name(m2.from)} → {name(m2.to)} = <b>{Math.round(m2.km).toLocaleString("en-US")} km</b>.
          We do this for <b>every pair</b>: a <b>58 × 58 distance table</b>. The ants only look at this table.
          {shortest.examples.map((e) => (
            <span key={e.from} className="cap-stat">{name(e.from)} → {name(e.to)}: {Math.round(e.km).toLocaleString("en-US")} km</span>
          ))}
        </>),
        layers: (t) => {
          const colors = ["#c08cff", "#3ddc97", "#ff8a3d"];
          const ex = shortest.examples.slice(0, Math.ceil(t * shortest.examples.length));
          return {
            roads: [...m2.roads.map((id) => ({ id, color: CYAN, weight: 4, opacity: 0.6 })),
                    ...ex.flatMap((e, k) => e.roads.map((id) => ({ id, color: colors[k], weight: 4 })))],
            cityLabels: ex.flatMap((e) => [{ id: e.from, text: name(e.from) }, { id: e.to, text: name(e.to) }]),
          };
        },
      },
    ],
  };

  // ======================================================================= 3 one ant (LIVE)
  // The ant is computed HERE, in the browser, with Math.random: every press of
  // "Next city" really spins the wheel, so the path can be different every time.
  // Same rule as engine/aco.py: chance ∝ pheromone^α × (1/distance)^β. At the start the
  // pheromone is the same everywhere, so it cancels out and only (1/distance)^β counts.
  const SLOW = 6;
  const D = ant.dist, BETA = ant.beta, N = D.length;
  const live = { order: [home], steps: [], fastFrom: 0, km: 0, roads: [] };
  const antOptions = (order) => {
    const from = order[order.length - 1], seen = new Set(order);
    let total = 0;
    const w = [];
    for (let c = 0; c < N; c++) {
      if (seen.has(c)) continue;
      const x = Math.pow(1 / D[from][c], BETA);
      w.push([c, x]);
      total += x;
    }
    return { from, probs: w.map(([c, x]) => [c, x / total, D[from][c]]).sort((a, b) => b[1] - a[1]) };
  };
  const antDraw = () => {                         // ONE spin of the wheel
    const o = antOptions(live.order);
    const r = Math.random();
    let acc = 0, pick = o.probs[o.probs.length - 1];
    for (const q of o.probs) { acc += q[1]; if (r < acc) { pick = q; break; } }
    live.steps.push({ ...o, to: pick[0], p_chosen: pick[1], r });
    live.order.push(pick[0]);
  };
  const antReset = () => { live.order = [home]; live.steps = []; };
  const roadsBetween = (a, b) => ant.pair_roads[a < b ? `${a}-${b}` : `${b}-${a}`] || [];
  const antComplete = () => {                     // the remaining decisions, fast
    if (live.order.length >= N) return;
    live.fastFrom = live.order.length - 1;
    while (live.order.length < N) antDraw();
    const tour = [...live.order, home];
    live.km = tour.slice(1).reduce((s, c, k) => s + D[tour[k]][c], 0);
    live.roads = [...new Set(tour.slice(1).flatMap((c, k) => roadsBetween(tour[k], c)))];
  };
  const decision = (sub) => live.steps[sub] || antOptions(live.order);   // drawn, or waiting
  const antView = (sub) => {
    const d = decision(Math.min(sub, SLOW - 1));
    return viewFor([...live.order.slice(Math.max(0, sub - 2), sub + 1), d.from, ...d.probs.slice(0, 4).map((q) => q[0])].map(pos));
  };

  const ch3 = {
    id: "ant", title: "One ant builds a tour",
    beats: [
      {
        duration: 0, view: ANT_VIEW,
        caption: () => (<>
          An <b>ant</b> starts in <b>Alger</b>. Where should it go next? Every unvisited city has a <b>chance</b>:
          <span className="formula">chance ∝ pheromone<sup>α</sup> × (1 / distance)<sup>β</sup></span>
          <b>Close</b> cities and <b>strong pheromone</b> attract more (α = {ant.alpha}, β = {ant.beta}).
          At the start, pheromone is the <b>same everywhere</b>, so only distance matters.
        </>),
        layers: () => ({
          cityStyle: homeStyle, markers: [{ pos: pos(home), color: ANT, r: 8, label: "ant" }],
        }),
      },
      // ONE story step with 6 decisions inside. `sub` = decisions already done (0..6).
      // "Next city": draw the city NOW (onSubStart), then animate the wheel and the move (t: 0 -> 1).
      {
        duration: 2600, view: antView, subs: SLOW, subLabel: "▶ Next city",
        onEnter: antReset, onSubStart: antDraw,
        caption: (t, sub) => {
          if (sub >= SLOW) {
            return (<>
              The ant made <b>{SLOW} decisions</b>: {live.order.slice(0, SLOW + 1).map(name).join(" → ")}.
              Press <b>⟲ From the start</b> for a new ant (probably a different path!), or <b>Next ▶</b> for the rest of its tour.
            </>);
          }
          const d = decision(sub), drawn = !!live.steps[sub] && t > 0;
          const landed = drawn && t > 0.5;
          return (
            <div className="ant-row">
              <Wheel probs={d.probs} chosen={drawn ? d.to : null} t={drawn ? t : 0} name={name} />
              <div>
                <b>Decision {sub + 1} of {SLOW}</b> — the ant is in <b>{name(d.from)}</b>. Its best options:
                <span className="options">
                  {d.probs.slice(0, 5).map(([c, p, km]) => (
                    <span key={c} className={landed && c === d.to ? "opt chosen" : "opt"}>
                      {name(c)} <b>{pct(p)}</b> <i>{Math.round(km)} km</i>
                    </span>
                  ))}
                </span>
                {landed
                  ? <>The wheel stops on <b>{name(d.to)}</b> ({pct(d.p_chosen)}). {d.to === d.probs[0][0]
                      ? <>The most likely city this time.</>
                      : <>Not the most likely city: that's <b>randomness</b>!</>}</>
                  : drawn
                    ? <>Spinning the wheel…</>
                    : <>Press <b>▶ Next city</b>: the wheel spins, for real, and the ant moves.</>}
              </div>
            </div>
          );
        },
        layers: (t, sub) => {
          if (sub >= SLOW) {
            return {
              cityStyle: visitedStyle(live.order.slice(0, SLOW + 1), ANT),
              lines: orderLines(live.order, SLOW + 1, ANT, 3),
              markers: [{ pos: pos(live.order[SLOW]), color: ANT, r: 8 }],
            };
          }
          const d = decision(sub), drawn = !!live.steps[sub] && t > 0;
          const choose = drawn && t > 0.5, move = drawn ? clamp01((t - 0.58) / 0.4) : 0;
          const from = pos(d.from), to = drawn ? pos(d.to) : from;
          const at = [from[0] + move * (to[0] - from[0]), from[1] + move * (to[1] - from[1])];
          const top = d.probs.slice(0, 5);
          return {
            cityStyle: visitedStyle(live.order.slice(0, sub + 1), ANT),
            lines: [
              ...orderLines(live.order, sub + 1, ANT, 3),
              ...top.map(([c, p]) => ({
                a: from, b: pos(c), dash: "4 6",
                color: choose && c === d.to ? ANT : "#e8ecf4",
                weight: 1 + 10 * p, opacity: choose && c !== d.to ? 0.15 : 0.85,
              })),
              ...(choose && !top.some(([c]) => c === d.to) ? [{ a: from, b: pos(d.to), color: ANT, weight: 3, dash: "4 6" }] : []),
            ],
            texts: choose ? [] : top.slice(0, 3).map(([c, p]) => ({ pos: mid(from, pos(c)), text: pct(p) })),
            markers: [{ pos: at, color: ANT, r: 8 }],
          };
        },
      },
      {
        duration: 6500, view: ALL, onEnter: antComplete,
        caption: (t) => {
          const n = live.order.length;
          const k = Math.min(n - 1, live.fastFrom + Math.floor(t * (n - live.fastFrom)));
          return (<>…and so on: the wheel spins at every city until <b>all 58</b> are visited. Then back to Alger.
            <span className="cap-stat">{k + 1} / 58 cities</span></>);
        },
        layers: (t) => {
          const n = live.order.length;
          const k = Math.min(n - 1, live.fastFrom + Math.floor(t * (n - live.fastFrom)));
          return {
            cityStyle: visitedStyle(live.order.slice(0, k + 1), ANT),
            lines: orderLines(live.order, k + 1, ANT, 2),
            markers: [{ pos: pos(live.order[k]), color: ANT, r: 7 }],
          };
        },
      },
      {
        duration: 2500, view: ALL, onEnter: antComplete,
        caption: () => (<>
          This ant's tour: <b>{fmtKm(live.km)}</b> (here on the real roads). Lines above were just the <i>order</i> of the visits.
          One ant alone is basically a <b>random guess</b> — a bad one (the colony will find ~{fmtKm(colony.km)}). The colony must <b>learn</b>.
        </>),
        layers: () => ({ roads: live.roads.map((id) => ({ id, color: ANT, weight: 3.5 })), cityStyle: homeStyle }),
      },
    ],
  };

  // ======================================================================= 4 colony
  const snaps = colony.snaps;
  const snapAt = (t) => snaps[Math.min(snaps.length - 1, Math.floor(t * snaps.length))];
  const two = colony.two_opt;
  const ch4 = {
    id: "colony", title: "The colony learns",
    beats: [
      {
        duration: 13000, view: ALL,
        caption: (t) => {
          const s = snapAt(t);
          return (<>
            Each iteration, <b>{colony.n_ants} ants</b> build a tour. The <b>best</b> one leaves <b className="hl">pheromone</b> on its route,
            and <b>all</b> pheromone <b>evaporates</b> {Math.round(colony.rho * 100)}%.
            Good roads get brighter → the next ants follow them more.
            <span className="cap-stat">iteration {s.iter} · best tour {fmtKm(s.best)}</span>
            <MiniCurve history={colony.history} upto={s.iter} />
          </>);
        },
        layers: (t) => {
          const s = snapAt(t);
          return { pher: s.pher, roads: s.roads.map((id) => ({ id, color: CYAN, weight: 1.5, opacity: 0.9 })), cityStyle: homeStyle };
        },
      },
      {
        duration: 6000, view: ALL,
        caption: (t) => (<>
          <b>2-opt</b> cleans a tour: where the route <b>crosses itself</b>, reverse the piece in between.
          Two crossing lines are always longer than two parallel ones.
          <span className="cap-stat">{t < 0.5
            ? <>before: <b style={{ color: RED }}>{fmtKm(two.km_before)}</b></>
            : <>after 2-opt: <b style={{ color: GREEN }}>{fmtKm(two.km_after)}</b> (−{Math.round(100 * (1 - two.km_after / two.km_before))}%)</>}</span>
        </>),
        layers: (t) => ({
          lines: orderLines(t < 0.5 ? two.before : two.after, 59, t < 0.5 ? RED : GREEN, 2),
          cityStyle: homeStyle,
        }),
      },
      {
        duration: 2500, view: ALL,
        caption: () => (<>
          After {snaps[snaps.length - 1].iter} iterations: <b>{fmtKm(colony.km)}</b> — about{" "}
          <b>{Math.round(100 * (1 - colony.km / colony.greedy))}% shorter</b> than the simple method
          "always go to the closest city" ({fmtKm(colony.greedy)}). This is our <b>plan</b>.
        </>),
        layers: () => ({
          pher: snaps[snaps.length - 1].pher,
          roads: snaps[snaps.length - 1].roads.map((id) => ({ id, color: CYAN, weight: 2.5 })),
          cityStyle: homeStyle,
        }),
      },
    ],
  };

  // ======================================================================= 5 a road breaks
  const truckAt = (f) => pointAlong(br.truck_path, f);
  const visitedUpTo = (index) => br.plan.slice(0, br.stop + 1).filter((_, k) => br.truck_ends[k] <= index);
  const brokenRoads = br.broken.map((b) => ({ id: b.id, color: RED, weight: 6, dash: "3 8" }));
  const ch5 = {
    id: "break", title: "A road breaks",
    beats: [
      {
        duration: 7000, view: BREAK_VIEW,
        caption: () => (<>The truck leaves <b>Alger</b> and follows the plan (cyan). Visited cities and the road driven turn white.</>),
        layers: (t) => {
          const { pos: p, index } = truckAt(t);
          return {
            pher: br.pher_before.map(([id, s]) => [id, s * 0.5]),
            roads: br.route_ahead.map((id) => ({ id, color: CYAN, weight: 2 })),
            polylines: [{ points: br.truck_path.slice(0, index).concat([p]), color: DONE, weight: 4, opacity: 0.9 }],
            cityStyle: visitedStyle(visitedUpTo(index), DONE),
            markers: [{ pos: p, color: "#ffffff", r: 8, label: "truck" }],
          };
        },
      },
      {
        duration: 3000, view: BREAK_VIEW,
        caption: () => (<>
          Suddenly, <b style={{ color: RED }}>3 roads are closed</b>: {br.broken.map((b) => b.text).join(", ")}.
          If the truck keeps its old plan, the rest of the trip goes from{" "}
          <b>{fmtKm(br.before_km)}</b> to <b>{fmtKm(br.strategies.keep.km)}</b> (detours!).
        </>),
        layers: (t) => ({
          pher: br.pher_before.map(([id, s]) => [id, s * 0.5]),
          roads: [...br.route_ahead.map((id) => ({ id, color: CYAN, weight: 2 })),
                  ...brokenRoads.map((r) => ({ ...r, weight: 5 + 4 * Math.abs(Math.sin(t * 12)) }))],
          polylines: [{ points: br.truck_path, color: DONE, weight: 4, opacity: 0.9 }],
          cityStyle: visitedStyle(br.plan.slice(0, br.stop + 1), DONE),
          cityLabels: [{ id: br.here, text: name(br.here) }],
          markers: [{ pos: pos(br.here), color: "#ffffff", r: 8 }],
        }),
      },
    ],
  };

  // ======================================================================= 6 strategies
  // For each strategy, a short film in scenes (each waits for Start, Next goes on):
  //   memory   -> what the strategy does to the pheromone (whole map + 3 example roads)
  //   thinking -> zoom on Batna: the wheel of an ant standing there, with THIS memory
  //   far      -> zoom on Annaba (far from the break, its habit is still right)
  //   decision -> the 30 re-planning iterations, then the new plan
  //   act      -> the truck drives the new plan through the broken area
  const z = br.zoom;
  const stoppedBase = {
    polylines: [{ points: br.truck_path, color: DONE, weight: 4, opacity: 0.9 }],
    cityStyle: visitedStyle(br.plan.slice(0, br.stop + 1), DONE),
    markers: [{ pos: pos(br.here), color: "#ffffff", r: 8, label: name(br.here) }],
  };
  const replanners = ["restart", "reuse", "local", "smooth"];
  const topOf = (w, k = 5) => w.slice(0, k).map((q) => q[0]);
  const NEAR_VIEW = viewFor([z.city, z.old, z.new, ...replanners.flatMap((r) => topOf(br.strategies[r].wheel_near))].map(pos), 8.5, 330);
  const FAR_VIEW = viewFor([z.far, z.far_habit, ...replanners.flatMap((r) => topOf(br.strategies[r].wheel_far))].map(pos), 8.5, 330);
  const keepKm = br.strategies.keep.km;
  const pctNum = (x) => `${Math.round(x * 100)}%`;

  const wheelLines = (w, from, chosen, landed) => w.slice(0, 5).map(([c, p]) => ({
    a: pos(from), b: pos(c), dash: "4 6",
    color: landed && c === chosen ? ANT : "#e8ecf4",
    weight: 1 + 12 * p, opacity: landed && c !== chosen ? 0.15 : 0.85,
  }));
  const wheelTexts = (w, from) => w.slice(0, 3).map(([c, p]) => ({ pos: mid(pos(from), pos(c)), text: pctNum(p) }));
  const pOf = (w, c) => (w.find((q) => q[0] === c) || [c, 0])[1];

  const actBeat = (s, extra) => {
    const data = br.strategies[s], a = data.act, color = STRATEGY_INFO[s].color;
    const view = viewFor(a.path, 8.5, 300);
    return {
      duration: 16000, view, strategy: s, final: true,
      caption: (t) => {
        const { index } = pointAlong(a.path, t);
        const done = a.cities.filter((_, k) => a.ends[k] <= index).length;
        return (<>
          <b style={{ color }}>Act</b> — the truck drives {s === "keep" ? "its old list, with detours," : "its new plan"} for the whole rest of the trip, back to Alger.
          <span className="cap-stat">{fmtKm(t * a.km)} driven</span>
          <span className="cap-stat">{Math.max(0, done - 1)} / {a.cities.length - 1} cities</span>
          {t >= 1 && <span className="cap-stat">rest of the trip: <b>{fmtKm(data.km)}</b>{s !== "keep" && <> (Keep: {fmtKm(keepKm)})</>}</span>}
          {extra}
        </>);
      },
      layers: (t) => {
        const { pos: p, index } = pointAlong(a.path, t);
        const reached = a.cities.filter((_, k) => a.ends[k] <= index);
        return {
          roads: [...data.roads.map((id) => ({ id, color, weight: 2, opacity: 0.35 })), ...brokenRoads],
          polylines: [{ points: br.truck_path, color: DONE, weight: 3, opacity: 0.5 },
                      { points: a.path.slice(0, index).concat([p]), color, weight: 5 }],
          cityStyle: { ...visitedStyle(br.plan.slice(0, br.stop + 1), DONE), ...Object.fromEntries(reached.map((c) => [c, { color, fill: color, r: 4.5 }])) },
          markers: [{ pos: p, color: "#ffffff", r: 8, label: "truck" }],
        };
      },
    };
  };

  const strategyBeats = (s) => {
    const info = STRATEGY_INFO[s], data = br.strategies[s];
    const color = info.color;
    if (s === "keep") {
      return [
        {
          duration: 0, view: BREAK_VIEW, strategy: s,
          caption: () => (<>
            <b style={{ color }}>Keep</b> — <b>no thinking</b>. The ants are not used: no memory change, no wheel, no new plan.
            The truck keeps its <b>old list</b> of cities, in the <b>same order</b>, and takes a detour each time a road is closed.
            <span className="cap-stat">rest of the trip: {fmtKm(br.before_km)} → {fmtKm(keepKm)} (detours)</span>
          </>),
          layers: () => ({ ...stoppedBase, roads: [...data.roads.map((id) => ({ id, color, weight: 2.5 })), ...brokenRoads] }),
        },
        actBeat(s, null),
      ];
    }
    const sn = data.snaps, mb = z.mem_before, ma = data.mem_after;
    const wn = data.wheel_near, wf = data.wheel_far;
    const nearTop = wn[0][0], farTop = wf[0][0];
    return [
      // ---- scene 1: memory
      {
        duration: 4500, view: BREAK_VIEW, strategy: s,
        caption: (t) => (<>
          <b style={{ color }}>{info.label} — memory.</b> {STRATEGY_LONG[s]}
          <MemBars t={t} rows={[
            { label: `${name(z.city)} → ${name(z.old)} (road closed)`, before: mb.old, after: ma.old },
            { label: `${name(z.city)} → ${name(z.new)}`, before: mb.new, after: ma.new },
            { label: `${name(z.far)} → ${name(z.far_habit)} (far, still right)`, before: mb.far, after: ma.far },
          ]} />
          {s === "restart" && t > 0.5 && <span className="cap-stat">every pair = 100% → no preference left</span>}
        </>),
        layers: (t) => ({ ...stoppedBase, pher: t < 0.45 ? br.pher_before : data.pher_after, roads: brokenRoads }),
      },
      // ---- scene 2: thinking in Batna
      {
        duration: 3500, view: NEAR_VIEW, strategy: s,
        caption: (t) => (
          <div className="ant-row">
            <Wheel probs={wn} chosen={t > 0 ? nearTop : null} t={t} name={name} />
            <div>
              <b style={{ color }}>{info.label} — thinking.</b> An ant arrives in <b>{name(z.city)}</b> (next to the closed road to {name(z.old)}). Its wheel:
              <span className="options">
                {wn.slice(0, 5).map(([c, p, km]) => (
                  <span key={c} className={t > 0.5 && c === nearTop ? "opt chosen" : "opt"}>{name(c)} <b>{pctNum(p)}</b> <i>{Math.round(km)} km</i></span>
                ))}
              </span>
              {t > 0.5 ? NEAR_TEXT[s]({ top: name(nearTop), p: pctNum(pOf(wn, nearTop)), pOld: pctNum(pOf(wn, z.old)), old: name(z.old),
                                         pNew: pctNum(pOf(wn, z.new)), better: name(z.new), city: name(z.city),
                                         kmBefore: Math.round(z.old_km_before), kmNow: Math.round(z.old_km_now) })
                       : t > 0 ? <>Spinning the wheel…</> : <>Press <b>▶ Start</b> to spin the wheel.</>}
            </div>
          </div>
        ),
        layers: (t) => ({
          ...stoppedBase, roads: brokenRoads,
          cityStyle: { ...stoppedBase.cityStyle, [z.city]: { color: ANT, fill: ANT, r: 6 } },
          cityLabels: [{ id: z.city, text: name(z.city) }, { id: z.old, text: name(z.old) }],
          lines: wheelLines(wn, z.city, nearTop, t > 0.5),
          texts: t > 0.5 ? [] : wheelTexts(wn, z.city),
          markers: [{ pos: pos(z.city), color: ANT, r: 8 }],
        }),
      },
      // ---- scene 3: a far city
      {
        duration: 3500, view: FAR_VIEW, strategy: s,
        caption: (t) => (
          <div className="ant-row">
            <Wheel probs={wf} chosen={t > 0 ? farTop : null} t={t} name={name} />
            <div>
              <b style={{ color }}>{info.label} — far away.</b> In <b>{name(z.far)}</b>, nothing broke: the old habit
              "{name(z.far)} → {name(z.far_habit)}" is still <b>right</b>. With this memory, an ant there:
              <span className="options">
                {wf.slice(0, 5).map(([c, p, km]) => (
                  <span key={c} className={t > 0.5 && c === farTop ? "opt chosen" : "opt"}>{name(c)} <b>{pctNum(p)}</b> <i>{Math.round(km)} km</i></span>
                ))}
              </span>
              {t > 0.5 ? FAR_TEXT[s](name(z.far_habit), pctNum(pOf(wf, z.far_habit)))
                       : t > 0 ? <>Spinning the wheel…</> : <>Press <b>▶ Start</b> to spin the wheel.</>}
            </div>
          </div>
        ),
        layers: (t) => ({
          ...stoppedBase, roads: brokenRoads,
          cityStyle: { ...stoppedBase.cityStyle, [z.far]: { color: ANT, fill: ANT, r: 6 } },
          cityLabels: [{ id: z.far, text: name(z.far) }, { id: z.far_habit, text: name(z.far_habit) }],
          lines: wheelLines(wf, z.far, farTop, t > 0.5),
          texts: t > 0.5 ? [] : wheelTexts(wf, z.far),
          markers: [{ pos: pos(z.far), color: ANT, r: 8 }],
        }),
      },
      // ---- scene 4: decision (the 30 iterations, then the new plan)
      {
        duration: 8000, view: BREAK_VIEW, strategy: s,
        caption: (t) => {
          const x = sn[Math.min(sn.length - 1, Math.floor(clamp01(t / 0.8) * sn.length))];
          return (<>
            <b style={{ color }}>{info.label} — decision.</b> 58 ants × <b>{br.budget} iterations</b>, all using these wheels, starting from the old route (cleaned by 2-opt).
            <span className="cap-stat">iteration {x.iter} · rest of the trip {fmtKm(x.best)}</span>
            {t > 0.85 && <span className="cap-stat">new plan: <b>{fmtKm(data.km)}</b> (Keep: {fmtKm(keepKm)}, −{fmtKm(keepKm - data.km)})</span>}
          </>);
        },
        layers: (t) => {
          const x = sn[Math.min(sn.length - 1, Math.floor(clamp01(t / 0.8) * sn.length))];
          return t <= 0.85
            ? { ...stoppedBase, pher: x.pher, roads: brokenRoads }
            : { ...stoppedBase, roads: [...br.strategies.keep.roads.map((id) => ({ id, color: "#8a94a6", weight: 2, opacity: 0.5 })),
                                        ...data.roads.map((id) => ({ id, color, weight: 3.5 })), ...brokenRoads] };
        },
      },
      // ---- scene 5: act
      actBeat(s, null),
    ];
  };
  const ch6 = {
    id: "strategies", title: "Choose a strategy",
    beats: [{
      duration: 0, view: BREAK_VIEW, picker: true,
      caption: () => (<>
        The truck stops in <b>{name(br.here)}</b>. <b>{br.n_left} cities</b> left. The ants must re-plan.
        <b> What should they do with their memory (the pheromone)?</b> Choose a strategy:
      </>),
      layers: () => ({ ...stoppedBase, pher: br.pher_before, roads: brokenRoads }),
    }],
    strategyBeats,
  };

  // ======================================================================= 7 the answer
  const ch7 = {
    id: "answer", title: "The answer",
    beats: [{
      duration: 0, view: ALL, answer: true,
      caption: () => (<>
        This was <b>one example</b>. The proof comes from <b>~1,000 runs + statistics</b> (step 5):
        <ul className="cap-list">
          <li><b>Re-planning is worth it:</b> not re-planning costs +1 to +6% km per disruption (up to +24%).</li>
          <li><b style={{ color: STRATEGY_INFO.reuse.color }}>Reuse</b> gets <b>stuck</b> (stagnation): the colony is "too sure" of its old route. Significantly worse in 5 of 7 tests.</li>
          <li><b style={{ color: STRATEGY_INFO.restart.color }}>Restart</b> and <b style={{ color: STRATEGY_INFO.smooth.color }}>Smooth</b> are the best (statistically tied). Smooth is the safest compromise.</li>
          <li>For a <b>small</b> disruption (1 road), the choice doesn't matter.</li>
        </ul>
      </>),
      layers: () => ({ pher: colony.snaps[colony.snaps.length - 1].pher, cityStyle: homeStyle }),
    }],
  };

  return [ch1, ch2, ch3, ch4, ch5, ch6, ch7];
}

const NEAR_TEXT = {
  restart: (d) => <>No memory left: only <b>distance</b> counts. {d.better} is now the closest good choice: <b>{d.pNew}</b>. {d.old}, now {d.kmNow} km away, only {d.pOld}. ✅ Not fooled.</>,
  reuse: (d) => <>Its old habit still says <b>{d.old}</b>: <b>{d.pOld}</b> — but the direct road is <b>closed</b>: {d.old} is now <b>{d.kmNow} km</b> away (it was {d.kmBefore} km)! ❌ The ant is <b>fooled by its memory</b>. ({d.better}: {d.pNew})</>,
  local: (d) => <>{d.city} touches the closed road, so its memory was <b>erased here</b>: the same wheel as Restart — {d.better} <b>{d.pNew}</b>, {d.old} {d.pOld}. ✅ Not fooled.</>,
  smooth: (d) => <>Half of the habit remains: {d.old} {d.pOld}, {d.better} <b>{d.pNew}</b>. ⚠️ Much less fooled than Reuse, but the old habit still pulls a little.</>,
};
const FAR_TEXT = {
  restart: (habit, p) => <>The good habit is <b>lost</b> ❌: {habit} only {p}. The ants must learn it again.</>,
  reuse: (habit, p) => <>The good habit is <b>kept</b> ✅: {habit} {p}.</>,
  local: (habit, p) => <>Mostly <b>kept</b> ✅: {habit} {p}. (A few of this city's pairs touch the broken area, so they were partly erased.)</>,
  smooth: (habit, p) => <>Half of the good habit is kept ⚠️: {habit} {p}.</>,
};

// memory bars: before (t < 0.45) -> after (animated)
function MemBars({ rows, t }) {
  const k = clamp01((t - 0.45) / 0.25);
  return (
    <span className="mem-bars">
      {rows.map((r) => {
        const v = r.before + (r.after - r.before) * k;
        return (
          <span key={r.label} className="mem-row">
            <span className="mem-label">{r.label}</span>
            <span className="mem-bar"><span style={{ width: `${Math.max(2, v * 100)}%` }} /></span>
            <span className="mono mem-val">{Math.round(r.before * 100)}% → {t > 0.45 ? `${Math.round(r.after * 100)}%` : "?"}</span>
          </span>
        );
      })}
    </span>
  );
}

const STRATEGY_LONG = {
  restart: <>forget <b>everything</b>. All pheromone is reset to the same value → the ants <b>explore from zero</b>. Watch the memory disappear.</>,
  reuse: <>keep <b>all</b> the pheromone. The ants trust their old memory… even where it's now wrong.</>,
  local: <>forget only <b>around the broken roads</b> (their cities and the neighbour cities). Keep the memory elsewhere.</>,
  smooth: <>forget <b>half</b> of everything: all pheromone moves halfway back to the start value. Keep the direction, explore again.</>,
};

function MiniCurve({ history, upto }) {
  const h = history.slice(0, upto);
  if (h.length < 2) return null;
  const W = 260, H = 46, lo = Math.min(...history), hi = Math.max(...history);
  const x = (k) => (k / (history.length - 1)) * W, y = (v) => H - ((v - lo) / (hi - lo || 1)) * H;
  return (
    <svg className="mini-curve" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-label="best tour length per iteration">
      <polyline points={h.map((v, k) => `${x(k)},${y(v)}`).join(" ")} fill="none" stroke={CYAN} strokeWidth="2" />
    </svg>
  );
}

// The roulette wheel: one slice per city, slice size = its chance. The 5 most likely
// cities get their own slice, all the others share one grey slice.
// t in (0, 0.5]: spinning (slows down);  t > 0.5: stopped on `chosen` (under the arrow).
const WHEEL_COLORS = ["#ff8a3d", "#5ce1ff", "#c08cff", "#3ddc97", "#ffd166"];
function Wheel({ probs, chosen, t, name }) {
  const R = 54, C = 60;
  const top = probs.slice(0, 5);
  const rest = probs.slice(5).reduce((s, q) => s + q[1], 0);
  const slices = [...top.map(([c, p], k) => ({ c, p, color: WHEEL_COLORS[k], label: name(c) })),
                  ...(rest > 0 ? [{ c: null, p: rest, color: "#3a4357", label: "others" }] : [])];
  let a = 0;
  for (const sl of slices) { sl.a0 = a; a += sl.p * 360; sl.a1 = a; }
  // where must the wheel stop? the chosen slice's middle must come under the arrow (top)
  let rot = 0;
  if (chosen != null) {
    const sl = slices.find((x) => x.c === chosen) || slices[slices.length - 1];
    const target = 5 * 360 + (360 - (sl.a0 + sl.a1) / 2);
    const s = clamp01(t / 0.5);
    rot = target * (1 - Math.pow(1 - s, 3));          // ease-out: fast, then slower
  }
  const pt = (deg, r) => [C + r * Math.sin((deg * Math.PI) / 180), C - r * Math.cos((deg * Math.PI) / 180)];
  const arc = (a0, a1) => {
    if (a1 - a0 >= 359.99) return `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R} Z`;
    const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R);
    return `M ${C} ${C} L ${x0} ${y0} A ${R} ${R} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1} Z`;
  };
  const stopped = chosen != null && t > 0.5;
  return (
    <svg className="wheel" width="120" height="124" viewBox="0 -4 120 124" aria-label="roulette wheel">
      <g transform={`rotate(${rot} ${C} ${C})`}>
        {slices.map((sl, k) => (
          <path key={k} d={arc(sl.a0, sl.a1)} fill={sl.color} stroke="#0b0f17" strokeWidth="1.5"
            opacity={stopped && sl.c !== chosen && !(sl.c === null && !top.some((q) => q[0] === chosen)) ? 0.35 : 1} />
        ))}
        {slices.filter((sl) => sl.p > 0.08).map((sl, k) => {
          const [x, y] = pt((sl.a0 + sl.a1) / 2, R * 0.62);
          return <text key={k} x={x} y={y} className="wheel-label" textAnchor="middle" dominantBaseline="middle">{pct(sl.p)}</text>;
        })}
      </g>
      <circle cx={C} cy={C} r="6" fill="#0b0f17" stroke="#e8ecf4" strokeWidth="1.5" />
      <path d={`M ${C - 7} -3 L ${C + 7} -3 L ${C} 10 Z`} fill="#ffffff" stroke="#0b0f17" strokeWidth="1" />
    </svg>
  );
}
