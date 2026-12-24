// Joko Production. No dependencies.

document.documentElement.classList.add("js");

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Run a DOM update inside a view transition when the browser has them.
const transition = (fn) =>
  document.startViewTransition && !reduceMotion ? document.startViewTransition(fn).finished : (fn(), Promise.resolve());

/* ------------------------------------------------------------------------
   Images: fade in once decoded
   ------------------------------------------------------------------------ */
for (const img of $$(".frame img, .reels img")) {
  const show = () => img.classList.add("is-in");
  if (img.complete && img.naturalWidth) show();
  else {
    img.addEventListener("load", show, { once: true });
    img.addEventListener("error", show, { once: true });
  }
}

/* ------------------------------------------------------------------------
   Hero: wide or tall cut by screen shape, chapters, story bars on phones
   ------------------------------------------------------------------------ */
const hero = $(".hero");
const video = $(".hero__video");
const toggle = $(".hero__toggle");
const chapters = $$(".chapters button").map((el) => ({ el, t: parseFloat(el.dataset.t), film: Number(el.dataset.film) }));
const bars = $$(".hero__bars li");
const bar = $(".bar");
let userPaused = reduceMotion;
let current = 0;

const setPlaying = (on) => {
  toggle.textContent = on ? "Pause" : "Play";
  toggle.setAttribute("aria-pressed", String(!on));
};

if (video) {
  const tallQuery = matchMedia("(max-aspect-ratio: 4/5)");
  const pickSource = () => {
    const kind = tallQuery.matches ? "tall" : "wide";
    if (video.dataset.kind === kind) return;
    const t = video.currentTime || 0;
    video.dataset.kind = kind;
    video.poster = video.dataset[`${kind}Poster`];
    video.src = video.dataset[kind];
    video.addEventListener("loadedmetadata", () => { video.currentTime = t; }, { once: true });
    if (userPaused) video.removeAttribute("autoplay");
  };
  pickSource();
  tallQuery.addEventListener("change", pickSource);

  // Play only while visible; respect reduced motion and the user's pause.
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !userPaused) video.play().catch(() => setPlaying(false));
    else video.pause();
  }, { threshold: 0.2 }).observe(hero);

  video.addEventListener("play", () => { setPlaying(true); requestAnimationFrame(sync); });
  video.addEventListener("pause", () => setPlaying(false));
  video.addEventListener("seeked", () => sync());
  setPlaying(!video.paused);

  toggle.addEventListener("click", () => {
    userPaused = !video.paused;
    userPaused ? video.pause() : video.play();
  });

  // Phone bars are sized by chapter length once the duration is known.
  video.addEventListener("loadedmetadata", () => {
    const ends = [...chapters.slice(1).map((c) => c.t), video.duration];
    const cols = chapters.map((c, i) => `${(ends[i] - c.t).toFixed(2)}fr`).join(" ");
    hero.style.setProperty("--bars", cols);
  });

  function sync() {
    const t = video.currentTime;
    const dur = video.duration || 0;
    let i = chapters.length - 1;
    while (i > 0 && t < chapters[i].t) i--;
    current = i;
    chapters.forEach((c, j) => {
      const end = chapters[j + 1]?.t ?? dur;
      const p = j < i ? 1 : j > i ? 0 : Math.min(1, Math.max(0, (t - c.t) / (end - c.t || 1)));
      j === i ? c.el.setAttribute("aria-current", "true") : c.el.removeAttribute("aria-current");
      c.el.style.setProperty("--p", j === i ? p.toFixed(3) : "0");
      bars[j]?.style.setProperty("--p", p.toFixed(3));
    });
    if (!video.paused) requestAnimationFrame(sync);
  }

  for (const c of chapters) {
    c.el.addEventListener("click", () => {
      video.currentTime = c.t + 0.05;
      if (!userPaused) video.play().catch(() => {});
    });
  }

  // Tap left/right thirds of the hero on phones to skip chapters, like stories.
  hero.addEventListener("click", (e) => {
    if (!matchMedia("(max-width: 760px)").matches || e.target.closest("button, a")) return;
    const x = e.clientX / hero.clientWidth;
    const n = x < 0.33 ? current - 1 : x > 0.66 ? current + 1 : null;
    if (n === null) return;
    const c = chapters[(n + chapters.length) % chapters.length];
    video.currentTime = c.t + 0.05;
  });
}

