import { STRATEGY_INFO, fmtKm } from "../strategies.js";

// One card per truck. Sorted by expected total (driven + remaining).
// Click a card to see THAT colony's pheromone and route on the map.
export default function Leaderboard({ state, onSelect }) {
  if (state.trucks.length === 0) {
    return (
      <div className="card intro">
        <h3>How it works</h3>
        <p>1. The ants plan a tour of the 58 wilayas, starting from Alger. Watch the <b className="hl">pheromone</b> gather on the best roads.</p>
        <p>2. One truck per strategy leaves with <b>the same plan</b>.</p>
        <p>3. Roads break during the trip. At its next city, each truck <b>stops, thinks</b> and re-plans with its own strategy.</p>
        <p>4. Who comes back to Alger with the fewest km?</p>
      </div>
    );
  }
  const rows = [...state.trucks].sort((a, b) => a.driven + a.remaining - (b.driven + b.remaining));
  const best = rows[0].driven + rows[0].remaining;
  return (
    <div className="card">
      <div className="card-head"><h3>Trucks</h3><span className="muted">click one to follow it</span></div>
      <div className="trucks">
        {rows.map((t, k) => {
          const info = STRATEGY_INFO[t.strategy];
          const total = t.driven + t.remaining;
          return (
            <button key={t.strategy} className={`truck ${state.show === t.strategy ? "sel" : ""}`}
              style={{ "--c": info.color }} onClick={() => onSelect(t.strategy)}>
              <span className="rank mono">{k + 1}</span>
              <span className="truck-main">
                <span className="truck-name">{info.label} <Status t={t} budget={state.budget} /></span>
                <span className="muted small">{info.text}</span>
                <span className="bar"><span style={{ width: `${(100 * t.visited) / 58}%` }} /></span>
              </span>
              <span className="truck-num mono">
                <b>{fmtKm(total)}</b>
                <span className="muted small">{total === best ? "leader" : `+${(100 * (total / best - 1)).toFixed(2)}%`}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Status({ t, budget }) {
  if (t.status === "replanning") {
    const step = t.think ? t.think.steps[t.think.k] : "thinking";
    const label = { broken: "stopped", memory: "memory", thinking: `thinking ${t.iter}/${budget}`, decision: "decision", keep: "no re-plan" }[step];
    return <span className="badge think">🧠 {label}</span>;
  }
  if (t.status === "done") return <span className="badge done">home</span>;
  return <span className="badge">{t.visited}/58</span>;
}
