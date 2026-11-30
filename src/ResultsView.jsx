import { STRATEGY_INFO } from "./strategies.js";

// Tab 3 (static version): the PROOF — step 5 of the project (~1,000 re-planning runs + statistics).
// Numbers come from algeria-aco/docs/05-experiments.md; charts from algeria-aco/docs/results/.
const S = (k) => <b style={{ color: STRATEGY_INFO[k].color }}>{STRATEGY_INFO[k].label}</b>;

export default function ResultsView() {
  return (
    <main className="results-page">
      <div className="results-inner">
        <header className="res-hero">
          <span className="cap-chapter mono">Step 5</span>
          <h2>Restart or reuse the pheromone? The answer.</h2>
          <p className="muted">
            ~1,000 re-planning runs with the real engine, every strategy facing <b>exactly the same</b> broken roads.
            Differences are tested with the <b>Friedman</b> test and <b>Wilcoxon</b> tests (Holm-corrected): p &lt; 0.05 means
            "less than 5% chance it's luck".
          </p>
        </header>

        <section className="res-grid">
          <Stat big="+3.0%" label="extra km on a full trip if the truck does not re-plan" note="up to +24% for a single big disruption" />
          <Stat big="5 / 7" label="test situations where Reuse is significantly worse than the best" note="stagnation: the colony is too sure of its old route" />
          <Stat big="0 / 7" label="situations where Restart or Smooth are significantly worse than the best" note="they are statistically tied" />
        </section>

        <section className="res-card">
          <h3>1. Re-planning is clearly worth it</h3>
          <table className="res-table">
            <thead><tr><th>broken roads</th><th>extra km if we don't re-plan (mean)</th><th>worst case</th></tr></thead>
            <tbody>
              <tr><td>1</td><td>+0.8%</td><td>+7.4%</td></tr>
              <tr><td>3</td><td>+3.3%</td><td>+17.7%</td></tr>
              <tr><td>6</td><td>+6.2%</td><td>+24.1%</td></tr>
            </tbody>
          </table>
        </section>

        <section className="res-card">
          <h3>2. One disruption: % above the best route, by number of re-planning iterations</h3>
          <img src="/results/A_curves.png" alt="Gap to the best route for each strategy, after 1, 5, 10, 30 and 100 iterations, for 1, 3 and 6 broken roads" />
          <p>For a <b>small</b> disruption the choice doesn't matter. For <b>3 or 6</b> roads, {S("reuse")} is significantly worse —
            even with little time — while {S("restart")} and {S("smooth")} are the best.</p>
        </section>

        <section className="res-card">
          <h3>3. Why Reuse loses: stagnation</h3>
          <img src="/results/C_training.png" alt="Gap to the best route with weak (30 iterations) and strong (300 iterations) initial pheromone" />
          <p>With a <b>weakly</b> trained colony (30 iterations), {S("reuse")} is fine (0.10%). With a <b>strongly</b> trained one
            (300 iterations), it is <b>5× worse</b> (0.50%): the ants can't leave their old route anymore. {S("restart")} and {S("smooth")} are not affected.
            <span className="muted"> (That's also why, in the recorded races — colony trained 150 iterations — Reuse sometimes does fine.)</span></p>
        </section>

        <section className="res-card">
          <h3>4. Full trip with 3 disruptions (40 scenarios)</h3>
          <img src="/results/B_full_trip.png" alt="Box plot of extra km per strategy over 40 full trips" />
          <table className="res-table">
            <thead><tr><th></th>{["restart", "smooth", "local", "reuse", "keep"].map((k) => <th key={k}>{S(k)}</th>)}</tr></thead>
            <tbody>
              <tr><td>% more km than the best</td><td><b>0.11%</b></td><td>0.17%</td><td>0.37% ✱</td><td>0.53% ✱</td><td>3.04% ✱</td></tr>
              <tr><td>average total</td><td><b>14,107 km</b></td><td>14,115</td><td>14,143</td><td>14,166</td><td>14,519</td></tr>
            </tbody>
          </table>
          <p className="muted small">✱ significantly worse than Restart (p &lt; 0.05). Restart vs Smooth: p = 0.57, no real difference.</p>
        </section>

        <section className="res-card answer">
          <h3>The answer</h3>
          <ol>
            <li><b>Never ignore the disruption:</b> re-planning saves 1–6% km per disruption (up to 24%).</li>
            <li><b>Don't reuse the pheromone as it is:</b> a well-trained colony is "too sure" of its old route and gets stuck.</li>
            <li>{S("restart")} (keeping the old route as a starting point) and {S("smooth")} (forget half) are the best. Smooth is the safest compromise.</li>
            <li>For a <b>small</b> disruption, the choice doesn't matter.</li>
          </ol>
          <p className="muted small">Limits: small problem (≤ 57 cities), distances in km (not time), random disruptions, one set of MMAS settings (α = 1, β = 3, ρ = 0.02).</p>
        </section>
      </div>
    </main>
  );
}

function Stat({ big, label, note }) {
  return (
    <div className="res-stat">
      <div className="res-big mono">{big}</div>
      <div>{label}</div>
      <div className="muted small">{note}</div>
    </div>
  );
}
