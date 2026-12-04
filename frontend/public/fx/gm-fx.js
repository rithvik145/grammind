/*
 * GRAMMIND page effects, shared by the main site and the classic pages inside it.
 *  1. A full-screen animated background: drifting colour, rising seeds and a "village network" that reaches for the cursor.
 *  2. Buttons light up as the cursor gets close, and the one the cursor is heading for lights up the most.
 * The animation stops in Low data mode, in a hidden tab, and on pages that are not showing.
 * People who ask their device for reduced motion get a still background.
 */
(function () {
  'use strict';
  if (window.__gmFx) return;
  window.__gmFx = true;

  var NEAR = 130;      // px: buttons this close start to glow
  var REACH = 340;     // px: how far ahead of a moving cursor a button can be picked
  var LINK = 120;      // px: seeds closer than this are joined
  var TARGETS = 'button, .btn, a.ghost, nav a, input[type=submit], input[type=button], [role=button], .cite';
  var SKIP = '.tile, .combo-btn, .skip';

  var style = document.createElement('style');
  style.textContent =
    '#gmBg{position:fixed;inset:0;width:100vw;height:100vh;z-index:-1;pointer-events:none}' +
    '.gm-near:not(:focus-visible){outline:2px solid rgba(240,162,2,calc(var(--gm-near,0) * .6));outline-offset:2px;' +
    'filter:drop-shadow(0 0 calc(var(--gm-near,0) * 4px) rgba(240,162,2,.45))}' +
    '.gm-aim:not(:focus-visible){outline:2px solid rgba(240,162,2,.8);outline-offset:2px;scale:1.04;' +
    'filter:brightness(1.04) drop-shadow(0 0 6px rgba(240,162,2,.5))}' +
    '@media (prefers-reduced-motion:reduce){.gm-aim:not(:focus-visible){scale:none}}' +
    '@media print{#gmBg{display:none}}';
  document.head.appendChild(style);

  var canvas = document.createElement('canvas');
  canvas.id = 'gmBg';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(canvas, document.body.firstChild);
  var ctx = canvas.getContext('2d');

  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var W = 0, H = 0, seeds = [], dark = false;
  var mouse = { x: -1, y: -1, vx: 0, vy: 0, t: 0, on: false };

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    var s = 0.75; // drawn a little smaller than the screen, to be light on slow computers
    canvas.width = Math.max(1, Math.round(W * s)); canvas.height = Math.max(1, Math.round(H * s));
    ctx.setTransform(s, 0, 0, s, 0, 0);
    var want = Math.min(80, Math.round(W * H / 17000));
    while (seeds.length < want) seeds.push(newSeed());
    seeds.length = want;
  }

  function newSeed() {
    return { x: Math.random() * (W || 1), y: Math.random() * (H || 1), vx: (Math.random() - .5) * 14, vy: -6 - Math.random() * 14,
             r: 1.6 + Math.random() * 2.6, c: Math.floor(Math.random() * 3), leaf: Math.random() < .3, a: Math.random() * 6.28 };
  }

  function readTheme() {
    var m = getComputedStyle(document.body).color.match(/\d+/g);
    dark = !!m && (+m[0] * .3 + +m[1] * .6 + +m[2] * .1) > 140; // light text means a dark page
  }

  var BLOBS = [
    { c: '46,170,102', x: .18, y: .25, sx: .16, sy: .14, sp: .13, r: .52 },
    { c: '240,162,2', x: .82, y: .18, sx: .13, sy: .17, sp: .10, r: .46 },
    { c: '47,110,200', x: .70, y: .82, sx: .19, sy: .12, sp: .08, r: .55 },
    { c: '140,203,74', x: .25, y: .85, sx: .15, sy: .13, sp: .16, r: .42 }
  ];

  function draw(time, dt) {
    var t = time / 1000;
    ctx.clearRect(0, 0, W, H);
    var big = Math.max(W, H), i, j;
    for (i = 0; i < BLOBS.length; i++) {
      var b = BLOBS[i];
      var x = W * (b.x + Math.sin(t * b.sp * 2 + i * 1.7) * b.sx), y = H * (b.y + Math.cos(t * b.sp * 1.6 + i) * b.sy);
      var r = big * b.r * (1 + Math.sin(t * .4 + i * 2) * .1);
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(' + b.c + ',' + (dark ? .26 : .30) + ')');
      g.addColorStop(1, 'rgba(' + b.c + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    var cols = dark ? ['110,231,160', '255,196,70', '120,200,255'] : ['22,128,82', '214,140,0', '47,93,168'];
    for (i = 0; i < seeds.length; i++) {
      var s = seeds[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.a += dt;
      if (mouse.on) { // seeds drift gently towards the cursor
        var dx = mouse.x - s.x, dy = mouse.y - s.y, d = Math.hypot(dx, dy);
        if (d < 190 && d > 30) { s.x += dx / d * 18 * dt; s.y += dy / d * 18 * dt; }
      }
      if (s.y < -12) { s.y = H + 10; s.x = Math.random() * W; }
      if (s.x < -12) s.x = W + 10;
      if (s.x > W + 12) s.x = -10;
    }

    ctx.lineWidth = 1;
    for (i = 0; i < seeds.length; i++) {
      var p = seeds[i];
      for (j = i + 1; j < seeds.length; j++) {
        var q = seeds[j], d2 = Math.hypot(p.x - q.x, p.y - q.y);
        if (d2 < LINK) line(p.x, p.y, q.x, q.y, cols[p.c], (1 - d2 / LINK) * .28);
      }
      if (mouse.on) {
        var dm = Math.hypot(p.x - mouse.x, p.y - mouse.y);
        if (dm < 180) line(p.x, p.y, mouse.x, mouse.y, cols[p.c], (1 - dm / 180) * .6);
      }
      ctx.fillStyle = 'rgba(' + cols[p.c] + ',' + (dark ? .75 : .55) + ')';
      ctx.beginPath();
      if (p.leaf) ctx.ellipse(p.x, p.y, p.r * 2.4, p.r, Math.sin(p.a) * 1.2 - .6, 0, 6.2832);
      else ctx.arc(p.x, p.y, p.r, 0, 6.2832);
      ctx.fill();
    }
  }

  function line(x1, y1, x2, y2, c, alpha) {
    ctx.strokeStyle = 'rgba(' + c + ',' + alpha.toFixed(3) + ')';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  /** Low data mode is flagged on the main site's <html>; the classic pages read it from their parent. */
  function liteMode() {
    try {
      if (document.documentElement.classList.contains('gm-lite')) return true;
      return window.parent !== window && window.parent.document.documentElement.classList.contains('gm-lite');
    } catch (e) { return false; }
  }

  /** Nothing to animate when another layer covers this one. */
  function covered() {
    try {
      if (window.frameElement) return window.parent.getComputedStyle(window.frameElement).visibility === 'hidden';
    } catch (e) { /* different origin: keep drawing */ }
    return !!document.querySelector('iframe.classic-frame.show');
  }

  var last = 0, themeAt = -1e9, drawnStill = false;
  function frame(now) {
    requestAnimationFrame(frame);
    if (now - last < 32) return; // about 30 frames a second
    var dt = Math.min(.1, (now - last) / 1000);
    last = now;
    if (document.hidden || covered()) return;
    if (liteMode()) { canvas.style.display = 'none'; return; }
    canvas.style.display = '';
    if (now - themeAt > 1500) { themeAt = now; readTheme(); drawnStill = false; }
    if (still.matches) { if (!drawnStill) { mouse.on = false; draw(0, 0); drawnStill = true; } return; }
    draw(now, dt);
  }

  /* ---------- buttons that light up as the cursor approaches ---------- */
  var lit = [], queued = false;

  function clearLit() {
    lit.forEach(function (el) { el.classList.remove('gm-near', 'gm-aim'); el.style.removeProperty('--gm-near'); });
    lit = [];
  }

  function reachable(el, rect) {
    var x = Math.min(Math.max(rect.left + rect.width / 2, 0), window.innerWidth - 1);
    var y = Math.min(Math.max(rect.top + rect.height / 2, 0), window.innerHeight - 1);
    var top = document.elementFromPoint(x, y); // not behind a header, dialog or closed panel
    return !!top && (el === top || el.contains(top));
  }

  function highlight() {
    queued = false;
    if (!mouse.on) { clearLit(); return; }
    var speed = Math.hypot(mouse.vx, mouse.vy), found = [];
    var all = document.querySelectorAll(TARGETS);
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.matches(SKIP)) continue;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) continue;
      var d = Math.hypot(Math.max(r.left - mouse.x, 0, mouse.x - r.right), Math.max(r.top - mouse.y, 0, mouse.y - r.bottom));
      if (d > REACH) continue;
      var cx = r.left + r.width / 2 - mouse.x, cy = r.top + r.height / 2 - mouse.y, len = Math.hypot(cx, cy) || 1;
      var towards = speed > 60 ? (cx * mouse.vx + cy * mouse.vy) / (len * speed) : 0; // 1 = heading straight at it
      var score = d === 0 ? 10 : (d < NEAR ? 1 - d / NEAR : 0) + (towards > .9 ? (towards - .9) * 10 * (1 - d / REACH) * 1.4 : 0);
      if (score > .08) found.push({ el: el, r: r, d: d, score: score });
    }
    found.sort(function (a, b) { return b.score - a.score; });

    var next = [], best = null;
    for (var k = 0; k < found.length && next.length < 6; k++) {
      if (!reachable(found[k].el, found[k].r)) continue;
      if (!best && found[k].score > .45) best = found[k].el;
      next.push(found[k]);
    }
    var keep = next.map(function (f) { return f.el; });
    lit.forEach(function (old) { if (keep.indexOf(old) < 0) { old.classList.remove('gm-near', 'gm-aim'); old.style.removeProperty('--gm-near'); } });
    next.forEach(function (f) {
      f.el.classList.add('gm-near');
      f.el.classList.toggle('gm-aim', f.el === best);
      f.el.style.setProperty('--gm-near', Math.max(0, 1 - f.d / NEAR).toFixed(2));
    });
    lit = keep;
  }

  function queue() { if (!queued) { queued = true; requestAnimationFrame(highlight); } }

  document.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    var now = performance.now(), gap = now - mouse.t;
    if (mouse.on && gap > 0 && gap < 120) { // smoothed speed and direction, px per second
      mouse.vx = mouse.vx * .6 + (e.clientX - mouse.x) / gap * 400;
      mouse.vy = mouse.vy * .6 + (e.clientY - mouse.y) / gap * 400;
    } else { mouse.vx = 0; mouse.vy = 0; }
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = now; mouse.on = true;
    queue();
  }, { passive: true });

  function gone() { mouse.on = false; queue(); }
  // leaving the window, or crossing into the classic pages' frame, ends the highlight on this side
  document.addEventListener('mouseout', function (e) { if (!e.relatedTarget || e.relatedTarget.tagName === 'IFRAME') gone(); });
  document.addEventListener('mouseover', function (e) { if (e.target.tagName === 'IFRAME') gone(); });
  window.addEventListener('blur', gone);
  document.addEventListener('scroll', function () { mouse.vx = 0; mouse.vy = 0; queue(); }, { passive: true, capture: true });
  document.addEventListener('click', function () { setTimeout(queue, 60); }, true);

  window.addEventListener('resize', function () { resize(); drawnStill = false; });
  resize(); readTheme();
  requestAnimationFrame(frame);
})();
