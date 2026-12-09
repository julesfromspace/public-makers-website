// Toggle the navigation's scrolled state.
// As soon as the page is scrolled, the active "About" tab transitions
// from the "selected" (folder) state to the "selected+scrolled" (pill) state.

(function () {
  const nav = document.getElementById("nav");
  if (!nav) return;

  const THRESHOLD = 0; // any scroll at all
  const HIDE_AFTER = 80; // don't start hiding until scrolled this far
  const MIN_DELTA = 8; // ignore jitter; smaller moves accumulate instead
  const SETTLE_MS = 400; // window in which scrolls are not the user's doing
  let lastY = window.scrollY;
  let lastH = window.innerHeight;
  let settleUntil = 0;

  // Mobile browsers slide their own toolbar in or out when you tap near the
  // bottom edge (e.g. the nav-mobile bar). That resizes the viewport and
  // fires a scroll event nobody made, which used to read as a downward swipe
  // and hide the bar. Re-baseline on those instead of acting on them.
  function settle() {
    lastY = window.scrollY;
    lastH = window.innerHeight;
    settleUntil = performance.now() + SETTLE_MS;
  }

  function onScroll() {
    const y = window.scrollY;
    nav.classList.toggle("is-scrolled", y > THRESHOLD);

    // A viewport resize landing in the same frame as the scroll — same cause,
    // same treatment, whichever event the browser delivers first.
    if (window.innerHeight !== lastH) {
      settle();
      return;
    }
    if (performance.now() < settleUntil) {
      lastY = y;
      return;
    }

    // Hide the bar on scroll down, reveal on scroll up. The translate only
    // applies < md (see .nav--hidden media rule); tablet and desktop ignore it.
    const delta = y - lastY;
    if (Math.abs(delta) < MIN_DELTA) return; // keep lastY: let slow drags add up
    if (delta > 0 && y > HIDE_AFTER) {
      nav.classList.add("nav--hidden");
    } else if (delta < 0) {
      nav.classList.remove("nav--hidden");
    }
    lastY = y;
  }

  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", settle);
  if (window.visualViewport) {
    // iOS moves the visual viewport without changing innerHeight.
    window.visualViewport.addEventListener("resize", settle);
  }
  // A tap on the phone bar is always followed by a navigation, so suppressing
  // the toggle for its settle window costs nothing and covers the case where
  // the scroll event beats the resize event.
  document.addEventListener("pointerdown", (e) => {
    if (e.target.closest && e.target.closest(".nav-mobile")) settle();
  }, { passive: true });
})();

// Hero carousel — auto-rotate slides with synced indicator + play/pause.
(function () {
  const root = document.querySelector("[data-hero-root]");
  if (!root) return;

  const slides = Array.from(root.querySelectorAll("[data-hero-slide]"));
  const tabs   = Array.from(root.querySelectorAll("[data-hero-tab]"));
  const titleEl = root.querySelector("[data-hero-title]");
  const toggle = root.querySelector("[data-hero-toggle]");
  const iconPause = toggle && toggle.querySelector('[data-hero-icon="pause"]');
  const iconPlay  = toggle && toggle.querySelector('[data-hero-icon="play"]');

  if (slides.length === 0) return;

  const INTERVAL = 5000;
  // Keep CSS bar-fill animation in sync with the JS slide timer
  root.style.setProperty("--hero-interval", INTERVAL + "ms");

  let current = 0;
  let timer = null;
  let playing = true;

  function activate(i) {
    current = ((i % slides.length) + slides.length) % slides.length;
    slides.forEach((el, idx) => el.classList.toggle("is-active", idx === current));
    // Swap the big hero title to the active slide's title.
    if (titleEl) {
      const t = tabs[current] && tabs[current].getAttribute("data-slide-title");
      if (t) titleEl.textContent = t;
    }
    tabs.forEach((el, idx) => {
      const isActive = idx === current;
      if (isActive) {
        // Re-trigger the progress-bar fill animation from 0 on every activation
        // (including clicks on the already-active tab) by toggling .is-active
        // around a forced reflow.
        el.classList.remove("is-active");
        void el.offsetWidth;
        el.classList.add("is-active");
      } else {
        el.classList.remove("is-active");
      }
    });
  }

  function next() { activate(current + 1); }

  function start() {
    if (timer) { clearInterval(timer); timer = null; }
    timer = setInterval(next, INTERVAL);
    playing = true;
    root.classList.remove("is-paused");
    if (iconPause) iconPause.classList.remove("hidden");
    if (iconPlay)  iconPlay.classList.add("hidden");
    if (toggle) toggle.setAttribute("aria-label", "Pause carousel");
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    playing = false;
    root.classList.add("is-paused");
    if (iconPause) iconPause.classList.add("hidden");
    if (iconPlay)  iconPlay.classList.remove("hidden");
    if (toggle) toggle.setAttribute("aria-label", "Play carousel");
  }

  tabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-hero-tab"));
      activate(idx);
      if (playing) start(); // restart the cycle from this slide
    });
  });

  if (toggle) {
    toggle.addEventListener("click", () => {
      if (playing) stop();
      else start();
    });
  }

  // Respect users who prefer reduced motion: show first slide, no auto-rotate.
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  activate(0);
  if (!reduce) start();
  else if (toggle) {
    // Show the play icon since we're not rotating.
    if (iconPause) iconPause.classList.add("hidden");
    if (iconPlay)  iconPlay.classList.remove("hidden");
    playing = false;
  }
})();

