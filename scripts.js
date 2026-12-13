const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ============================
// Projects grid
// ============================
(() => {
  const grid = document.getElementById("projectsGrid");
  if (!grid) return;

  if (typeof PROJECTS === "undefined" || !Array.isArray(PROJECTS)) {
    console.warn("PROJECTS array missing. Did you load projects.js before scripts.js?");
    return;
  }

  let searchInput = document.getElementById("projectSearch");
  const tagFiltersEl = document.getElementById("tagFilters");
  let resultsCountEl = document.getElementById("resultsCount");

  // Search and result count add little value with only a handful of projects
  if (PROJECTS.length < 8) {
    searchInput?.remove();
    resultsCountEl?.remove();
    searchInput = null;
    resultsCountEl = null;
  }

  const allProjects = sortedProjects(PROJECTS);

  // A few broad filters rather than a chip per tag: with a handful of projects,
  // one chip for every tag is more noise than help. A filter that matches
  // nothing, or every project, is left out.
  const hasTag = tag => p => (p.tags || []).map(String).includes(tag);
  const FILTERS = [
    { label: "Unity", match: hasTag("Unity") },
    { label: "C++",   match: hasTag("C++") },
    { label: "2D",    match: hasTag("2D") },
    { label: "3D",    match: hasTag("3D") },
    { label: "Team",  match: p => Number(p.team) > 1 },
    { label: "Solo",  match: p => Number(p.team) === 1 },
  ].filter(f => {
    const n = allProjects.filter(f.match).length;
    return n > 0 && n < allProjects.length;
  });
  const tags = ["All", ...FILTERS.map(f => f.label)];

  // Tags that are programming languages: a card puts its language last in the
  // foot (declared up here because the initial render() below builds cards)
  const LANGUAGES = new Set(["C#", "C++", "C", "Python", "JavaScript", "TypeScript", "Lua", "GDScript", "Java", "Rust", "Go"]);

  let activeTag = "All";
  let searchTerm = "";

  // declared before the initial render() below: render() reads crtEntrance
  // and calls observeArt(), which uses artObserver
  let offTimer = 0;
  let crtEntrance = false;
  let artObserver;

  // custom strip scrollbar + hint: fade out together when there's nothing to
  // browse (declared before the initial render(), which calls updateStripChrome)
  const stripBar = document.getElementById("stripScrollbar");
  const stripThumb = document.getElementById("stripThumb");
  const stripHint = document.querySelector(".strip-hint");

  function updateStripChrome() {
    const maxScroll = grid.scrollWidth - grid.clientWidth;
    const scrollable = maxScroll > 4;
    stripBar?.classList.toggle("hidden", !scrollable);
    stripHint?.classList.toggle("hidden", !scrollable);
    if (!scrollable || !stripThumb) return;
    const thumbPct = Math.max((grid.clientWidth / grid.scrollWidth) * 100, 8);
    stripThumb.style.width = thumbPct + "%";
    stripThumb.style.marginLeft = ((grid.scrollLeft / maxScroll) * (100 - thumbPct)) + "%";
  }

  grid.addEventListener("scroll", updateStripChrome, { passive: true });
  window.addEventListener("resize", updateStripChrome);

  // the bar scrolls the strip: drag the thumb, or press anywhere on the track
  // (the thumb centers on the cursor) and keep dragging from there
  let barGrab = null; // cursor offset within the thumb while dragging
  function barScrollTo(e) {
    const maxScroll = grid.scrollWidth - grid.clientWidth;
    const track = stripBar.getBoundingClientRect();
    const thumbW = stripThumb.getBoundingClientRect().width;
    const range = track.width - thumbW;
    if (maxScroll <= 0 || range <= 0) return;
    const frac = (e.clientX - track.left - barGrab) / range;
    grid.scrollLeft = Math.max(0, Math.min(1, frac)) * maxScroll;
  }
  stripBar?.addEventListener("pointerdown", (e) => {
    if (grid.scrollWidth - grid.clientWidth <= 0) return;
    e.preventDefault();
    stripBar.setPointerCapture(e.pointerId);
    const thumb = stripThumb.getBoundingClientRect();
    barGrab = (e.clientX >= thumb.left && e.clientX <= thumb.right)
      ? e.clientX - thumb.left
      : thumb.width / 2;
    barScrollTo(e);
  });
  stripBar?.addEventListener("pointermove", (e) => {
    if (barGrab !== null) barScrollTo(e);
  });
  const endBarDrag = () => {
    if (barGrab === null) return;
    barGrab = null;
  };
  stripBar?.addEventListener("pointerup", endBarDrag);
  stripBar?.addEventListener("pointercancel", endBarDrag);

  renderFilterChips();
  render();

  // Return to the card you left. Opening a level stores which card it was and
  // where it sat in the strip; projectPage.js swaps in the id of whichever
  // level you end up on. Coming back to the level select puts that card in the
  // same spot (or centers it if the spot is unknown). Focus is restored only
  // when the level was opened from the keyboard, so mouse visitors don't get a
  // focus ring they never asked for.
  const RETURN_KEY = "ih-strip-return";
  grid.addEventListener("click", (e) => {
    const card = e.target.closest?.(".level-card");
    if (!card || card.getAttribute("aria-disabled") === "true") return;
    const offset = card.getBoundingClientRect().left - grid.getBoundingClientRect().left;
    try {
      sessionStorage.setItem(RETURN_KEY, JSON.stringify({
        id: card.dataset.id, offset, keyboard: e.detail === 0,
      }));
    } catch { /* storage unavailable, the strip just starts at the first level */ }
  });
  (() => {
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(RETURN_KEY)); } catch { return; }
    if (!saved?.id) return;
    const nav = performance.getEntriesByType?.("navigation")?.[0];
    if (location.hash !== "#projects" && nav?.type !== "back_forward") return;
    const card = Array.from(grid.querySelectorAll(".level-card"))
      .find(c => c.dataset.id === saved.id);
    if (!card) return;
    const gridRect = grid.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    // Clamped so a card opened while half off the edge comes back whole
    const offset = typeof saved.offset === "number"
      ? Math.min(Math.max(saved.offset, 0), Math.max(gridRect.width - cardRect.width, 0))
      : (gridRect.width - cardRect.width) / 2;
    grid.scrollLeft += (cardRect.left - gridRect.left) - offset;
    updateStripChrome();
    // The strip is about to be on screen: start the visible cards' art now
    // rather than after the observer's first pass, which only runs once the
    // page has already painted (it showed up late, after the page change)
    const stripRect = grid.getBoundingClientRect();
    grid.querySelectorAll(".level-art-img[data-bg]").forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.right > stripRect.left - 400 && r.left < stripRect.right + 400) applyArt(el);
    });
    if (saved.keyboard) {
      grid.querySelectorAll(".level-card").forEach(c => { c.tabIndex = -1; });
      card.tabIndex = 0;
      // Wait out the #projects fragment scroll: the browser resets focus as
      // part of it, which silently undoes a focus set while the page parses.
      const refocus = () => requestAnimationFrame(() => card.focus({ preventScroll: true }));
      if (document.readyState === "complete") refocus();
      else window.addEventListener("load", refocus, { once: true });
    }
  })();

  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      searchTerm = (e.target.value || "").trim().toLowerCase();
      rerender();
    });
  }

  // SCOUT: deliberately inspect three different levels. A card only
  // counts once the pointer has lingered on it (or it gains keyboard focus), so
  // a quick sweep across the strip doesn't earn it by accident.
  const scouted = new Set();
  function scoutCard(card) {
    scouted.add(card.href);
    if (scouted.size >= 3) window.HUD?.achieve?.("scout", "SCOUT: browsed the levels");
  }
  let dwellCard = null;
  let dwellTimer;
  grid.addEventListener("mouseover", (e) => {
    const card = e.target.closest?.(".level-card");
    if (!card || card === dwellCard) return; // moving within the same card: keep the timer running
    dwellCard = card;
    clearTimeout(dwellTimer);
    dwellTimer = setTimeout(() => scoutCard(card), 600);
  });
  grid.addEventListener("mouseout", (e) => {
    // Only cancel when the pointer actually leaves the current card.
    if (dwellCard && !dwellCard.contains(e.relatedTarget)) {
      dwellCard = null;
      clearTimeout(dwellTimer);
    }
  });
  grid.addEventListener("focusin", (e) => {
    const card = e.target.closest?.(".level-card");
    if (card) scoutCard(card);
  });

  // Arrow keys browse the level strip once focus is inside it; Home/End jump to
  // the ends; Enter opens (native anchor behavior). Focus must already be on a
  // card: Tab into the strip (a single tab stop, see roving tabindex below).
  const STRIP_KEYS = ["ArrowRight", "ArrowLeft", "Home", "End"];
  grid.addEventListener("keydown", (e) => {
    if (!STRIP_KEYS.includes(e.key)) return;
    const cards = Array.from(grid.querySelectorAll(".level-card"));
    if (!cards.length) return;
    const cur = cards.indexOf(document.activeElement);
    if (cur === -1) return;
    let next = cur;
    if (e.key === "Home") next = 0;
    else if (e.key === "End") next = cards.length - 1;
    else next = Math.min(Math.max(cur + (e.key === "ArrowRight" ? 1 : -1), 0), cards.length - 1);
    if (next === cur) return;
    e.preventDefault();
    // Move the roving tabindex so the strip keeps exactly one tab stop.
    cards[cur].tabIndex = -1;
    cards[next].tabIndex = 0;
    cards[next].focus({ preventScroll: true });
    cards[next].scrollIntoView({
      behavior: REDUCED_MOTION ? "auto" : "smooth",
      inline: "center",
      block: "nearest",
    });
  });

  // Mouse drag-to-scroll (touch scrolls natively, with the platform's own
  // inertia); suppresses the click after a drag. Releasing a decisive throw
  // hands off to a momentum glide: without it, and with scroll-snap gone,
  // the strip stopped dead the moment the button came up.
  let dragStartX = null, dragStartLeft = 0, dragMoved = false;
  let glideId = null, velocity = 0, lastX = 0, lastT = 0;

  function stopGlide() {
    if (glideId !== null) cancelAnimationFrame(glideId);
    glideId = null;
  }

  // any fresh scroll input takes over from a glide in progress
  grid.addEventListener("wheel", stopGlide, { passive: true });
  grid.addEventListener("touchstart", stopGlide, { passive: true });
  stripBar?.addEventListener("pointerdown", stopGlide);

  grid.addEventListener("mousedown", (e) => {
    stopGlide();
    dragStartX = e.pageX;
    dragStartLeft = grid.scrollLeft;
    dragMoved = false;
    velocity = 0;
    lastX = e.pageX;
    lastT = performance.now();
  });

  window.addEventListener("mousemove", (e) => {
    if (dragStartX === null) return;
    const dx = e.pageX - dragStartX;
    if (Math.abs(dx) > 4) {
      dragMoved = true;
      grid.scrollLeft = dragStartLeft - dx;
    }
    // px/ms, smoothed so one jittery frame can't define the throw
    const now = performance.now();
    const dt = now - lastT;
    if (dt > 0) {
      velocity = velocity * 0.7 + ((e.pageX - lastX) / dt) * 0.3;
      lastX = e.pageX;
      lastT = now;
    }
  });

  window.addEventListener("mouseup", () => {
    if (dragStartX === null) return;
    dragStartX = null;
    // A slow drag just ends where you left it; only a real throw coasts.
    if (!dragMoved || REDUCED_MOTION || Math.abs(velocity) < 0.15) return;

    let v = -velocity; // the strip travels opposite the pointer
    let prev = performance.now();
    const step = (now) => {
      const frame = Math.min(now - prev, 32); // capped so a stalled tab can't lurch
      prev = now;
      grid.scrollLeft += v * frame;
      v *= Math.pow(0.9, frame / 16.67); // ~10% shed per 60fps frame
      const maxScroll = grid.scrollWidth - grid.clientWidth;
      const atEnd = grid.scrollLeft <= 0 || grid.scrollLeft >= maxScroll;
      if (atEnd || Math.abs(v) < 0.05) { glideId = null; return; }
      glideId = requestAnimationFrame(step);
    };
    glideId = requestAnimationFrame(step);
  });
  grid.addEventListener("click", (e) => {
    if (dragMoved) {
      // preventDefault cancels the card's navigation; stopping propagation
      // keeps the click away from every other handler too
      e.preventDefault();
      e.stopPropagation();
      dragMoved = false;
    }
  }, true);

  function renderFilterChips() {
    if (!tagFiltersEl) return;

    tagFiltersEl.innerHTML = "";
    tags.forEach(tag => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "filter-chip" + (tag === activeTag ? " active" : "");
      chip.setAttribute("aria-pressed", String(tag === activeTag));
      chip.textContent = tag;

      chip.addEventListener("click", () => {
        if (tag === activeTag) return; // no-op re-click; don't replay the switch
        activeTag = tag;
        if (tag !== "All") window.HUD?.achieve?.("curator", "CURATOR: filtered the archive");
        renderFilterChips();
        rerender();
      });

      tagFiltersEl.appendChild(chip);
    });
  }

  // CRT channel switch on filter/search changes: power the current cards off
  // to a scanline, then render the new set with a power-on entrance. The
  // crt-in class lives on the cards themselves and is never removed: removing
  // it (or any animation-name swap) would restart the entrance animation.
  function rerender() {
    // A new set starts from its first card, whatever the old one was scrolled to
    const swap = () => {
      stopGlide();
      render();
      grid.scrollLeft = 0;
    };
    if (REDUCED_MOTION) { swap(); return; }
    grid.classList.add("strip-off");
    // If an off→on cycle is already scheduled, let it fire: render() reads the
    // live activeTag/searchTerm, so it renders the latest selection. Restarting
    // the timer on every click would keep the strip dark for as long as you keep
    // filtering, which is what made rapid switching feel clunky.
    if (offTimer) return;
    offTimer = setTimeout(() => {
      offTimer = 0;
      grid.classList.remove("strip-off");
      crtEntrance = true;
      swap();
      crtEntrance = false;
    }, 170);
  }

  function render() {
    const filtered = allProjects.filter(p => {
      const matchesTag =
        activeTag === "All" ||
        !!FILTERS.find(f => f.label === activeTag)?.match(p);

      const haystack =
        `${p.title ?? ""} ${p.description ?? ""} ${(p.tags || []).join(" ")}`.toLowerCase();

      const matchesSearch = !searchTerm || haystack.includes(searchTerm);
      return matchesTag && matchesSearch;
    });

    grid.innerHTML = "";

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="empty-state">No projects match your search.</div>`;
    } else {
      filtered.forEach((p, i) => {
        const card = makeCard(p, i);
        if (crtEntrance) card.classList.add("crt-in");
        grid.appendChild(card);
      });
      observeCards();
      syncClearStamps();
      observeArt();
    }

    if (resultsCountEl) {
      resultsCountEl.textContent = `${filtered.length} project${filtered.length === 1 ? "" : "s"}`;
    }

    updateStripChrome();
  }

  function observeCards() {
    // The stagger is for the opening cascade only. Cards further down the strip
    // reveal one at a time as you scroll to them, where an index-based delay is
    // just lag on the card you're looking at, so they rise immediately.
    let openingBatch = true;
    const obs = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        if (!openingBatch) entry.target.style.setProperty("--card-index", 0);
        entry.target.classList.add("is-visible");
        obs.unobserve(entry.target);
      });
      openingBatch = false;
    }, {
      // Start the rise before the card reaches the edge (as observeArt does for
      // the art), so it has finished by the time the card is actually readable
      // instead of animating in front of you as you scroll.
      rootMargin: "0px 220px",
      threshold: 0,
    });

    grid.querySelectorAll(".card-animate").forEach(card => obs.observe(card));
  }

  // A level cleared since its card last showed it: the check pops onto
  // the card once the card is in view (coming back from the project page, the
  // strip is already scrolled to it). Also run on a back/forward cache
  // restore, where the cards were built before the visit.
  // (render() runs before this point, so the observer is made on first use)
  function clearObserver() {
    return clearObserver.io ||= new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const card = entry.target;
        obs.unobserve(card);
        setTimeout(() => {
          const stamp = card.querySelector(".mark-pending");
          if (!stamp) return;
          stamp.classList.remove("mark-pending");
          stamp.classList.add("mark-pop");
          LEVEL_CLEAR.markStamped(card.dataset.id);
        }, 450);
      });
    }, { threshold: 0.6 });
  }

  function syncClearStamps() {
    grid.querySelectorAll(".level-card[data-id]").forEach(card => {
      const id = card.dataset.id;
      const p = allProjects.find(x => x.id === id);
      if (!LEVEL_CLEAR.clearable(p) || !LEVEL_CLEAR.isCleared(id)) return;
      let stamp = card.querySelector(".clear-mark");
      if (!stamp) {
        card.querySelector(".level-stamps")?.insertAdjacentHTML("afterbegin", LEVEL_CLEAR.mark());
        stamp = card.querySelector(".clear-mark");
        if (!stamp) return;
      }
      if (LEVEL_CLEAR.needsStamp(id) && !stamp.classList.contains("mark-pending")) {
        stamp.classList.add("mark-pending");
        clearObserver().observe(card);
      }
    });
  }
  window.addEventListener("pageshow", e => { if (e.persisted) syncClearStamps(); });
  // A new run (hud.js) wipes the clears: the cards lose their stamps
  window.addEventListener("levelclear:reset", () => {
    LEVEL_CLEAR.peel(grid.querySelectorAll(".level-stamps .clear-mark"));
  });

  // Lazy-load card thumbnails: apply data-bg as each card's art nears the
  // viewport. rootMargin preloads a bit ahead so images are ready before they
  // scroll into view. On-screen cards intersect immediately, so no visible delay.
  // (artObserver is declared up top so the initial render() can call this.)
  function observeArt() {
    artObserver?.disconnect();
    artObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        applyArt(entry.target);
        artObserver.unobserve(entry.target);
      });
    }, { rootMargin: "200px 400px", threshold: 0 });

    grid.querySelectorAll(".level-art-img[data-bg]").forEach(el => artObserver.observe(el));
  }

  // Art that isn't cached yet fades in once it has arrived instead of popping
  // in (.media-in, css/base.css); cached art shows at once
  function applyArt(el) {
    const url = el.dataset.bg;
    if (!url) return;
    el.removeAttribute("data-bg");
    const show = () => { el.style.backgroundImage = `url('${url}')`; };
    const probe = new Image();
    probe.src = url;
    if (probe.complete) { show(); return; }
    probe.decode().catch(() => {}).then(() => { show(); el.classList.add("media-in"); });
  }

  function getProjectHref(p) {
    const href = (p.detailsUrl || p.link || "").trim();
    return href || "#";
  }

  function makeCard(p, index = 0) {
    const card = document.createElement("a");
    card.className = "project-card level-card card-animate";
    card.style.setProperty("--card-index", index);
    // Roving tabindex: the strip is a single tab stop; arrows move within it.
    card.tabIndex = index === 0 ? 0 : -1;
    if (p.id) card.dataset.id = p.id;
    if (p.featured) card.classList.add("featured");

    const href = getProjectHref(p);
    card.href = href;

    // Name the link by its title and describe it with the copy and meta,
    // so a screen reader doesn't read the whole card as one long link name
    const cardId = `card-${String(p.id ?? index).replace(/[^\w-]/g, "")}`;
    card.setAttribute("aria-labelledby", `${cardId}-title`);
    card.setAttribute("aria-describedby", `${cardId}-tags ${cardId}-desc ${cardId}-foot`);

    if (href === "#") {
      card.addEventListener("click", (e) => e.preventDefault());
      card.setAttribute("aria-disabled", "true");
    }

    // Defer the thumbnail: hold the URL in data-bg and let the strip observer
    // apply it as the card nears view, so off-screen cards don't all fetch on load.
    const artBg = p.image ? ` data-bg="${escapeHtml(p.image)}"` : "";
    // Topline label: "★ FEATURED · 2026", or just the year
    const labelHtml = [
      p.featured ? `<span class="level-feat">★ Featured</span>` : "",
      p.year != null ? escapeHtml(String(p.year)) : "",
    ].filter(Boolean).join(" · ");

    // Optional award badge, pinned to the preview's corner (decorative here:
    // the project page carries the labelled version).
    const awardImg = p.content?.award?.image;
    const awardHtml = awardImg
      ? `<img class="level-award" src="${escapeHtml(awardImg)}" alt="" aria-hidden="true" loading="lazy" decoding="async" />`
      : "";

    // The check only once the visitor has been through the level (LEVEL_CLEAR in
    // projects.js). It is the topline's only stamp, so it always sits at the
    // right edge; FEATURED rides in the label on the left instead.
    const statusStamp = p.showStatusStamp === false
      ? ""
      : (p.wip
        ? `<span class="stamp stamp-dev">In Dev</span>`
        : (LEVEL_CLEAR.isCleared(p.id) ? LEVEL_CLEAR.mark() : ""));
    const stamps = statusStamp;

    // The card shows two tags in a fixed order, "<engine or library> · <language>",
    // so the language always sits rightmost; search, filters and the project
    // page use every tag.
    const allTags = Array.isArray(p.tags) ? p.tags.map(String) : [];
    const language = allTags.find(t => LANGUAGES.has(t));
    const other = allTags.find(t => !LANGUAGES.has(t));
    const tagsHtml = [other, language].filter(Boolean).map(escapeHtml).join(" · ");

    const metaParts = [
      buildTeamIndicator(p.team ?? null),
      buildDurationIndicator(p.duration ?? null),
    ].filter(Boolean);
    const indicatorsHtml = metaParts.join('<span class="meta-sep">·</span>');

    card.innerHTML = `
      <div class="level-art"><div class="level-art-img${p.image ? "" : " no-image"}"${artBg}></div>${awardHtml}</div>
      <div class="level-meta">
        <div class="level-topline">
          <span class="level-label">${labelHtml}</span>
          <span class="level-stamps">${stamps}</span>
        </div>
        <h3 class="level-title" id="${cardId}-title">${escapeHtml(p.title ?? "Untitled")}</h3>
        <p class="level-tags" id="${cardId}-tags">${tagsHtml}</p>
        <p class="level-desc" id="${cardId}-desc">${escapeHtml(p.description ?? "")}</p>
        <div class="level-foot" id="${cardId}-foot">
          <span class="level-indicators">${indicatorsHtml}</span>
        </div>
        ${href !== "#" ? `<span class="level-enter"><span class="nav-arrow" aria-hidden="true">▸</span> Enter Level</span>` : ""}
      </div>
    `;

    // Motion preview: the gameplay loop plays over the art on hover (loaded on
    // first hover). A video preview sits inside the art layer, so it drifts
    // with the parallax, and fades in once it is actually playing; several
    // reuse the project page's first gallery clip, so a hover also warms that
    // page. An image preview swaps the art's background instead. Hover devices
    // only: on touch, a tap fires mouseenter right before it navigates.
    if (p.preview && !REDUCED_MOTION && window.matchMedia("(hover: hover)").matches) {
      const art = card.querySelector(".level-art-img");
      if (/\.(mp4|webm)(\?.*)?$/i.test(p.preview)) {
        let video = null;
        card.addEventListener("mouseenter", () => {
          if (!video) {
            video = document.createElement("video");
            video.className = "level-art-preview";
            video.muted = true;
            video.loop = true;
            video.playsInline = true;
            video.setAttribute("aria-hidden", "true");
            video.addEventListener("playing", () => video.classList.add("is-playing"));
            video.src = p.preview;
            art.appendChild(video);
          }
          video.play().catch(() => {});
        });
        card.addEventListener("mouseleave", () => {
          if (!video) return;
          video.pause();
          video.classList.remove("is-playing");
        });
      } else {
        card.addEventListener("mouseenter", () => {
          art.style.backgroundImage = `url('${p.preview}')`;
        });
        card.addEventListener("mouseleave", () => {
          art.style.backgroundImage = p.image ? `url('${p.image}')` : "";
        });
      }
    }

    return card;
  }

  function escapeHtml(str) {
    return str
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }
})();

// Hero canvas: drifting starfield
(() => {
  const canvas = document.getElementById('heroCanvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  const section = document.getElementById('about');

  let W, H;
  let visible = true;

  function resize() {
    // Keep W/H in CSS pixels for the draw math, but back the canvas with a
    // device-pixel-ratio buffer (capped at 2×) so the starfield stays crisp on
    // HiDPI screens instead of being upscaled from CSS-pixel resolution.
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = section.offsetWidth;
    H = section.offsetHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Setting canvas.width clears it. The animation loop repaints every frame,
    // but the reduced-motion path draws only once, so redraw here or the
    // starfield stays blank after a resize.
    if (REDUCED_MOTION) draw(0);
  }

  const stars = Array.from({ length: 90 }, () => ({
    x: Math.random(),
    y: Math.random(),
    s: 0.5 + Math.random() * 1.3,
    v: 0.02 + Math.random() * 0.09,
    ph: Math.random() * Math.PI * 2,
  }));

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    for (const st of stars) {
      const a = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.0006 + st.ph));
      ctx.fillStyle = `rgba(255,200,140,${a.toFixed(2)})`;
      ctx.fillRect(st.x * W, st.y * H, st.s, st.s);
    }
  }

  // The loop only runs while the title screen is on screen: offscreen it stops
  // asking for frames entirely, so the page can go idle (phones' battery)
  let raf = 0;
  function loop(t) {
    raf = 0;
    if (!visible) return;
    for (const st of stars) {
      st.y += st.v / 1000;
      if (st.y > 1) { st.y = 0; st.x = Math.random(); }
    }
    draw(t);
    raf = requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible && !raf && !REDUCED_MOTION) raf = requestAnimationFrame(loop);
  }, { threshold: 0 }).observe(section);

  resize(); // draws once under reduced motion; the loop takes over otherwise
  if (!REDUCED_MOTION) raf = requestAnimationFrame(loop);
})();

// Infinite decorative CSS animations (title prompt blink, stat-sheet LED, the
// continue screen's coin) pause while their screen is out of view: tagged
// .is-offscreen here, paused in their CSS files. Saves repaints on phones.
(() => {
  const screens = ["about", "tech-exp", "contact"].map(id => document.getElementById(id)).filter(Boolean);
  if (!screens.length) return;
  const obs = new IntersectionObserver(entries => {
    entries.forEach(en => en.target.classList.toggle("is-offscreen", !en.isIntersecting));
  }, { threshold: 0 });
  screens.forEach(s => obs.observe(s));
})();

// Text scramble
function scrambleText(el) {
  if (REDUCED_MOTION) return;
  if (!el || !el.textContent.trim()) return;
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$!';

  // Cancel any in-progress scramble (e.g. bfcache resume with stale interval)
  if (el._scrambleId) {
    clearInterval(el._scrambleId);
    el._scrambleId = null;
  }
  // Preserve the true original on first run; reuse it on subsequent calls
  // so a mid-scramble textContent is never mistaken for the real text.
  if (!el._scrambleOriginal) {
    el._scrambleOriginal = el.textContent;
  }
  const original = el._scrambleOriginal;
  el.textContent = original; // reset before restarting
  // Screen readers get the real text while the visible text is noise
  el.setAttribute("aria-label", original);

  const duration = 900;
  const frameMs = 33;
  const totalFrames = Math.round(duration / frameMs);
  let frame = 0;

  const id = setInterval(() => {
    let out = '';
    for (let i = 0; i < original.length; i++) {
      if (original[i] === ' ') { out += ' '; continue; }
      const lockAt = Math.floor((i / original.length) * totalFrames * 0.75);
      out += frame >= lockAt
        ? original[i]
        : chars[Math.floor(Math.random() * chars.length)];
    }
    el.textContent = out;
    if (++frame > totalFrames) {
      el.textContent = original;
      el.removeAttribute("aria-label");
      clearInterval(id);
      el._scrambleId = null;
    }
  }, frameMs);

  el._scrambleId = id;
}

function scrambleHero() {
  scrambleText(document.querySelector('#about h1'));
}

scrambleHero();
scrambleText(document.querySelector('#pTitle'));

// Card hover: the card lifts (CSS) and its box art drifts a few pixels against
// the cursor, like looking through a window into the game. Only the art moves:
// rotating the whole card would resample its text and blur it.
(() => {
  if (REDUCED_MOTION || window.matchMedia('(hover: none)').matches) return;
  const grid = document.getElementById('projectsGrid');
  if (!grid) return;

  const SHIFT = 8; // px the art drifts at the card's edges (it is scaled to cover this)

  grid.addEventListener('mousemove', e => {
    const card = e.target.closest('.project-card');
    if (!card) return;

    // Hold off while the card is still powering on (or off), so hover never
    // cuts an entrance short. Then retire the finished entrance with a class:
    // its fill would otherwise keep overriding the hover lift's transform.
    if (!card.classList.contains('hover-ready')) {
      // animationName skips CSS transitions, which the hover itself starts
      if (card.getAnimations().some(a => a.animationName && a.playState === 'running')) return;
      card.classList.add('hover-ready');
    }

    const rect = card.getBoundingClientRect();
    const dx = ((e.clientX - rect.left) / rect.width  - 0.5) * 2;
    const dy = ((e.clientY - rect.top)  / rect.height - 0.5) * 2;
    card.style.setProperty('--art-x', `${(-dx * SHIFT).toFixed(1)}px`);
    card.style.setProperty('--art-y', `${(-dy * SHIFT).toFixed(1)}px`);
  });

  grid.addEventListener('mouseout', e => {
    const card = e.target.closest('.project-card');
    if (!card || card.contains(e.relatedTarget)) return;
    card.style.removeProperty('--art-x');
    card.style.removeProperty('--art-y');
  });
})();

// Touch press feedback: while a finger is on a link or button it gets
// .is-pressed, which each CSS file styles like that control's hover (hover
// itself only applies on devices that can hover). The class waits a moment
// before going on, so a swipe that happens to start on a control doesn't flash
// it, and a quick tap still shows it briefly before it fades out.
(() => {
  const PRESSABLE = 'a[href], button:not(:disabled)';
  const DELAY = 70;      // ms a touch must rest before it shows as a press
  const MIN_SHOW = 140;  // ms a quick tap's press stays visible
  const SLOP = 10;       // px of finger travel that turns a press into a swipe

  let pressed = null;    // control under the finger
  let shownAt = 0;
  let showTimer = 0;
  let x0 = 0, y0 = 0;
  let releasing = null;  // { el, timer } of a press that is fading out

  const show = el => {
    // A card's finished entrance would override the press transform (see
    // hover-ready in css/projects.css), so retire it first, as hover does
    if (el.classList.contains('project-card') && !el.classList.contains('hover-ready') &&
        !el.getAnimations().some(a => a.animationName && a.playState === 'running')) {
      el.classList.add('hover-ready');
    }
    el.classList.add('is-pressed');
    shownAt = performance.now();
  };

  const finishRelease = () => {
    if (!releasing) return;
    clearTimeout(releasing.timer);
    releasing.el.classList.remove('is-pressed');
    releasing = null;
  };

  // the touch turned into a scroll, or the browser took it over
  const cancel = () => {
    clearTimeout(showTimer);
    pressed?.classList.remove('is-pressed');
    pressed = null;
  };

  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !e.isPrimary) return;
    cancel();
    finishRelease();
    const el = e.target.closest(PRESSABLE);
    if (!el) return;
    pressed = el;
    shownAt = 0;
    x0 = e.clientX;
    y0 = e.clientY;
    showTimer = setTimeout(() => show(el), DELAY);
  }, { passive: true });

  document.addEventListener('pointermove', e => {
    if (!pressed || e.pointerType !== 'touch' || !e.isPrimary) return;
    if (Math.hypot(e.clientX - x0, e.clientY - y0) > SLOP) cancel();
  }, { passive: true });

  document.addEventListener('pointerup', e => {
    if (!pressed || e.pointerType !== 'touch' || !e.isPrimary) return;
    clearTimeout(showTimer);
    const el = pressed;
    pressed = null;
    if (!shownAt) show(el);
    const left = Math.max(0, MIN_SHOW - (performance.now() - shownAt));
    releasing = { el, timer: setTimeout(finishRelease, left) };
  }, { passive: true });

  document.addEventListener('pointercancel', cancel, { passive: true });

  // a page restored from the back/forward cache may have frozen mid-press
  window.addEventListener('pageshow', e => {
    if (!e.persisted) return;
    cancel();
    finishRelease();
    document.querySelectorAll('.is-pressed').forEach(el => el.classList.remove('is-pressed'));
  });
})();

// Shared scroll animation
function animateScrollTo(targetY, duration = 480) {
  if (REDUCED_MOTION) {
    window.scrollTo(0, targetY);
    return;
  }
  const start = window.scrollY;
  const distance = targetY - start;
  const startTime = performance.now();

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function step(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    window.scrollTo(0, start + distance * easeInOutCubic(progress));
    if (progress < 1) requestAnimationFrame(step);
  }

  requestAnimationFrame(step);
}

function smoothScrollTo(target, duration = 480) {
  const targetY = target.getBoundingClientRect().top + window.scrollY - 80;
  animateScrollTo(targetY, duration);
}

document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener("click", function(e) {
    const target = document.querySelector(this.getAttribute("href"));
    if (target) {
      e.preventDefault();
      smoothScrollTo(target);
    }
  });
});

// Back/forward cache restores
window.addEventListener("pageshow", e => {
  // a restored page can still hold the loading screen it showed on the way out
  document.querySelectorAll(".load-wipe").forEach(el => el.remove());
  if (e.persisted) {
    // bfcache restore: CSS animations have already played, so force-restart them
    const animated = document.querySelectorAll(
      "#about, #projects, #tech-exp, #contact," +
      "#project-details .back-link, #project-details .project-header," +
      "#project-details .project-section, #project-details .project-rail"
    );
    animated.forEach(el => {
      const anims = el.getAnimations();
      if (anims.length) {
        anims.forEach(a => { a.cancel(); a.play(); });
      } else {
        // Fallback for browsers where getAnimations() omits finished animations
        el.style.animation = "none";
        void el.offsetHeight;
        el.style.animation = "";
      }
    });

    // Re-run title scramble animations
    scrambleHero();
    scrambleText(document.querySelector("#pTitle"));
  }
});

// Internal links navigate natively and at once (the fade between pages is a
// view transition, set up in each page's <head>). This only arms the HUD's loading
// screen, which shows up if the next page is slow to arrive.
document.addEventListener("click", e => {
  // Ctrl/Cmd/Shift/Alt-click and non-left buttons mean "new tab/window" or
  // similar: those don't leave this page
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const link = e.target.closest("a[href]");
  if (!link) return;
  const href = link.getAttribute("href");
  if (
    !href ||
    href.startsWith("#") ||
    href.startsWith("http") ||
    href.startsWith("mailto") ||
    link.getAttribute("target") === "_blank" ||
    link.getAttribute("aria-disabled") === "true"
  ) return;

  // NOW LOADING screen with a destination label
  let label = link.dataset.loadingLabel || "";
  const card = link.closest(".level-card");
  if (!label && card) {
    label = card.querySelector(".level-title")?.textContent.trim() || "";
  } else if (!label && /index\.html|^\.?\/?$/.test(href.split("#")[0])) {
    label = "Level Select";
  }
  // after the click has finished dispatching, so a later handler that cancels
  // the navigation (preventDefault) also cancels the loading screen
  setTimeout(() => {
    if (!e.defaultPrevented) window.HUD?.loading(label);
  }, 0);
});

// Active nav section highlighting
(() => {
  const sections = document.querySelectorAll("section[id]");
  const navLinks = document.querySelectorAll("header nav a");
  if (!sections.length || !navLinks.length) return;

  const obs = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      const link = document.querySelector(`header nav a[href="#${entry.target.id}"]`);
      if (!link) return;
      link.classList.toggle("active", entry.isIntersecting);
    });
  }, { rootMargin: "-40% 0px -40% 0px", threshold: 0 });

  sections.forEach(s => obs.observe(s));
})();

// Shared scroll/resize dispatcher: coalesces every subscriber into a single
// rAF-gated callback per frame, so fast scrolling can't fire multiple layout
// reads (getBoundingClientRect, offset reads) back-to-back on the main thread.
const onScrollFrame = (() => {
  const subs = new Set();
  let ticking = false;
  function flush() {
    ticking = false;
    subs.forEach(fn => fn());
  }
  function schedule() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(flush);
  }
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  return (fn) => { subs.add(fn); fn(); }; // run once on register for initial state
})();

// Header scroll effect: on home the title screen owns the top, so the
// header stays hidden until the visitor scrolls past most of the hero
(() => {
  const header = document.querySelector("header");
  if (!header) return;
  const isHome = !!document.getElementById("about");

  onScrollFrame(() => {
    header.classList.toggle("scrolled", window.scrollY > 10);
    if (isHome) {
      header.classList.toggle("header-hidden", window.scrollY < window.innerHeight * 0.45);
    }
  });
})();

// Back to top
(() => {
  const btn = document.getElementById("backToTop");
  if (!btn) return;

  // On the home page the projects strip is full-bleed, so hold the button back
  // until that section has scrolled off the top (otherwise it sits over the
  // cards). Project pages have no strip, so fall back to a simple scroll offset.
  const projects = document.getElementById("projects");

  // Controls the button must never cover. On wide screens it sits in the side
  // margin and never touches them; on narrow ones there is no margin, so it
  // steps aside while one of these passes under its spot.
  const keepClear = document.querySelectorAll(".continue-screen, .level-nav");
  const CLEARANCE = 12;

  function overlapsControls() {
    if (!keepClear.length) return false;
    // Resting spot: undo the hide/show translate so the test can't flicker
    // as the button slides in and out.
    const r = btn.getBoundingClientRect();
    const shift = new DOMMatrixReadOnly(getComputedStyle(btn).transform).m42;
    const top = r.top - shift - CLEARANCE;
    const bottom = r.bottom - shift + CLEARANCE;
    const left = r.left - CLEARANCE;
    const right = r.right + CLEARANCE;
    for (const el of keepClear) {
      const z = el.getBoundingClientRect();
      if (z.width === 0) continue;
      if (z.left < right && z.right > left && z.top < bottom && z.bottom > top) return true;
    }
    return false;
  }

  onScrollFrame(() => {
    const show = (projects
      ? projects.getBoundingClientRect().bottom <= 0
      : window.scrollY > 400) && !overlapsControls();
    btn.classList.toggle("is-visible", show);
  });

  btn.addEventListener("click", () => {
    animateScrollTo(0);
  });
})();

// Lightbox
(() => {
  const lightbox = document.getElementById("lightbox");
  const imgEl = document.getElementById("lightboxImg");
  const counterEl = document.getElementById("lightboxCounter");
  const btnClose = lightbox?.querySelector(".lightbox__close");
  const btnPrev = lightbox?.querySelector(".lightbox__nav--prev");
  const btnNext = lightbox?.querySelector(".lightbox__nav--next");

  if (!lightbox || !imgEl || !btnClose || !btnPrev || !btnNext) return;

  const galleryLinks = Array.from(document.querySelectorAll("#project-details .gallery-item"))
    .filter(a => a.getAttribute("href") && /\.(png|jpg|jpeg|webp|gif|mp4|webm)(\?.*)?$/i.test(a.getAttribute("href")));

  const sources = galleryLinks.map(a => a.getAttribute("href"));
  const videoEl = document.getElementById("lightboxVideo");
  const isVideo = src => /\.(mp4|webm)(\?.*)?$/i.test(src);
  let index = -1;
  let opener = null;
  let hideTimer;
  let overControl = false;

  function showControls() {
    lightbox.classList.add("controls-visible");
    clearTimeout(hideTimer);
    // Don't auto-hide while the pointer is resting on a control
    if (overControl) return;
    hideTimer = setTimeout(() => lightbox.classList.remove("controls-visible"), 2000);
  }

  function updateCounter() {
    if (!counterEl) return;
    counterEl.textContent = sources.length > 1 ? `${index + 1} / ${sources.length}` : "";
  }

  function setNavVisibility() {
    const hasMany = sources.length > 1;
    btnPrev.classList.toggle("is-hidden", !hasMany);
    btnNext.classList.toggle("is-hidden", !hasMany);
  }

  function setImage(i) {
    const src = sources[i];
    const thumbEl = galleryLinks[i]?.querySelector("img, video");
    const alt = thumbEl?.alt || thumbEl?.getAttribute("aria-label") || "Gallery image";
    if (videoEl && isVideo(src)) {
      imgEl.hidden = true;
      imgEl.removeAttribute("src");
      imgEl.alt = "";
      videoEl.hidden = false;
      videoEl.src = src;
      videoEl.setAttribute("aria-label", alt);
      if (REDUCED_MOTION) {
        // Don't autoplay for reduced-motion visitors; hand them the controls.
        videoEl.controls = true;
      } else {
        videoEl.play().catch(() => {});
      }
    } else {
      if (videoEl) {
        videoEl.pause();
        videoEl.removeAttribute("src");
        videoEl.load();
        videoEl.hidden = true;
      }
      imgEl.hidden = false;
      imgEl.src = src;
      imgEl.alt = alt;
    }
  }

  function openAt(i) {
    if (!sources.length) return;
    const newIndex = (i + sources.length) % sources.length;

    if (lightbox.classList.contains("is-open") && newIndex !== index) {
      // Instant swap, fade new image in
      index = newIndex;
      const el = (videoEl && isVideo(sources[index])) ? videoEl : imgEl;
      el.style.transition = "none";
      el.style.opacity = "0";
      setImage(index);
      el.offsetHeight; // force reflow to restart transition
      el.style.transition = "";
      el.style.opacity = "1";
      updateCounter();
      setNavVisibility();
    } else {
      index = newIndex;
      opener = document.activeElement; // focus goes back here on close
      setImage(index);
      window.HUD?.achieve?.("intel", "INTEL GATHERED: opened the gallery");
      lightbox.classList.add("is-open");
      lightbox.setAttribute("aria-hidden", "false");
      document.body.classList.add("lb-lock");
      updateCounter();
      setNavVisibility();
      showControls();
      btnClose.focus({ preventScroll: true });
    }
  }

  function close() {
    lightbox.classList.remove("is-open");
    lightbox.setAttribute("aria-hidden", "true");
    opener?.focus?.({ preventScroll: true });
    opener = null;
    document.body.classList.remove("lb-lock");
    clearTimeout(hideTimer);
    lightbox.classList.remove("controls-visible");
    index = -1;
    if (videoEl) videoEl.pause();
    // Clear src after fade-out completes
    setTimeout(() => {
      if (!lightbox.classList.contains("is-open")) {
        imgEl.src = "";
        imgEl.alt = "";
        if (videoEl) {
          videoEl.removeAttribute("src");
          videoEl.load();
          videoEl.hidden = true;
          imgEl.hidden = false;
        }
      }
    }, 250);
  }

  function next() { if (index !== -1) openAt(index + 1); }
  function prev() { if (index !== -1) openAt(index - 1); }

  // Open from gallery
  galleryLinks.forEach((a, i) => {
    a.addEventListener("click", e => { e.preventDefault(); openAt(i); });
  });

  // Show controls on movement anywhere in the overlay, hide instantly on leave
  lightbox.addEventListener("mousemove", showControls, { passive: true });
  lightbox.addEventListener("mouseleave", () => {
    clearTimeout(hideTimer);
    lightbox.classList.remove("controls-visible");
  });

  // Backdrop close
  lightbox.addEventListener("click", e => { if (e.target === lightbox) close(); });

  // Buttons
  btnClose.addEventListener("click", e => { e.stopPropagation(); close(); });
  btnNext.addEventListener("click", e => { e.stopPropagation(); next(); });
  btnPrev.addEventListener("click", e => { e.stopPropagation(); prev(); });

  // Keep controls pinned while the pointer rests on a control
  [btnClose, btnNext, btnPrev].forEach(el => {
    el.addEventListener("mouseenter", () => {
      overControl = true;
      clearTimeout(hideTimer);
      lightbox.classList.add("controls-visible");
    });
    el.addEventListener("mouseleave", () => {
      overControl = false;
      showControls();
    });
  });

  // Keyboard
  document.addEventListener("keydown", e => {
    if (!lightbox.classList.contains("is-open")) return;
    // Keep Tab inside the open lightbox: cycle its visible controls
    if (e.key === "Tab") {
      const controls = [btnClose, btnPrev, btnNext].filter(c => !c.classList.contains("is-hidden"));
      const at = controls.indexOf(document.activeElement);
      e.preventDefault();
      controls[(at + (e.shiftKey ? -1 : 1) + controls.length) % controls.length].focus();
      showControls();
      return;
    }
    if (e.key === "Escape") close();
    if (e.key === "ArrowRight") next();
    if (e.key === "ArrowLeft") prev();
  });

  // Swipe support
  let touchStartX = 0;
  lightbox.addEventListener("touchstart", e => {
    touchStartX = e.touches[0].clientX;
  }, { passive: true });
  lightbox.addEventListener("touchend", e => {
    const diff = touchStartX - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) diff > 0 ? next() : prev();
  }, { passive: true });
})();

// Email popover
(() => {
  const wrap = document.querySelector(".email-wrap");
  if (!wrap) return;

  const trigger = wrap.querySelector(".email-trigger");
  const copyBtn = document.getElementById("emailCopyBtn");
  const EMAIL = "hirvela.ilkka@gmail.com";

  // The popover shows on hover, on focus inside the wrap, or with .is-open
  // (touch). Keep aria-expanded telling the truth about which of those holds.
  const syncExpanded = () => {
    const open = wrap.matches(":hover, :focus-within") || wrap.classList.contains("is-open");
    trigger?.setAttribute("aria-expanded", String(open));
  };
  ["mouseenter", "mouseleave", "focusin"].forEach(t => wrap.addEventListener(t, syncExpanded));
  // focusout fires before focus lands on the next element, so check after it moves
  wrap.addEventListener("focusout", () => setTimeout(syncExpanded));

  // On touch devices (no hover), tap trigger to open, tap outside to close
  if (window.matchMedia("(pointer: coarse)").matches) {
    trigger?.addEventListener("click", e => {
      e.stopPropagation();
      const opening = !wrap.classList.contains("is-open");
      wrap.classList.toggle("is-open", opening);
      trigger.setAttribute("aria-expanded", String(opening));
    });
    document.addEventListener("click", () => {
      wrap.classList.remove("is-open");
      trigger?.setAttribute("aria-expanded", "false");
    });
  }

  // Copy to clipboard
  const originalCopyHtml = copyBtn?.innerHTML;
  let copyResetTimer;
  copyBtn?.addEventListener("click", e => {
    e.stopPropagation();
    navigator.clipboard.writeText(EMAIL).then(() => {
      window.HUD?.achieve?.("contact", "CONTACT ACQUIRED");
      clearTimeout(copyResetTimer);
      copyBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg> Copied!`;
      copyResetTimer = setTimeout(() => { copyBtn.innerHTML = originalCopyHtml; }, 1200);
    });
  });
})();