// Bar sits transparent over the hero, turns to paper after it.
if (hero && bar) {
  new IntersectionObserver(([e]) => {
    bar.classList.toggle("is-over", e.isIntersecting);
    if (e.isIntersecting) $$(".bar__nav a").forEach((a) => a.removeAttribute("aria-current"));
  }, {
    rootMargin: `-${bar.offsetHeight}px 0px 0px 0px`,
  }).observe(hero);
}

/* ------------------------------------------------------------------------
   Masonry fallback: span each tile over enough 4px rows to fit its height
   ------------------------------------------------------------------------ */
const sheet = $(".sheet");
if (sheet && !CSS.supports("display", "grid-lanes")) {
  const ROW = 4;
  // Each tile is re-measured whenever its own height changes (font swap,
  // caption wrapping, image decode), so tiles can never overlap.
  const span = (f) => {
    if (f.hidden) return;
    const h = f.firstElementChild.getBoundingClientRect().height + f.lastElementChild.getBoundingClientRect().height
      + parseFloat(getComputedStyle(f).marginBottom);
    f.style.gridRowEnd = `span ${Math.ceil(h / ROW)}`;
  };
  const fit = () => $$(".frame", sheet).forEach(span);
  const ro = new ResizeObserver((entries) => entries.forEach((e) => span(e.target.closest(".frame"))));
  $$(".frame > *", sheet).forEach((el) => ro.observe(el));
  fit();
  document.fonts?.ready.then(fit);
  sheet.addEventListener("refit", fit);
}

/* ------------------------------------------------------------------------
   Work filters
   ------------------------------------------------------------------------ */
const frames = $$(".frame");
const filterBtns = $$("[data-filter]");
const empty = $(".sheet__empty");

for (const btn of filterBtns) {
  btn.addEventListener("click", () => {
    const key = btn.dataset.filter;
    // Names exist only for this transition, so nothing else gets lifted above the page.
    frames.forEach((f, i) => (f.style.viewTransitionName = `frame-${i}`));
    transition(() => {
      filterBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      let n = 0;
      for (const f of frames) {
        const on = key === "all" || f.dataset.cat.split(" ").includes(key);
        f.hidden = !on;
        if (on) n++;
      }
      empty.hidden = n > 0;
      sheet.dispatchEvent(new Event("refit"));
    }).then(() => frames.forEach((f) => (f.style.viewTransitionName = "")));
  });
}

/* ------------------------------------------------------------------------
   Viewer (photos + films)
   ------------------------------------------------------------------------ */
/* Video tiles in the grid: muted loops that play only while on screen. */
const previews = (() => {
  const loops = $$(".frame__loop");
  const seen = new Set();
  let held = false;
  const saveData = navigator.connection?.saveData;
  const sync = (v) => {
    const on = seen.has(v) && !held && !v.closest("[hidden]");
    if (on) v.play().catch(() => {});
    else v.pause();
  };
  if (!reduceMotion && !saveData) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) seen.add(e.target);
        else seen.delete(e.target);
        sync(e.target);
      }
    }, { rootMargin: "120px 0px", threshold: 0.15 });
    loops.forEach((v) => io.observe(v));
  }
  return { hold(on) { held = on; loops.forEach(sync); } };
})();

