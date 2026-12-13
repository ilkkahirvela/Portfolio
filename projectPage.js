(() => {
  // Only run on the details template
  const detailsRoot = document.getElementById("project-details");
  if (!detailsRoot) return;

  // Reveal the template once this synchronous render has finished, whichever
  // path it took (project, no id, unknown id); css/project.css hides it until then
  queueMicrotask(() => detailsRoot.classList.add("is-ready"));

  if (typeof PROJECTS === "undefined" || !Array.isArray(PROJECTS)) {
    console.warn("PROJECTS array missing. Did you load projects.js before projectPage.js?");
    return;
  }

  const BTN_ICONS = {
    "btn-itch":    `<svg class="btn-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.13 1.338C2.08 1.96.02 4.328 0 4.95v1.03c0 1.303 1.22 2.45 2.325 2.45 1.33 0 2.436-1.102 2.436-2.41 0 1.308 1.07 2.41 2.4 2.41 1.328 0 2.362-1.102 2.362-2.41 0 1.308 1.137 2.41 2.466 2.41h.024c1.33 0 2.466-1.102 2.466-2.41 0 1.308 1.034 2.41 2.363 2.41 1.33 0 2.4-1.102 2.4-2.41 0 1.308 1.106 2.41 2.435 2.41C22.78 8.43 24 7.282 24 5.98V4.95c-.02-.62-2.082-2.99-3.13-3.612-3.253-.114-5.508-.134-8.87-.133-3.362 0-7.945.053-8.87.133zm6.376 6.477a2.74 2.74 0 0 1-.468.602c-.5.49-1.19.795-1.947.795a2.786 2.786 0 0 1-1.95-.795c-.182-.178-.32-.37-.446-.59-.127.222-.303.412-.486.59a2.788 2.788 0 0 1-1.95.795c-.092 0-.187-.025-.264-.052-.107 1.113-.152 2.176-.168 2.95v.005l-.006 1.167c.02 2.334-.23 7.564 1.03 8.85 1.952.454 5.545.662 9.15.663 3.605 0 7.198-.21 9.15-.664 1.26-1.284 1.01-6.514 1.03-8.848l-.006-1.167v-.004c-.016-.775-.06-1.838-.168-2.95-.077.026-.172.052-.263.052a2.788 2.788 0 0 1-1.95-.795c-.184-.178-.36-.368-.486-.59-.127.22-.265.412-.447.59a2.786 2.786 0 0 1-1.95.794c-.76 0-1.446-.303-1.948-.793a2.74 2.74 0 0 1-.468-.602 2.738 2.738 0 0 1-.463.602 2.787 2.787 0 0 1-1.95.794h-.16a2.787 2.787 0 0 1-1.95-.793 2.738 2.738 0 0 1-.464-.602zm-2.004 2.59v.002c.795.002 1.5 0 2.373.953.687-.072 1.406-.108 2.125-.107.72 0 1.438.035 2.125.107.873-.953 1.578-.95 2.372-.953.376 0 1.876 0 2.92 2.934l1.123 4.028c.832 2.995-.266 3.068-1.636 3.07-2.03-.075-3.156-1.55-3.156-3.025-1.124.184-2.436.276-3.748.277-1.312 0-2.624-.093-3.748-.277 0 1.475-1.125 2.95-3.156 3.026-1.37-.004-2.468-.077-1.636-3.072l1.122-4.027c1.045-2.934 2.545-2.934 2.92-2.934zM12 12.714c-.002.002-2.14 1.964-2.523 2.662l1.4-.056v1.22c0 .056.56.033 1.123.007.562.026 1.124.05 1.124-.008v-1.22l1.4.055C14.138 14.677 12 12.713 12 12.713z"/></svg>`,
    "btn-demo":    `<svg class="btn-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="4.5" width="13" height="9" rx="3.5"/><line x1="5.5" y1="9" x2="7.5" y2="9"/><line x1="6.5" y1="8" x2="6.5" y2="10"/><circle cx="10.5" cy="8.5" r="0.7" fill="currentColor" stroke="none"/><circle cx="12" cy="7.5" r="0.7" fill="currentColor" stroke="none"/></svg>`,
    "btn-trailer": `<svg class="btn-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>`,
    "btn-github":  `<svg class="btn-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>`,
    "btn-docs":    `<svg class="btn-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5.5z"/><polyline points="9.5 2 9.5 5.5 13 5.5"/><line x1="5.5" y1="8.5" x2="10.5" y2="8.5"/><line x1="5.5" y1="11" x2="8.5" y2="11"/></svg>`,
  };

  const params = new URLSearchParams(window.location.search);
  const idRaw = (params.get("id") || "").trim();
  const id = idRaw.toLowerCase();

  const elTitle = document.getElementById("pTitle");
  const elLead = document.getElementById("pLead");
  const elTags = document.getElementById("pTags");
  const elTitleRight = document.getElementById("pTitleRight");
  const elLinks = document.getElementById("pLinks");
  const elBody = document.getElementById("pBody");
  const elGallery = document.getElementById("pGallery");
  const elRail = document.getElementById("pRail");
  const elTitleAward = document.getElementById("pTitleAward");

  // No id, or one that matches no project: a plain "page not found" with links
  // to every project, instead of a dead end
  function showNotFound() {
    document.title = "Ilkka Hirvelä | Page not found";
    if (elTitle) elTitle.textContent = "Page not found";
    if (elLead) elLead.textContent = "This project page doesn't exist, or the link is out of date.";
    if (elTags) elTags.innerHTML = "";
    if (elLinks) elLinks.innerHTML = "";
    if (elBody) {
      const list = sortedProjects(PROJECTS).map(p =>
        `<li><a href="project.html?id=${escapeAttr(p.id)}">${escapeHtml(p.title || p.id)}</a>${p.year ? ` <span class="muted">${escapeHtml(String(p.year))}</span>` : ""}</li>`
      ).join("");
      elBody.innerHTML =
        `<div class="project-section project-index">
          <h2>Projects</h2>
          <ul>${list}</ul>
        </div>`;
    }
    if (elGallery) elGallery.innerHTML = "";
    if (elRail) elRail.style.display = "none";
    // The HUD bar says "LEVEL BRIEFING" on project pages; hud.js loads after
    // this script, so relabel once the document has parsed
    document.addEventListener("DOMContentLoaded", () => window.HUD?.relabel?.("project-details", "PAGE NOT FOUND"), { once: true });
  }

  const project = id ? PROJECTS.find(p => String(p.id || "").toLowerCase() === id) : null;
  if (!project) {
    showNotFound();
    return;
  }

  // Back to Projects returns to this level's card (scripts.js restores it).
  // Prev/next level hops keep the stored strip position and only swap the id,
  // so the card you come back to is the one you were last reading.
  try {
    const KEY = "ih-strip-return";
    const saved = JSON.parse(sessionStorage.getItem(KEY)) || {};
    if (saved.id !== project.id) {
      sessionStorage.setItem(KEY, JSON.stringify({ ...saved, id: project.id }));
    }
  } catch { /* storage unavailable, nothing to restore */ }

  // Title
  document.title = `Ilkka Hirvelä | ${project.title || "Project"}`;
  if (elTitle) elTitle.textContent = project.title || "Project";

  // Briefing eyebrow: LEVEL BRIEFING + status stamp
  const elBriefing = document.getElementById("pBriefing");
  if (elBriefing) {
    // The check only once the level has been played through (see the level
    // clear block below, which adds it then)
    const stamp = project.showStatusStamp === false
      ? ""
      : (project.wip
        ? `<span class="stamp stamp-dev">In Dev</span>`
        : (LEVEL_CLEAR.isCleared(project.id) ? LEVEL_CLEAR.mark() : ""));
    elBriefing.innerHTML =
      `<span>Level Briefing</span>${stamp}`;
  }

  // Lead text: prefer content.summary (string OR array of paragraphs), fallback
  // to description. Each entry renders as its own paragraph.
  if (elLead) {
    const rawSummary = project.content?.summary;
    const leadParas = (Array.isArray(rawSummary) ? rawSummary : [rawSummary ?? project.description])
      .map(cleanText)
      .filter(Boolean);
    elLead.innerHTML = leadParas.map(p => `<p>${escapeHtml(p)}</p>`).join("");
  }

  // Tags: single amber mono line, pip-separated (matches the level cards)
  if (elTags) {
    const tags = Array.isArray(project.tags) ? project.tags : [];
    elTags.textContent = tags.map(t => String(t)).join(" · ");
  }

  // Meta row: team · duration · year
  if (elTitleRight) {
    const metaParts = [
      buildTeamIndicator(project.team ?? null),
      buildDurationIndicator(project.duration ?? null),
      project.year != null ? `<span class="year">${escapeHtml(String(project.year))}</span>` : "",
    ].filter(Boolean);
    elTitleRight.innerHTML = metaParts.join('<span class="meta-sep">·</span>');
  }

  // Links
if (elLinks) {
  const linksObj = project.content?.links || project.links || {};
  const linksHtml = [];

  if (linksObj.itch)
    linksHtml.push(btnHtml(
      linksObj.itch,
      linksObj.itchPlayable ? "Play on Itch.io" : "View on Itch.io",
      "btn-itch", true));

  if (linksObj.demo)
    linksHtml.push(btnHtml(linksObj.demo, "Live Demo", "btn-demo", true));

  if (linksObj.trailer)
    linksHtml.push(btnHtml(linksObj.trailer, "Watch Trailer", "btn-trailer", true));

  if (linksObj.github)
    linksHtml.push(btnHtml(linksObj.github, "View on GitHub", "btn-github", true));

  if (linksObj.docs)
    linksHtml.push(btnHtml(linksObj.docs, "Documentation", "btn-docs", true));

  elLinks.innerHTML = linksHtml.join(" ");
  elLinks.style.display = linksHtml.length ? "" : "none";
}


  // Body sections (skip empty/TODO): WIP projects without content get a notice
  if (elBody) {
    const sectionsHtml = renderSections(project.content?.sections).trim();
    elBody.innerHTML = sectionsHtml
      || (project.wip
        ? `<div class="project-section wip-notice"><p>This project page is under construction. More details coming soon.</p></div>`
        : "");
  }

  // Right rail: just the gallery now. The award badge sits beside the title
  // and the pixel-art sprite floats into the body copy (below), so the rail
  // collapses whenever the gallery is empty.
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const award = project.content?.award;
  const pixelArt = project.content?.pixelArt;
  const gallery = Array.isArray(project.content?.gallery) ? project.content.gallery : [];

  // Media that arrives after the page is already showing (not cached yet, or
  // a slow connection) fades in instead of popping in. Media that is there
  // within LATE_MS appears as is: it lands inside the page's own entrance.
  // Hidden (.media-pending) until then, so it never paints a frame early.
  const LATE_MS = 100;
  const renderedAt = performance.now();
  const fadeInIfLate = (el, url) => {
    // a video's poster has no load event: watch the same file through an Image
    const watch = el.tagName === "IMG" ? el : Object.assign(new Image(), { src: url });
    if (watch.complete) return;
    el.classList.add("media-pending");
    const settle = () => {
      el.classList.remove("media-pending");
      if (performance.now() - renderedAt > LATE_MS) el.classList.add("media-in");
    };
    watch.addEventListener("load", settle, { once: true });
    watch.addEventListener("error", settle, { once: true });
  };

  // Award badge: an accolade beside the title (e.g. a competition finalist
  // medal), absolutely positioned just right of the heading (see css/project.css).
  if (elTitleAward && award?.image) {
    elTitleAward.innerHTML =
      `<img class="award-badge" src="${escapeAttr(award.image)}" alt="${escapeAttr(award.alt || "Award")}" decoding="async" />`; // above the fold: not lazy
    fadeInIfLate(elTitleAward.firstElementChild);
  }

  if (elGallery) {
    if (!gallery.length) {
      // Drop the empty gallery wrapper so it doesn't add a stray rail gap.
      elGallery.closest(".rail-section")?.remove();
    } else {
      // Portrait galleries: a phone screenshot dropped into the default 16:9
      // slot crops to a center band, so a project whose shots are all vertical
      // opts in with content.galleryAspect: "portrait". The class flips the
      // item ratio to 9:16 and the rail to two-up (see css/project.css).
      const portrait = project.content?.galleryAspect === "portrait";
      elGallery.classList.toggle("is-portrait", portrait);
      // CLS hint only: the CSS aspect-ratio is what actually sizes the image.
      const [hintW, hintH] = portrait ? [360, 640] : [640, 360];

      // Entries are either a plain src string, or { thumb, full, still } where
      // the rail shows the thumb and the lightbox (anchor href) gets the full.
      // A clip's thumb is a small muted mp4 (several times lighter than an
      // animated image), with `still` as its poster; reduced motion gets the
      // still as a plain image instead. The poster is in the markup so it loads
      // with the page (only the clip itself waits until it nears the screen),
      // and the first two items, which sit at the top of the rail, aren't lazy.
      const isClip = src => /\.(mp4|webm)(\?.*)?$/i.test(src || "");
      elGallery.innerHTML = gallery.map((item, i) => {
        const full = typeof item === "string" ? item : item.full;
        const thumb = (typeof item === "string" ? item : item.thumb) || full;
        const alt = `${project.title || "Project"} Screenshot ${i + 1}`;
        const media = isClip(thumb) && !reduceMotion
          ? `<video data-src="${escapeAttr(thumb)}"${item.still ? ` poster="${escapeAttr(item.still)}"` : ""} aria-label="${escapeAttr(alt)}" width="${hintW}" height="${hintH}" muted loop playsinline preload="none"></video>`
          : `<img src="${escapeAttr((isClip(thumb) || reduceMotion) && item.still ? item.still : thumb)}" alt="${escapeAttr(alt)}" width="${hintW}" height="${hintH}"${i < 2 ? "" : ` loading="lazy"`} decoding="async" />`;
        return `
          <a class="gallery-item" href="${escapeAttr(full)}" target="_blank" rel="noopener">
            ${media}
          </a>
        `;
      }).join("");
      elGallery.querySelectorAll("img").forEach(img => fadeInIfLate(img));
      elGallery.querySelectorAll("video[poster]").forEach(v => fadeInIfLate(v, v.getAttribute("poster")));

      // Clips load only as they near the screen, play
      // while visible, and pause when scrolled away
      const clips = elGallery.querySelectorAll("video[data-src]");
      if (clips.length) {
        const obs = new IntersectionObserver(entries => {
          entries.forEach(({ target: v, isIntersecting }) => {
            if (isIntersecting) {
              if (!v.src) {
                v.src = v.dataset.src;
                v.muted = true;
              }
              v.play().catch(() => {});
            } else if (v.src) {
              v.pause();
            }
          });
        }, { rootMargin: "200px 0px" });
        clips.forEach(v => obs.observe(v));
      }
    }
  }

  // Pixel-art sprite: a small decorative flavor piece (not an openable gallery
  // item), floated into the body copy rather than given a rail slot of its own.
  // An optional `anchor` slug floats it into the matching section/group (e.g.
  // the sprite next to the contribution that mentions it); otherwise it leads
  // the body. Reduced motion gets the still frame.
  if (elBody && pixelArt?.src) {
    const src = (reduceMotion && pixelArt.still) || pixelArt.src;
    const fig = document.createElement("figure");
    fig.className = "body-pixelart";
    // Focusable so the hover-revealed caption is reachable by keyboard too; the
    // figcaption stays in the DOM so screen readers always get the credit.
    if (pixelArt.caption) fig.tabIndex = 0;
    // Break the caption at " · " so each credit sits on its own tooltip line;
    // avoids breaks landing mid-phrase.
    const captionHtml = pixelArt.caption
      ? pixelArt.caption.split(" · ").map(s => escapeHtml(s.trim())).filter(Boolean).join("<br>")
      : "";
    fig.innerHTML =
      `<img class="pixel-art" src="${escapeAttr(src)}" alt="${escapeAttr(pixelArt.alt || "Pixel art")}" loading="lazy" decoding="async" />` +
      (captionHtml ? `<figcaption class="pixel-art__caption">${captionHtml}</figcaption>` : "");
    fadeInIfLate(fig.firstElementChild);
    const anchorSlug = slug(pixelArt.anchor);
    const target = anchorSlug
      ? elBody.querySelector(`.section-group[data-group="${anchorSlug}"], .project-section[data-section="${anchorSlug}"]`)
      : null;
    if (target) {
      target.classList.add("has-pixelart"); // flow-root so the float stays inside
      target.insertBefore(fig, target.firstChild);
    } else {
      elBody.insertBefore(fig, elBody.firstChild);
    }
  }

  // Rail visibility: the gallery is the only rail content now, so collapse the
  // rail whenever it's empty.
  if (elRail) {
    elRail.style.display = gallery.length ? "" : "none";
  }

  // Prev / next level nav: walks the shared sortedProjects() order so the
  // prev / next always match the strip's order.
  const elLevelNav = document.getElementById("pLevelNav");
  if (elLevelNav) {
    const sorted = typeof sortedProjects === "function" ? sortedProjects() : PROJECTS.slice();
    const idx = sorted.findIndex(p => p.id === project.id);
    const slot = (p, dir) => {
      if (!p) return `<span class="level-nav__slot" aria-hidden="true"></span>`;
      const loadLabel = p.title || "Project";
      const arrow = `<span class="level-nav__arrow">${dir === "prev" ? "◄" : "►"}</span>`;
      const dirLabel = dir === "prev" ? `${arrow} Prev Level` : `Next Level ${arrow}`;
      return `
        <a class="level-nav__slot level-nav__slot--${dir}" href="project.html?id=${escapeAttr(p.id)}" data-loading-label="${escapeAttr(loadLabel)}">
          <span class="level-nav__dir">${dirLabel}</span>
          <span class="level-nav__title">${escapeHtml(p.title || "Project")}</span>
        </a>`;
    };
    const prev = idx > 0 ? sorted[idx - 1] : null;
    const next = idx >= 0 && idx < sorted.length - 1 ? sorted[idx + 1] : null;
    elLevelNav.innerHTML = (prev || next) ? slot(prev, "prev") + slot(next, "next") : "";
  }

  // Level clear: reaching the end of the page (the level nav) clears the
  // level. A green check pops onto the divider above the level nav, where the
  // visitor is, and into the briefing eyebrow; the card on the home page gets
  // it on the way back.
  if (LEVEL_CLEAR.clearable(project)) {
    const endEl = elLevelNav && elLevelNav.childElementCount ? elLevelNav : document.getElementById("pBody");
    const endStamp = (slam) => {
      if (!elLevelNav || !elLevelNav.childElementCount) return;
      elLevelNav.insertAdjacentHTML("afterbegin", LEVEL_CLEAR.mark(" level-clear-mark" + (slam ? " mark-pop" : "")));
    };

    // `fresh`: after a New run the visitor may be standing at the end already;
    // the level clears again only once they've left it and come back
    let io = null;
    const arm = (fresh = false) => {
      io?.disconnect();
      let away = !fresh;
      io = new IntersectionObserver(entries => {
        if (!entries.some(e => e.intersectionRatio >= 0.6)) { away = true; return; }
        if (!away) return;
        io.disconnect();
        LEVEL_CLEAR.clear(project.id);
        endStamp(true);
        if (elBriefing && project.showStatusStamp !== false) {
          elBriefing.insertAdjacentHTML("beforeend", LEVEL_CLEAR.mark(" mark-pop"));
        }
        if (LEVEL_CLEAR.allCleared()) window.HUD?.achieve?.("all-clear", "ALL CLEAR: every level cleared");
      }, { threshold: 0.6 });
      if (endEl) io.observe(endEl);
    };

    if (LEVEL_CLEAR.isCleared(project.id)) endStamp(false);
    else arm();

    // A new run (hud.js) wipes the clears: take the stamps off and make this
    // level clearable again
    window.addEventListener("levelclear:reset", () => {
      LEVEL_CLEAR.peel(document.querySelectorAll("#pBriefing .clear-mark, .level-clear-mark"));
      arm(true);
    });
  }

  // -----------------------
  // Helpers
  // -----------------------

  function renderSections(sections) {
    const s = Array.isArray(sections) ? sections : [];
    if (!s.length) return "";

    return s.map(sec => {
      const h2 = cleanText(sec?.h2);

      // p can be string OR array
      const paragraphs = Array.isArray(sec?.p)
        ? sec.p.map(cleanText).filter(p => p && p.toUpperCase() !== "TODO")
        : [cleanText(sec?.p)].filter(p => p && p.toUpperCase() !== "TODO");

      const cleanList = arr => (Array.isArray(arr) ? arr : [])
        .map(cleanText)
        .filter(x => x && x.toUpperCase() !== "TODO");

      const ulClean = cleanList(sec?.ul);

      // Optional labelled subsections: groups: [{ h3, ul: [...] }, ...]
      const groups = (Array.isArray(sec?.groups) ? sec.groups : [])
        .map(g => ({ h3: cleanText(g?.h3), items: cleanList(g?.ul) }))
        .filter(g => g.items.length);

      if (!h2 && !paragraphs.length && !ulClean.length && !groups.length) return "";

      const listHtml = items => `<ul>${items.map(li => `<li>${escapeHtml(li)}</li>`).join("")}</ul>`;
      const h2Html = h2 ? `<h2>${escapeHtml(h2)}</h2>` : "";
      const pHtml = paragraphs.map(p => `<p>${escapeHtml(p)}</p>`).join("");
      const ulHtml = ulClean.length ? listHtml(ulClean) : "";
      const groupsHtml = groups.map(g => {
        const gAttr = g.h3 ? ` data-group="${escapeAttr(slug(g.h3))}"` : "";
        return `<div class="section-group"${gAttr}>${g.h3 ? `<h3>${escapeHtml(g.h3)}</h3>` : ""}${listHtml(g.items)}</div>`;
      }).join("");

      const secAttr = h2 ? ` data-section="${escapeAttr(slug(h2))}"` : "";
      return `<div class="project-section"${secAttr}>${h2Html}${pHtml}${ulHtml}${groupsHtml}</div>`;
    }).join("");
  }

  function btnHtml(href, text, typeClass, external) {
    const ext = external ? ` target="_blank" rel="noopener"` : "";
    const icon = BTN_ICONS[typeClass] ?? "";
    const arrow = `<span class="nav-arrow" aria-hidden="true">▸</span>`;
    return `<a class="btn ${typeClass}" href="${escapeAttr(href)}"${ext}>${icon}${escapeHtml(text)}${arrow}</a>`;
  }

  function cleanText(v) {
    const s = (v == null) ? "" : String(v);
    return s.trim();
  }

  // Slugify a heading for anchor matching: lowercase, non-alnum runs → hyphen.
  function slug(v) {
    return cleanText(v).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function escapeAttr(str) {
    return escapeHtml(str).replaceAll("`", "&#096;");
  }
})();
