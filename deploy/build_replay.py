"""Build replay.html: the live mission view as a static page with a time scrubber.

Usage: python3 deploy/build_replay.py [--public] [OUTPUT]   (default dist/replay.html)

--public leaves the cash balance out of the page, as the public site always has.

Reads the controller's local files under data/ (never written) and the
recorder database read-only. Direct messages from other companies are left
out, and nothing that identifies a credential or a machine is copied.
"""

import json
import re
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
ARGS = [a for a in sys.argv[1:] if a != "--public"]
PUBLIC = "--public" in sys.argv
OUT = Path(ARGS[0]) if ARGS else ROOT / "dist" / "replay.html"
FRAME_EVERY = 15  # ticks between fleet frames
NODES = {
    "earth_atacama": "Atacama pad", "earth_wenchang": "Wenchang pad", "leo_return": "400 km hub",
    "sso_polar": "Sun-synchronous", "geo_ring": "Geostationary", "meo_ring": "20,200 km ring",
    "lunar_gateway": "Lunar gateway", "eml4_shipyard": "EML4", "eml2_halo": "EML2",
}
# Pacific wall clock from tick, fitted on the decision log (residuals under 90 s).
CLOCK = (1797102059.4045956, 2.513136462110325)


def jsonl(name):
    rows = []
    for line in (DATA / name).read_text().splitlines():
        try:
            rows.append(json.loads(line))
        except ValueError:
            pass
    return rows


def clean(text, limit=320):
    text = str(text or "")
    text = re.sub(r"/Users/\S+|https?://\S+", "", text)
    return text[:limit]


def money(v):
    return f"${v:,.0f}"


db = sqlite3.connect(f"file:{DATA / 'spacerace.db'}?mode=ro", uri=True)
pulses, frames, events = [], [], []
labels, label_ix = [], {}
nodes, node_ix = [], {}
last_frame = -10**9
for tick, kind, body in db.execute("SELECT tick, kind, body FROM packets ORDER BY epoch, seq"):
    if kind == "dm_received":
        continue  # other companies' private messages stay private
    data = (json.loads(body) or {}).get("data") or {}
    if kind == "telemetry_pulse":
        pulses.append([tick, None if PUBLIC else round(data.get("cash") or 0), round(data.get("credit_debt") or 0),
                       round(data.get("orbital_compute_revenue_usd") or 0), round(data.get("beamed_power_revenue_usd") or 0)])
        if tick - last_frame >= FRAME_EVERY or tick >= 10080:
            last_frame = tick
            rows = []
            for a in data.get("assemblies") or []:
                lab = a.get("label") or a.get("assembly_id") or "?"
                if lab not in label_ix:
                    label_ix[lab] = len(labels); labels.append(lab)
                node = a.get("node_id") or "?"
                if node not in node_ix:
                    node_ix[node] = len(nodes); nodes.append(NODES.get(node, node))
                flags = (1 if a.get("in_transit") else 0) | (2 if a.get("has_fault") else 0)
                rows.append([label_ix[lab], node_ix[node], round((a.get("health") or 0) * 100), flags,
                             round(a.get("bus_temp_k") or 0)])
            if frames and frames[-1][0] == tick:
                frames[-1] = [tick, rows]
            else:
                frames.append([tick, rows])
    elif kind == "event":
        events.append([tick, clean(data.get("message"), 240), data.get("category") or "event"])
    elif kind == "flight_playback":
        events.append([tick, clean(f"{data.get('assembly_label') or 'Flight'}: {data.get('diagnostic') or ''}", 240), "flight"])
    elif kind == "order_fill":
        side = "Bought" if data.get("buyer_id") == "co-37003" else "Sold"
        events.append([tick, f"{side} {data.get('quantity', 0):g} t of {str(data.get('commodity', '')).replace('_', ' ')} "
                             f"at {money(data.get('price') or 0)}/t at {NODES.get(data.get('node_id'), data.get('node_id'))}", "order fill"])
db.close()

# Net value: public board samples, the status writer and the reconnaissance log, merged by tick.
nev = {}
for t, v in json.loads((DATA / "live_cache.json").read_text()).get("nev", []):
    nev[t] = v
for row in jsonl("history.jsonl"):
    nev[row["tick"]] = row["nev"]
ranks = []
for line in (ROOT / "logs" / "durable_recon.log").read_text().splitlines():
    m = re.match(r"tick (\d+) rank (\d+)/(\d+) nev ([\d.]+)", line)
    if m:
        t = int(m[1]); nev[t] = float(m[4])
        if not ranks or ranks[-1][0] != t:
            ranks.append([t, int(m[2]), int(m[3])])
nev_rows = [[t, round(v)] for t, v in sorted(nev.items())]

decisions = [[d.get("tick"), clean(d.get("title"), 120), clean(d.get("reason")), d.get("confidence"),
              len(d.get("action_ids") or [])] for d in jsonl("decisions.jsonl") if d.get("tick")]

merged = {}
for row in jsonl("actions.jsonl"):
    merged.setdefault(row.get("id"), {}).update(row)
actions = []
for a in merged.values():
    if not isinstance(a.get("tick_sent"), int):
        continue
    r = a.get("receipt") or {}
    actions.append([a["tick_sent"], a.get("type") or "", clean(a.get("summary"), 160),
                    round(a["cost_usd"]) if isinstance(a.get("cost_usd"), (int, float)) else None,
                    a.get("status") or "", r.get("tick"), 1 if r.get("ok") else 0, clean(r.get("summary"), 200)])
actions.sort(key=lambda a: a[0])

board = json.loads((DATA / "final_board.json").read_text())["latest"]
final = [{"rank": r["rank"], "name": r["name"], "net_value_usd": r["nev"], "is_us": r["company_id"] == "co-37003"}
         for r in board["top"]]

payload = {"public": PUBLIC, "clock": CLOCK, "pulses": pulses, "nev": nev_rows, "ranks": ranks, "frames": frames,
           "labels": labels, "nodes": nodes, "events": events, "decisions": decisions, "actions": actions,
           "final": {"tick": board["tick"], "count": board["count"], "top": final}}
blob = json.dumps(payload, separators=(",", ":")).replace("</", "<\\/")

page = (ROOT / "deploy" / "replay-template.html").read_text()
page = page.replace("/*DATA*/null", blob)
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(page)
print(f"{OUT}: {len(page) / 1e6:.2f} MB, {len(pulses)} pulses, {len(frames)} fleet frames, "
      f"{len(events)} events, {len(decisions)} decisions, {len(actions)} actions, {len(ranks)} rank samples")
