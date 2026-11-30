"""
Export everything the STATIC website needs, using the real Python engine of ../algeria-aco.

  public/data/network.json        cities + roads (the map)
  public/data/story.json          the guided story (same data as /api/story)
  public/data/race-small.json     a race recorded frame by frame: 1 broken road
  public/data/race-medium.json    3 broken roads
  public/data/race-big.json       6 broken roads (two events of 3)

The website then PLAYS these recordings like a live view (no server needed).

Run (from this folder), with the Python of the main project:
    ../algeria-aco/.venv/bin/python tools/export_data.py
"""
import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
ENGINE = HERE.parent / "algeria-aco"
sys.path.insert(0, str(ENGINE))

from backend.simulation import Simulation          # noqa: E402
from backend.story import build_story              # noqa: E402
from engine.dynamic import STRATEGIES              # noqa: E402

OUT = HERE / "public" / "data"
STRIDE = 2        # keep 1 frame out of 2 (1 recorded frame = 0.1 s of race)
PHER_EVERY = 6    # pheromone snapshot every 6 recorded frames
STATUS = {"driving": 0, "replanning": 1, "done": 2}

SCENARIOS = [
    {"id": "small", "title": "Small disruption", "text": "1 road breaks during the trip.",
     "seed": 11, "events": [(300, 1)]},
    {"id": "medium", "title": "Medium disruption", "text": "3 roads break at the same time.",
     "seed": 114, "events": [(300, 3)]},
    {"id": "big", "title": "Big disruption", "text": "3 roads break, then 3 more later.",
     "seed": 211, "events": [(300, 3), (1300, 3)]},
]


def dump(name, data):
    path = OUT / name
    path.write_text(json.dumps(data, separators=(",", ":")))
    print(f"  {name:20s} {path.stat().st_size / 1024:8.0f} KB")


def record(sc):
    sim = Simulation()
    sim.start(strategies=STRATEGIES, budget=30, plan_iters=150, seed=sc["seed"])
    sim.speed = 5.0
    rec = {"id": sc["id"], "title": sc["title"], "text": sc["text"], "stride": STRIDE, "tick": 0.05,
           "budget": sim.budget, "plan_iters": sim.plan_iters, "strategies": sim.strategies,
           "frames": [], "planning": {"route": []}, "pher": {"base": []},
           "versions": {s: [] for s in sim.strategies}, "episodes": {s: [] for s in sim.strategies},
           "roads": [], "log": []}
    events = sorted(sc["events"])
    last_version, last_think, last_roads, n_log = {}, {}, None, 0
    tick = driving_ticks = 0
    while sim.phase != "finished" and tick < 30000:
        if sim.phase == "driving":
            while events and driving_ticks >= events[0][0]:
                sim.random_disruption(events.pop(0)[1])
            driving_ticks += 1
        sim.tick()
        tick += 1
        if tick % STRIDE:
            continue
        f = len(rec["frames"])
        frame = {"p": sim.phase[0]}                                  # p = planning / driving / finished
        if sim.phase == "planning":
            frame["pl"] = [sim.base.iteration, round(sim.base.best_len)]
            if f % 8 == 0:
                rec["planning"]["route"].append([f, sorted(sim.road_index[r] for r in sim.graph.roads_used(sim.base.best_path))])
        trucks = []
        for t in sim.trucks:
            s = t.strategy
            if last_version.get(s) != t.version:                     # plan / route changed
                last_version[s] = t.version
                rec["versions"][s].append([f, t.plan, t.roads_ahead()])
            th = t.think
            if th is not None and last_think.get(s) is not th:      # a new thinking episode starts
                last_think[s] = th
                rec["episodes"][s].append({"f": f, "steps": th["steps"], "closed": th["closed"],
                                           "city": th["city"], "before": th["before"], "after": None, "curve": []})
            if th is not None:
                ep = rec["episodes"][s][-1]
                ep["after"] = th["after"]
                ep["curve"] = [round(x) for x in t.curve]
            trucks.append([round(t.position()[0], 4), round(t.position()[1], 4), STATUS[t.status],
                           round(t.driven), round(t.remaining_km()), t.pos, t.replan_iter,
                           -1 if th is None else th["k"],
                           0 if th is None else round(th["t"] / _steps(th), 2),
                           None if th is None else th.get("best")])
        frame["tr"] = trucks
        rec["frames"].append(frame)
        roads = sim.state()["roads"]
        if roads != last_roads:
            last_roads = roads
            rec["roads"].append([f, roads])
        if len(sim.log_lines) and sim.log_lines[-1] is not None:
            new = [l for l in sim.log_lines if l["t"] > n_log]
            for l in new:
                rec["log"].append([f, l["text"]])
            if new:
                n_log = new[-1]["t"]
        if f % PHER_EVERY == 0:
            if sim.phase == "planning" or not sim.trucks:
                rec["pher"]["base"].append([f, sim.spread_pheromone(sim.base.tau)])
            else:
                for t in sim.trucks:
                    rec["pher"].setdefault(t.strategy, []).append([f, sim.spread_pheromone(t.colony.tau)])
    rec["planning"]["history"] = [round(x) for x in sim.base.history]
    rec["result"] = {t.strategy: round(t.driven) for t in sim.trucks}
    return rec


def _steps(th):
    from backend.simulation import THINK_STEPS
    return THINK_STEPS[th["steps"][th["k"]]]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    dump("network.json", Simulation().network())
    dump("story.json", build_story())
    index = []
    for sc in SCENARIOS:
        rec = record(sc)
        dump(f"race-{sc['id']}.json", rec)
        index.append({"id": sc["id"], "title": sc["title"], "text": sc["text"], "result": rec["result"]})
        print("     result:", rec["result"])
    dump("races.json", index)
    print(f"done in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
