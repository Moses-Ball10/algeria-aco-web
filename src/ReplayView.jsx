import { useEffect, useState } from "react";
import { useReplay } from "./useReplay.js";
import MapView from "./components/MapView.jsx";
import Leaderboard from "./components/Leaderboard.jsx";
import Convergence from "./components/Convergence.jsx";
import EventLog from "./components/EventLog.jsx";
import { STRATEGY_INFO } from "./strategies.js";

// Tab 2 (static version): replay of a race recorded with the real Python engine.
export default function ReplayView({ network }) {
  const [races, setRaces] = useState([]);
  const [scenario, setScenario] = useState("medium");
  const replay = useReplay(scenario);
  const { state } = replay;
  const [focusNonce, setFocusNonce] = useState(0);
  const select = (s) => { replay.setShow(s); setFocusNonce((n) => n + 1); };

  useEffect(() => { fetch("/data/races.json").then((r) => r.json()).then(setRaces); }, []);

  if (!state) return <div className="loading">Loading the recorded race…</div>;

  return (
    <main className="layout">
      <section className="map-wrap">
        <MapView network={network} state={state} send={null} focusNonce={focusNonce} />
        {state.phase === "finished" && <Finish state={state} />}
      </section>
      <aside className="side">
        <ReplayControls races={races} scenario={scenario} setScenario={setScenario} replay={replay} />
        <Leaderboard state={state} onSelect={select} />
        <Convergence state={state} />
        <EventLog log={state.log} />
      </aside>
    </main>
  );
}

function ReplayControls({ races, scenario, setScenario, replay }) {
  const { frame, total, playing, setPlaying, speed, setSpeed, setFrame, state } = replay;
  const sc = races.find((r) => r.id === scenario);
  const seconds = (x) => `${Math.floor(x / 600)}:${String(Math.floor((x / 10) % 60)).padStart(2, "0")}`;
  return (
    <div className="card">
      <div className="card-head">
        <h3>Recorded race</h3>
        <span className="mono muted">{state.phase === "planning" ? "planning…" : state.phase}</span>
      </div>
      <div className="chips">
        {races.map((r) => (
          <button key={r.id} className={`chip ${r.id === scenario ? "on" : ""}`} style={{ "--c": "#ffb347" }}
            onClick={() => setScenario(r.id)}>{r.title}</button>
        ))}
      </div>
      {sc && <p className="muted small">{sc.text} One example recorded with the real engine — the proof is in the <b>Results</b> tab.</p>}
      <div className="btn-row">
        <button className="btn primary" onClick={() => {
          if (frame >= total - 1) setFrame(0);
          setPlaying(!playing);
        }}>{playing ? "❚❚ Pause" : frame >= total - 1 ? "⟲ Replay" : "▶ Play"}</button>
        {[1, 2, 4, 8].map((x) => (
          <button key={x} className={`btn ${speed === x ? "" : "ghost"}`} onClick={() => setSpeed(x)}>×{x}</button>
        ))}
      </div>
      <label className="row">
        <span>Time</span>
        <input type="range" min="0" max={Math.max(0, total - 1)} value={frame}
          onChange={(e) => setFrame(+e.target.value)} />
        <span className="mono muted">{seconds(frame)} / {seconds(total)}</span>
      </label>
      <p className="muted small" style={{ marginTop: 8 }}>Click a truck below to follow it.</p>
    </div>
  );
}

function Finish({ state }) {
  const ranking = [...state.trucks].sort((a, b) => a.driven - b.driven);
  const best = ranking[0]?.driven || 1;
  return (
    <div className="finish">
      <h2>Back in Alger</h2>
      <ol>
        {ranking.map((t) => (
          <li key={t.strategy}>
            <span className="dot" style={{ background: STRATEGY_INFO[t.strategy].color }} />
            <b>{t.strategy}</b>
            <span className="mono">{t.driven.toLocaleString("en-US")} km</span>
            <span className="mono muted">{t.driven === best ? "best" : `+${(100 * (t.driven / best - 1)).toFixed(2)}%`}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
