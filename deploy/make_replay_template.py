"""Derive deploy/replay-template.html from the live mission view so both share one look."""
from pathlib import Path
src = Path("deploy/live-template.html").read_text()
lines = src.splitlines()
head = src[:src.index("</style>")]
head = head.replace("<title>New Atlantis · Live mission view</title>", "<title>New Atlantis · Match replay</title>")
head = head.replace("connect-src 'self'", "connect-src 'none'")
css = """
.fleet{grid-template-columns:1fr}
.dots{display:flex;flex-wrap:wrap;gap:3px;margin-top:8px}.dots i{width:11px;height:11px;border-radius:3px;display:block}
.player{position:sticky;top:0;z-index:5;background:#0b0f17ee;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-bottom:1px solid var(--line);margin:0 0 14px;padding:10px 0 12px}
.prow{display:flex;align-items:center;gap:12px}
#play{font:600 13px/1 -apple-system,BlinkMacSystemFont,sans-serif;background:var(--nev);color:#04140f;border:0;border-radius:8px;padding:9px 14px;cursor:pointer;min-width:92px}
#speed{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 8px;font:inherit}
.track{position:relative;flex:1;min-width:0}#scrub{width:100%;accent-color:#fbb315;margin:0;display:block}
#ticks{position:absolute;left:0;right:0;top:-5px;height:4px;pointer-events:none}#ticks i{position:absolute;width:2px;height:6px;background:#9aa7b8;border-radius:1px;transform:translateX(-1px)}
#now{margin-top:8px;font-size:13px;color:var(--muted)}#now b{color:var(--ink)}
#marks{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
#marks button{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:5px 9px;font:12px/1.2 -apple-system,BlinkMacSystemFont,sans-serif;cursor:pointer;text-align:left}
#marks button:hover{border-color:#fbb315}#marks small{display:block;color:var(--muted);font-size:10.5px}
.note{font-size:13px;color:var(--muted);margin:-4px 0 14px}.note a{color:#84b9f3}
#hit{cursor:pointer}
@media(max-width:560px){.prow{flex-wrap:wrap}.track{flex-basis:100%;order:3}}
"""
start = src.index("<header>")
body_end = src.index("<script>")
markup = src[start:body_end]
markup = markup.replace('<small>Live mission view</small>', '<small>Match replay · Swarm Engineering Hackathon · Dec 12, 2026</small>')
chips_old = markup[markup.index('<div class="chips mono muted">'):markup.index("</header>")]
markup = markup.replace(chips_old, '''<div class="chips mono muted">
<span class="chip replay"><i class="dot"></i><b>Replay</b></span>
<span class="chip">Tick <b id="tick" class="num">–</b></span>
<span class="chip">Clock <b id="clock" class="num">–</b></span>
<span class="chip">Phase <b id="phase">–</b></span>
</div>
''')
markup = markup.replace('<div id="banner" hidden></div>', '''<p class="note">The private live view from the Swarm Engineering Hackathon (Space Race), rebuilt from the recorder's saved telemetry so you can walk through the match. It covers tick 2,028 (12:26 PM Pacific) to the close at tick 10,080 (6:03 PM). Other companies' direct messages are left out. <a href="./">Back to the project</a></p>
<div class="player"><div class="prow"><button id="play" type="button">▶ Play</button>
<select id="speed" aria-label="Playback speed"><option value="5">Slow</option><option value="15" selected>Normal</option><option value="40">Fast</option><option value="100">Very fast</option></select>
<div class="track"><div id="ticks"></div><input type="range" id="scrub" step="1" aria-label="Match tick"></div></div>
<div id="now"></div><div id="marks"></div></div>''')
markup = markup.replace('<span id="floorkey"><i class="dash"></i>Cash floor</span>', '<span><i style="background:#fbb315"></i>Now</span>')
markup = markup.replace('<h2>Cash and net value</h2>', '<h2>Cash and net value</h2>')
markup = markup.replace('<div class="head"><h2>Leaderboard</h2><span class="muted" style="font-size:12px">Net value</span></div>', '<div class="head"><h2>Leaderboard</h2><span class="muted" style="font-size:12px">Public board</span></div>')
import re
markup = "\n".join(l for l in markup.split("\n") if 'id="market"' not in l and 'durablecard' not in l)
assert 'id="market"' not in markup and 'durablecard' not in markup
markup = markup.replace('<span id="src"></span>', '<span>Static replay. Built from recorded telemetry, holds no credentials and sends nothing.</span>')
markup = markup.replace("Read-only view. It never sends actions and holds no credentials.", "New Atlantis · rank 6 of 128 at the close")
js = src[src.index("<script>\n") + 9:]
helpers = js[js.index("const $ ="):js.index("let data=null")]
helpers += js[js.index("function spark("):js.index("function clock()")]
app = Path("deploy/replay-app.js").read_text()
out = head + css + "</style>\n</head>\n<body>\n<main>\n" + markup + "<script>\n\"use strict\";\n" + helpers + "\n" + app + "</script>\n</body>\n</html>\n"
Path("deploy/replay-template.html").write_text(out)
print("ok", len(out))