const viewer = $(".viewer");
const vStage = $(".viewer__stage");
const vImg = $(".viewer__img");
const vVideo = $(".viewer__video");
const vTitle = $(".viewer__title");
const vCount = $(".viewer__count");
const vChrome = [$(".viewer__bar"), ...$$(".viewer__step")];
let list = [];
let index = 0;
let origin = null; // element we opened from, to return focus
let busy = false; // an open/close animation is running

const EASE = "cubic-bezier(0.2, 0.7, 0.1, 1)";
const OPEN_MS = 460;
const CLOSE_MS = 380;
const BG = "rgb(14 14 14)";
const BG_0 = "rgb(14 14 14 / 0)";

// Each item keeps the thumbnail it came from: the open/close animation starts and ends there.
const ratioOf = (img) =>
  (img.naturalWidth && img.naturalHeight) ? img.naturalWidth / img.naturalHeight
    : (Number(img.getAttribute("width")) || 4) / (Number(img.getAttribute("height")) || 3);
const photoItem = (f) => {
  if (f.classList.contains("frame--video")) {
    const b = $("button", f);
    return { ...filmItem(b), thumb: $("video", f) };
  }
  const img = $("img", f);
  return {
    kind: "photo",
    src: img.srcset ? img.srcset.split(",").pop().trim().split(" ")[0] : img.src,
    alt: img.alt,
    title: `${$(".cap__t", f).textContent} — ${$(".cap__k", f).textContent}`,
    thumb: img,
    ratio: ratioOf(img),
  };
};
const filmItem = (b) => ({
  kind: "video",
  src: b.dataset.video,
  poster: b.dataset.poster,
  title: b.dataset.title,
  thumb: $("img", b),
  ratio: 16 / 9,
});

const media = () => (list[index]?.kind === "video" ? vVideo : vImg);

// Size the media box to the largest rectangle of its ratio that fits the stage.
function fit() {
  const it = list[index];
  if (!it) return;
  const cs = getComputedStyle(vStage);
  const w = vStage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = vStage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const bw = Math.min(w, h * it.ratio);
  const el = media();
  el.style.width = `${Math.round(bw)}px`;
  el.style.height = `${Math.round(bw / it.ratio)}px`;
}
addEventListener("resize", () => viewer.open && fit());

function render() {
  const it = list[index];
  vTitle.textContent = it.title;
  vCount.textContent = list.length > 1 ? `${index + 1} / ${list.length}` : "";
  viewer.classList.toggle("is-video", it.kind === "video");
  viewer.classList.toggle("is-single", list.length < 2);
  if (it.kind === "photo") {
    vVideo.pause();
    vVideo.removeAttribute("src");
    vVideo.hidden = true;
    vImg.hidden = false;
    vImg.alt = it.alt;
    // Show the thumbnail the browser already has, then swap in the large file once decoded.
    vImg.src = it.thumb.currentSrc || it.src;
    const big = new Image();
    big.src = it.src;
    big.decode().then(() => { if (list[index] === it) vImg.src = it.src; }).catch(() => {});
  } else {
    vImg.hidden = true;
    vImg.removeAttribute("src");
    vVideo.hidden = false;
    vVideo.poster = it.poster || "";
    vVideo.src = it.src;
  }
  fit();
}

// Transform + clip that make the media box (at rest) look exactly like rect `t`.
// Scales to cover `t`, then clips the overflow, so cropped thumbnails don't stretch.
function frameAt(el, t) {
  const f = el.getBoundingClientRect();
  const s = Math.max(t.width / f.width, t.height / f.height);
  const dx = t.left + t.width / 2 - (f.left + f.width / 2);
  const dy = t.top + t.height / 2 - (f.top + f.height / 2);
  const ix = Math.max(0, (f.width - t.width / s) / 2);
  const iy = Math.max(0, (f.height - t.height / s) / 2);
  return {
    transform: `translate(${dx}px, ${dy}px) scale(${s})`,
    clipPath: `inset(${iy}px ${ix}px)`,
  };
}

