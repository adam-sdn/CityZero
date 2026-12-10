// The demo's scenes in order. Each scene drives the real app; `voice` is the narration
// written to NARRATION.md and the subtitles. A scene lasts as long as its actions or its
// narration, whichever is longer. Every figure quoted here is what the engine shows.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Full-screen title card in the app's visual language, with the River Aire drawn in. */
export function card({ kicker = '', title, body = '', items = [], note = '' }) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}html,body{margin:0;height:100%}
  body{background:radial-gradient(1200px 700px at 78% 18%,#16302f 0,#0b1214 58%);color:#f2f6f5;
    font-family:Inter,"Segoe UI",Arial,sans-serif;overflow:hidden}
  .wrap{position:absolute;inset:0;padding:64px 92px;display:flex;flex-direction:column}
  .mark{font-size:20px;font-weight:700;letter-spacing:.18em}.mark span{color:#7fe0d2}
  .main{margin:auto 0;max-width:1000px}
  .k{color:#7fe0d2;font-size:19px;font-weight:600;margin-bottom:14px;opacity:0;animation:up .7s .15s forwards}
  h1{font-size:60px;line-height:1.05;margin:0;font-weight:750;letter-spacing:-.015em;opacity:0;animation:up .8s .3s forwards}
  p{font-size:24px;line-height:1.45;color:#b9c8c6;margin:20px 0 0;max-width:880px;opacity:0;animation:up .8s .55s forwards}
  ul{list-style:none;padding:0;margin:30px 0 0;display:grid;gap:14px}
  li{font-size:23px;color:#dfe8e6;display:flex;gap:16px;align-items:baseline;opacity:0;animation:up .6s forwards}
  li:before{content:"";flex:none;width:10px;height:10px;border-radius:50%;background:#7fe0d2;box-shadow:0 0 14px #7fe0d2;transform:translateY(-3px)}
  .note{margin-top:28px;font-size:18px;color:#e9b872;opacity:0;animation:up .6s forwards}
  .foot{display:flex;justify-content:space-between;font-size:16px;color:#7d9592}
  svg{position:absolute;left:0;right:0;bottom:0;width:100%;height:240px;opacity:.55}
  path{fill:none;stroke:#2c8d93;stroke-width:3;stroke-dasharray:2600;stroke-dashoffset:2600;animation:draw 3.2s .2s ease-out forwards}
  path.b{stroke:#1d5560;stroke-width:14;opacity:.5}
  @keyframes up{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
  @keyframes draw{to{stroke-dashoffset:0}}
  </style></head><body>
  <svg viewBox="0 0 1920 300" preserveAspectRatio="none"><path class="b" d="M-20 70 C 260 40, 420 170, 700 150 S 1100 60, 1320 170 S 1700 260, 1960 210"/>
  <path d="M-20 70 C 260 40, 420 170, 700 150 S 1100 60, 1320 170 S 1700 260, 1960 210"/></svg>
  <div class="wrap"><div class="mark">CITY<span>ZERO</span></div><div class="main">
  ${kicker ? `<div class="k">${esc(kicker)}</div>` : ''}<h1>${esc(title)}</h1>${body ? `<p>${esc(body)}</p>` : ''}
  ${items.length ? `<ul>${items.map((item, i) => `<li style="animation-delay:${0.9 + i * 0.45}s">${esc(item)}</li>`).join('')}</ul>` : ''}
  ${note ? `<div class="note" style="animation-delay:${1 + items.length * 0.45}s">${esc(note)}</div>` : ''}
  </div><div class="foot"><span>Leeds digital twin</span><span>Hackathon demo</span></div></div></body></html>`;
}

const btn = (page, name) => page.getByRole('button', { name, exact: true });
const digits = async (page, kpi) => (await page.locator(`[data-kpi="${kpi}"] strong`).innerText()).replace(/[^\d.]/g, '');
const twinReady = (page) => async () => (await page.locator('canvas').count()) > 0 && /\d/.test(await digits(page, 'averageDelayPercent'));

export const storyboard = [
  {
    id: 'intro', title: 'Title',
    voice: "This is CityZero: a living 3D digital twin of Leeds. Watch crowds, traffic and floods move through the city, ask AI agents what to do, and test the fix before anything is built.",
    run: (h) => h.card(card({ title: 'CityZero', body: 'A living 3D digital twin of Leeds. See crowds, traffic and floods move through the city, ask AI agents what to do, and test the fix first.' })),
  },
  {
    id: 'problem', title: 'The problem',
    voice: "Leeds has big days. Thirty-seven thousand fans leaving Elland Road at once. Open days filling the university quarter. Roadworks on The Headrow at rush hour. And floods on the River Aire, like Storm Eva in 2015. Each one ripples across roads, pavements, buses and ambulances, and that ripple is hard to see until it happens.",
    run: (h) => h.card(card({
      kicker: 'The problem', title: 'Leeds has big days',
      items: ['Match day: 37,000 fans leave Elland Road at once', 'University open days fill the campus and the walk from the station', 'Roadworks close The Headrow at rush hour', 'Storm Eva put Kirkstall Road under water in 2015'],
      note: 'Each one ripples across roads, pavements, buses and ambulances.',
    })),
  },
  {
    id: 'city', title: 'Leeds in 3D',
    voice: "Here's the twin: Leeds city centre in 3D. We fly in over the centre, past the station and the River Aire, along the Kirkstall Road floodplain, up to the university quarter and out to Elland Road. Every road you see is part of a street network that the engine and the agents route on.",
    run: async (h) => {
      await h.open('/', twinReady(h.page));
      await h.hold(1200);
      await h.click(btn(h.page, 'Off'));
      await h.caption('The twin', 'Leeds city centre in 3D', 'Landmarks, the River Aire, both universities, both hospitals and Elland Road.', 'map-bottom');
      await h.hold(1500);
      await h.click(h.page.getByRole('button', { name: 'Fly-through' }));
      await h.moveTo([1240, 760], 900);
      await h.hold(6000);
      await h.hideCaption();
      await h.hold(19_500);
    },
  },
  {
    id: 'people', title: 'Live heat maps',
    voice: "Now the people. Each column is a hundred-metre square, and its height and colour show how many people are there. Drag the clock and the city breathes: about 120,000 people in the core at five in the morning, 285,000 in the morning rush and over 360,000 at lunchtime. Switch to vehicles and you see the traffic instead.",
    run: async (h) => {
      await h.click(btn(h.page, 'People'));
      await h.caption('Heat maps', 'People and vehicles, every 100 metres', 'Height and colour show how many are in each square right now.');
      await h.hold(1500);
      await h.drag('#tw-time', [300, 495, 780], 1500);
      await h.hold(1200);
      await h.click(btn(h.page, 'Vehicles'));
      await h.drag('#tw-time', [1050], 1500);
      await h.hold(1500);
      await h.click(btn(h.page, 'People'));
    },
  },
  {
    id: 'open-day', title: 'Events change the map',
    voice: "Events change everything. Pick a University of Leeds open day and thousands of visitors walk up from the station. University Road runs at 118 per cent of capacity, and the agents flag it as a hotspot. Click a hotspot and the map takes you there.",
    run: async (h) => {
      await h.click(btn(h.page, 'University open day'));
      await h.caption('Events', 'A University of Leeds open day', 'Visitors walk up from the station; University Road reaches 118% of capacity.');
      await h.hold(2500);
      const hotspot = h.page.locator('.tw-hotspot', { hasText: 'University Road' });
      await h.ensureVisible(hotspot, { block: 0.45 });
      await h.click(hotspot);
      await h.hold(3000);
    },
  },
  {
    id: 'ask', title: 'Ask in plain English',
    voice: "You don't need menus. Just ask: what happens if Leeds United play at home on Saturday and The Headrow is closed? The agents add the match and the closure, jump to full time and report back. Water Lane is gridlocked, trips take more than four times as long as usual, and ambulance cover falls to 76 per cent.",
    run: async (h) => {
      await h.scrollTop('.tw-right');
      await h.click(h.page.getByRole('button', { name: 'Reset view' }));
      await h.click(btn(h.page, 'Normal weekday'));
      await h.hold(800);
      await h.caption('Agents', 'Ask the five agents in plain English', 'They change the scenario only through checked engine tools.');
      await h.click(h.page.locator('.tw-example', { hasText: 'Leeds United' }));
      await h.until(async () => (await h.page.locator('.tw-msg.assistant .tw-msg-meta').count()) > 0, { label: 'agent reply' });
      await h.hold(1500);
      await h.focus('.tw-kpis');
      await h.hold(3500);
      await h.focus(null);
    },
  },
  {
    id: 'fixes', title: 'Test the fix first',
    voice: "So what would help? The planner re-runs the simulation for every option. Park and ride cuts the delay to 295 per cent. Staggering the exit does better: 281 per cent, better ambulance cover and six tonnes less carbon dioxide an hour. Switch it on and the scorecard shows the before and after, trade-offs included: the crowd near the ground is a little bigger at this hour, because fans leave more slowly.",
    run: async (h) => {
      await h.caption('What-if planning', 'Every fix is measured, not guessed', 'The engine re-runs the scenario with each option and compares.');
      await h.click(h.page.getByRole('button', { name: 'Measure each fix' }));
      await h.until(async () => (await h.page.locator('.tw-switch em').count()) > 1, { label: 'measured fixes' });
      await h.hold(2500);
      await h.click(h.page.locator('label.tw-switch', { hasText: 'Stagger the exit' }));
      await h.hold(1200);
      await h.focus('.tw-kpis');
      await h.hold(4000);
      await h.focus(null);
    },
  },
  {
    id: 'route', title: 'Routes that know about today',
    voice: "Routing knows about today, too. With The Headrow closed and Wellington Street restricted in the evening peak, the usual drive from the bus station to Kirkstall Road takes 16.9 minutes. CityZero sends you round by Kirkgate and the Inner Ring Road instead: 7.8 minutes, with the reason. The same planner handles buses, cycling, walking, step-free routes and ambulances.",
    run: async (h) => {
      await h.scrollTop('.tw-left');
      await h.click(btn(h.page, 'Headrow roadworks'));
      await h.caption('Routing', 'The best route for today, not for an empty map', 'Compared with the usual route under the same conditions.');
      await h.click(h.page.getByRole('tab', { name: 'Route planner' }));
      await h.select('#tw-from', 'bus-station');
      await h.select('#tw-to', 'kirkstall-road');
      await h.click(btn(h.page, 'Drive'));
      await h.click(h.page.getByRole('button', { name: 'Find the best route' }));
      await h.until(async () => (await h.page.locator('.tw-route-card').count()) > 0, { label: 'route' });
      await h.hold(2500);
      await h.moveTo('.tw-modes', 800);
      await h.hold(2000);
    },
  },
  {
    id: 'storm', title: 'Storm Eva, replayed',
    voice: "Now the worst day. Replay Storm Eva and the River Aire spreads across the floodplain. The model puts 897 buildings and over 17,000 people in the flood zone, closes four kilometres of road and cuts ambulance cover to 69 per cent. An ambulance from Headingley to the General Infirmary would normally use Kirkstall Road, which is now under water. The healthcare agent sends it via Headingley Lane and Clarendon Road instead: 5.9 minutes rather than 32.6.",
    run: async (h) => {
      await h.click(btn(h.page, 'Storm Eva replay'));
      await h.caption('Flood', 'Storm Eva, replayed on today’s city', '897 buildings in flood water; ambulance cover falls to 69%.');
      await h.hold(3500);
      await h.select('#tw-from', 'headingley-stadium');
      await h.select('#tw-to', 'lgi');
      await h.click(btn(h.page, 'Ambulance'));
      await h.click(h.page.getByRole('button', { name: 'Find the best route' }));
      await h.until(async () => /Headingley/.test(await h.page.locator('.tw-route-card').innerText()), { label: 'ambulance route' });
      await h.caption('Healthcare', 'Ambulances go round the water', '5.9 minutes instead of 32.6 on the usual route along Kirkstall Road.');
      await h.hold(4000);
    },
  },
  {
    id: 'defences', title: 'Flood defences, measured', poster: true,
    voice: "Would better defences help? Measure the options and switch on the city-centre flood defences. The model keeps 635 more buildings dry, cuts the trip delay from 114 to 41 per cent and brings ambulance cover back up to 85 per cent.",
    run: async (h) => {
      await h.click(h.page.getByRole('button', { name: 'Measure each fix' }));
      await h.until(async () => (await h.page.locator('.tw-switch em').count()) > 0, { label: 'flood fixes' });
      await h.hold(1500);
      await h.click(h.page.locator('label.tw-switch', { hasText: 'flood defences' }));
      await h.caption('What-if planning', 'City-centre flood defences', '635 fewer buildings flooded; ambulance cover back up to 85%.');
      await h.focus('.tw-kpis');
      await h.hold(4500);
      await h.focus(null);
    },
  },
  {
    id: 'briefing', title: 'A council briefing in one click',
    voice: "Finally, one click writes a council briefing: the situation, the impact, the hotspots and the fixes with the biggest measured effect. Every number comes straight from the engine, so nothing is invented.",
    run: async (h) => {
      await h.click(h.page.getByRole('tab', { name: 'Briefing' }));
      await h.click(h.page.getByRole('button', { name: 'Write a council briefing' }));
      await h.until(async () => (await h.page.locator('.tw-brief-doc').count()) > 0, { label: 'briefing' });
      await h.caption('Briefing', 'Ready for council officers', 'Situation, impact, hotspots and the fixes with the biggest measured effect.');
      await h.hold(2500);
      const doc = h.page.locator('.tw-brief-doc');
      await h.moveTo(doc, 600);
      for (let i = 0; i < 70; i++) { await h.page.mouse.wheel(0, 6); await h.frame(); }
      await h.hold(1500);
    },
  },
  {
    id: 'how', title: 'How it works',
    voice: "Under the hood, one deterministic engine models Leeds on a hundred-metre grid. The agents use OpenAI's chat-completions interface, so they can run on GPT-4.1 mini through GitHub Models, and they can only act through eight engine tools that check every change. In this recording they run on the built-in offline agents, which use the same checked tools. An OpenStreetMap pipeline is ready to swap in every real street and building.",
    run: (h) => h.card(card({
      kicker: 'How it works', title: 'One engine. Five agents. Every number checked.',
      items: ['Deterministic model of Leeds on a 100 m grid: people, traffic, floods, ambulance cover', 'Routing for drive, bus, cycle, walk, step-free and ambulance', 'Agents act only through eight validated engine tools', 'OpenAI models via GitHub Models, with offline agents as fallback', 'OpenStreetMap pipeline for real streets and buildings'],
      note: '82 automated tests and 7 browser tests pass.',
    })),
  },
  {
    id: 'close', title: 'Close', min: 6000,
    voice: "CityZero. See Leeds' worst day before it happens, and fix it first.",
    run: (h) => h.card(card({ title: 'CityZero', body: "See Leeds' worst day before it happens. Then fix it first." })),
  },
];