// Space to start: title screen affordance (only while at the top)
(() => {
  const projects = document.getElementById("projects");
  if (!projects) return;
  window.addEventListener("keydown", e => {
    if (e.key !== " " || window.scrollY > 60) return;
    if (e.target.closest?.("input, textarea, select, button, a")) return;
    e.preventDefault();
    smoothScrollTo(projects);
  });
})();

// Stat sheet: cells fill when the card scrolls into view
(() => {
  const card = document.getElementById("statCard");
  if (!card) return;
  // Landing with the sheet already on screen (a reload, a #tech-exp link) used
  // to play the fill under the boot screen, so it was over before anyone saw
  // it: wait until the boot starts fading out
  const fill = () => {
    const boot = document.getElementById("chromeBoot");
    if (!boot || boot.classList.contains("done")) { card.classList.add("go"); return; }
    const mo = new MutationObserver(() => {
      if (boot.isConnected && !boot.classList.contains("done")) return;
      mo.disconnect();
      setTimeout(() => card.classList.add("go"), 250);
    });
    mo.observe(boot, { attributes: true, attributeFilter: ["class"] });
    mo.observe(document.body, { childList: true });
  };
  new IntersectionObserver((entries, obs) => {
    // any entry, not just the first: one callback can carry several
    if (entries.some(e => e.isIntersecting)) {
      obs.disconnect();
      fill();
    }
  }, { threshold: 0.25 }).observe(card);
})();

