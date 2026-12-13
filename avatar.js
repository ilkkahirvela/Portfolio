// ============================
// Stat sheet avatar
// The wizard on the character card breathes on a loop and now and then plays
// a short moment. Weather comes on its own, rarely; the rest answer the
// visitor: click him for a spell, click the card's rows for the others, and
// come back to the stat sheet from a project page, after scrolling away for a
// while, or to the tab after a while, to find the lights out.
// Frames come from one sprite sheet (media/avatar/sheet.webp) and the
// timelines from media/avatar/anim.js. A canvas draws them so a moment can
// start exactly on a rest frame of the breath, which every moment begins and
// ends on. Reduced motion keeps the still image.
// ============================
(() => {
  const img = document.getElementById("avatarImg");
  const A = window.AVATAR_ANIM;
  if (!img || !A || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const SPELLS = ["fire_spell", "fireball", "thunder"];
  const WEATHER = ["rain", "snow", "wind"];
  const ROW_MOMENTS = { Player: "sunglasses", Class: "hat_tip", Status: "recolor" };
  const AWAY_MS = 10000;                 // away from the tab this long: the lights went out
  const FIRST_AUTO = [25000, 45000];     // ms of on-screen time before the first weather moment
  const NEXT_AUTO = [60000, 110000];     // ...and between the later ones
  const AFTER_VISITOR = 30000;           // weather holds off this long after a visitor's moment
  const DARK_GAP = 75000;                // returning from a project darkens the card at most this often
  const SCROLLED_AWAY_MS = 30000;        // scrolled away from the card this long: the lights went out too
  const PROJECT_AWAY_MS = 10000;         // a project page visit counts only if it lasted this long
  const SEEN_KEY = "ih-avatar-seen";     // sessionStorage: the card has been on screen this visit
  const AWAY_KEY = "ih-avatar-away";     // ...and when the visitor then left for a project page
  const DARK_KEY = "ih-avatar-dark";     // ...when the lights last went out that way

  const canvas = document.createElement("canvas");
  canvas.id = "avatarCanvas";
  canvas.width = A.w;
  canvas.height = A.h;
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "button");
  canvas.setAttribute("aria-label", "Wizard: cast a spell");
  const ctx = canvas.getContext("2d");

  const sheet = new Image();
  sheet.src = "media/avatar/sheet.webp";

  const rand = ([a, b]) => a + Math.random() * (b - a);
  const isDip = f => A.kinds.dip.includes(f);
  const store = {
    get: k => { try { return sessionStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* private mode: no memory */ } },
    del: k => { try { sessionStorage.removeItem(k); } catch { /* same */ } },
  };

  let tl = A.idle;        // the timeline playing now
  let pos = 0;            // its current step
  let moment = null;      // name of the moment playing, or null while idle
  let pending = null;     // a moment waiting for the next rest frame
  let pendingAuto = false;
  let queued = null;      // a visitor's ask made while something else plays
  let idleResume = 0;     // idle step to return to after a moment
  let timer = 0, due = 0, left = 0;
  let running = false, onScreen = false;
  let darkOnReturn = false;
  let playedMs = 0;       // on-screen play time, for the weather clock
  let nextAuto = rand(FIRST_AUTO);
  let lastWeather = null;
  let spellTurn = Math.floor(Math.random() * SPELLS.length);
  const onEnd = new Map();   // moment name -> what to run once it has played through

  function whenDone(name, fn) {
    if (!onEnd.has(name)) onEnd.set(name, []);
    onEnd.get(name).push(fn);
  }

  function draw(f) {
    ctx.drawImage(sheet, (f % A.cols) * A.w, Math.floor(f / A.cols) * A.h, A.w, A.h, 0, 0, A.w, A.h);
  }

  function show(f, ms) {
    draw(f);
    clearTimeout(timer);
    due = performance.now() + ms;
    timer = setTimeout(advance, ms);
  }

  function startMoment(name, step = 0) {
    moment = name;
    pending = null;
    pendingAuto = false;
    tl = A.moments[name];
    pos = step;
    show(tl[pos][0], tl[pos][1]);
  }

  function advance() {
    playedMs += tl[pos][1];
    pos += 1;
    if (moment) {
      if (pos < tl.length) return show(tl[pos][0], tl[pos][1]);
      const ended = onEnd.get(moment);
      onEnd.delete(moment);
      ended?.forEach(fn => fn());
      moment = null;
      tl = A.idle;
      pos = idleResume;
      // a moment ends on the rest frame, so a queued one can start right away
      if (queued) {
        const next = queued;
        queued = null;
        return startMoment(next);
      }
      // otherwise back to the breath where it was left
      return show(tl[pos][0], Math.min(tl[pos][1], 700));
    }
    if (pos >= tl.length) pos = 0;
    const [f, ms] = tl[pos];
    if (f === A.kinds.rest) {
      if (!pending && playedMs >= nextAuto) {
        pending = pickWeather();
        pendingAuto = true;
      }
      if (pending) {
        idleResume = pos;
        return startMoment(pending);
      }
    }
    show(f, ms);
  }

  function pickWeather() {
    const pool = WEATHER.filter(w => w !== lastWeather);
    lastWeather = pool[Math.floor(Math.random() * pool.length)];
    nextAuto = playedMs + rand(NEXT_AUTO);
    return lastWeather;
  }

  // A visitor's moment starts on the next rest frame. Mid-breath it does not
  // wait for the full hold: the bust settles straight back down, then it starts.
  // While another moment plays, one ask waits its turn (further ones are dropped).
  function trigger(name) {
    if (!running) return false;
    nextAuto = Math.max(nextAuto, playedMs + AFTER_VISITOR);
    if (pending && pendingAuto) {
      pending = name;
      pendingAuto = false;
      return true;
    }
    if (moment || pending) {
      if (queued) return false;
      queued = name;
      return true;
    }
    pending = name;
    const f = tl[pos][0];
    if (f === A.kinds.rest) {
      idleResume = pos;
      startMoment(name);
    } else if (isDip(f)) {
      // finish the breath early: the settle frame, then the rest frame after it
      while (tl[pos][0] !== A.kinds.rest) pos = (pos + 1) % tl.length;
      idleResume = pos;
      pos = (pos - 1 + tl.length) % tl.length;
      show(A.kinds.rise, 140);
    }
    return true;
  }

  // Back on the stat sheet after a project page: the lights are already out
  // when it comes into view, and he relights them
  function armDarkReturn() {
    const leftAt = Number(store.get(AWAY_KEY) || 0);
    store.del(AWAY_KEY);
    if (leftAt && Date.now() - leftAt >= PROJECT_AWAY_MS) armDark();
  }

  // Shared by both ways of being away (a project page, or scrolled off the
  // card for a while): only after the card has been seen, and not too often.
  // Drawn dark now, so the card is already black when it scrolls back in.
  function armDark() {
    if (darkOnReturn || !store.get(SEEN_KEY)) return;
    if (Date.now() - Number(store.get(DARK_KEY) || 0) < DARK_GAP) return;
    darkOnReturn = true;
    if (onScreen && running) return lightsOutNow();
    draw(A.moments.lights_out[A.entry.lights_out][0]);
  }

  function lightsOutNow() {
    darkOnReturn = false;
    store.set(DARK_KEY, String(Date.now()));
    queued = null;
    idleResume = pos = 0;
    tl = A.idle;
    startMoment("lights_out", A.entry.lights_out);
  }

  function pause() {
    if (!running) return;
    running = false;
    left = Math.max(0, due - performance.now());
    clearTimeout(timer);
  }

  function resume() {
    if (running || !onScreen || document.hidden || !sheet.complete) return;
    running = true;
    if (darkOnReturn) return lightsOutNow();
    due = performance.now() + left;
    timer = setTimeout(advance, left);
  }

  sheet.decode().then(() => {
    img.after(canvas);
    img.hidden = true;
    armDarkReturn();
    if (!darkOnReturn) draw(tl[0][0]);
    left = tl[0][1];

    let seenTimer = 0, awayTimer = 0;
    new IntersectionObserver(entries => {
      onScreen = entries[0].isIntersecting;
      clearTimeout(seenTimer);
      clearTimeout(awayTimer);
      if (onScreen) seenTimer = setTimeout(() => store.set(SEEN_KEY, "1"), 1000);
      else awayTimer = setTimeout(armDark, SCROLLED_AWAY_MS);
      onScreen ? resume() : pause();
    }).observe(canvas);

    let hiddenAt = 0;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        hiddenAt = performance.now();
        pause();
        return;
      }
      resume();
      if (hiddenAt && performance.now() - hiddenAt >= AWAY_MS && onScreen) trigger("lights_out");
    });

    // Leaving for a project page (a card, the level select, any link to one)
    // (a plain left click: modified clicks open a new tab and this page stays)
    document.addEventListener("click", e => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (e.target.closest?.('a[href*="project.html"]')) store.set(AWAY_KEY, String(Date.now()));
    }, true);
    // ...and coming back to this page through the back/forward cache
    window.addEventListener("pageshow", e => { if (e.persisted) armDarkReturn(); });

    // Click (or Enter / Space) for a spell; they take turns. The achievement
    // waits for the spell to play through: the spells wind up slowly, so a
    // toast on the click arrived before anything had happened.
    const cast = () => {
      const spell = SPELLS[spellTurn];
      if (trigger(spell)) {
        spellTurn = (spellTurn + 1) % SPELLS.length;
        whenDone(spell, () => {
          window.HUD?.achieve?.("wizard-spell", "ABRACADABRA: the wizard casts");
          window.HUD?.toyPlayed?.();   // achievements off: a one-time pointer to them
        });
      }
    };
    canvas.addEventListener("click", cast);
    canvas.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      cast();
    });

    // The card's rows: clicking one plays its moment. Tagged so their hover
    // state shows they do something (skills.css).
    const rows = img.closest(".char-card")?.querySelectorAll(".char-rows > div") || [];
    rows.forEach(row => {
      const name = ROW_MOMENTS[row.querySelector("b")?.textContent.trim()];
      if (!name) return;
      row.classList.add("is-trick");
      row.addEventListener("click", () => {
        // like the spells, the achievement waits for the new look to play
        // through (sunglasses and hat tip earn nothing, so they say nothing)
        if (trigger(name) && name === "recolor") whenDone(name, () => {
          window.HUD?.achieve?.("wizard-recolor", "SUITED FOR WORK");
          window.HUD?.toyPlayed?.();   // achievements off: a one-time pointer to them
        });
      });
    });
  }).catch(() => { /* sheet failed to load: the still image stays */ });
})();
