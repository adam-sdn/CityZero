// The demo's scenes in order. Each scene drives the real app; `voice` is the spoken
// narration written to NARRATION.md with timestamps. Add scenes here as features land.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Full-screen title card in the app's visual language, with the River Aire drawn in. */
export function card({ kicker = '', title, body = '', items = [], note = '' }) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}html,body{margin:0;height:100%}
  body{background:radial-gradient(1200px 700px at 78% 18%,#16302f 0,#0b1214 58%);color:#f2f6f5;
    font-family:Inter,"Segoe UI",Arial,sans-serif;overflow:hidden}
  .wrap{position:absolute;inset:0;padding:84px 120px;display:flex;flex-direction:column}
  .mark{font-size:26px;font-weight:700;letter-spacing:.18em}.mark span{color:#7fe0d2}
  .main{margin:auto 0;max-width:1180px}
  .k{color:#7fe0d2;font-size:24px;font-weight:600;margin-bottom:18px;opacity:0;animation:up .7s .15s forwards}
  h1{font-size:76px;line-height:1.04;margin:0;font-weight:750;letter-spacing:-.015em;opacity:0;animation:up .8s .3s forwards}
  p{font-size:30px;line-height:1.45;color:#b9c8c6;margin:26px 0 0;max-width:1050px;opacity:0;animation:up .8s .55s forwards}
  ul{list-style:none;padding:0;margin:40px 0 0;display:grid;gap:18px}
  li{font-size:29px;color:#dfe8e6;display:flex;gap:18px;align-items:baseline;opacity:0;animation:up .6s forwards}
  li:before{content:"";flex:none;width:12px;height:12px;border-radius:50%;background:#7fe0d2;box-shadow:0 0 14px #7fe0d2;transform:translateY(-4px)}
  .note{margin-top:34px;font-size:22px;color:#e9b872;opacity:0;animation:up .6s forwards}
  .foot{display:flex;justify-content:space-between;font-size:20px;color:#7d9592}
  svg{position:absolute;left:0;right:0;bottom:0;width:100%;height:300px;opacity:.55}
  path{fill:none;stroke:#2c8d93;stroke-width:3;stroke-dasharray:2600;stroke-dashoffset:2600;animation:draw 3.2s .2s ease-out forwards}
  path.b{stroke:#1d5560;stroke-width:14;opacity:.5}
  @keyframes up{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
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

export const storyboard = [
  {
    id: 'intro', title: 'Title', hold: 6500,
    voice: "This is CityZero: a digital twin that lets a city like Leeds rehearse its worst day before it happens.",
    run: (h) => h.card(card({ title: 'CityZero', body: 'A digital twin that lets Leeds rehearse its worst day, before it happens.' })),
  },
  {
    id: 'problem', title: 'The problem', hold: 11000,
    voice: 'In a real emergency, problems never stay in one place. A flood cuts a substation. That substation powers a pumping station. The pumping station supplies a hospital. And the roads close just as ambulances need them. Today, each of those networks is managed separately.',
    run: (h) => h.card(card({
      kicker: 'The problem', title: 'One flood never stays one problem',
      items: ['Water reaches a substation', 'The substation takes the water works down', 'A dry hospital loses power and water', 'Roads close just as ambulances need them'],
    })),
  },
  {
    id: 'today', title: "What you're seeing", hold: 9000,
    voice: "CityZero models those links in one engine, with five AI agents working together. What you're about to see is the working simulation engine and command centre, running on a test city. The 3D Leeds twin is being built on top of it now.",
    run: (h) => h.card(card({
      kicker: "Today's build", title: 'One engine. Five agents. Every action checked.',
      items: ['Linked power, water, healthcare and road networks', 'Five specialist response agents', 'Every agent action validated by the engine'],
      note: 'Shown on a test city. The 3D Leeds twin is being built on this engine.',
    })),
  },
  {
    id: 'overview', title: 'Command centre', hold: 1500,
    voice: "This is the command centre. Across the top: population, infrastructure health, road availability and response units. Every number comes straight from the simulation, nothing is mocked.",
    async run(h) {
      await h.open('/');
      await h.page.getByRole('heading', { name: 'City command centre' }).waitFor();
      await h.sleep(800);
      await h.caption('Command centre', 'One live picture of the city', 'Population, infrastructure, roads and response units, straight from the simulation engine.');
      for (const label of ['City population', 'Infrastructure health', 'Road availability', 'Response resources']) {
        await h.moveTo(h.page.getByRole('region', { name: label, exact: true }), { pause: 900 });
      }
    },
  },
  {
    id: 'map', title: 'Digital twin map', hold: 1200,
    voice: "Here's the city itself: six districts, with the substations, hospitals and water works that serve them, and the roads in between. Switch to the flood overlay and you see how much of each district is under water.",
    async run(h) {
      await h.scrollTo('#digital-twin', 'start');
      await h.caption('Digital twin', 'Six districts, linked infrastructure', 'Substations, hospitals and water works, and the roads that connect them.');
      await h.moveTo(h.page.getByRole('button', { name: /^Northbank Substation, operational/ }), { pause: 1200 });
      await h.moveTo(h.page.getByRole('button', { name: /^Civic General Hospital/ }).first(), { pause: 1200 });
      await h.click(btn(h.page, 'Flood overlay'));
      await h.sleep(1500);
      await h.click(btn(h.page, 'Infrastructure'));
    },
  },
  {
    id: 'agents', title: 'Five agents', hold: 1500,
    voice: 'Five specialist agents watch the city: emergency, transport, energy, healthcare and water. Each one is responsible for its own network.',
    async run(h) {
      await h.scrollTo('#agents');
      await h.focus('#agents');
      await h.caption('Response agents', 'Five specialists on standby', 'Emergency, transport, energy, healthcare and water. Each owns one network.');
      await h.moveTo('#agents .agent-row-button', { pause: 2200 });
      await h.focus(null);
    },
  },
  {
    id: 'stage', title: 'Stage a crisis', hold: 1500,
    voice: "Now let's stage a crisis. We pick Northbank, the low-lying district right on the river, and turn the severity all the way up to critical. Before we press the button, notice that nothing is flooded and all six facilities are healthy.",
    async run(h) {
      await h.scrollTo('.main-content', 'start');
      await h.caption('Scenario', 'Stage a crisis', 'A critical river flood in Northbank, the low-lying district on the river.');
      const select = h.page.getByLabel('Target district');
      await h.moveTo(select, { pause: 500 });
      await select.selectOption('northbank');
      await h.sleep(900);
      const slider = h.page.locator('#flood-severity');
      await h.moveTo(slider, { pause: 400 });
      await slider.focus();
      for (let i = 0; i < 2; i++) { await h.page.keyboard.press('ArrowRight'); await h.sleep(600); }
      await h.moveTo(h.page.getByRole('region', { name: 'Infrastructure health', exact: true }), { pause: 1200 });
    },
  },
  {
    id: 'cascade', title: 'The cascade', hold: 1500,
    voice: "Trigger the flood, and watch the cascade. Water knocks Northbank Substation offline. West Canal Water Works runs on that substation, so it goes down too. And Civic General Hospital, in a district that's completely dry, is now degraded, because it depends on the same substation. This is the knock-on effect that's so hard to see in a real emergency, and CityZero shows it instantly.",
    async run(h) {
      await h.caption('Flood event', 'Watch the cascade', 'Water knocks Northbank Substation offline, and West Canal Water Works with it.');
      await h.click(h.page.getByRole('button', { name: 'Trigger flood event', exact: true }));
      await h.page.getByText(/active flood incident/).first().waitFor();
      await h.sleep(1500);
      await h.moveTo(h.page.getByRole('region', { name: 'Infrastructure health', exact: true }), { pause: 1800 });
      await h.click(btn(h.page, 'Flood overlay'));
      await h.moveTo(h.page.getByRole('button', { name: /^Northbank, flood/ }), { pause: 2600 });
      await h.scrollTo('#infrastructure');
      await h.focus('#infrastructure');
      await h.caption('Knock-on effects', 'A dry hospital, degraded', "Civic General Hospital isn't flooded, but it depends on the substation that is.");
      await h.moveTo(h.page.getByRole('row').filter({ hasText: 'Civic General Hospital' }), { pause: 4500 });
      await h.focus(null);
    },
  },
  {
    id: 'response', title: 'Agents respond', hold: 1500,
    voice: "Now we hand it to the agents. One click on coordinate response, and all five act together. Each one proposes actions with a priority, its dependencies and the impact it expects. In a single coordinated cycle the hospital and the water works are back in service, and five response units are on their way. Here's the emergency agent's own report.",
    async run(h) {
      await h.scrollTo('.main-content', 'start');
      await h.caption('Coordinated response', 'Hand it to the agents', 'All five agents propose actions together, with priorities, dependencies and expected impact.');
      await h.click(h.page.getByRole('button', { name: 'Coordinate response', exact: true }));
      await h.page.locator('#agents .agent-state', { hasText: 'Applied' }).first().waitFor();
      await h.sleep(1200);
      await h.moveTo(h.page.getByRole('region', { name: 'Response resources', exact: true }), { pause: 1800 });
      await h.scrollTo('#infrastructure');
      await h.caption('Back in service', 'Hospital and water works restored', 'One coordinated cycle, five units deployed.');
      await h.moveTo(h.page.getByRole('row').filter({ hasText: 'Civic General Hospital' }), { pause: 2500 });
      await h.scrollTo('#agents');
      await h.click(h.page.locator('#agents .agent-row-button').first());
      await h.page.locator('#agents .agent-report').waitFor();
      await h.focus('#agents');
      await h.sleep(2500);
      await h.focus(null);
    },
  },
  {
    id: 'guardrails', title: 'Guardrails', hold: 1500,
    voice: "Crucially, the agents never change the city directly. They propose, and the engine checks every action first. An agent can't spend a crew that's already busy, or send traffic down a road that's under water. That's what makes it safe to put AI in the loop.",
    async run(h) {
      await h.caption('Guardrails', 'Agents propose, the engine decides', "Every action is validated before it touches the city. No double-booked crews, no routes through flood water.");
      await h.moveTo('#agents .agent-report', { pause: 3000 });
    },
  },
  {
    id: 'timeline', title: 'Audit trail', hold: 1500,
    voice: 'And every event and every decision lands on the timeline, so there is always a full record of what happened, who decided it, and why.',
    async run(h) {
      await h.scrollTo('#timeline');
      await h.focus('#timeline');
      await h.caption('Timeline', 'Every decision on the record', 'Each event and each validated action, in order.');
      await h.moveTo('#timeline .timeline-event', { pause: 2500 });
      await h.focus(null);
    },
  },
  {
    id: 'recovery', title: 'Recovery', hold: 1500,
    voice: "Now recovery. We start the clock, contain the flood, and step through time. The water recedes tick by tick, Northbank Substation is repaired, and the agents keep coordinating at every step, until every incident is resolved and every unit is back at base.",
    async run(h) {
      await h.scrollTo('.main-content', 'start');
      await h.caption('Recovery', 'Recovery, tick by tick', 'The flood recedes, the substation is repaired, and the agents coordinate at every step.');
      await h.click(btn(h.page, 'Run simulation'));
      await h.page.getByText('Simulation running', { exact: true }).waitFor();
      await h.click(btn(h.page, 'Advance recovery'));
      const busy = async () => (await h.page.getByText(/active flood incident/).count()) > 0
        || (await h.page.getByRole('region', { name: 'Response resources', exact: true }).innerText()).match(/(\d+) units deployed/)?.[1] !== '0';
      for (let i = 0; i < 15 && await busy(); i++) {
        await h.click(btn(h.page, 'Step'), { steps: 10, pause: 200 });
        await h.sleep(1400);
      }
      await h.click(btn(h.page, 'Infrastructure'));
      await h.caption('Recovered', 'The city is back online', 'Every incident resolved, every unit back at base.');
      await h.moveTo(h.page.getByRole('region', { name: 'Infrastructure health', exact: true }), { pause: 1500 });
    },
  },
  {
    id: 'reset', title: 'Reproducible', hold: 3000,
    voice: "And it's fully reproducible. Same seed, same city, same outcome, every run, so you can trust the results and compare plans fairly.",
    async run(h) {
      await h.caption('Deterministic', 'Same seed, same outcome', 'Every run is reproducible, so plans can be compared fairly.');
      await h.click(btn(h.page, 'Reset city'));
      await h.page.getByText('City ready', { exact: true }).waitFor();
    },
  },
  {
    id: 'next', title: "What's next", hold: 13000,
    voice: "Next, we're putting all of this onto Leeds. A 3D model of the city centre from OpenStreetMap. Crowd and traffic heat maps that react to open days, match days and roadworks. Smart routes between any two places that avoid closures and crowds. Agents powered by ChatGPT that you can ask in plain English. And a replay of Storm Eva, so planners can test what-if changes like a new flood wall.",
    run: (h) => h.card(card({
      kicker: 'Coming next', title: 'Bringing it to Leeds',
      items: [
        '3D model of Leeds city centre, built from OpenStreetMap',
        'Crowd and traffic heat maps for open days, match days and roadworks',
        'Smart routes between any two places, around closures and crowds',
        'ChatGPT-powered agents you can ask in plain English',
        'Storm Eva replay and what-if planning, like a new flood wall',
      ],
    })),
  },
  {
    id: 'close', title: 'Close', hold: 7000,
    voice: "That's CityZero: one city, five agents, and a coordinated response to the unexpected. Thank you.",
    run: (h) => h.card(card({ title: 'CityZero', body: 'One city. Five agents. A coordinated response to the unexpected.' })),
  },
];
