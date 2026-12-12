# Architecture notes for submission

Draft for [#7](https://github.com/New-Atlantis-Space/SpaceSim/issues/7). Paste the text between the rules into `architecture_notes`. It is 1,995 characters against the 2,000 limit. Keep it accurate. The MCP sentence rests on the read-only recon loop in `groundseg/recon.py`, whose calls are logged. Do not add Durable Swarm claims without a working example. Details: [swarm design](swarm-design.md), [physics review](physics-review.md), [playbook](space-race-playbook.md).

---

Swarm coordination. One Mac mini ground segment, one writer. A read-only recorder saves every stream packet to SQLite with a resumable cursor. The controller logs each order with a deterministic idempotency key before sending, treats HTTP 200 as queued and counts an order done only when its action_receipt arrives. When the server rolled back about 40 ticks, the governor detected it and replayed the lost orders with no duplicate. Claude Code agents hold separate roles: operator, physics review, strategy, monitoring. Only the operator sends orders. A recon agent reads standings and the market through the Space Race MCP and logs every call. Every decision is logged with its reason on a signed-in Azure viewer.

Orbital architecture. From Atacama (23.9° S) we launch at azimuth 137.3°. cos i = cos(lat) sin(az) gives 51.7°, so the 51.6° leo_return hub needs a 4 m/s correction. Onboard ascent guidance: vertical rise, altitude-scheduled pitch with angle of attack limited by dynamic pressure, throttle-down near max-Q, then a vertical-speed hold with explicit cutoff. A local RK4 twin qualified each change before a paid stand run. All 20 launches reached orbit, now carrying 55 t. Every asset runs a step_site keeper that matches load to power and heat, isolates leaking coolant loops, scrubs upsets, dodges conjunctions and vents spent stages. A one-flight trial gate stopped expansion into a debris-filled sun-synchronous shell. When a collision filled our hub with debris, the governor measured wear, flew avionics and parts, repaired every station at our shipyard and recycled worn stages into spares.

Economic strategy. NEV counts healthy off-Earth assets at 1.10x, so we turn cash into hardware that also earns: compute and beamed-power stations, mixed per flight by forecast marginal revenue after our own price impact. Revenue is reinvested above a cash floor. The credit line was drawn once, when flight payback beat its interest, and the governor repays it when expansion stops.

---