// Dialog control. We drive <dialog> ourselves instead of the native
// `command`/`commandfor` invoker: some mobile browsers open it NON-modal,
// which paints no ::backdrop scrim and lets outside taps fall through to the
// page, so the manifesto bottom sheet (no close button on phone) got stuck
// open. showModal() guarantees a modal with a scrim we can tap to close.
(function () {
  // Lock page scroll while any modal dialog is open — showModal() alone does
  // not stop the page behind the scrim from scrolling. Released once no dialog
  // remains open (covers close button, Esc, and tap-outside).
  function syncScrollLock() {
    const anyOpen = document.querySelector("dialog[open]");
    document.documentElement.style.overflow = anyOpen ? "hidden" : "";
  }

  function openDialog(d) {
    if (!d || typeof d.showModal !== "function" || d.open) return;
    d.showModal();
    // showModal() hands focus to the first focusable thing inside — the close
    // button, which then wears a focus ring the moment the sheet opens. Park
    // it on the dialog instead (tabindex="-1" in the markup): the label still
    // gets announced, Esc still closes, and Tab reaches the close button.
    d.focus({ preventScroll: true });
    syncScrollLock();
    // Backup: Esc / native close also releases the lock. `cancel` fires while
    // the dialog is still open, so defer a tick until after it has closed.
    d.addEventListener("close", syncScrollLock);
    d.addEventListener("cancel", () => setTimeout(syncScrollLock, 0));
  }

  function closeDialog(d) {
    if (!d || !d.open) return;
    d.close();
    syncScrollLock(); // release immediately; don't rely on the close event
  }

  // Open: [data-dialog-open="<dialog id>"]
  document.addEventListener("click", (e) => {
    const openBtn = e.target.closest("[data-dialog-open]");
    if (openBtn) {
      openDialog(document.getElementById(openBtn.getAttribute("data-dialog-open")));
      return;
    }
    // Close: [data-dialog-close] button inside a dialog
    const closeBtn = e.target.closest("[data-dialog-close]");
    if (closeBtn) closeDialog(closeBtn.closest("dialog"));
  });

  // Tap outside the sheet/modal closes it. Works whether the dialog opened
  // modal (the ::backdrop reports the <dialog> as the target) or, as a
  // safety net, non-modal (the tap lands on an element outside the dialog).
  document.addEventListener("pointerdown", (e) => {
    document.querySelectorAll("dialog[open]").forEach((d) => {
      if (e.target === d || !d.contains(e.target)) closeDialog(d);
    });
  });
})();

// Approach accordion — toggles aria-expanded (rotates the "+" via CSS).
(function () {
  document.querySelectorAll(".approach-accordion__head").forEach((btn) => {
    btn.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!open));
    });
  });
})();

