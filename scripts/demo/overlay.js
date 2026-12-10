// Injected into every demo page: a visible cursor with click ripples and a caption panel.
(() => {
  if (window.__demo) return;
  const css = `
  #demo-cursor{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;
    transform:translate(-3px,-2px);transition:transform .05s linear;filter:drop-shadow(0 2px 4px rgba(0,0,0,.55))}
  .demo-ripple{position:fixed;z-index:2147483646;pointer-events:none;width:14px;height:14px;margin:-7px 0 0 -7px;
    border-radius:50%;border:2px solid #7fe0d2;animation:demo-ripple .6s ease-out forwards}
  @keyframes demo-ripple{from{opacity:1;transform:scale(1)}to{opacity:0;transform:scale(4.2)}}
  #demo-caption{position:fixed;left:96px;bottom:36px;z-index:2147483645;pointer-events:none;width:min(820px,58vw);
    transform:translateY(24px);opacity:0;transition:opacity .45s ease,transform .45s ease;
    background:rgba(9,14,16,.9);border:1px solid rgba(127,224,210,.28);border-radius:14px;padding:20px 28px 22px;
    box-shadow:0 18px 50px rgba(0,0,0,.45);backdrop-filter:blur(10px);font-family:Inter,"Segoe UI",Arial,sans-serif}
  #demo-caption.on{opacity:1;transform:none}
  #demo-caption .k{color:#7fe0d2;font-size:15px;font-weight:600;letter-spacing:.02em;margin-bottom:6px}
  #demo-caption .t{color:#f2f6f5;font-size:30px;font-weight:650;line-height:1.2}
  #demo-caption .b{color:#b9c8c6;font-size:20px;line-height:1.45;margin-top:8px}
  .demo-focus{outline:3px solid rgba(127,224,210,.85)!important;outline-offset:6px!important;border-radius:10px;
    transition:outline-color .3s ease}`;
  const install = () => {
    if (document.getElementById('demo-cursor')) return;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    cursor.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l16 9.5-7 1.6-3.6 6.9z" fill="#fff" stroke="#0b1214" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    const caption = document.createElement('div');
    caption.id = 'demo-caption';
    caption.innerHTML = '<div class="k"></div><div class="t"></div><div class="b"></div>';
    document.body.append(cursor, caption);
    const pos = window.__demoPos || { x: 960, y: 540 };
    cursor.style.transform = `translate(${pos.x - 3}px,${pos.y - 2}px)`;
  };
  window.__demo = {
    caption(kicker, title, body) {
      install();
      const el = document.getElementById('demo-caption');
      el.classList.remove('on');
      setTimeout(() => {
        el.querySelector('.k').textContent = kicker || '';
        el.querySelector('.t').textContent = title || '';
        el.querySelector('.b').textContent = body || '';
        el.querySelector('.b').style.display = body ? '' : 'none';
        el.classList.add('on');
      }, 220);
    },
    hideCaption() { document.getElementById('demo-caption')?.classList.remove('on'); },
    focus(selector) {
      document.querySelectorAll('.demo-focus').forEach((n) => n.classList.remove('demo-focus'));
      if (selector) document.querySelector(selector)?.classList.add('demo-focus');
    },
  };
  addEventListener('mousemove', (e) => {
    window.__demoPos = { x: e.clientX, y: e.clientY };
    const c = document.getElementById('demo-cursor');
    if (c) c.style.transform = `translate(${e.clientX - 3}px,${e.clientY - 2}px)`;
  }, true);
  addEventListener('mousedown', (e) => {
    const r = document.createElement('div');
    r.className = 'demo-ripple';
    r.style.left = `${e.clientX}px`;
    r.style.top = `${e.clientY}px`;
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 700);
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
})();
