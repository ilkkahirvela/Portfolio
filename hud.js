// ============================
// Game chrome layer
// Boot sequence, HUD bar, scanlines, achievement toasts.
// Exposes window.HUD = { toast, addScore, achieve, loading, relabel }.
// ============================
(() => {
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isHome = !!document.getElementById("about");

  // Chrome DOM: scanlines, HUD bar, toast stack
  document.body.classList.add("has-chrome");

  const scanlines = document.createElement("div");
  scanlines.className = "crt-scanlines";
  scanlines.setAttribute("aria-hidden", "true");

  const bar = document.createElement("div");
  bar.className = "hud-bar";
  bar.setAttribute("aria-hidden", "true");
  bar.innerHTML = `
    <span class="hud-section"></span>
    <div class="hud-xp"><i></i></div>
    <span class="hud-pct">0%</span>
    <span class="hud-score">SCORE <b>000000</b></span>`;

  const toasts = document.createElement("div");
  toasts.className = "hud-toasts";
  toasts.setAttribute("aria-hidden", "true");

  document.body.append(scanlines, bar, toasts);

  // Score and toasts (the score persists across visits)
  let score = 0;
  const unlocked = new Set();
  // Read (or re-read) the stored score. Re-read whenever this page may be
  // stale: back/forward restores a page from memory as it was, so without
  // this an achievement earned on another page was missing here, and the next
  // save from this page wrote over it.
  function load() {
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem("ih-hud")) || null; }
    catch { /* storage unavailable: start empty */ }
    score = Number(stored?.score) || 0;
    unlocked.clear();
    if (Array.isArray(stored?.unlocked)) stored.unlocked.forEach(k => unlocked.add(k));
  }
  load();

  function save() {
    try { localStorage.setItem("ih-hud", JSON.stringify({ score, unlocked: [...unlocked] })); }
    catch { /* storage unavailable: session-only score */ }
  }

  const scoreEl = bar.querySelector(".hud-score b");
  scoreEl.textContent = String(score).padStart(6, "0");

  function reload() {
    load();
    scoreEl.textContent = String(score).padStart(6, "0");
  }
  window.addEventListener("pageshow", e => { if (e.persisted) reload(); });
  window.addEventListener("storage", e => { if (e.key === "ih-hud" || e.key === null) reload(); });   // other tabs

  function addScore(n) {
    const from = score;
    score += n;
    save();
    if (REDUCED) {
      scoreEl.textContent = String(score).padStart(6, "0");
      return;
    }
    const t0 = performance.now();
    (function tick(t) {
      const p = Math.min((t - t0) / 400, 1);
      scoreEl.textContent = String(Math.round(from + (score - from) * p)).padStart(6, "0");
      if (p < 1) requestAnimationFrame(tick);
    })(t0);
  }

  // On phones toasts play inside the HUD bar (chrome.css), which has room for
  // one at a time, so they queue there; wider screens stack them in the corner.
  const barToasts = window.matchMedia("(max-width: 640px)");
  let toastQueue = Promise.resolve();

  function showToast(name, pts, hold) {
    return new Promise(done => {
      const el = document.createElement("div");
      el.className = "hud-toast";
      const label = document.createElement("b");
      label.textContent = "★ achievement unlocked";
      const text = document.createElement("span");
      text.textContent = pts ? `${name} · +${pts}` : name;
      el.append(label, text);
      toasts.appendChild(el);
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("show")));
      setTimeout(() => el.classList.remove("show"), hold);
      setTimeout(() => { el.remove(); done(); }, hold + 500);
    });
  }

  function toast(name, pts = 0) {
    if (barToasts.matches) {
      toastQueue = toastQueue.then(() => showToast(name, pts, 2400));
    } else {
      showToast(name, pts, 2900);
    }
    if (pts) addScore(pts);
  }

  function achieve(key, name, pts = 0) {
    if (unlocked.has(key)) return;
    unlocked.add(key);
    save();
    toast(name, pts);
  }

  // NOW LOADING screen for internal navigation. The browser is already loading
  // the next page when this is called; the screen only appears if that takes
  // longer than LOADING_DELAY, so fast page changes stay instant and slow ones
  // still show that something is happening.
  const LOADING_DELAY = 300;
  let loadingTimer = 0;
  function loading(label) {
    clearTimeout(loadingTimer);
    loadingTimer = setTimeout(() => showLoading(label), LOADING_DELAY);
  }
  // A page put in the back/forward cache freezes its timers: without this, a
  // pending timer would fire on return and cover the restored page
  window.addEventListener("pagehide", () => clearTimeout(loadingTimer));

  function showLoading(label) {
    const wipe = document.createElement("div");
    wipe.className = "load-wipe";
    wipe.setAttribute("aria-hidden", "true");
    const inner = document.createElement("div");
    inner.className = "load-inner";
    const lbl = document.createElement("div");
    lbl.className = "load-label";
    lbl.textContent = "Now Loading";
    const target = document.createElement("div");
    target.className = "load-target";
    target.textContent = label || "";
    const barWrap = document.createElement("div");
    barWrap.className = "load-bar";
    barWrap.appendChild(document.createElement("i"));
    inner.append(lbl, target, barWrap);
    wipe.appendChild(inner);
    document.body.appendChild(wipe);
    requestAnimationFrame(() => requestAnimationFrame(() => wipe.classList.add("in")));
  }

  // Screens can rename their HUD label (the continue screen follows its own
  // state); filled in by the section tracker below, a no-op until then
  let relabel = () => {};

  window.HUD = { toast, addScore, achieve, loading, relabel: (id, text) => relabel(id, text) };

  // Scroll progress and scroll achievements
  const xpFill = bar.querySelector(".hud-xp i");
  const pctEl = bar.querySelector(".hud-pct");

  function onScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
    xpFill.style.width = (p * 100) + "%";
    pctEl.textContent = Math.round(p * 100) + "%";
    if (isHome) {
      if (window.scrollY > window.innerHeight * 0.5) achieve("left-title", "LEFT THE TITLE SCREEN", 50);
      if (p > 0.985) achieve("credits", "CREDITS ROLL", 100);
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Section tracking: HUD label and one-shot banners
  // The active section is the last one whose top has crossed a reference line
  // near the top of the viewport. Picking it from scroll position (rather than
  // IntersectionObserver, where several sections can intersect at once on a
  // tall screen) gives the same answer on every screen size.
  const LABELS = {
    "about": "TITLE SCREEN",
    "projects": "LEVEL SELECT",
    "tech-exp": "STAT SHEET",
    "contact": "CONTINUE?",
    "project-details": "LEVEL BRIEFING",
  };
  const sectionEl = bar.querySelector(".hud-section");
  const sections = Array.from(document.querySelectorAll("section[id]")).filter(s => LABELS[s.id]);

  if (sections.length) {
    // Banner sweep (home only): reused by the tracker below.
    let showBanner = () => {};
    if (isHome && !REDUCED) {
      const bannerEl = document.createElement("div");
      bannerEl.className = "hud-banner";
      bannerEl.setAttribute("aria-hidden", "true");
      document.body.appendChild(bannerEl);

      let bannerTimer;
      showBanner = (text) => {
        clearTimeout(bannerTimer);
        bannerEl.textContent = text;
        bannerEl.classList.remove("show");
        void bannerEl.offsetWidth; // restart the sweep
        bannerEl.classList.add("show");
        bannerTimer = setTimeout(() => bannerEl.classList.remove("show"), 1200);
      };
    }

    let activeId = null;
    const bannered = new Set();

    relabel = (id, text) => {
      if (!LABELS[id]) return;
      LABELS[id] = text;
      if (activeId === id) sectionEl.textContent = text;
    };

    function updateSection() {
      // Reference line in the upper portion of the viewport. Capped well below
      // the shortest real section height so that after an #anchor jump (which
      // pins a section's top near the viewport top) the line still lands inside
      // that section, keeping the choice consistent on tall screens. Sitting
      // lower than the header also lets trailing sections reach it with less
      // scroll, so each one still activates on tall monitors.
      const line = Math.min(window.innerHeight * 0.4, 440);
      let active = sections[0];
      for (const s of sections) {
        if (s.getBoundingClientRect().top <= line) active = s;
      }
      // The last section can be too short to ever reach the line on tall
      // screens (you run out of scroll first), so pin it once at the page bottom.
      const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      if (atBottom) active = sections[sections.length - 1];
      if (!active || active.id === activeId) return;
      activeId = active.id;
      sectionEl.textContent = LABELS[active.id];
      // Banner the section once per visit; the title screen never banners.
      if (active.id !== "about" && !bannered.has(active.id)) {
        bannered.add(active.id);
        showBanner(LABELS[active.id]);
      }
    }

    window.addEventListener("scroll", updateSection, { passive: true });
    window.addEventListener("resize", updateSection, { passive: true });
    window.addEventListener("hashchange", updateSection);
    window.addEventListener("pageshow", updateSection);
    // Run now and again after the browser applies any #hash scroll on load.
    updateSection();
    requestAnimationFrame(updateSection);
    window.addEventListener("load", () => requestAnimationFrame(updateSection));
  }

  // Konami code
  {
    const SEQ = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown",
                 "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
    let pos = 0;
    window.addEventListener("keydown", (e) => {
      pos = (e.key === SEQ[pos]) ? pos + 1 : (e.key === SEQ[0] ? 1 : 0);
      if (pos !== SEQ.length) return;
      pos = 0;
      achieve("konami", "OLD SCHOOL: code accepted", 500);
      if (!REDUCED) {
        document.body.classList.add("crt-flash");
        setTimeout(() => document.body.classList.remove("crt-flash"), 700);
      }
    });
  }

  // Boot sequence: once per session, skipped under reduced motion. The overlay
  // is put in by an inline script at the top of <body>, so it covers the page
  // from the first paint, and its log and bar animate in CSS (css/chrome.css)
  // while the rest loads. This ends it once the page is ready: at least
  // BOOT_MIN_MS after navigation, with the fonts in (capped).
  const existingBoot = document.getElementById("chromeBoot");
  if (REDUCED || sessionStorage.getItem("ih-booted")) {
    existingBoot?.remove();
    return;
  }
  sessionStorage.setItem("ih-booted", "1");

  const BOOT_MIN_MS = 1000;   // never shorter than the log takes to play
  const FONT_WAIT_MS = 1200;  // how long past that to wait for the web fonts

  let boot = existingBoot;
  if (!boot) {
    // The inline script didn't run (page without it): build the same overlay
    const lines = ["> IH-OS v1.0: portfolio kernel", '> mounting /projects .......... <span class="boot-count">OK</span>',
      "> loading pixel shaders ....... OK", "> waking recruiter interface .. OK", "> INSERT PLAYER"];
    boot = document.createElement("div");
    boot.id = "chromeBoot";
    boot.setAttribute("aria-hidden", "true");
    boot.innerHTML = `<div class="boot-inner"><pre class="boot-log">${lines.map((l, i) => `<span class="boot-line" style="--i:${i}">${l}</span>`).join("")}</pre>` +
      `<div class="boot-bar"><i class="boot-fill"></i></div>` +
      `<div class="boot-skip"><span class="hint-pointer">click or press any key to skip</span><span class="hint-touch">tap to skip</span></div></div>`;
    document.body.appendChild(boot);
  }

  const countEl = boot.querySelector(".boot-count");
  if (countEl && typeof PROJECTS !== "undefined" && Array.isArray(PROJECTS)) countEl.textContent = `${PROJECTS.length} found`;

  let bootDone = false;
  function finishBoot() {
    if (bootDone) return;
    bootDone = true;
    boot.classList.add("done");
    setTimeout(() => boot.remove(), 600);
    skipEvents.forEach(t => window.removeEventListener(t, finishBoot));
  }

  // Ready: the scripts have run (we're here), the minimum has passed since
  // navigation, and the fonts are loaded or we've waited long enough for them
  const minLeft = Math.max(0, BOOT_MIN_MS - performance.now());
  const fontsReady = document.fonts?.ready ?? Promise.resolve();
  Promise.all([
    new Promise(r => setTimeout(r, minLeft)),
    Promise.race([fontsReady, new Promise(r => setTimeout(r, minLeft + FONT_WAIT_MS))]),
  ]).then(finishBoot);

  // Any key, click, tap, wheel or swipe skips (a swipe used to scroll the page
  // underneath while the boot kept playing)
  const skipEvents = ["keydown", "touchstart", "wheel"];
  skipEvents.forEach(t => window.addEventListener(t, finishBoot, { passive: true }));
  boot.addEventListener("click", finishBoot);
})();
