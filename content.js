(() => {
  const SPEEDS = [0.5, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const speedControls = `<div class="rates"><button data-a="toggleSpeed"></button>${SPEEDS.map(s => `<button data-a="rate" data-s="${s}">${s}×</button>`).join("")}</div>`;
  const site = ["youtube", "instagram"].find(s => location.hostname.includes(s));
  const onFeed = () => (site === "youtube" ? location.pathname.startsWith("/shorts/") : /^\/reels?\//.test(location.pathname));
  let cfg = { ...DEFAULTS }, held = null, userPaused = false, last = 0, lastVideo = null, lastSrc = "", pending = null, pip = null;

  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>
    .bar,.tab{position:fixed;right:12px;top:12px;z-index:2147483647;background:#181b20;color:#fff;border:1px solid #333941;font:600 13px system-ui}
    .bar{width:236px;padding:10px 14px}
    button{border:1px solid #444a52;border-radius:4px;background:transparent;color:#fff;font:inherit;cursor:pointer;min-width:28px;height:28px}
    .head{display:flex;gap:6px;align-items:center}
    .info{flex:1;border:0;text-align:left;padding:0;height:auto}
    .time{display:block;color:#9aa0a8;font-size:12px;margin-top:4px}
    .track{height:4px;background:#3a3f46;margin-top:10px}
    .fill{height:100%;width:0;background:#43a025}
    .more{display:grid;grid-template-columns:1fr;gap:6px;margin-top:10px}
    button.on{background:#43a025;border-color:#43a025}
    .rates{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
    .rates [data-a=toggleSpeed]{grid-column:1/-1}
    .tab{padding:0 10px;height:30px}
    .seek{position:fixed;z-index:2147483647;display:flex;gap:8px;align-items:center;box-sizing:border-box;height:26px;padding:0 8px;border-radius:6px;background:#000a;color:#fff;font:12px system-ui;font-variant-numeric:tabular-nums}
    .seek input{flex:1;min-width:0;margin:0;accent-color:#43a025;cursor:pointer}
    [hidden]{display:none!important}
  </style>
  <div class="bar">
    <div class="head"><button class="info" data-a="more" aria-expanded="false" title="Show controls"><span class="status"></span><span class="time"></span></button>
    <button data-a="play" title="Play or pause">⏸</button><button data-a="close" title="Minimise">–</button></div>
    <div class="track"><div class="fill"></div></div>
    <div class="more" hidden><button data-a="pip">Picture-in-picture</button>${speedControls}<button data-a="auto">Auto scroll</button></div>
  </div>
  <button class="tab" data-a="open" title="Show panel"></button>
  <div class="seek" hidden><span class="now"></span><input type="range" min="0" max="1000" value="0" aria-label="Seek"><span class="total"></span></div>`;
  const $ = s => root.querySelector(s);

  const box = v => held?.v === v ? held.ph : v;

  function videos() {
    const list = [...document.querySelectorAll("video")];
    if (held?.ph.isConnected) list.push(held.v);
    return list;
  }

  function current() {
    let best = null, area = 0;
    for (const v of videos()) {
      const r = box(v).getBoundingClientRect();
      const a = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) *
                Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      if (a > area) { best = v; area = a; }
    }
    return best || held?.v || null;
  }

  // Move the real video into the window so Chrome keeps decoding it when the tab is hidden.
  function release() {
    if (!held) return;
    const { v, ph, css } = held;
    held = null;
    v.style.cssText = css;
    if (ph.isConnected) ph.replaceWith(v); else v.remove();
  }

  function hold(v) {
    if (!pip || !v || held?.v === v) return;
    release();
    const r = v.getBoundingClientRect(), ph = document.createElement("div");
    ph.style.cssText = `width:${r.width}px;height:${r.height}px`;
    held = { v, ph, css: v.style.cssText };
    v.before(ph);
    v.style.cssText = "width:100%;height:100%;object-fit:contain";
    pip.document.querySelector(".stage").append(v);
    v.play().catch(() => {});
  }

  const wrap = root.querySelector(".seek"), bar = wrap.querySelector("input");
  const stampOf = n => Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
  wrap.addEventListener("click", e => e.stopPropagation());
  bar.addEventListener("input", () => {
    const v = current();
    if (v?.duration) v.currentTime = (bar.value / 1000) * v.duration;
  });
  bar.addEventListener("pointerdown", e => { e.stopPropagation(); bar.dataset.drag = "1"; });
  for (const type of ["pointerup", "pointercancel"]) addEventListener(type, () => delete bar.dataset.drag, true);

  // Sits over the bottom edge of the reel on the Instagram page.
  function placeSeek(v) {
    wrap.hidden = !(site === "instagram" && cfg.instagram && cfg.panel !== "hidden" && onFeed() && v?.duration);
    if (wrap.hidden) return;
    $(".now").textContent = stampOf(v.currentTime);
    $(".total").textContent = stampOf(v.duration);
    const r = box(v).getBoundingClientRect();
    wrap.style.left = r.left + 8 + "px";
    wrap.style.width = Math.max(r.width - 16, 0) + "px";
    wrap.style.top = Math.min(r.bottom, innerHeight) - 30 + "px";
    if (!bar.dataset.drag) bar.value = (v.currentTime / v.duration) * 1000;
  }

  const rate = () => cfg.speedOn ? cfg.speed : 1;

  function paintSpeed(scope) {
    const t = scope.querySelector('[data-a="toggleSpeed"]');
    if (!t) return;
    t.textContent = "Speed control: " + (cfg.speedOn ? "On" : "Off");
    t.classList.toggle("on", cfg.speedOn);
    scope.querySelectorAll('[data-a="rate"]').forEach(b => b.classList.toggle("on", cfg.speedOn && Number(b.dataset.s) === cfg.speed));
  }

  function render() {
    const active = cfg[site] && cfg.panel !== "hidden" && onFeed();
    $(".bar").hidden = !active || cfg.panel === "min";
    $(".tab").hidden = !active || cfg.panel !== "min";
    paintSpeed(root);
    const v = current();
    renderPip(v);
    placeSeek(v);
    const d = v?.duration || 0, t = v?.currentTime || 0;
    const clock = n => Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
    const state = v?.paused ? "Paused" : "Active";
    $(".status").textContent = `${state} • ${rate()}×`;
    $(".tab").textContent = `${rate()}× ▾`;
    $(".time").textContent = `${clock(t)} / ${clock(d)}`;
    $(".fill").style.width = d ? (t / d) * 100 + "%" : "0";
    $('[data-a="play"]').textContent = v?.paused ? "▶" : "⏸";
    $('[data-a="auto"]').classList.toggle("on", cfg.autoScroll);
  }

  async function openPip() {
    if (pip) return pip.close();
    if (!window.documentPictureInPicture) return alert("This needs a newer version of desktop Chrome.");
    let w;
    try { w = await documentPictureInPicture.requestWindow({ width: 240, height: 426 }); }
    catch (e) { return alert("Couldn't open the window. Click the Picture-in-picture button and try again."); }
    pip = w;
    w.document.head.innerHTML = `<style>
      body{margin:0;height:100vh;overflow:hidden;background:#000}
      .stage{height:100%}
      .bar{position:fixed;left:0;right:0;bottom:0;display:flex;gap:6px;align-items:center;padding:6px 8px;background:#0008}
      button{border:0;border-radius:4px;background:none;color:#fff;font:12px system-ui;min-width:20px;padding:1px 2px;cursor:pointer}
      button.on{background:#43a025}
      input{flex:1;min-width:0;height:4px;accent-color:#43a025;cursor:pointer}
    </style>`;
    w.document.body.innerHTML = `<div class="stage"></div><div class="bar"><button data-a="play" title="Play or pause">⏸</button><input type="range" min="0" max="1000" value="0" aria-label="Seek"><button data-a="cycle" title="Change speed"></button><button data-a="auto" title="Auto scroll on or off">⤓</button></div>`;
    const seek = w.document.querySelector("input");
    seek.addEventListener("input", () => {
      const v = current();
      if (v?.duration) v.currentTime = (seek.value / 1000) * v.duration;
    });
    seek.addEventListener("pointerdown", () => seek.dataset.drag = "1");
    for (const type of ["pointerup", "pointercancel"]) w.addEventListener(type, () => delete seek.dataset.drag);
    // One reel per swipe: ignore further wheel events until the gesture goes quiet.
    let lastWheel = 0;
    const go = dir => { next(dir); userPaused = false; setTimeout(tick, 600); };
    w.addEventListener("wheel", e => {
      e.preventDefault();
      if (Math.abs(e.deltaY) < 10) return;
      const now = Date.now(), fresh = now - lastWheel > 250;
      lastWheel = now;
      if (fresh) go(Math.sign(e.deltaY));
    }, { passive: false });
    w.addEventListener("keydown", e => {
      const dir = { ArrowDown: 1, ArrowUp: -1 }[e.code];
      if (dir) { e.preventDefault(); go(dir); }
    });
    w.document.addEventListener("click", e => { const b = e.target.closest("[data-a]"); actions[b?.dataset.a]?.(b); });
    userPaused = false;
    document.documentElement.dataset.reelpilotPip = "1";
    hold(current());
    const timer = w.setInterval(tick, 250);
    w.addEventListener("pagehide", () => { w.clearInterval(timer); release(); pip = null; delete document.documentElement.dataset.reelpilotPip; });
    render();
  }

  function renderPip(v) {
    const seek = pip?.document.querySelector("input");
    if (!seek) return;
    if (v?.duration && !seek.dataset.drag) seek.value = (v.currentTime / v.duration) * 1000;
    const q = a => pip.document.querySelector(`[data-a="${a}"]`);
    q("play").textContent = v?.paused ? "▶" : "⏸";
    q("cycle").textContent = rate() + "×";
    q("auto").classList.toggle("on", cfg.autoScroll);
  }

  function next(dir = 1) {
    const v = current();
    if (!v) return;
    if (site === "youtube") {
      const id = dir > 0 ? "down" : "up", label = dir > 0 ? "Next video" : "Previous video";
      const b = document.querySelector(`#navigation-button-${id} button, button[aria-label="${label}"]`);
      if (b) return b.click();
    }
    const top = box(v).getBoundingClientRect().top;
    const target = videos()
      .map(el => ({ el, gap: (box(el).getBoundingClientRect().top - top) * dir }))
      .filter(x => x.gap > 100).sort((a, b) => a.gap - b.gap)[0];
    const behavior = document.hidden ? "instant" : "smooth";
    if (target) box(target.el).scrollIntoView({ behavior, block: "center" });
    else {
      let el = box(v).parentElement;
      while (el && !(el.scrollHeight > el.clientHeight + 100 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
      if (el) el.scrollBy({ top: el.clientHeight * dir, behavior });
      else window.scrollBy({ top: innerHeight * dir, behavior });
    }
  }

  const actions = {
    more: () => {
      const m = $(".more");
      m.hidden = !m.hidden;
      $(".info").setAttribute("aria-expanded", String(!m.hidden));
    },
    play: () => { const v = current(); if (!v) return; userPaused = !v.paused; userPaused ? v.pause() : v.play(); render(); },
    close: () => chrome.storage.sync.set({ panel: "min" }),
    open: () => chrome.storage.sync.set({ panel: "open" }),
    pip: openPip,
    prev: () => next(-1),
    nextVideo: () => next(1),
    rate: b => chrome.storage.sync.set({ speed: Number(b.dataset.s), speedOn: true }),
    cycle: () => chrome.storage.sync.set({ speed: SPEEDS[(SPEEDS.indexOf(rate()) + 1) % SPEEDS.length], speedOn: true }),
    toggleSpeed: () => chrome.storage.sync.set({ speedOn: !cfg.speedOn }),
    auto: () => chrome.storage.sync.set({ autoScroll: !cfg.autoScroll })
  };

  root.addEventListener("click", e => { e.stopPropagation(); const b = e.target.closest("[data-a]"); actions[b?.dataset.a]?.(b); });
  addEventListener("keydown", e => {
    if (!e.altKey || !cfg[site] || !onFeed() || e.repeat) return;
    const a = { KeyP: "pip", KeyA: "auto" }[e.code];
    if (a) { e.preventDefault(); actions[a](); }
  }, true);

  let stamp = Date.now(), unsaved = 0, watching = "", watched = 0;
  const seen = new Set();
  const session = { id: Date.now() + "-" + Math.random(), site, start: Date.now(), seconds: 0, count: 0 };
  const day = d => d.toLocaleDateString("en-CA");

  async function track() {
    const now = Date.now(), gap = Math.min(now - stamp, 2000) / 1000;
    stamp = now;
    const v = cfg[site] && onFeed() && current();
    if (!v || v.paused || (document.hidden && !pip)) return;
    unsaved += gap;
    // A video counts once, after 2 seconds of playback.
    const key = site === "youtube" ? location.pathname : v.currentSrc;
    if (key !== watching) { watching = key; watched = 0; }
    watched += gap;
    if (watched >= 2) seen.add(key);
    if (unsaved < 2) return;
    const add = unsaved;
    unsaved = 0;
    const { stats = {} } = await chrome.storage.local.get("stats");
    const today = (stats[day(new Date())] ||= {});
    today[site] = (today[site] || 0) + add;
    Object.keys(stats).sort().slice(0, -7).forEach(k => delete stats[k]);
    session.seconds += add;
    session.count = seen.size;
    const { sessions = [] } = await chrome.storage.local.get("sessions");
    const others = sessions.filter(x => x.id !== session.id);
    await chrome.storage.local.set({ stats, sessions: [session, ...others].sort((a, b) => b.start - a.start).slice(0, 10) });
  }

  function tick() {
    track();
    if (!host.isConnected) document.documentElement.append(host);
    render();
    if (!cfg[site] || !onFeed()) return;
    const v = current();
    if (!v) return;
    hold(v);
    if (pip && document.hidden && v.paused && !v.ended && !userPaused) v.play().catch(() => {});
    if (cfg.speedOn) v.playbackRate = cfg.speed;
    const same = v === lastVideo && v.currentSrc === lastSrc;
    if (!same) { clearTimeout(pending); pending = null; }
    const t = v.currentTime, d = v.duration;
    const finished = v.ended || (d && (t >= d - 0.3 || (same && last > d - 1 && t < 1)));
    if (cfg.autoScroll && finished && !pending) {
      pending = setTimeout(() => { if (cfg.autoScroll && current() === v) next(); pending = null; }, 50);
    }
    lastVideo = v; lastSrc = v.currentSrc; last = t;
  }
  setInterval(tick, 250);
  addEventListener("scroll", () => placeSeek(current()), true);
  addEventListener("resize", () => placeSeek(current()));

  chrome.storage.sync.get(DEFAULTS).then(s => { cfg = s; render(); });
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== "sync") return;
    for (const k in ch) cfg[k] = ch[k].newValue;
    if (ch.speedOn && !cfg.speedOn) document.querySelectorAll("video").forEach(v => v.playbackRate = 1);
    render();
  });
})();