// The thumbnail's rect if a useful part of it is on screen, else null.
function onScreen(el) {
  if (!el || el.closest("[hidden]")) return null;
  const r = el.getBoundingClientRect();
  if (!r.width || r.bottom < 40 || r.top > innerHeight - 40) return null;
  return r;
}

const fadeChrome = (from, to, delay, ms) =>
  vChrome.forEach((el) => el.animate({ opacity: [from, to] }, { duration: ms, delay, easing: EASE, fill: "backwards" }));

async function open(items, i, from, fromEl) {
  if (busy) return;
  list = items;
  index = i;
  origin = from;
  if (video) video.pause();
  previews.hold(true);
  document.body.style.overflow = "hidden";
  viewer.showModal();
  render();

  const el = media();
  const thumb = fromEl || list[index].thumb;
  const t = onScreen(thumb);
  if (reduceMotion) {
    if (el === vVideo) vVideo.play().catch(() => {});
    return;
  }
  busy = true;
  const at = t ? frameAt(el, t) : { transform: "scale(0.94)", clipPath: "inset(0px 0px)" };
  if (t && thumb !== video) thumb.style.visibility = "hidden";
  viewer.animate({ backgroundColor: [BG_0, BG] }, { duration: OPEN_MS * 0.8, easing: "ease-out" });
  fadeChrome(0, 1, OPEN_MS * 0.45, 260);
  const anim = el.animate(
    [{ ...at, opacity: t ? 1 : 0 }, { transform: "none", clipPath: "inset(0px 0px)", opacity: 1 }],
    { duration: OPEN_MS, easing: EASE },
  );
  await anim.finished.catch(() => {});
  if (thumb) thumb.style.visibility = "";
  busy = false;
  if (el === vVideo && viewer.open) vVideo.play().catch(() => {});
}

// `start` lets a drag hand over its current transform so the close continues from the finger.
async function close(start) {
  if (busy || !viewer.open) return;
  const el = media();
  const thumb = list[index]?.thumb;
  vVideo.pause();
  const finish = () => {
    vVideo.removeAttribute("src");
    vVideo.load();
    el.style.transform = "";
    el.style.opacity = "";
    viewer.style.backgroundColor = "";
    vChrome.forEach((c) => (c.style.opacity = ""));
    viewer.close();
    document.body.style.overflow = "";
    origin?.focus({ preventScroll: true });
    previews.hold(false);
    // Resume the reel if it is still on screen.
    if (video && !userPaused && hero.getBoundingClientRect().bottom > 0) video.play().catch(() => {});
  };
  if (reduceMotion) return finish();

  busy = true;
  // Measure the box at rest, then restore whatever the drag left on it.
  const dragged = el.style.transform;
  el.style.transform = "";
  const t = onScreen(thumb);
  const to = t ? frameAt(el, t) : { transform: "scale(0.94)", clipPath: "inset(0px 0px)" };
  el.style.transform = dragged;
  if (t) thumb.style.visibility = "hidden";

  const bgNow = getComputedStyle(viewer).backgroundColor;
  viewer.animate({ backgroundColor: [bgNow, BG_0] }, { duration: CLOSE_MS, easing: "ease-in", fill: "forwards" });
  vChrome.forEach((c) => c.animate({ opacity: [getComputedStyle(c).opacity, 0] }, { duration: 160, easing: EASE, fill: "forwards" }));
  const anim = el.animate(
    [
      { transform: start || "none", clipPath: "inset(0px 0px)", opacity: 1 },
      { ...to, opacity: t ? 1 : 0 },
    ],
    { duration: CLOSE_MS, easing: EASE, fill: "forwards" },
  );
  await anim.finished.catch(() => {});
  if (thumb) thumb.style.visibility = "";
  viewer.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  busy = false;
  finish();
}