// Continue screen: a small arcade state machine. Two credits: CONTINUE? counts
// 9→0, then a faster LAST CHANCE round, then GAME OVER takes over the screen.
// Waiting it out on GAME OVER (the hidden bit) gets STILL HERE?, then the
// machine gives up (FINE, then YOU WIN) and switches to FREE PLAY, plus an
// achievement. Using a contact option at
// any point ends it with HERE COMES A NEW CHALLENGER. Pointing at or focusing
// a contact option holds the clock, like a coin hovering over the slot.
// All of it is aria-hidden decoration: the heading, copy and buttons never
// change. Reduced motion keeps every state but drops the pops, the channel
// switch and the smooth bar drain.
(() => {
  const screen = document.getElementById("continueScreen");
  if (!screen) return;
  const stage = screen.querySelector(".continue-stage");
  const titleEl = document.getElementById("continueTitle");
  const eyebrowEl = document.getElementById("continueEyebrow");
  const countEl = document.getElementById("continueCount");
  const barEl = document.getElementById("continueBar");
  const creditEl = document.getElementById("continueCredit");
  const coinEl = document.getElementById("insertCoinText");
  const links = document.querySelector("#contact .contact-links");

  // step = ms per count (counted states run 9→0); wait = ms of idle before next
  const STATES = {
    continue: { title: "Continue?",       credit: "02", step: 900, next: "last" },
    last:     { title: "Last chance",     credit: "01", step: 620, next: "over" },
    over:     { title: "Game over",       credit: "00", wait: 20000, next: "still" },
    still:    { title: "Still here?",     credit: "00", wait: 6000, next: "fine" },
    // Short beats on purpose: the concession lands in two punches (FINE is the
    // curter one), then FREE PLAY is the payoff
    fine:     { title: "Fine",            credit: "00", wait: 1600, next: "win" },
    win:      { title: "You win",         credit: "00", wait: 2000, next: "free" },
    free:     { title: "Free play",       credit: null, coin: "Free play · pick a slot" },
    joined:   { title: "New challenger!", eyebrow: "Here comes a", coin: "Coin accepted" },
  };
  const COIN_DEFAULT = "Insert coin · pick a slot";

  let state = "continue";
  let elapsed = 0;     // ms spent in the current state; advances only while running
  let shownDigit = 9;
  let raf = 0;
  let lastT = 0;
  let switchTimer = 0;
  let onScreen = false;
  let hovered = false;
  let focused = false;

  const timed = () => "step" in STATES[state] || "wait" in STATES[state];
  const running = () => onScreen && !hovered && !focused && timed();

  function pop(el) {
    if (REDUCED_MOTION) return;
    // retrigger the tick pop (countTick in CSS)
    el.classList.remove("tick");
    void el.offsetWidth;
    el.classList.add("tick");
  }

  function setCredit(credit) {
    creditEl.innerHTML = credit === null ? "Free play" : `Credit <b>${credit}</b>`;
  }

  // Power the stage down to a scanline, swap its contents, power it back on
  // (the same crtOff/crtOn pair the level strip's filter switch uses)
  function channelSwitch(apply) {
    clearTimeout(switchTimer);
    if (REDUCED_MOTION) { apply(); return; }
    stage.classList.remove("is-on");
    stage.classList.add("is-off");
    switchTimer = setTimeout(() => {
      apply();
      stage.classList.remove("is-off");
      void stage.offsetWidth;
      stage.classList.add("is-on");
    }, 170);
  }

  function enter(next) {
    const from = state;
    state = next;
    elapsed = 0;
    shownDigit = 9;
    const s = STATES[next];
    // Joining keeps free play free; otherwise the coin just went in
    const credit = next === "joined" ? (from === "free" ? null : "01") : s.credit;
    if (next === "free") {
      window.HUD?.achieve?.("patience", "PATIENCE PAYS");
      window.HUD?.toyPlayed?.();   // achievements off: a one-time pointer to them (START still pays it out)
    }
    channelSwitch(() => {
      screen.dataset.state = next;
      window.HUD?.relabel?.("contact", s.title.toUpperCase());
      eyebrowEl.textContent = s.eyebrow || "";
      titleEl.textContent = s.title;
      countEl.textContent = "9";
      barEl.style.transform = "";
      setCredit(credit);
      coinEl.textContent = s.coin || COIN_DEFAULT;
    });
  }

  function frame(t) {
    raf = 0;
    if (!running()) return;
    // A stalled tab can't skip a whole state, and the first frame after sync()
    // can carry a timestamp a few ms before lastT: a negative step at elapsed 0
    // would read as digit 10
    elapsed += Math.max(0, Math.min(t - lastT, 100));
    lastT = t;
    const s = STATES[state];
    if (s.step) {
      const total = s.step * 10;
      if (elapsed >= total) {
        enter(s.next);
      } else {
        const digit = 9 - Math.floor(elapsed / s.step);
        if (digit !== shownDigit) {
          shownDigit = digit;
          countEl.textContent = digit;
          pop(countEl);
        }
        // The bar drains across the whole countdown (in steps under reduced motion)
        const left = REDUCED_MOTION ? (digit + 1) / 10 : 1 - elapsed / total;
        barEl.style.transform = `scaleX(${left.toFixed(4)})`;
      }
    } else if (elapsed >= s.wait) {
      enter(s.next);
    }
    if (running()) raf = requestAnimationFrame(frame);
  }

  // One place decides whether the clock runs, so the observer and the
  // hold/contact events can't fight over the loop
  function sync() {
    if (running() && !raf) {
      lastT = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  if (links) {
    links.addEventListener("pointerenter", () => { hovered = true; });
    links.addEventListener("pointerleave", () => { hovered = false; sync(); });
    links.addEventListener("focusin", () => { focused = true; });
    links.addEventListener("focusout", (e) => {
      if (links.contains(e.relatedTarget)) return;
      focused = false;
      sync();
    });
    // Any real contact action: a link out, the mail client, or copying the
    // address. Capture phase, because the copy button stops its own click
    // from bubbling (so the touch popover's outside-click close ignores it).
    links.addEventListener("click", (e) => {
      if (state === "joined" || !e.target.closest("a[href], #emailCopyBtn")) return;
      enter("joined");
    }, true);
  }

  // Only run the clock while the visitor is actually at the screen: nearly
  // all of it in view (or, if it's taller than the window, filling most of
  // it), then a short settle before the count starts. A screen just peeking
  // in under the stat sheet used to play the whole sequence unseen.
  const SETTLE_MS = 800;
  let settleTimer = 0;
  new IntersectionObserver(entries => {
    const e = entries[entries.length - 1];
    const there = e.intersectionRatio >= 0.85 || e.intersectionRect.height >= window.innerHeight * 0.7;
    if (!there) {
      clearTimeout(settleTimer);
      settleTimer = 0;
      onScreen = false;
      return;
    }
    if (onScreen || settleTimer) return;
    settleTimer = setTimeout(() => { settleTimer = 0; onScreen = true; sync(); }, SETTLE_MS);
  }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) }).observe(screen);
})();

