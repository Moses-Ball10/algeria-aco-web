import { useEffect, useMemo, useRef, useState } from "react";
import StoryMap from "./StoryMap.jsx";
import { buildChapters } from "./chapters.jsx";
import { STRATEGY_INFO, fmtKm } from "../strategies.js";

// Tab 1: the guided story. Plays chapter by chapter; each beat shows its caption
// ON TOP of the map while its animation runs. Next / Back move between beats.
export default function StoryView({ network, onRace }) {
  const [story, setStory] = useState(null);
  const [ch, setCh] = useState(0);
  const [beat, setBeat] = useState(0);
  const [strategy, setStrategy] = useState(null);
  const [tried, setTried] = useState({});
  const [t, setT] = useState(0);
  const [run, setRun] = useState(0); // +1 = replay
  const [playing, setPlaying] = useState(false); // each step waits for "Start"
  const [sub, setSub] = useState(0);              // steps with inner decisions (chapter 3): how many are done
  const raf = useRef();

  useEffect(() => {
    fetch("/data/story.json").then((r) => r.json()).then(setStory);
  }, []);

  const chapters = useMemo(() => (story ? buildChapters(story, network) : []), [story, network]);
  const beatsOf = (k) => {
    const c = chapters[k];
    if (!c) return [];
    return c.strategyBeats && strategy ? [...c.beats, ...c.strategyBeats(strategy)] : c.beats;
  };
  const beats = beatsOf(ch);
  const current = beats[beat];

  // ---- animation clock: t goes from 0 to 1 during `duration`, only after "Start"
  useEffect(() => {
    if (!current) return;
    if (!current.duration) { setT(1); return; }
    if (!playing) { setT(0); return; }   // waiting for the user to press Start
    const start = performance.now();
    const loop = (now) => {
      // the frame timestamp `now` can be a few ms EARLIER than `start`: keep x in [0, 1]
      // (a negative x made the ant's step number -1 and crashed the page)
      const x = Math.max(0, Math.min(1, (now - start) / current.duration));
      setT(x);
      if (x < 1) raf.current = requestAnimationFrame(loop);
    };
    setT(0);
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [ch, beat, strategy, run, story, playing]);

  // a step with inner decisions: when one decision's animation ends, go to the next decision
  // and wait again for the button
  useEffect(() => {
    if (current?.subs && playing && t >= 1) {
      setSub((s) => s + 1);
      setPlaying(false);
      setT(0);
    }
  }, [current, playing, t]);

  // remember the result of each strategy once its final beat is reached
  useEffect(() => {
    if (current?.final && current.strategy && t >= 1) {
      setTried((old) => (old[current.strategy] ? old : { ...old, [current.strategy]: story.break.strategies[current.strategy].km }));
    }
  }, [current, t]);

  const go = (c, b) => {
    setCh(c); setBeat(b); setPlaying(false); setSub(0);
    beatsOf(c)[b]?.onEnter?.();          // e.g. chapter 3: a new random ant
  };
  const start = () => {
    if (current?.subs && (playing || sub >= current.subs)) return;  // one decision at a time
    if (current?.subs) current.onSubStart?.(sub);  // e.g. chapter 3: spin the wheel NOW (random)
    setPlaying(true); setRun((r) => r + 1);
  };
  const next = () => {
    if (current?.picker && !strategy) return;
    if (beat < beats.length - 1) go(ch, beat + 1);
    else if (ch < chapters.length - 1) go(ch + 1, 0);
  };
  const back = () => {
    if (beat > 0) go(ch, beat - 1);
    else if (ch > 0) go(ch - 1, beatsOf(ch - 1).length - 1);
  };
  const pick = (s) => { setStrategy(s); go(5, 1); };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") back();
      if (e.key === " " && current?.duration > 0) { e.preventDefault(); start(); }  // space = Start / Replay
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!story) return <div className="loading">Preparing the story (the ants are computing it)…</div>;

  const tt = Math.max(0, Math.min(1, t));   // safety: chapters always get 0 <= t <= 1
  const layers = current.layers(tt, sub);
  const isLast = ch === chapters.length - 1;
  const waiting = current.duration > 0 && !playing && !current.subs;   // step ready, not started yet
  const subsDone = current.subs && sub >= current.subs;

  return (
    <main className="story">
      <StoryMap network={network} layers={layers} view={typeof current.view === "function" ? current.view(sub) : current.view} />

      <div className="caption" key={`${ch}-${beat}-${strategy}`}>
        <div className="cap-head">
          <span className="cap-chapter mono">{ch + 1} / {chapters.length}</span>
          <h2>{chapters[ch].title}</h2>
          <span className="cap-beat muted mono">{beat + 1}/{beats.length}</span>
        </div>
        <div className="cap-text">{current.caption(tt, sub)}</div>

        {current.picker && (
          <div className="pick">
            {Object.entries(STRATEGY_INFO).map(([s, info]) => (
              <button key={s} className="pick-btn" style={{ "--c": info.color }} onClick={() => pick(s)}>
                <b>{info.label}</b>
                <span>{info.text}</span>
                {tried[s] && <span className="mono tried">{fmtKm(tried[s])}</span>}
              </button>
            ))}
          </div>
        )}

        {current.final && <Results tried={tried} />}

        {current.duration > 0 && (
          <div className="cap-progress"><div style={{ width: `${t * 100}%` }} /></div>
        )}

        <div className="cap-nav">
          <button className="btn" onClick={back} disabled={ch === 0 && beat === 0}>◀ Back</button>
          {waiting && (
            <button className="btn start pulse" onClick={start} title="Start the animation (space key)">▶ Start</button>
          )}
          {current.duration > 0 && playing && !current.subs && (
            <button className="btn ghost" onClick={start} title="Play again (space key)">⟲ Replay</button>
          )}
          {current.subs && !subsDone && (
            <button className="btn start pulse" onClick={start} disabled={playing} title="Next decision (space key)">
              {current.subLabel} <span className="mono sub-count">{sub + 1}/{current.subs}</span>
            </button>
          )}
          {current.subs && sub > 0 && !playing && (
            <button className="btn ghost" onClick={() => { current.onEnter?.(); setSub(0); }} title="A new ant, from Alger">⟲ From the start</button>
          )}
          <span className="spacer" />
          {current.final && <button className="btn" onClick={() => go(5, 0)}>Try another strategy</button>}
          {current.answer && <button className="btn primary" onClick={onRace}>Open the race replay →</button>}
          {!isLast && (
            <button className={`btn ${waiting || (current.subs && !subsDone) ? "" : "primary"} ${(current.subs ? subsDone : t >= 1) ? "pulse" : ""}`} onClick={next}
              disabled={current.picker && !strategy}
              title={current.picker && !strategy ? "Choose a strategy first" : "Next (→ key)"}>
              {current.final ? "The answer ▶" : "Next ▶"}
            </button>
          )}
        </div>
      </div>

      <nav className="chapters" aria-label="chapters">
        {chapters.map((c, k) => (
          <button key={c.id} className={k === ch ? "on" : k < ch ? "done" : ""} onClick={() => go(k, 0)}>
            <span className="mono">{k + 1}</span> {c.title}
          </button>
        ))}
      </nav>
    </main>
  );
}

function Results({ tried }) {
  const rows = Object.entries(tried).sort((a, b) => a[1] - b[1]);
  if (rows.length === 0) return null;
  const best = rows[0][1];
  return (
    <div className="results">
      <div className="muted small">Strategies tried so far (rest of the trip — lower is better):</div>
      {rows.map(([s, km]) => (
        <div key={s} className="res-row" style={{ "--c": STRATEGY_INFO[s].color }}>
          <span className="res-name">{STRATEGY_INFO[s].label}</span>
          <span className="res-bar"><span style={{ width: `${Math.max(4, 100 - 900 * (km / best - 1))}%` }} /></span>
          <span className="mono">{fmtKm(km)}</span>
          <span className="mono muted">{km === best ? "best" : `+${(100 * (km / best - 1)).toFixed(1)}%`}</span>
        </div>
      ))}
    </div>
  );
}
