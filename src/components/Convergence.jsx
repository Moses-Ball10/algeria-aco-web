import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { STRATEGY_INFO } from "../strategies.js";

// Learning curve: during planning, the best tour length per iteration;
// while driving, the last re-planning of each truck (remaining km per iteration).
export default function Convergence({ state }) {
  let data = [], lines = [], title = "Learning curve";

  if (state.phase === "planning" && state.planning?.history?.length) {
    data = state.planning.history.map((v, k) => ({ it: k * 3 + 1, plan: v }));
    lines = [{ key: "plan", color: "#ffb347" }];
    title = "Planning: best tour length";
  } else {
    const curves = state.trucks.filter((t) => t.curve && t.curve.length > 1);
    if (curves.length === 0) {
      return (
        <div className="card">
          <h3>{title}</h3>
          <p className="muted small">The re-planning curves of each truck will appear here after a road breaks.</p>
        </div>
      );
    }
    const n = Math.max(...curves.map((t) => t.curve.length));
    data = Array.from({ length: n }, (_, k) => {
      const row = { it: k };
      curves.forEach((t) => { if (k < t.curve.length) row[t.strategy] = t.curve[k]; });
      return row;
    });
    lines = curves.map((t) => ({ key: t.strategy, color: STRATEGY_INFO[t.strategy].color }));
    title = "Last re-planning: km left";
  }

  return (
    <div className="card">
      <h3>{title}</h3>
      <div className="chart">
        <ResponsiveContainer width="100%" height={170}>
          <LineChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#ffffff12" />
            <XAxis dataKey="it" stroke="#7d8799" fontSize={11} tickLine={false} />
            <YAxis stroke="#7d8799" fontSize={11} tickLine={false} width={52} domain={["dataMin - 30", "dataMax + 30"]}
              tickFormatter={(v) => `${(v / 1000).toFixed(1)}k`} />
            <Tooltip contentStyle={{ background: "#121826", border: "1px solid #2a3346", fontSize: 12 }}
              formatter={(v) => `${Math.round(v).toLocaleString("en-US")} km`} labelFormatter={(l) => `iteration ${l}`} />
            {lines.map((l) => (
              <Line key={l.key} dataKey={l.key} stroke={l.color} strokeWidth={2} dot={false} isAnimationActive={false} type="stepAfter" />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