// Partners — "Why partner with us?" auto-rotating cards. Each card stays
// open for DURATION_MS while a 4px left-edge bar fills vertically (CSS
// animation in sync via --card-duration). When the timer expires
// the next card opens; clicking a card jumps the cycle to it.
(function () {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Each [data-cards] group auto-rotates its own [data-card] items.
  document.querySelectorAll("[data-cards]").forEach((list) => {
    const cards = Array.from(list.querySelectorAll("[data-card]"));
    if (cards.length === 0) return;

    const DURATION_MS = 7000;
    list.style.setProperty("--card-duration", DURATION_MS + "ms");

    let current = 0;
    let timer = null;
    let startedAt = 0;      // when the running timer was last (re)started
    let remaining = DURATION_MS;
    // Two independent pause sources: the pause/play button, and keyboard
    // focus inside the list. Either one freezes the rotation; the button
    // only ever reflects its own state.
    let userPaused = false;
    let focusPaused = false;
    const isPaused = () => userPaused || focusPaused;

    function schedule(ms) {
      if (timer) { clearTimeout(timer); timer = null; }
      remaining = ms;
      startedAt = Date.now();
      timer = setTimeout(() => openCard(current + 1), ms);
    }

    function openCard(i) {
      if (timer) { clearTimeout(timer); timer = null; }
      current = ((i % cards.length) + cards.length) % cards.length;

      cards.forEach((c, idx) => {
        const active = idx === current;
        // Reset the counting class first so the bar's CSS animation restarts
        // cleanly even if the same card is re-activated.
        c.classList.remove("is-counting");
        c.setAttribute("aria-expanded", active ? "true" : "false");
      });
      // Force reflow so the animation re-triggers on the now-active card.
      void cards[current].offsetWidth;
      cards[current].classList.add("is-counting");

      // While paused the bar is frozen by CSS, so the card just waits with a
      // full budget until the rotation resumes.
      if (isPaused()) { remaining = DURATION_MS; return; }
      schedule(DURATION_MS);
    }

    cards.forEach((card, idx) => {
      const toggle = card.querySelector("[data-card-toggle]");
      if (!toggle) return;
      toggle.addEventListener("click", () => openCard(idx));
    });

    // Pause / play. Pausing keeps the open card open and freezes its bar;
    // playing resumes from where that bar stopped rather than restarting it.
    const pauseBtn = (list.closest("section") || document).querySelector(
      "[data-cards-toggle]"
    );
    const iconPause = pauseBtn && pauseBtn.querySelector('[data-cards-icon="pause"]');
    const iconPlay = pauseBtn && pauseBtn.querySelector('[data-cards-icon="play"]');

    function render() {
      list.classList.toggle("is-paused", isPaused());
      if (iconPause) iconPause.classList.toggle("hidden", userPaused);
      if (iconPlay) iconPlay.classList.toggle("hidden", !userPaused);
      if (pauseBtn) {
        pauseBtn.setAttribute(
          "aria-label",
          userPaused ? "Play auto-rotation" : "Pause auto-rotation"
        );
      }
    }

    // Re-derive the effective pause after either source changed: stop the
    // timer and bank what is left, or resume from the banked remainder.
    function applyPause(was) {
      const now = isPaused();
      if (was !== now) {
        if (now) {
          if (timer) { clearTimeout(timer); timer = null; }
          remaining = Math.max(0, remaining - (Date.now() - startedAt));
        } else {
          schedule(remaining || DURATION_MS);
        }
      }
      render();
    }

    function setUserPaused(next) {
      if (userPaused === next) return;
      const was = isPaused();
      userPaused = next;
      applyPause(was);
    }

    function setFocusPaused(next) {
      if (focusPaused === next) return;
      const was = isPaused();
      focusPaused = next;
      applyPause(was);
    }

    if (pauseBtn) {
      pauseBtn.addEventListener("click", () => setUserPaused(!userPaused));
    }

    // Keyboard focus anywhere inside a card pauses the rotation so the open
    // card can't rotate away from under the reader; leaving the list resumes
    // it. Keyed to :focus-visible, so a mouse click that happens to focus a
    // button (and plain hover) does not pause.
    const focusInside = () => {
      const el = document.activeElement;
      return !!el && list.contains(el) && el.matches(":focus-visible");
    };
    list.addEventListener("focusin", () => setFocusPaused(focusInside()));
    list.addEventListener("focusout", () => {
      // activeElement is still the old element during focusout; decide once
      // focus has actually moved.
      setTimeout(() => setFocusPaused(focusInside()), 0);
    });

    // Respect reduced-motion: keep the first card open, no auto-rotate, no bar.
    if (reduce) {
      userPaused = true;
      cards.forEach((c, idx) =>
        c.setAttribute("aria-expanded", idx === 0 ? "true" : "false")
      );
      render();
    } else {
      openCard(0);
    }
  });
})();

