import { useEffect, useMemo, useRef, useState } from "react";

// Plays a race recorded by tools/export_data.py, like a live view.
// It rebuilds, for the current frame, the same "state" object the live Python server
// used to send, so the map, truck cards, thinking cloud, chart and log work unchanged.

const PHASE = { p: "planning", d: "driving", f: "finished" };
const STATUS = ["driving", "replanning", "done"];

// last entry [frame, ...data] with frame <= f (lists are sorted by frame)
function latestEntry(list, f) {
  if (!list || list.length === 0 || list[0][0] > f) return null;
  let lo = 0, hi = list.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (list[mid][0] <= f) lo = mid; else hi = mid - 1;
  }
  return list[lo];
}
const latest = (list, f) => latestEntry(list, f)?.[1] ?? null;   // for [frame, data] lists
function latestEpisode(eps, f) {
  let ep = null;
  for (const e of eps || []) { if (e.f <= f) ep = e; else break; }
  return ep;
}

export function useReplay(scenario) {
  const [rec, setRec] = useState(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [show, setShow] = useState("restart");
  const timer = useRef();

  useEffect(() => {                                   // load the recording
    setRec(null); setFrame(0); setPlaying(true);
    fetch(`/data/race-${scenario}.json`).then((r) => r.json()).then(setRec);
  }, [scenario]);

  useEffect(() => {                                   // the clock: 1 recorded frame = 0.1 s
    clearInterval(timer.current);
    if (!rec || !playing) return;
    const ms = rec.stride * rec.tick * 1000;
    timer.current = setInterval(() => {
      setFrame((f) => {
        const n = Math.min(rec.frames.length - 1, f + speed);
        if (n >= rec.frames.length - 1) setPlaying(false);
        return n;
      });
    }, ms);
    return () => clearInterval(timer.current);
  }, [rec, playing, speed]);

  const state = useMemo(() => {
    if (!rec) return null;
    const f = Math.min(frame, rec.frames.length - 1);
    const fr = rec.frames[f];
    const phase = PHASE[fr.p];
    const st = {
      phase, paused: !playing, budget: rec.budget, show,
      roads: latest(rec.roads, f) || [],
      log: rec.log.filter(([lf]) => lf <= f).slice(-25).map(([lf, text]) => ({ t: lf, text })),
      trucks: [],
    };
    if (phase === "planning") {
      const [iter, best] = fr.pl;
      st.planning = {
        iter, total: rec.plan_iters, best,
        history: rec.planning.history.slice(0, iter).filter((_, k) => k % 3 === 0),
        route: latest(rec.planning.route, f) || [],
      };
      st.pheromone = latest(rec.pher.base, f) || [];
      return st;
    }
    st.trucks = rec.strategies.map((s, i) => {
      const a = fr.tr[i];
      const [, plan, route] = latestEntry(rec.versions[s], f) || [0, null, []];   // [frame, plan, route]
      const ep = latestEpisode(rec.episodes[s], f);
      const thinking = a[7] >= 0 && ep;
      const step = thinking ? ep.steps[a[7]] : null;
      return {
        strategy: s, pos: [a[0], a[1]], status: STATUS[a[2]], driven: a[3], remaining: a[4],
        visited: a[5], iter: a[6], plan, route,
        curve: ep ? (thinking ? ep.curve.slice(0, a[6] + 1) : ep.curve) : undefined,
        think: thinking ? {
          steps: ep.steps, k: a[7], progress: a[8], closed: ep.closed, city: ep.city,
          before: ep.before, best: a[9], iter: a[6], budget: rec.budget,
          after: step === "decision" ? ep.after : null,
        } : null,
      };
    });
    st.pheromone = latest(rec.pher[show], f) || [];
    return st;
  }, [rec, frame, show, playing]);

  return {
    rec, state, frame, setFrame, playing, setPlaying, speed, setSpeed, show, setShow,
    total: rec ? rec.frames.length : 0,
  };
}
