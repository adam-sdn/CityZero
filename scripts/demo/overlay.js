// Injected into every demo page: a visible cursor with click ripples, a caption panel,
// and a hook that advances CSS animations in step with the recorder's virtual clock.
(() => {
  if (window.__demo) return;
  const css = `
  #demo-cursor{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;
    transform:translate(-3px,-2px);filter:drop-shadow(0 2px 4px rgba(0,0,0,.55))}
  .demo-ripple{position:fixed;z-index:2147483646;pointer-events:none;width:14px;height:14px;margin:-7px 0 0 -7px;
    border-radius:50%;border:2px solid #7fe0d2;animation:demo-ripple .6s ease-out forwards}
  @keyframes demo-ripple{from{opacity:1;transform:scale(1)}to{opacity:0;transform:scale(4.2)}}
  #demo-caption{position:fixed;z-index:2147483645;pointer-events:none;
    transform:translateY(12px);opacity:0;transition:opacity .45s ease,transform .45s ease;
    background:rgba(9,14,16,.92);border:1px solid rgba(127,224,210,.32);border-radius:12px;padding:13px 20px 15px;
    box-shadow:0 18px 50px rgba(0,0,0,.5);font-family:Inter,"Segoe UI",Arial,sans-serif}
  #demo-caption.on{opacity:1;transform:none}
  #demo-caption .k{color:#7fe0d2;font-size:12.5px;font-weight:650;letter-spacing:.06em;text-transform:uppercase;margin-bottom:4px}
  #demo-caption .t{color:#f2f6f5;font-size:22px;font-weight:650;line-height:1.22}
  #demo-caption .b{color:#c3d0d4;font-size:15.5px;line-height:1.45;margin-top:5px}
  #demo-caption.map-top{left:314px;top:60px;width:732px}
  #demo-caption.map-bottom{left:314px;bottom:66px;width:732px}
  #demo-caption.wide{left:96px;bottom:36px;width:min(820px,58vw)}
  .demo-focus{outline:3px solid rgba(127,224,210,.9)!important;outline-offset:4px!important;border-radius:10px}`;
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
    caption.className = 'map-top';
    caption.innerHTML = '<div class="k"></div><div class="t"></div><div class="b"></div>';
    document.body.append(cursor, caption);
    const pos = window.__demoPos || { x: 720, y: 405 };
    cursor.style.transform = `translate(${pos.x - 3}px,${pos.y - 2}px)`;
  };
  window.__demo = {
    caption(kicker, title, body, place = 'map-top') {
      install();
      const el = document.getElementById('demo-caption');
      el.classList.remove('on');
      setTimeout(() => {
        el.className = place;
        el.querySelector('.k').textContent = kicker || '';
        el.querySelector('.t').textContent = title || '';
        el.querySelector('.b').textContent = body || '';
        el.querySelector('.b').style.display = body ? '' : 'none';
        requestAnimationFrame(() => el.classList.add('on'));
      }, 260);
    },
    hideCaption() { document.getElementById('demo-caption')?.classList.remove('on'); },
    focus(selector) {
      document.querySelectorAll('.demo-focus').forEach((n) => n.classList.remove('demo-focus'));
      if (selector) document.querySelector(selector)?.classList.add('demo-focus');
    },
    /** Advances every CSS animation and transition by `ms`, so they follow virtual time. */
    stepCss(ms) {
      for (const a of document.getAnimations()) {
        if (a.playState !== 'paused') a.pause();
        a.currentTime = (Number(a.currentTime) || 0) + ms;
      }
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
