// ============================
// Game chrome layer
// Boot sequence, HUD bar, scanlines, achievement toasts and the achievements panel.
// Exposes window.HUD = { toast, achieve, toyPlayed, loading, relabel }.
// ============================
(() => {
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isHome = !!document.getElementById("about");

  // Every achievement on the site, in the panel's order. The hint is what a
  // locked one shows (keep it to one line: about 32 characters fits a 320px
  // phone); the calls to achieve() elsewhere pass the toast text.
  // A secret one stays off the list and the count until found, and the
  // completionist award doesn't need it.
  const ACHIEVEMENTS = [
    // Heads the list; awarded by achieve() itself once every other
    // (non-secret) one is in
    { key: "completionist",  title: "Completionist",         desc: "Found every achievement",         hint: "Leave nothing undiscovered" },
    { key: "journey",        title: "The journey begins",    desc: "Pressed start",                   hint: "It all starts with one button" },
    { key: "scout",          title: "Scout",                 desc: "Browsed the levels",              hint: "Take a closer look at three levels" },
    { key: "curator",        title: "Curator",               desc: "Filtered the archive",            hint: "Sort through the level select" },
    { key: "intel",          title: "Intel gathered",        desc: "Opened a level's gallery",        hint: "Some levels have pictures inside" },
    { key: "all-clear",      title: "All clear",             desc: "Cleared every level",             hint: "Play every level to the end" },
    { key: "wizard-spell",   title: "Abracadabra",           desc: "The wizard cast a spell",         hint: "The wizard takes requests" },
    { key: "wizard-recolor", title: "Suited for work",       desc: "Saw the wizard's new look",       hint: "Ask about the wizard's status" },
    { key: "contact",        title: "Contact acquired",      desc: "Copied the email address",        hint: "Take the address with you" },
    { key: "credits",        title: "Credits roll",          desc: "Reached the very end",            hint: "See it all the way to the bottom" },
    { key: "patience",       title: "Patience pays",         desc: "Outlasted the continue screen",   hint: "What if you never continue?" },
    { key: "konami",         title: "Old school",            desc: "Entered the code",                hint: "Know any old cheat codes?", secret: true },
  ];
  const COMPLETE = "completionist";

  // Completionist's diamond: pixel art (13x11) drawn as SVG squares so it stays
  // crisp at any size, with a slow pulsing glow (chrome.css). Locked, it's a
  // dim silhouette. `n` is the size of one art pixel in CSS pixels.
  const GEM = [
    "....OOOOO....",
    "...OWWLLMO...",
    "..OWWLWLMMO..",
    ".OWWWLLLMMMO.",
    "OLLLLLLLLMMDO",
    ".OLWLLLMMMDO.",
    "..OLWLLMMDO..",
    "...OLLLMDO...",
    "....OLMDO....",
    ".....OMO.....",
    "......O......",
  ];
  const GEM_COLOURS = { O: "#3E4D5C", W: "#FFFFFF", L: "#DCE6EF", M: "#A9BCCE", D: "#7A8EA3" };
  function gemSvg(n, locked = false) {
    let px = "";
    GEM.forEach((row, y) => [...row].forEach((c, x) => {
      if (c !== ".") px += `<rect x="${x}" y="${y}" width="1" height="1" fill="${locked ? (c === "O" ? "#2A2622" : "#3A3631") : GEM_COLOURS[c]}"/>`;
    }));
    return `<svg class="hud-gem" viewBox="0 0 13 11" width="${13 * n}" height="${11 * n}" shape-rendering="crispEdges" aria-hidden="true">${px}</svg>`;
  }
  const LISTED = ACHIEVEMENTS.filter(a => !a.secret);
  const SECRETS = ACHIEVEMENTS.filter(a => a.secret);

  // Chrome DOM: scanlines, HUD bar, toast slot, achievements panel
  document.body.classList.add("has-chrome");

  const scanlines = document.createElement("div");
  scanlines.className = "crt-scanlines";
  scanlines.setAttribute("aria-hidden", "true");

  // The bar is decoration except for the achievement count, which opens the
  // panel. Until the visitor presses start in the panel it reads ACHIEVEMENTS.
  const bar = document.createElement("div");
  bar.className = "hud-bar";
  bar.innerHTML = `
    <span class="hud-section" aria-hidden="true"></span>
    <div class="hud-xp" aria-hidden="true"><i></i></div>
    <span class="hud-pct" aria-hidden="true">0%</span>
    <button class="hud-ach-toggle" type="button" aria-expanded="false" aria-controls="hudAch">
      <span class="hud-start" aria-hidden="true">★ Achievements</span>
      <span class="hud-ach-count" aria-hidden="true"><i>★</i><span></span></span>
    </button>`;

  const toasts = document.createElement("div");
  toasts.className = "hud-toasts";
  toasts.setAttribute("aria-hidden", "true");

  const panel = document.createElement("div");
  panel.className = "hud-ach";
  panel.id = "hudAch";
  panel.hidden = true;
  panel.tabIndex = -1;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Achievements");

  document.body.append(scanlines, bar, panel, toasts);

  // Achievements are opt-in: nothing is earned (no toasts) until the
  // visitor presses start in the panel. Pressing start begins a fresh run;
  // finishing one offers a new run. All of it persists across visits.
  // `seen` is how many were unlocked when the panel was last opened: more
  // than that lights the star.
  let playing = false;
  const unlocked = new Set();
  let seen = 0;
  // Read (or re-read) the stored state. Re-read whenever this page may be
  // stale: back/forward restores a page from memory as it was, so without
  // this an achievement earned on another page was missing here, and the next
  // save from this page wrote over it.
  function load() {
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem("ih-hud")) || null; }
    catch { /* storage unavailable: start empty */ }
    playing = stored?.playing === true;
    unlocked.clear();
    if (playing && Array.isArray(stored?.unlocked)) stored.unlocked.forEach(k => unlocked.add(k));
    seen = playing && Number.isFinite(stored?.seen) ? stored.seen : unlocked.size;
  }
  load();

  function save() {
    try { localStorage.setItem("ih-hud", JSON.stringify({ playing, unlocked: [...unlocked], seen })); }
    catch { /* storage unavailable: session-only progress */ }
  }

  const achBtn = bar.querySelector(".hud-ach-toggle");
  // The ACHIEVEMENTS label glows a few times on the first page of a visit (once the boot
  // screen is out of the way, see the end of this file), then holds still:
  // blinking for good pulled the eye from the page
  let blinkStart = false;
  try {
    if (!sessionStorage.getItem("ih-start-blinked")) {
      blinkStart = true;
      sessionStorage.setItem("ih-start-blinked", "1");
    }
  } catch { /* storage unavailable: no blink */ }
  const startBlink = () => { if (blinkStart) achBtn.classList.add("is-fresh"); };
  const achCountEl = achBtn.querySelector(".hud-ach-count span");
  const earned = () => LISTED.filter(a => unlocked.has(a.key)).length;
  const secretsFound = () => SECRETS.filter(a => unlocked.has(a.key)).length;
  // A found secret joins the count and its total: 11/11, then 12/12
  const countText = sep => `${earned() + secretsFound()}${sep}${LISTED.length + secretsFound()}`;

  const achIconEl = achBtn.querySelector(".hud-ach-count i");
  function renderCount() {
    achCountEl.textContent = countText("/");
    // the count's star becomes the diamond once Completionist is in
    const icon = playing && unlocked.has(COMPLETE) ? "gem" : "star";
    if (achIconEl.dataset.icon !== icon) {
      achIconEl.dataset.icon = icon;
      achIconEl.innerHTML = icon === "gem" ? gemSvg(1) : "★";
    }
    achBtn.classList.toggle("is-off", !playing);
    achBtn.classList.toggle("has-new", playing && unlocked.size > seen);
    achBtn.classList.toggle("is-complete", playing && unlocked.has(COMPLETE));
    achBtn.setAttribute("aria-label", !playing
      ? "Achievements: off. Open to start"
      : `Achievements: ${earned() + secretsFound()} of ${LISTED.length + secretsFound()} unlocked`
        + (unlocked.size > seen ? ", new ones to see" : ""));
  }
  renderCount();

  function reload() {
    load();
    renderCount();
    if (!panel.hidden) renderPanel();
  }
  window.addEventListener("pageshow", e => { if (e.persisted) reload(); });
  window.addEventListener("storage", e => { if (e.key === "ih-hud" || e.key === null) reload(); });   // other tabs

  // Toasts play one at a time, with a short breath between them, so a burst of
  // unlocks reads as a sequence instead of a pile. On phones they play inside
  // the HUD bar (chrome.css).
  const barToasts = window.matchMedia("(max-width: 640px)");
  const TOAST_GAP = 250;
  let toastQueue = Promise.resolve();

  function showToast(name, hold, heading, cls) {
    return new Promise(done => {
      const el = document.createElement("div");
      el.className = "hud-toast" + (cls ? ` ${cls}` : "");
      if (cls === "is-complete") {
        const gem = document.createElement("i");
        gem.className = "hud-toast__gem";
        gem.innerHTML = gemSvg(3);
        el.append(gem);
      }
      const label = document.createElement("b");
      label.textContent = heading;
      const text = document.createElement("span");
      text.textContent = name;
      el.append(label, text);
      toasts.appendChild(el);
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("show")));
      setTimeout(() => { el.classList.remove("show"); el.classList.add("leaving"); }, hold);
      setTimeout(() => { el.remove(); done(); }, hold + 500);
    });
  }

  function toast(name, heading = "★ achievement unlocked", cls = "") {
    const hold = (barToasts.matches ? 2400 : 2900) + (cls ? 1000 : 0);
    toastQueue = toastQueue
      .then(() => showToast(name, hold, heading, cls))
      .then(() => new Promise(r => setTimeout(r, TOAST_GAP)));
  }

  const fresh = new Set();   // unlocked while the panel was open: rows to light up
  function achieve(key, name) {
    if (!playing || unlocked.has(key)) return;
    unlocked.add(key);
    save();
    renderCount();
    if (SECRETS.some(a => a.key === key)) toast(name, "✦ secret achievement", "is-secret");
    else toast(name);
    // The last listed one in brings the completionist award, right behind it
    // (once: a secret found afterwards must not bring it again)
    if (key !== COMPLETE && !unlocked.has(COMPLETE) && LISTED.every(a => a.key === COMPLETE || unlocked.has(a.key))) {
      unlocked.add(COMPLETE);
      save();
      renderCount();
      toast("COMPLETIONIST: every achievement found", "100% complete", "is-complete");
      if (!panel.hidden) { fresh.add(COMPLETE); setTimeout(() => fresh.delete(COMPLETE), 1700); }
    }
    // With the panel open, the new row lights up in the list as well
    if (!panel.hidden) {
      fresh.add(key);
      setTimeout(() => fresh.delete(key), 1700);   // light up once, not on every re-render
      renderPanel();
    }
  }

  // Achievements off, and the visitor plays with a toy that would have earned
  // one (a wizard spell or the Status row in avatar.js, the cheat code here,
  // waiting out the continue screen in scripts.js): once a visit, a quiet
  // toast points at the switch and the corner label glows. Just browsing
  // never brings it up.
  function toyPlayed() {
    if (playing) return;
    try {
      if (sessionStorage.getItem("ih-toy-hint")) return;
      sessionStorage.setItem("ih-toy-hint", "1");
    } catch { return; }
    toast("Press Achievements to start collecting", "☆ achievement missed", "is-hint");
    nudge();
  }

  // The corner label glows a few times to show where the achievements are:
  // with the hint above, at the very bottom of a page, and while THANKS FOR
  // PLAYING is hovered. Only while they're off (the label is showing), and a
  // glow already running is left to finish.
  function nudge() {
    if (playing || achBtn.classList.contains("is-nudge")) return;
    achBtn.classList.remove("is-fresh");
    void achBtn.offsetWidth;
    achBtn.classList.add("is-nudge");
    achBtn.addEventListener("animationend", () => achBtn.classList.remove("is-nudge"), { once: true });
  }
  document.querySelector("footer .footer-thanks")?.addEventListener("pointerenter", nudge);

  // A run: start (or start over) wipes the progress; ending one turns it off.
  // Level clears live on their own: earned before START they stay and count,
  // and only New run (`over`) takes them off again.
  const hasLevels = typeof LEVEL_CLEAR !== "undefined";
  function startRun(over = false) {
    playing = true;
    unlocked.clear();
    seen = 0;
    closePanel(true);
    if (over && hasLevels) LEVEL_CLEAR.reset();   // every level's mark comes off
    achieve("journey", "THE JOURNEY BEGINS");   // the first one is free
    // every level already cleared before the run: ALL CLEAR is in right away
    if (!over && hasLevels && LEVEL_CLEAR.allCleared()) achieve("all-clear", "ALL CLEAR: every level cleared");
    // the continue screen was waited out before the run and still reads FREE
    // PLAY (not NEW CHALLENGER): PATIENCE PAYS is in too
    if (!over && document.getElementById("continueScreen")?.dataset.state === "free") achieve("patience", "PATIENCE PAYS");
    seen = unlocked.size;                           // and already seen
    save();
    renderCount();
  }

  function endRun() {
    playing = false;
    unlocked.clear();
    seen = 0;
    save();
    renderCount();
    renderPanel();
    panel.focus({ preventScroll: true });
  }

  function button(cls, text, onClick) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = cls;
    btn.textContent = text;
    btn.addEventListener("click", onClick);
    return btn;
  }

  // End run and New run wipe the run, so they take a press and hold (HOLD_MS): the fill
  // creeps across and the button starts to shake near the end (chrome.css).
  // Letting go early drains it. Keyboard: hold Space or Enter.
  const HOLD_MS = 1200;
  function holdButton(cls, text, onDone) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `${cls} is-hold`;
    btn.style.setProperty("--hold", `${HOLD_MS}ms`);
    btn.innerHTML = `<span></span>`;
    btn.firstChild.textContent = text;
    btn.setAttribute("aria-label", `${text}: press and hold`);
    let timer = null;
    const start = () => {
      if (timer) return;
      btn.classList.add("is-holding");
      timer = setTimeout(() => { timer = null; btn.classList.remove("is-holding"); onDone(); }, HOLD_MS);
    };
    const stop = () => {
      if (!timer) return;
      clearTimeout(timer);
      timer = null;
      btn.classList.remove("is-holding");
    };
    btn.addEventListener("pointerdown", e => { if (e.button === 0) start(); });
    ["pointerup", "pointerleave", "pointercancel", "blur"].forEach(ev => btn.addEventListener(ev, stop));
    btn.addEventListener("keydown", e => {
      if (e.key !== " " && e.key !== "Enter") return;
      e.preventDefault();
      if (!e.repeat) start();
    });
    btn.addEventListener("keyup", e => { if (e.key === " " || e.key === "Enter") stop(); });
    btn.addEventListener("contextmenu", e => e.preventDefault());   // long press on touch
    return btn;
  }

  // Achievements panel: opened from the HUD count. Unlocked ones show what they
  // were for; locked ones show ??? and a hint, so there is something to go find.
  // Before a run it shows the same list with the start button above it.
  function renderPanel() {
    const complete = playing && unlocked.has(COMPLETE);
    const allSecrets = secretsFound() === SECRETS.length;
    panel.innerHTML = "";
    panel.classList.toggle("is-off", !playing);
    const head = document.createElement("div");
    head.className = "hud-ach__head";
    head.innerHTML = `<b>Achievements</b><span>${playing ? countText(" / ") : "Off"}</span>`;
    panel.append(head);

    if (!playing) {
      const intro = document.createElement("div");
      intro.className = "hud-ach__start";
      const copy = document.createElement("p");
      copy.textContent = "Achievements are hidden all over the site. Press start to begin.";
      intro.append(copy, button("hud-ach__btn", "▶ Press start", () => startRun()));
      panel.append(intro);
    }

    const list = document.createElement("ol");
    list.className = "hud-ach__list";
    list.tabIndex = -1;
    // Listed ones in order, then secrets: a found secret shows up at the end;
    // an unfound one only surfaces as a mystery row once everything else is done
    const rows = [...LISTED, ...SECRETS.filter(a => unlocked.has(a.key) || complete)];
    for (const a of rows) {
      const got = unlocked.has(a.key);
      const li = document.createElement("li");
      li.className = (got ? "is-got" : "is-locked")
        + (a.key === COMPLETE ? " is-complete" : "") + (a.secret ? " is-secret" : "")
        + (fresh.has(a.key) ? " is-new" : "");
      const star = document.createElement("i");
      star.setAttribute("aria-hidden", "true");
      if (a.key === COMPLETE) star.innerHTML = gemSvg(2, !got);
      // locked ones are the hollow version of their mark: ☆ for ★, ✧ for ✦
      else star.textContent = a.secret ? (got ? "✦" : "✧") : (got ? "★" : "☆");
      const body = document.createElement("div");
      const title = document.createElement("b");
      title.textContent = got ? a.title : "???";
      const desc = document.createElement("span");
      desc.textContent = got ? a.desc : a.hint;
      body.append(title, desc);
      li.append(star, body);
      if (!got) li.setAttribute("aria-label", `Locked${a.secret ? " secret" : ""}. Hint: ${a.hint}`);
      list.appendChild(li);
    }
    panel.append(list);

    if (playing) {
      const foot = document.createElement("div");
      foot.className = "hud-ach__foot";
      const note = document.createElement("p");
      // Everything listed but a secret still out there: the footer has doubts.
      // The secret found as well: that's the true ending.
      if (complete && allSecrets) {
        // the mark sits in the list's icon column, the words under the titles
        note.className = "is-true";
        foot.classList.add("is-true-end");
        note.innerHTML = `<i aria-hidden="true">✦</i><span>True ending</span>`;
      } else {
        note.textContent = complete ? "100% complete. Right?" : "Progress is saved in this browser.";
        if (complete) note.className = "is-doubt";
      }
      foot.append(note, complete
        ? holdButton("hud-ach__btn", "▶ New run", () => startRun(true))
        : holdButton("hud-ach__end", "End run", endRun));
      panel.append(foot);
    }
  }

  function openPanel() {
    renderPanel();
    panel.hidden = false;
    placeToasts();
    // A toast already up would sit on the panel while its slot glided up, so
    // the slot jumps instead and the toast plays its entrance again up there
    const showing = [...toasts.querySelectorAll(".hud-toast.show")];
    if (showing.length) {
      toasts.style.transition = "none";
      showing.forEach(el => { el.style.transition = "none"; el.classList.remove("show"); });
    }
    document.body.classList.add("hud-ach-open");   // toasts move above it (chrome.css)
    if (showing.length) {
      void toasts.offsetWidth;
      toasts.style.transition = "";
      showing.forEach(el => { el.style.transition = ""; });
      requestAnimationFrame(() => showing.forEach(el => { if (!el.classList.contains("leaving")) el.classList.add("show"); }));
    }
    achBtn.setAttribute("aria-expanded", "true");
    seen = unlocked.size;
    save();
    renderCount();
    panel.focus({ preventScroll: true });
  }

  // With the panel open, the toast slot sits just above its top edge. Kept in
  // step as the panel's height changes (rows appear, the window resizes).
  function placeToasts() {
    toasts.style.setProperty("--above", `${Math.round(window.innerHeight - panel.getBoundingClientRect().top + 12)}px`);
  }
  if ("ResizeObserver" in window) new ResizeObserver(() => { if (!panel.hidden) placeToasts(); }).observe(panel);
  window.addEventListener("resize", () => { if (!panel.hidden) placeToasts(); });

  function closePanel(returnFocus) {
    if (panel.hidden) return;
    panel.hidden = true;
    document.body.classList.remove("hud-ach-open");
    fresh.clear();
    achBtn.setAttribute("aria-expanded", "false");
    if (returnFocus) achBtn.focus({ preventScroll: true });
  }

  achBtn.addEventListener("click", () => (panel.hidden ? openPanel() : closePanel(false)));
  document.addEventListener("keydown", e => { if (e.key === "Escape") closePanel(true); });
  document.addEventListener("pointerdown", e => {
    if (!panel.hidden && !panel.contains(e.target) && !achBtn.contains(e.target)) closePanel(false);
  });
  panel.addEventListener("focusout", e => {
    if (!panel.contains(e.relatedTarget) && e.relatedTarget !== achBtn && e.relatedTarget) closePanel(false);
  });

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

  window.HUD = { toast, achieve, toyPlayed, loading, relabel: (id, text) => relabel(id, text) };

  // Scroll progress, the credits achievement, and the label's glow on
  // reaching the bottom (again only after leaving it)
  const xpFill = bar.querySelector(".hud-xp i");
  const pctEl = bar.querySelector(".hud-pct");
  let atBottom = false;

  function onScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
    xpFill.style.width = (p * 100) + "%";
    pctEl.textContent = Math.round(p * 100) + "%";
    if (isHome) {
      if (p > 0.985) achieve("credits", "CREDITS ROLL");
    }
    if (p > 0.985 && !atBottom) { atBottom = true; nudge(); }
    else if (p < 0.9) atBottom = false;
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
      achieve("konami", "OLD SCHOOL: code accepted");
      toyPlayed();   // achievements off: the code still points at them, once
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
    startBlink();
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
    setTimeout(() => { boot.remove(); startBlink(); }, 600);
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
