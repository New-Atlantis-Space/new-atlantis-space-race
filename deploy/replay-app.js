const D = /*DATA*/null;
if (D.public) { document.querySelector(".legend span").hidden = true; document.querySelector("#chartwrap").previousElementSibling.querySelector("h2").textContent = "Net value" }
const P = D.pulses, T0 = P[0][0], T1 = P[P.length - 1][0];
const MOMENTS = [
  [2602, "First orbit"], [3414, "Credit line drawn"], [4799, "Debris storm"], [5062, "Fleet lost"],
  [5420, "Rebuild at far nodes"], [8738, "Power ring trial"], [T1, "Match close"]];
const PHASES = [[0, "First fleet at 400 km"], [4799, "Debris storm"], [5062, "Fleet lost, cash only"],
  [5420, "Rebuild near the Moon"], [8738, "Compute plus beamed power"], [T1, "Match closed"]];
{ let best = null; D.ranks.forEach(r => { if (!best || r[1] < best[1]) best = r });
  if (best) { MOMENTS.splice(4, 0, [best[0], "Best rank #" + best[1]]); MOMENTS.sort((a, b) => a[0] - b[0]) } }

function le(rows, t, key = r => r[0]) { let lo = 0, hi = rows.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (key(rows[m]) <= t) { ans = m; lo = m + 1 } else hi = m - 1 } return ans }
const at = (rows, t) => { const i = le(rows, t); return i < 0 ? null : rows[i] };
const wall = t => new Date((D.clock[0] + D.clock[1] * t) * 1000).toLocaleTimeString("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" });
const phase = t => PHASES.filter(p => p[0] <= t).pop()[1];
// Before the first public sample the company held its starting value, so use that.
const nevAt = t => { const r = at(D.nev, t) || D.nev[0]; return r ? r[1] : null };

let cur = T1, playing = false, timer = null, pending = null, hashTimer = null;

// Browsers cap history updates (Safari throws after about 100 in 10 seconds, Chrome
// silently drops them), so the address bar follows the tick only after the scrubber
// settles, and a failure there can never stop the page from drawing.
function saveHash() { clearTimeout(hashTimer); hashTimer = setTimeout(() => {
  try { history.replaceState(null, "", "#t=" + cur) } catch (e) {} }, 400) }
// Coalesce bursts of scrubber input into one draw per animation frame.
function seek(t) { if (pending === null) requestAnimationFrame(() => { const v = pending; pending = null; show(v) }); pending = t }

