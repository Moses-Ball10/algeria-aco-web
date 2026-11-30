import { useEffect, useState } from "react";
import StoryView from "./story/StoryView.jsx";
import ReplayView from "./ReplayView.jsx";
import ResultsView from "./ResultsView.jsx";
import ErrorBoundary from "./ErrorBoundary.jsx";

// STATIC version of the simulator: no Python server.
// All data is pre-computed by tools/export_data.py into public/data/.
//   1. Guided story  : the project explained step by step
//   2. Race replay   : races recorded with the real engine, played like a live view
//   3. Results       : the proof (step 5: ~1,000 runs + statistics)
const TABS = [["story", "1 · Guided story"], ["replay", "2 · Race replay"], ["results", "3 · Results"]];

export default function App() {
  const [network, setNetwork] = useState(null);
  const [tab, setTab] = useState("story");
  const [resets, setResets] = useState(0);

  useEffect(() => {
    fetch("/data/network.json").then((r) => r.json()).then(setNetwork);
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden>◆</span>
          <div>
            <h1>Ant Colony Tour of Algeria</h1>
            <p>58 wilayas · roads break during the trip · restart or reuse the pheromone?</p>
          </div>
        </div>
        <nav className="tabs" role="tablist">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""}
              onClick={() => setTab(id)}>{label}</button>
          ))}
        </nav>
      </header>

      {!network ? (
        <div className="loading">Loading the map…</div>
      ) : (
        <ErrorBoundary key={`${tab}-${resets}`} onReset={() => setResets((r) => r + 1)}>
          {tab === "story" && <StoryView network={network} onRace={() => setTab("replay")} />}
          {tab === "replay" && <ReplayView network={network} />}
          {tab === "results" && <ResultsView />}
        </ErrorBoundary>
      )}
    </div>
  );
}