const step = (d) => {
  if (busy) return;
  index = (index + d + list.length) % list.length;
  render();
  if (!reduceMotion) {
    media().animate(
      { transform: [`translateX(${d * 24}px)`, "none"], opacity: [0, 1] },
      { duration: 280, easing: EASE },
    );
  }
  if (media() === vVideo) vVideo.play().catch(() => {});
};

for (const f of frames) {
  $("button", f).addEventListener("click", (e) => {
    const visible = frames.filter((x) => !x.hidden);
    open(visible.map(photoItem), visible.indexOf(f), e.currentTarget);
  });
}
const filmBtns = $$(".reels button");
filmBtns.forEach((b, i) => b.addEventListener("click", () => open(filmBtns.map(filmItem), i, b)));

const watch = $(".hero__watch");
if (watch) {
  watch.addEventListener("click", () => {
    const i = chapters[current]?.film ?? 0;
    // Grow out of the playing hero rather than the (off-screen) film thumbnail.
    open(filmBtns.map(filmItem), i, watch, video);
  });
}

$(".viewer__close").addEventListener("click", () => close());
$$(".viewer__step").forEach((b) => b.addEventListener("click", () => step(Number(b.dataset.step))));
viewer.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
viewer.addEventListener("keydown", (e) => {
  if (e.target === vVideo) return; // let the native controls have the arrows
  if (e.key === "ArrowRight") step(1);
  if (e.key === "ArrowLeft") step(-1);
});

// Touch: swipe sideways to step, drag down to close (the frame follows the finger).
let touch = null;
viewer.addEventListener("touchstart", (e) => {
  if (busy || e.touches.length > 1 || e.target.closest(".viewer__bar")) return;
  touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: null };
}, { passive: true });
viewer.addEventListener("touchmove", (e) => {
  if (!touch) return;
  const dx = e.touches[0].clientX - touch.x;
  const dy = e.touches[0].clientY - touch.y;
  if (!touch.axis && Math.hypot(dx, dy) > 10) touch.axis = Math.abs(dy) > Math.abs(dx) ? "y" : "x";
  if (touch.axis !== "y" || dy <= 0 || reduceMotion) return;
  const k = Math.min(dy / innerHeight, 1);
  media().style.transform = `translate(${dx * 0.6}px, ${dy}px) scale(${1 - k * 0.35})`;
  viewer.style.backgroundColor = `rgb(14 14 14 / ${1 - k * 1.4})`;
  vChrome.forEach((c) => (c.style.opacity = String(Math.max(0, 1 - k * 4))));
}, { passive: true });
viewer.addEventListener("touchend", (e) => {
  if (!touch) return;
  const dx = e.changedTouches[0].clientX - touch.x;
  const dy = e.changedTouches[0].clientY - touch.y;
  const { axis } = touch;
  touch = null;
  if (axis === "x" && Math.abs(dx) > 50 && list.length > 1) return step(dx < 0 ? 1 : -1);
  if (axis !== "y") return;
  const el = media();
  if (dy > 110) return close(el.style.transform || "none");
  // Not far enough: settle back.
  const from = el.style.transform;
  el.style.transform = "";
  viewer.style.backgroundColor = "";
  vChrome.forEach((c) => (c.style.opacity = ""));
  if (from) el.animate({ transform: [from, "none"] }, { duration: 260, easing: EASE });
});
viewer.addEventListener("touchcancel", () => (touch = null));

/* ------------------------------------------------------------------------
   Current section in the bar
   ------------------------------------------------------------------------ */
const navLinks = $$(".bar__nav a");
const sections = navLinks.map((a) => $(a.getAttribute("href"))).filter(Boolean);
const navObserver = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    for (const a of navLinks) {
      if (a.getAttribute("href") === `#${e.target.id}`) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
  }
}, { rootMargin: "-45% 0px -50% 0px" });
sections.forEach((s) => navObserver.observe(s));

/* ------------------------------------------------------------------------ */
const year = $("[data-year]");
if (year) year.textContent = new Date().getFullYear();
