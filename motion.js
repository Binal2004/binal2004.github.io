/* Extra motion for the portfolio.
   Everything is visible by default: if this file fails to load, or the visitor
   has asked their device for less motion, the site simply stays still. */
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !Element.prototype.animate) return;

  const root = document.getElementById("root"), html = document.documentElement;
  const OUT = "cubic-bezier(.2,.7,.2,1)";
  const seen = new WeakSet();      // elements already prepared
  const waiting = new Map();       // trigger element -> function that plays it
  const FULL = "inset(-20% -5% -30% -5%)";

  /* ---------- play things as they scroll into view ---------- */
  const io = new IntersectionObserver(entries => {
    let n = 0;
    for (const e of entries) {
      const past = e.boundingClientRect.bottom < 0;
      if (e.isIntersecting || past) play(e.target, past, past ? 0 : Math.min(n++, 7) * 55);
    }
  }, { rootMargin: "0px 0px -7% 0px" });

  function play(el, instantly, delay = 0) {
    const go = waiting.get(el);
    if (!go) return;
    waiting.delete(el); io.unobserve(el); go(instantly, delay);
  }
  const playAll = () => [...waiting.keys()].forEach(el => play(el, true));

  // Hold an animation on its first frame until its trigger is on screen
  function hold(trigger, parts, after) {
    const anims = parts.filter(p => p[0]).map(([el, frames, opt]) => {
      const a = el.animate(frames, { duration: 700, easing: OUT, fill: "backwards", ...opt });
      a.pause(); return a;
    });
    const before = waiting.get(trigger);
    waiting.set(trigger, (instantly, delay) => {
      before?.(instantly, delay);
      for (const a of anims) {
        if (instantly) a.cancel();
        else { a.effect.updateTiming({ delay: (a.effect.getTiming().delay || 0) + delay }); a.play(); }
      }
      if (!instantly) after?.(delay);
    });
    io.observe(trigger);
  }
  const once = el => el && !seen.has(el) && (seen.add(el), true);
  const all = (scope, sel) => [...(scope.matches?.(sel) ? [scope] : []), ...scope.querySelectorAll(sel)];

  /* ---------- the individual effects ---------- */
  // Headings: each word rises out of the line below it
  function words(el) {
    if (el.children.length || !el.textContent.trim()) return;
    const text = el.textContent;
    el.textContent = "";
    const spans = text.split(" ").map((t, i) => {
      if (i) el.append(" ");
      const s = document.createElement("span"); s.className = "w"; s.textContent = t; el.append(s); return s;
    });
    hold(el, spans.map((s, i) => [s, [
      { transform: "translateY(70%)", clipPath: "inset(-20% -5% 100% -5%)" },
      { transform: "none", clipPath: FULL }], { duration: 850, delay: i * 80 }]));
  }
  const rise = (el, y = 26, opt) => hold(el, [[el, [{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: "none" }], opt]]);
  const cascade = (box, items, frames, step, opt) => hold(box, items.map((el, i) => [el, frames, { delay: (typeof step === "function" ? step(i) : i * step), ...opt }]));

  // Numbers count up to their real value
  function count(el) {
    const text = el.textContent, m = text.match(/\d[\d.]*/);
    if (el.children.length || !m) return;
    const end = parseFloat(m[0]), dp = (m[0].split(".")[1] || "").length;
    hold(el, [], delay => {
      const t0 = performance.now() + delay;
      const step = now => {
        if (!el.isConnected) return;
        const p = Math.min(1, Math.max(0, (now - t0) / 1100)), v = end * (1 - (1 - p) ** 3);
        el.textContent = p === 1 ? text : text.replace(m[0], v.toFixed(dp));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  /* Repeating effects run only while they are on screen */
  const loops = new Map();
  const loopIO = new IntersectionObserver(es => es.forEach(e => loops.get(e.target)?.forEach(a => e.isIntersecting ? a.play() : a.pause())));
  function loop(box, anims) { anims.forEach(a => a.pause()); loops.set(box, anims); loopIO.observe(box); }

  // Weather pipeline: a reading travels through the five stages
  function pipeline(ol) {
    const li = [...ol.children], total = li.length * 900 + 900;
    cascade(ol, li, [{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], 110);
    loop(ol, li.map((el, i) => {
      const a = i * 900 / total, b = (i * 900 + 450) / total, c = Math.min(1, (i * 900 + 1100) / total);
      const off = "inset 0 0 0 0 #c5f36a", on = "inset 0 -7px 0 0 #c5f36a";
      return el.animate([{ boxShadow: off, offset: 0 }, { boxShadow: off, offset: a }, { boxShadow: on, offset: b }, { boxShadow: off, offset: c }, { boxShadow: off, offset: 1 }], { duration: total, iterations: Infinity, delay: 900 });
    }));
  }

  // Contact: a field of dots that ripples and leans away from the pointer, like the name at the top
  function dotField(section) {
    const cv = document.createElement("canvas"), ctx = cv.getContext("2d");
    if (!ctx) return;
    cv.className = "dots"; cv.setAttribute("aria-hidden", "true");
    section.style.position = "relative"; section.style.isolation = "isolate"; section.prepend(cv);
    let w = 0, h = 0, raf = 0, colour = "", mx = -999, my = -999;
    const gap = innerWidth < 640 ? 26 : 32;
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      w = section.offsetWidth; h = section.offsetHeight; cv.width = w * d; cv.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    const paint = () => { colour = getComputedStyle(section).color; };
    const draw = t => {
      if (!section.isConnected) { raf = 0; ro.disconnect(); mo.disconnect(); return; }
      const r = section.getBoundingClientRect(), top = Math.max(0, -r.top - gap), end = Math.min(h, innerHeight - r.top + gap);
      ctx.clearRect(0, 0, w, h); ctx.fillStyle = colour;
      for (let y = gap / 2 + Math.floor(top / gap) * gap; y < end; y += gap) for (let x = gap / 2; x < w; x += gap) {
        const wave = Math.sin(x * .011 + t * .0011) + Math.sin(y * .014 - t * .0008);
        let px = x, py = y, near = 0;
        const dx = x - mx, dy = y - my, q = dx * dx + dy * dy;
        if (q < 22500) { const k = Math.sqrt(q) || 1; near = 1 - k / 150; px += dx / k * near * 16; py += dy / k * near * 16; }
        const s = 1.6 + wave * .55 + near * 3;
        ctx.globalAlpha = .26 + near * .45; ctx.fillRect(px - s / 2, py - s / 2, s, s);
      }
      raf = requestAnimationFrame(draw);
    };
    const ro = new ResizeObserver(size), mo = new MutationObserver(paint);
    ro.observe(section); mo.observe(html, { attributes: true, attributeFilter: ["data-theme"] }); size(); paint();
    new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); raf = e.isIntersecting ? requestAnimationFrame(draw) : 0; }).observe(section);
    section.addEventListener("pointermove", e => { if (e.pointerType === "touch") return; const r = section.getBoundingClientRect(); mx = e.x - r.left; my = e.y - r.top; });
    section.addEventListener("pointerleave", () => { mx = my = -999; });
  }

  /* ---------- find what is on the page and prepare it ---------- */
  function* parents(el) { while ((el = el.parentElement) && el !== root) yield el; }
  function prepare(scope) {
    const take = (sel, fn) => all(scope, sel).forEach(el => {
      if (el.closest("header.sticky") || (!el.closest("figure") && el.closest("[aria-live]"))) return;
      if (once(el)) fn(el);
    });

    // Charts and figures first, so the general rules below leave their parts alone
    take("figure", fig => {
      [...fig.querySelectorAll('span[style*="width"]')].forEach((b, i) => hold(b.parentElement, [[b, [
        { transform: "scaleX(0)", transformOrigin: "0 50%" }, { transform: "scaleX(1)", transformOrigin: "0 50%" }], { duration: 1000, delay: 120 + i * 40 }]]));
      const svg = fig.querySelector("svg[role=img]");
      if (svg) {
        const box = svg.parentElement;
        hold(box, [[svg, [{ clipPath: "inset(-5% 100% -5% 0)" }, { clipPath: "inset(-5% -1% -5% 0)" }], { duration: 1700, easing: "cubic-bezier(.5,0,.2,1)" }],
          ...[...box.querySelectorAll(":scope > span")].map(s => [s, [{ opacity: 0 }, { opacity: 1 }], { delay: 1300, duration: 400 }])]);
      }
      const grid = fig.querySelector('[role=group][aria-label^="Correlation"]');
      if (grid) cascade(grid, [...grid.children], [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, transform: "none" }], i => (Math.floor(i / 6) + i % 6) * 65, { duration: 520 });
      const ol = fig.querySelector("ol"); if (ol) pipeline(ol);
      const img = fig.querySelector("img");
      if (img) hold(img, [[img, [{ clipPath: "inset(0 0 100% 0)", transform: "translateY(24px)" }, { clipPath: "inset(0 0 0 0)", transform: "none" }], { duration: 1100 }]]);
      const swaps = fig.querySelector("ul");
      if (swaps) {
        const row = swaps.parentElement, [from, , to] = row.children;
        hold(row, [[from, [{ opacity: 0, transform: "translateX(-40px)" }, { opacity: 1, transform: "none" }]],
          ...[...swaps.children].map((li, i) => [li, [{ opacity: 0, transform: "translateX(-14px)" }, { opacity: 1, transform: "none" }], { delay: 300 + i * 130, duration: 450 }]),
          [to, [{ opacity: 0, transform: "translateX(40px)" }, { opacity: 1, transform: "none" }], { delay: 750 }]]);
        // Choosing another address plays the clean-up again
        new MutationObserver(() => {
          from.animate([{ opacity: .2 }, { opacity: 1 }], { duration: 300 });
          [...swaps.children].forEach((li, i) => li.animate([{ opacity: 0, transform: "translateX(-14px)" }, { opacity: 1, transform: "none" }], { duration: 400, delay: 120 + i * 120, fill: "backwards", easing: OUT }));
          to.animate([{ opacity: 0, transform: "translateX(30px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: 480, fill: "backwards", easing: OUT });
        }).observe(row, { subtree: true, childList: true, characterData: true });
      }
      fig.querySelectorAll("*").forEach(x => seen.add(x));
    });

    // Headings
    take("#root h2, main article h3 .set-tall, main article h3.set-wide, #intelligence h3, main article > header h1, main article > a .set-tall", words);

    // Skill buttons pop in one after another
    take('#intelligence [role=group], #projects [aria-label="Filter projects"]', g =>
      cascade(g, [...g.children], [{ opacity: 0, transform: "translateY(14px) scale(.92)" }, { opacity: 1, transform: "none" }], 45, { duration: 480 }));

    // Career bars stretch along the timeline, months tick in above them
    take("#experience .grid-cols-12 > a", a => hold(a.parentElement, [[a, [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 1200, delay: a.matches(":first-child") ? 200 : 650, easing: "cubic-bezier(.5,0,.2,1)" }]]));
    take("#experience .data.grid-cols-12", g => cascade(g, [...g.children], [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], 45, { duration: 350 }));

    // Big figures
    take("#education .hl, main article > .wrap dd .hl", count);

    // Lists and text
    take("#impact li, #education article, #education dl > div, #experience article li, #contact form label, #contact ul li, main article ol > li", el => rise(el, 30));
    take("#index dl > div", el => rise(el, 18, { delay: 500 }));
    take("#index .lg\\:col-span-7 > *", el => rise(el, 24, { delay: 250 }));
    take("#root main p, #root main dl > div, #root main .btn, main article > header a", el => {
      if (el.closest("#index, [role=status]") || el.parentElement.closest("li, label") || [...parents(el)].some(p => waiting.has(p))) return;
      rise(el);
    });
    take("#contact", dotField);
  }

  /* React draws the page, and redraws it when a case study opens or a filter changes */
  new MutationObserver(list => {
    for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1 && n.isConnected && !n.classList.contains("w") && n.tagName !== "CANVAS" && !seen.has(n)) prepare(n);
    for (const el of waiting.keys()) if (!el.isConnected) { io.unobserve(el); waiting.delete(el); }
  }).observe(root, { childList: true, subtree: true });
  if (root.querySelector("main")) prepare(root);

  // Never leave anything hidden: keyboard focus, printing, and the very end of the page
  document.addEventListener("focusin", e => { for (const p of [e.target, ...parents(e.target)]) play(p, true); });
  addEventListener("beforeprint", playAll);

  /* ---------- whole-page touches ---------- */
  const bar = document.createElement("div"); bar.className = "progress"; bar.setAttribute("aria-hidden", "true"); document.body.append(bar);
  let lastY = scrollY, speed = 0, ticking = 0;
  const frame = () => {
    const max = html.scrollHeight - innerHeight, y = scrollY;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
    if (max > 0 && y >= max - 4) [...waiting.keys()].forEach(el => el.getBoundingClientRect().top < innerHeight && play(el));
    speed = speed * .88 + Math.min(60, Math.abs(y - lastY)) * .12; lastY = y;     // the skills ticker hurries when you scroll
    document.querySelector(".ticker")?.getAnimations().forEach(a => { a.playbackRate = 1 + speed * .22; });
    ticking = speed > .05 ? requestAnimationFrame(frame) : 0;
  };
  const wake = () => { ticking ||= requestAnimationFrame(frame); };
  addEventListener("scroll", wake, { passive: true }); addEventListener("resize", wake);

  // Opening or leaving a case study: a lime sheet sweeps up the screen
  const wipe = document.createElement("div"); wipe.className = "wipe"; wipe.setAttribute("aria-hidden", "true"); document.body.append(wipe);
  let busy = false;
  document.addEventListener("click", e => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const to = a.getAttribute("href"), isCase = h => h.startsWith("#case-");
    if (to === location.hash || (!isCase(to) && !isCase(location.hash)) || to === "#main") return;
    e.preventDefault();
    if (busy) return;
    busy = true;
    const up = wipe.animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.7,0,.3,1)", fill: "forwards" });
    setTimeout(() => {
      html.style.scrollBehavior = "auto"; location.hash = to;
      setTimeout(() => {
        up.cancel(); html.style.scrollBehavior = ""; busy = false;
        wipe.animate([{ transform: "none" }, { transform: "translateY(-100%)" }], { duration: 480, easing: "cubic-bezier(.7,0,.3,1)" });
      }, 120);
    }, 390);
  });

  // Dark mode spreads out from the button
  let replay = false;
  document.addEventListener("click", e => {
    const b = e.target.closest?.('button[aria-label="Switch between light and dark"]');
    if (!b || replay || !document.startViewTransition) return;
    e.stopPropagation();
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(() => { replay = true; b.click(); replay = false; });
    vt.ready.then(() => html.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 650, easing: "cubic-bezier(.5,0,.2,1)", pseudoElement: "::view-transition-new(root)" })).catch(() => {});
  }, true);
})();