// Approach — tab+image sections. A SINGLE tab is open across ALL [data-vtabs]
// groups at once. The tabs do not auto-advance: one opens on click, and
// opening it swaps its section's image to that tab's data-tab-image.
(function () {
  const tabs = Array.from(document.querySelectorAll("[data-vtabs] .vtab"));
  if (tabs.length === 0) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Dissolve (true cross-fade) between two stacked <img> layers inside a
  // [data-section-img] box: the incoming image fades IN on top of the current
  // one — no dip through the background. Motion (motion.dev, window.Motion)
  // animates it; falls back to an instant swap when Motion/reduced-motion.
  const FADE_MS = 400;
  function layers(box) { return box.querySelectorAll("[data-img-layer]"); }
  function frontLayer(box) {
    const ls = layers(box);
    // Front = the fully-opaque layer with a src (or the first on init).
    return [...ls].find((l) => l.style.opacity !== "0" && l.getAttribute("src")) || ls[0];
  }
  function setImg(box, src) {
    if (!box || !src) return;
    const ls = layers(box);
    if (ls.length < 2) { if (ls[0]) ls[0].setAttribute("src", src); return; }
    const front = frontLayer(box);
    if (front.getAttribute("src") === src) return;
    const back = ls[0] === front ? ls[1] : ls[0];
    const M = window.Motion;

    const commit = () => { back.style.opacity = "1"; front.style.opacity = "0"; };
    const show = () => {
      // The layers only stack in DOM order, so the incoming one has to be
      // raised explicitly. Without this every second swap fades in UNDER the
      // outgoing layer — invisible until the end-state lands as a hard cut.
      back.style.zIndex = "1";
      front.style.zIndex = "0";
      if (reduce || !M || !M.animate) { commit(); return; }
      // Commit the incoming layer's end state before animating, so a dropped
      // animation can't snap it back to transparent when it stops filling.
      back.style.opacity = "1";
      M.animate(back, { opacity: [0, 1] }, { duration: FADE_MS / 1000, ease: "easeInOut" });
      // The outgoing layer stays opaque underneath for the whole fade, so the
      // dissolve never dips through the background.
      setTimeout(() => { front.style.opacity = "0"; }, FADE_MS);
    };

    back.style.opacity = "0";
    back.setAttribute("src", src);
    if (back.complete) show();
    else { back.onload = show; back.onerror = show; }
  }

  // Seed each section's front image layer with its first tab's image.
  document.querySelectorAll("[data-vtabs]").forEach((g) => {
    const first = g.querySelector(".vtab[data-tab-image]");
    const box = g.closest("section").querySelector("[data-section-img]");
    if (first && box) {
      const src = first.getAttribute("data-tab-image");
      const layer = box.querySelector("[data-img-layer]");
      if (src && layer) layer.setAttribute("src", src);
    }
  });

  let current = 0;

  function open(i) {
    current = ((i % tabs.length) + tabs.length) % tabs.length;

    tabs.forEach((t, idx) => {
      t.setAttribute("aria-expanded", idx === current ? "true" : "false");
    });

    const tab = tabs[current];
    const section = tab.closest("section");
    // Fade the section image to the active tab's image.
    setImg(section.querySelector("[data-section-img]"), tab.getAttribute("data-tab-image"));
  }

  tabs.forEach((tab, idx) => {
    const toggle = tab.querySelector("[data-card-toggle]") || tab;
    toggle.addEventListener("click", () => open(idx));
  });

  open(0);
})();