function show(t, push = true) {
  cur = Math.max(T0, Math.min(T1, Math.round(t)));
  const p = at(P, cur) || P[0], [, cash, debt, comp, pow] = p, nev = nevAt(cur), rk = at(D.ranks, cur);
  $("scrub").value = cur;
  $("tick").textContent = cur.toLocaleString("en-US");
  $("clock").textContent = wall(cur) + " PT";
  $("phase").textContent = phase(cur);
  $("now").innerHTML = `<b>Tick ${cur.toLocaleString("en-US")}</b> · ${esc(wall(cur))} Pacific · ${esc(phase(cur))}`;
  if (push && !playing) saveHash();

  // KPIs
  const startNev = nevAt(T0);
  const fr = at(D.frames, cur), fleet = fr ? fr[1] : [];
  const working = fleet.filter(a => !(a[3] & 1) && D.nodes[a[1]] && !/pad$/.test(D.nodes[a[1]])).length;
  const avgH = fleet.length ? fleet.reduce((s, a) => s + a[2], 0) / fleet.length : null;
  const delta = (v, base) => v === null || base === null ? "" : `<span class="${v >= base ? "up" : "down"}">${v >= base ? "▲" : "▼"} ${money(Math.abs(v - base))}</span> since tick ${T0.toLocaleString("en-US")}`;
  $("kpis").innerHTML =
    `<div class="card kpi"><div class="mono muted">Net value</div><div class="v num">${money(nev)}</div><div class="s">${delta(nev, startNev)}</div><div class="s" style="margin-top:8px">${rk ? `Rank <b style="color:var(--ink)">#${rk[1]}</b> of ${rk[2]}` : "Rank not yet sampled"}</div></div>
     <div class="card kpi"><div class="mono muted">Cash</div><div class="v num">${cash === null ? "Private" : money(cash)}</div><div class="s">${debt >= 1000 ? `Debt ${money(debt)} · interest accruing` : "No borrowing"}</div></div>
     <div class="card kpi"><div class="mono muted">Revenue to date</div><div class="v num">${money(comp + pow)}</div><div class="s">Compute ${money(comp)} · beamed power ${money(pow)}</div></div>
     <div class="card kpi"><div class="mono muted">Assets in space</div><div class="v num">${working}<span class="muted" style="font-size:18px;font-weight:500"> / ${fleet.length}</span></div><div class="meter ${avgH === null ? "" : avgH < 50 ? "crit" : avgH < 75 ? "warn" : "ok"}"><i style="width:${avgH || 0}%"></i></div><div class="s">${avgH === null ? "Nothing flying" : "Average health " + avgH.toFixed(0) + "%"}</div></div>`;

  // Chart: the whole recorded window, with a cursor at the current tick
  const step = Math.max(1, Math.floor(P.length / 320)), hist = [];
  for (let i = 0; i < P.length; i += step) hist.push({ tick: P[i][0], cash_usd: P[i][1], debt_usd: P[i][2], net_value_usd: nevAt(P[i][0]) });
  hist.push({ tick: P[P.length - 1][0], cash_usd: P[P.length - 1][1], debt_usd: P[P.length - 1][2], net_value_usd: nevAt(T1) });
  chart(hist, null);
  if (cs) { const x = cs.x(cur).toFixed(1); const svg = $("chart");
    svg.insertAdjacentHTML("beforeend", `<line x1="${x}" x2="${x}" y1="${G.t}" y2="${G.H - G.b}" stroke="#fbb315" stroke-width="1.5"/>`);
    MOMENTS.forEach(([mt]) => { const mx = cs.x(mt).toFixed(1); svg.insertAdjacentHTML("afterbegin", `<line x1="${mx}" x2="${mx}" y1="${G.t}" y2="${G.H - G.b}" stroke="#3a465a" stroke-dasharray="2 4"/>`) });
    const hit = svg.querySelector("#hit"); svg.appendChild(hit);
    hit.onclick = ev => { const r = svg.getBoundingClientRect(), sx = (ev.clientX - r.left) / r.width * G.W; setPlay(false); show(T0 + (sx - G.l) / (G.W - G.l - G.r) * (T1 - T0)) } }

  // Fleet, grouped by node
  const by = {}; fleet.forEach(a => (by[a[1]] = by[a[1]] || []).push(a));
  const order = Object.keys(by).sort((a, b) => by[b].length - by[a].length);
  $("fleetsum").textContent = fleet.length ? `${fleet.length} assets at ${order.length} location${order.length > 1 ? "s" : ""}` : "";
  const col = h => h >= 80 ? "#0aac23" : h >= 65 ? "#7cc443" : h >= 50 ? "#fbb315" : h >= 25 ? "#f18a59" : "#dc3c3d";
  $("fleet").innerHTML = order.length ? order.map(n => { const g = by[n], h = g.reduce((s, a) => s + a[2], 0) / g.length, tr = g.filter(a => a[3] & 1).length, fl = g.filter(a => a[3] & 2).length;
    return `<div class="ship"><div class="t"><strong>${esc(D.nodes[n])}</strong>${pill(fl ? fl + " fault" + (fl > 1 ? "s" : "") : tr ? tr + " in transit" : "operating")}</div><p>${g.length} asset${g.length > 1 ? "s" : ""} · average health ${h.toFixed(0)}%</p><div class="dots">${g.map(a => `<i title="${esc(D.labels[a[0]])} · ${a[2]}% · ${a[4]} K${a[3] & 1 ? " · in transit" : ""}${a[3] & 2 ? " · fault" : ""}" style="background:${col(a[2])}${a[3] & 1 ? ";opacity:.45" : ""}"></i>`).join("")}</div></div>` }).join("")
    : `<div class="empty">Nothing in space at this tick.</div>`;

  // Decisions, actions and events up to this tick
  const dec = D.decisions.slice(0, le(D.decisions, cur) + 1).slice(-60).reverse();
  $("decisions").innerHTML = dec.length ? dec.map(x => `<div class="decision"><span class="mono">Tick ${esc(x[0])} · ${esc(wall(x[0]))}${x[3] ? ` · ${esc(x[3])} confidence` : ""}${x[4] ? ` · ${x[4]} action${x[4] > 1 ? "s" : ""}` : ""}</span><strong>${esc(x[1])}</strong><p>${esc(x[2])}</p></div>`).join("") : `<div class="empty">No decisions recorded yet.</div>`;
  const ai = le(D.actions, cur), sent = D.actions.slice(0, ai + 1);
  let conf = 0, fail = 0; sent.forEach(a => { if (a[5] !== null && a[5] <= cur) a[6] ? conf++ : fail++ });
  $("actsum").textContent = sent.length ? `${sent.length.toLocaleString("en-US")} sent · ${conf.toLocaleString("en-US")} confirmed · ${fail} failed` : "";
  $("actions").innerHTML = sent.length ? sent.slice(-120).reverse().map(a => { const got = a[5] !== null && a[5] <= cur;
    return `<tr><td class="num">${esc(a[0])}</td><td><b>${esc(a[1] || "update")}</b><small>${esc(a[2])}</small></td><td class="r num">${a[3] === null ? "–" : money(a[3])}</td><td>${pill(got ? (a[6] ? "confirmed" : "failed") : "pending")}</td><td>${got ? `${esc(a[7])}<small>tick ${esc(a[5])}</small>` : `<span class="muted">Not yet received</span>`}</td></tr>` }).join("")
    : `<tr><td colspan="5" class="empty">No actions sent yet.</td></tr>`;
  const ev = D.events.slice(0, le(D.events, cur) + 1).slice(-60).reverse();
  $("events").innerHTML = ev.length ? ev.map(e => `<div class="ev"><span class="mono num">${esc(e[0])}</span><div>${esc(e[1])}<small>${esc(e[2])}</small></div></div>`).join("") : `<div class="empty">No events yet.</div>`;

  // Rank over time, then the final board at the close
  const rs = D.ranks.filter(r => r[0] <= cur);
  let lb = "";
  if (rs.length > 1) { const W = 300, H = 70, hi = Math.max(...D.ranks.map(r => r[1])), x = t => (t - D.ranks[0][0]) / (T1 - D.ranks[0][0]) * W, y = r => 6 + (r - 1) / (hi - 1 || 1) * (H - 12);
    lb += `<div class="mono muted" style="margin-bottom:6px">Our rank over time (higher is better)</div><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block"><line x1="0" x2="${W}" y1="${y(1)}" y2="${y(1)}" stroke="#222b3b"/><polyline points="${rs.map(r => x(r[0]).toFixed(1) + "," + y(r[1]).toFixed(1)).join(" ")}" fill="none" stroke="#00a888" stroke-width="2" stroke-linejoin="round"/><text x="2" y="${y(1) + 12}" fill="#9aa7b8" font-size="10">#1</text><text x="2" y="${H - 2}" fill="#9aa7b8" font-size="10">#${hi}</text></svg>` }
  if (cur >= D.final.tick) { const top = D.final.top, max = Math.max(...top.map(r => r.net_value_usd));
    lb += `<div class="mono muted" style="margin:12px 0 4px">Final board · ${D.final.count} companies</div>` + top.map(r => `<div class="lb${r.is_us ? " us" : ""}"><span class="muted num">${esc(r.rank)}</span><div><div class="n">${esc(r.name)}${r.is_us ? " · us" : ""}</div><div class="bar" style="width:${Math.max(0, r.net_value_usd / max * 100)}%"></div></div><span class="num">${money(r.net_value_usd)}</span></div>`).join("") }
  else if (rk) lb += `<div class="s muted" style="margin-top:8px">Rank #${rk[1]} of ${rk[2]} at tick ${rk[0].toLocaleString("en-US")}. Scrub to the close for the final board.</div>`;
  $("leaderboard").innerHTML = lb || `<div class="empty">The rank was first sampled at tick ${D.ranks.length ? D.ranks[0][0].toLocaleString("en-US") : "–"}.</div>`;
}