// Footer email: click copies address, href keeps mailto for right-click
(() => {
  const link = document.querySelector("a.footer-email");
  if (!link) return;

  const toast = link.querySelector(".footer-email__toast");

  // Visually hidden live region: announces the copy to screen readers,
  // since the toast itself is aria-hidden decoration
  const announcer = document.createElement("span");
  announcer.setAttribute("role", "status");
  announcer.style.cssText =
    "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;";
  link.after(announcer);

  link.addEventListener("click", e => {
    e.preventDefault();
    navigator.clipboard.writeText("hirvela.ilkka@gmail.com").then(() => {
      window.HUD?.achieve?.("contact", "CONTACT ACQUIRED");
      announcer.textContent = "";
      announcer.textContent = "Email address copied to clipboard";
      if (!toast) return;
      toast.classList.remove("rise");
      void toast.offsetWidth; // reflow so the animation restarts on rapid clicks
      toast.classList.add("rise");
    }).catch(() => {
      // Clipboard unavailable (insecure context, permissions): fall back to mailto
      window.location.href = link.href;
    });
  });
})();

// Link icons: snap to whole device pixels. The brand marks are small and
// detailed, and a box landing on half a pixel (the buttons sit wherever the
// layout puts them) smears every edge across two pixels. The offset goes in
// `translate`, which adds to the icons' own transform (their 1px lift).
(() => {
  const SEL = "#project-details .btn-icon, .contact-btn svg";
  let queued = false;
  function snap() {
    queued = false;
    const icons = [...document.querySelectorAll(SEL)];
    if (!icons.length) return;
    const dpr = window.devicePixelRatio || 1;
    icons.forEach(i => { i.style.translate = ""; });
    const offs = icons.map(i => {
      const r = i.getBoundingClientRect();
      const off = v => (Math.round(v * dpr) - v * dpr) / dpr;
      return `${off(r.left).toFixed(3)}px ${off(r.top).toFixed(3)}px`;
    });
    icons.forEach((i, n) => { i.style.translate = offs[n]; });
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(snap); } };
  queue();
  window.addEventListener("load", queue);
  window.addEventListener("resize", queue);
  window.addEventListener("pageshow", queue);
  document.fonts?.ready.then(queue);
  // Sections slide in on entry; measure again once they have settled
  document.addEventListener("animationend", e => {
    if (e.target instanceof Element && e.target.querySelector?.(SEL)) queue();
  });
})();