// Pagination organism — dots morph default <-> active, prev/next arrows drive
// the active index. The prev (first icon) button is disabled at index 0 and
// enables once the user advances; next is disabled at the last index.
// Each instance is a [data-pagination] root containing a .pagination (dots)
// and two .pagination-controls__btn (first = prev, last = next). The width
// morph uses Motion (window.Motion, loaded as an ES module) with a CSS-less
// spring; reduced-motion or a missing Motion falls back to an instant set.
(function () {
  const DOT = 8;      // spacing/2 — default dot width
  const ACTIVE = 40;  // spacing/10 — active pill width
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const setWidth = (el, w, animate) => {
    const target = w + "px";
    const from = el.getBoundingClientRect().width + "px";
    // Commit the end state synchronously so layout is correct even when
    // rAF is paused (e.g. background tab) and Motion never ticks.
    el.style.width = target;
    if (animate && !reduce && !document.hidden && window.Motion && window.Motion.animate) {
      // Motion then tweens the visual morph from the old width to the new one.
      // Skipped when hidden: a WAAPI tween can't tick with rAF paused and would
      // pin the width mid-morph, so the synchronous set above stands alone.
      window.Motion.animate(
        el,
        { width: [from, target] },
        { duration: 0.35, ease: "easeInOut" }
      );
    }
  };

  document.querySelectorAll("[data-pagination]").forEach((root) => {
    const dotsBox = root.querySelector(".pagination");
    const dots = Array.from(root.querySelectorAll(".pagination-dot"));
    if (dots.length === 0) return;

    const btns = Array.from(root.querySelectorAll(".pagination-controls__btn"));
    const prev =
      root.querySelector("[data-pagination-prev]") || btns[0] || null;
    const next =
      root.querySelector("[data-pagination-next]") ||
      (btns.length > 1 ? btns[btns.length - 1] : null);

    if (dotsBox) dotsBox.classList.add("is-interactive");

    let idx = dots.findIndex((d) => d.getAttribute("aria-current") === "true");
    if (idx < 0) idx = 0;

    // Paint the dots for the current idx (active pill + morph).
    function paintDots(animate) {
      dots.forEach((d, i) => {
        const on = i === idx;
        d.classList.toggle("pagination-dot--active", on);
        if (on) d.setAttribute("aria-current", "true");
        else d.removeAttribute("aria-current");
        setWidth(d, on ? ACTIVE : DOT, animate);
      });
    }

    // --- Scroll mode: the pagination drives a horizontal scroll container ---
    // (data-pagination-scroll="<selector>"). Dots map 1:1 to the container's
    // card children; prev/next and dot clicks scroll to a card, and the active
    // dot + disabled state follow the real scroll position.
    const scrollSel = root.getAttribute("data-pagination-scroll");
    const track = scrollSel ? document.querySelector(scrollSel) : null;
    const cards = track
      ? Array.from(track.querySelectorAll(":scope > ul > li, :scope > li"))
      : [];

    if (track && cards.length) {
      // Trailing spacer: give the strip enough extra scroll room for the LAST
      // card to left-align, so every card is its own distinct stop (one dot
      // each). Width = viewport minus the last card's width; recomputed on
      // resize. Added after `cards` is captured, so it is never a card itself.
      const lastCard = cards[cards.length - 1];
      const scroller = lastCard.parentElement;
      const spacer = document.createElement("li");
      spacer.setAttribute("aria-hidden", "true");
      spacer.setAttribute("data-pagination-spacer", "");
      spacer.style.flex = "none";
      spacer.style.pointerEvents = "none";
      scroller.appendChild(spacer);
      // Lets CSS dim the non-active cards only once JS is driving the strip;
      // without it every card would sit at the inactive opacity.
      scroller.classList.add("is-paginated");

      // The active card is the one the strip is scrolled to (the first fully
      // visible one). Components style their own inactive state off this.
      function paintCards() {
        cards.forEach((c, i) => c.classList.toggle("is-current", i === idx));
      }

      function updateSpacer() {
        // Lead-in: padding the row itself carries so the first card lines up
        // with the text column while the track bleeds past it. It is already
        // part of the scrollable width, so the spacer owes that much less.
        const lead = cards[0].offsetLeft - scroller.offsetLeft;
        const w = Math.max(
          0,
          track.clientWidth - lastCard.getBoundingClientRect().width - lead
        );
        spacer.style.width = w + "px";
      }
      updateSpacer();

      const maxScroll = () => Math.max(0, track.scrollWidth - track.clientWidth);
      // Scroll target = card position RELATIVE to the first card. offsetLeft is
      // measured from the nearest positioned ancestor, which may not be the
      // scroll content's origin, so subtract the first card's offset to get a
      // true scrollLeft. Clamped to maxScroll as a safety bound.
      const targetOf = (i) =>
        Math.min(cards[i].offsetLeft - cards[0].offsetLeft, maxScroll());

      function syncFromScroll(animate) {
        const sl = track.scrollLeft;
        // Active = card whose clamped target is nearest the current scroll.
        // Strict `<` keeps the smallest index on ties (the trailing cards
        // that collapse onto maxScroll), so prev always has somewhere to go.
        let n = 0;
        let best = Infinity;
        cards.forEach((c, i) => {
          const d = Math.abs(targetOf(i) - sl);
          if (d < best) { best = d; n = i; }
        });
        if (n !== idx) { idx = n; paintDots(animate); paintCards(); }
        // Every card is a distinct stop now, so gate the arrows on the index.
        if (prev) prev.disabled = idx === 0;
        if (next) next.disabled = idx === cards.length - 1;
      }

      function goTo(i) {
        const t = Math.max(0, Math.min(cards.length - 1, i));
        // Smooth when visible; instant for reduced-motion or a hidden tab
        // (smooth scroll is rAF-driven and won't run while hidden).
        const smooth = !reduce && !document.hidden;
        track.scrollTo({ left: targetOf(t), behavior: smooth ? "smooth" : "auto" });
      }

      dots.forEach((d, i) => d.addEventListener("click", () => goTo(i)));
      if (prev) prev.addEventListener("click", () => goTo(idx - 1));
      if (next) next.addEventListener("click", () => goTo(idx + 1));

      // Sync synchronously on scroll — the work is a tiny loop, and this keeps
      // the active dot / disabled state correct even when rAF is throttled
      // (e.g. a background tab).
      track.addEventListener("scroll", () => syncFromScroll(true), {
        passive: true,
      });
      window.addEventListener("resize", () => {
        updateSpacer();
        syncFromScroll(false);
      });

      paintDots(false);
      paintCards();
      syncFromScroll(false); // initial: prev disabled at the start
      return;
    }

    // --- Self-index mode: the pagination is its own carousel of dots ---
    function render(animate) {
      paintDots(animate);
      if (prev) prev.disabled = idx === 0;
      if (next) next.disabled = idx === dots.length - 1;
    }

    dots.forEach((d, i) =>
      d.addEventListener("click", () => {
        if (i === idx) return;
        idx = i;
        render(true);
      })
    );
    if (prev)
      prev.addEventListener("click", () => {
        if (idx > 0) {
          idx -= 1;
          render(true);
        }
      });
    if (next)
      next.addEventListener("click", () => {
        if (idx < dots.length - 1) {
          idx += 1;
          render(true);
        }
      });

    render(false); // initial state: no animation; prev disabled at index 0
  });
})();