function setPlay(on) { playing = on; $("play").textContent = on ? "❚❚ Pause" : "▶ Play"; clearInterval(timer); timer = null;
  if (on) { if (cur >= T1) show(T0); timer = setInterval(() => { if (cur >= T1) return setPlay(false); show(cur + +$("speed").value) }, 120) }
  else saveHash() }

$("scrub").min = T0; $("scrub").max = T1;
$("scrub").addEventListener("input", e => { if (playing) setPlay(false); seek(+e.target.value) });
$("scrub").addEventListener("change", e => seek(+e.target.value));
$("scrub").addEventListener("pointerdown", () => { if (playing) setPlay(false) });
$("play").addEventListener("click", () => setPlay(!playing));
$("marks").innerHTML = MOMENTS.map(([t, n]) => `<button data-t="${t}">${esc(n)}<small>${esc(wall(t))}</small></button>`).join("");
$("marks").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { setPlay(false); show(+b.dataset.t) } });
$("ticks").innerHTML = MOMENTS.map(([t]) => `<i style="left:${(t - T0) / (T1 - T0) * 100}%"></i>`).join("");
document.addEventListener("keydown", e => { if (e.target.tagName === "SELECT") return;
  if (e.key === " ") { e.preventDefault(); setPlay(!playing) }
  else if (e.key === "ArrowRight" && e.target.id !== "scrub") { setPlay(false); show(cur + (e.shiftKey ? 150 : 15)) }
  else if (e.key === "ArrowLeft" && e.target.id !== "scrub") { setPlay(false); show(cur - (e.shiftKey ? 150 : 15)) } });
window.addEventListener("hashchange", () => { const m = /t=(\d+)/.exec(location.hash); if (m && +m[1] !== cur) { setPlay(false); show(+m[1], false) } });
const h = /t=(\d+)/.exec(location.hash);
show(h ? +h[1] : T1, false);
