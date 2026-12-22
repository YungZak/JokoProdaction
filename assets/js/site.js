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
const viewer = $(".viewer");
const vImg = $(".viewer__img");
const vVideo = $(".viewer__video");
const vTitle = $(".viewer__title");
const vCount = $(".viewer__count");
let list = [];
let index = 0;
let origin = null; // element we opened from, to return focus

const photoItem = (f) => {
  const img = $("img", f);
  return {
    kind: "photo",
    src: img.srcset ? img.srcset.split(",").pop().trim().split(" ")[0] : img.src,
    alt: img.alt,
    title: `${$(".cap__t", f).textContent} — ${$(".cap__k", f).textContent}`,
  };
};
const filmItem = (b) => ({
  kind: "video",
  src: b.dataset.video,
  poster: b.dataset.poster,
  title: b.dataset.title,
});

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
    vImg.src = it.src;
    vImg.alt = it.alt;
  } else {
    vImg.hidden = true;
    vImg.removeAttribute("src");
    vVideo.hidden = false;
    vVideo.poster = it.poster || "";
    vVideo.src = it.src;
    vVideo.play().catch(() => {});
  }
}

function open(items, i, from) {
  list = items;
  index = i;
  origin = from;
  if (video) video.pause();
  render();
  viewer.showModal();
  document.body.style.overflow = "hidden";
}

function close() {
  vVideo.pause();
  vVideo.removeAttribute("src");
  vVideo.load();
  viewer.close();
  document.body.style.overflow = "";
  origin?.focus({ preventScroll: true });
  // Resume the reel if it is still on screen.
  if (video && !userPaused && hero.getBoundingClientRect().bottom > 0) video.play().catch(() => {});
}

const step = (d) => {
  index = (index + d + list.length) % list.length;
  render();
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
    open(filmBtns.map(filmItem), i, watch);
  });
}

$(".viewer__close").addEventListener("click", close);
$$(".viewer__step").forEach((b) => b.addEventListener("click", () => step(Number(b.dataset.step))));
viewer.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
viewer.addEventListener("keydown", (e) => {
  if (e.target === vVideo) return; // let the native controls have the arrows
  if (e.key === "ArrowRight") step(1);
  if (e.key === "ArrowLeft") step(-1);
});

// Swipe on touch screens
let x0 = null;
viewer.addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true });
viewer.addEventListener("touchend", (e) => {
  if (x0 === null) return;
  const dx = e.changedTouches[0].clientX - x0;
  if (Math.abs(dx) > 50 && list.length > 1) step(dx < 0 ? 1 : -1);
  x0 = null;
});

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