// Partners marquee — pause/play toggle. Clicking the button freezes the
// auto-scrolling logo strip (animation-play-state) and swaps the pause glyph
// for the play glyph; clicking again resumes. Reduced-motion users start
// paused, since the marquee animation is disabled for them in CSS.
(function () {
  const marquee = document.querySelector("[data-marquee]");
  const toggle = document.querySelector("[data-marquee-toggle]");
  if (!marquee || !toggle) return;

  const iconPause = toggle.querySelector('[data-marquee-icon="pause"]');
  const iconPlay = toggle.querySelector('[data-marquee-icon="play"]');

  function render(paused) {
    marquee.classList.toggle("is-paused", paused);
    if (iconPause) iconPause.classList.toggle("hidden", paused);
    if (iconPlay) iconPlay.classList.toggle("hidden", !paused);
    toggle.setAttribute(
      "aria-label",
      paused ? "Play partner logos" : "Pause partner logos"
    );
  }

  let paused = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  render(paused);

  toggle.addEventListener("click", () => {
    paused = !paused;
    render(paused);
  });
})();

// FAQ accordion — only one item open at a time.
(function () {
  document.querySelectorAll(".faq-item__head").forEach((btn) => {
    btn.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") === "true";
      // Close the others in this list first, so two accordion sections on one
      // page stay independent of each other.
      const list = btn.closest("ul") || document;
      list
        .querySelectorAll('.faq-item__head[aria-expanded="true"]')
        .forEach((other) => {
          if (other !== btn) other.setAttribute("aria-expanded", "false");
        });
      // Clicking the open item still closes it.
      btn.setAttribute("aria-expanded", String(!open));
    });
  });
})();

// Projects archive — show the row's image in the preview slot on hover.
// Single mouseleave handler on the list so movement between rows doesn't flicker.
(function () {
  const list    = document.querySelector("[data-project-list]");
  const frame   = document.querySelector("[data-project-preview]");
  const imgEl   = document.querySelector("[data-project-preview-img]");
  if (!list || !frame || !imgEl) return;

  list.querySelectorAll(".project-row[data-hover-image]").forEach((row) => {
    row.addEventListener("mouseenter", () => {
      const src = row.getAttribute("data-hover-image");
      if (!src) return;
      if (imgEl.getAttribute("src") !== src) imgEl.setAttribute("src", src);
      frame.style.opacity = "1";
    });
  });

  list.addEventListener("mouseleave", () => {
    frame.style.opacity = "0";
  });
})();

// nav-mobile rail — the accent pill slides from the item that was selected on
// the page you came from to the item you tapped. Each tap is a full page load,
// so the origin is handed over in sessionStorage.
(function () {
  // The bar is markup-last on every page, after this script tag, so wait for
  // the parser before looking for it.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run, { once: true });
  } else {
    run();
  }

  function run() {
  const bar = document.querySelector(".nav-mobile__bar");
  if (!bar) return;

  const KEY = "navMobileSelected";
  const selected = bar.querySelector(".nav-item-mobile--selected");
  const here = selected ? selected.getAttribute("href") : "";

  // Read where we came from, then leave this page's answer for the next one.
  let from = null;
  try {
    from = sessionStorage.getItem(KEY);
    sessionStorage.setItem(KEY, here);
  } catch (e) {
    /* private mode: no rail, the pill just appears */
  }

  if (!selected || !from || from === here) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const origin = bar.querySelector('.nav-item-mobile[href="' + from + '"]');
  if (!origin) return;

  // Every item carries the same padding, so the bar's layout is identical on
  // both pages: the origin item sits exactly where the old pill was.
  const o = origin.getBoundingClientRect();
  const s = selected.getBoundingClientRect();
  const dx = o.left + o.width / 2 - (s.left + s.width / 2);
  if (!dx) return;

  selected.style.setProperty("--nav-rail-x", dx + "px");
  bar.classList.add("has-rail");
  }
})();

// Chips — toggle the selected state (Figma 599:9590). The chip owns its own
// pressed state; it does not filter anything yet.
(function () {
  document.querySelectorAll("button.chip[aria-pressed]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const on = chip.getAttribute("aria-pressed") === "true";
      chip.setAttribute("aria-pressed", String(!on));
    });
  });
})();

// Overflow diagnostic — inert unless the URL carries ?debug=overflow.
// Reports the viewport width and every element whose right edge sticks out
// past it, ignoring anything inside a horizontal scroll container (the
// carousels are meant to overflow). Remove once the tablet gap is fixed.
(function () {
  if (!/[?&]debug=overflow/.test(location.search)) return;

  function inScroller(el) {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") return true;
    }
    return false;
  }

  function label(el) {
    const cls = (el.className && el.className.baseVal !== undefined
      ? el.className.baseVal
      : el.className || "").toString().trim().slice(0, 70);
    return el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (cls ? "." + cls : "");
  }

  function run() {
    const d = document.documentElement;
    const vw = d.clientWidth;
    const hits = [];
    document.querySelectorAll("body *").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > vw + 0.5 && !inScroller(el)) {
        hits.push(Math.round(r.right) + "px  " + label(el));
      }
    });

    const box = document.createElement("pre");
    box.style.cssText =
      "position:fixed;left:0;top:0;z-index:99999;margin:0;max-height:60vh;overflow:auto;" +
      "background:#000;color:#0f0;font:11px/1.4 monospace;padding:8px;white-space:pre-wrap;" +
      "width:100%;box-sizing:border-box";
    box.textContent =
      "page       " + location.pathname + "\n" +
      "innerWidth " + window.innerWidth + "\n" +
      "clientW    " + vw + "\n" +
      "scrollW    " + d.scrollWidth + "\n" +
      "overflow   " + (d.scrollWidth > vw ? "YES, by " + (d.scrollWidth - vw) + "px" : "no") + "\n" +
      "dpr        " + window.devicePixelRatio + "\n" +
      "ua         " + navigator.userAgent + "\n" +
      "--- culprits (" + hits.length + ") ---\n" +
      (hits.slice(0, 15).join("\n") || "none");
    box.addEventListener("click", () => box.remove());
    document.body.appendChild(box);
  }

  if (document.readyState === "complete") run();
  else window.addEventListener("load", run);
})();
