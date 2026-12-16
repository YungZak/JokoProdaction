/* Artem Koshevarov — v3 interactions. No dependencies. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- Year + Los Angeles local time ---------- */
  const year = $('[data-copy-year]');
  if (year) year.textContent = new Date().getFullYear();

  const laFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit',
  });
  const clocks = $$('[data-la-time]');
  const tickClock = () => {
    const t = laFmt.format(new Date());
    clocks.forEach(c => { c.textContent = t; });
  };
  tickClock();
  setInterval(tickClock, 15000);

  /* ---------- Header tone + mobile menu ---------- */
  const header = $('.top');
  const toneSections = $$('[data-tone]').filter(el => el !== header);
  const menu = $('#menu');
  const menuBtn = $('.top__menu');
  let menuOpen = false;

  const updateTone = () => {
    if (!header) return;
    if (menuOpen) { header.dataset.tone = 'dark'; return; }
    const y = header.offsetHeight / 2;
    const under = toneSections.find(el => {
      const r = el.getBoundingClientRect();
      return r.top <= y && r.bottom > y;
    });
    header.dataset.tone = under ? under.dataset.tone : 'paper';
  };

  const setMenu = (open) => {
    if (!menu || !menuBtn) return;
    menuOpen = open;
    menu.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.textContent = open ? 'Close' : 'Menu';
    document.body.classList.toggle('is-locked', open);
    updateTone();
    if (open) { const first = $('a', menu); if (first) first.focus({ preventScroll: true }); }
  };
  if (menu && menuBtn) {
    menuBtn.addEventListener('click', () => setMenu(!menuOpen));
    $$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menuOpen) setMenu(false); });
    matchMedia('(min-width: 861px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });
  }

  /* ---------- Hero letterbox ----------
     Bars are sized from what has to sit in them (header, name, details),
     then the frame takes the rest at 2.39:1 (4:5 or 5:4 on portrait screens).
     --p opens the bars as the page scrolls. */
  const hero = $('.hero');
  const stage = $('.hero__stage');
  const heroName = $('.hero__name');
  const heroMeta = $('.hero__meta');
  const mqStack = matchMedia('(orientation: portrait) and (max-width: 1024px)');

  const measureHero = () => {
    if (!hero || !stage) return;
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const headerH = header ? header.offsetHeight : 56;
    const nameH = heroName ? heroName.offsetHeight : 0;
    const metaH = heroMeta ? heroMeta.offsetHeight : 0;

    let ratio, topNeed, botNeed;
    if (mqStack.matches) {
      ratio = W < 600 ? 4 / 5 : 5 / 4;
      topNeed = headerH + nameH;
      botNeed = metaH + 40;
    } else {
      ratio = 2.39;
      topNeed = headerH + 8;
      botNeed = Math.max(nameH, metaH) + 4;
    }

    const frame = Math.max(140, Math.min(W / ratio, H - topNeed - botNeed));
    const rest = Math.max(0, H - frame);
    let top = Math.min(Math.max(topNeed, rest / 2), rest - botNeed);
    top = Math.max(top, Math.min(topNeed, rest));
    const bot = Math.max(0, rest - top);
    hero.style.setProperty('--top', `${top.toFixed(1)}px`);
    hero.style.setProperty('--bot', `${bot.toFixed(1)}px`);
  };

  const updateHero = () => {
    if (!hero || !stage || reduceMotion) return;
    const travel = hero.offsetHeight - stage.offsetHeight;
    const p = travel > 0
      ? Math.min(1, Math.max(0, -hero.getBoundingClientRect().top / (travel * 0.8)))
      : 0;
    hero.style.setProperty('--p', p.toFixed(4));
    hero.classList.toggle('is-open', p > 0.35);
  };

  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; updateHero(); updateTone(); });
  };
  const onResize = () => { measureHero(); onScroll(); };

  measureHero();
  updateHero();
  updateTone();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize);
  mqStack.addEventListener('change', onResize);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(onResize);

  // Hero video: keep trying autoplay, pause when off screen
  const heroVideo = $('.hero__video');
  if (heroVideo) {
    heroVideo.addEventListener('canplay', () => heroVideo.play().catch(() => {}), { once: true });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => {
        if (e.isIntersecting) heroVideo.play().catch(() => {});
        else heroVideo.pause();
      }).observe(hero);
    }
  }

  /* ---------- Work: lazy frames, hover / in-view playback ---------- */
  const shots = $$('.shot');
  const loadVideo = (v) => {
    if (v.src || !v.dataset.src) return;
    v.preload = 'metadata';
    v.src = v.dataset.src;
  };

  if ('IntersectionObserver' in window) {
    const lazy = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        loadVideo(e.target);
        lazy.unobserve(e.target);
      });
    }, { rootMargin: '800px 0px' });
    shots.forEach(s => lazy.observe($('video', s)));
  } else {
    shots.forEach(s => loadVideo($('video', s)));
  }

  shots.forEach((shot, i) => {
    const frame = $('.shot__frame', shot);
    const video = $('video', shot);
    frame.addEventListener('click', () => { video.pause(); openShot(i); });
    if (finePointer && !reduceMotion) {
      frame.addEventListener('mouseenter', () => { loadVideo(video); video.play().catch(() => {}); });
      frame.addEventListener('mouseleave', () => video.pause());
    }
  });

  // Touch screens: a frame plays while it is mostly on screen
  if (!finePointer && !reduceMotion && 'IntersectionObserver' in window) {
    const inView = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        const v = e.target;
        if (e.intersectionRatio >= 0.6) { loadVideo(v); v.play().catch(() => {}); }
        else v.pause();
      });
    }, { threshold: [0, 0.6] });
    shots.forEach(s => inView.observe($('video', s)));
  }

  /* ---------- Frames / Index ---------- */
  const index = $('.index');
  if (index) {
    index.innerHTML = shots.map((s, i) => `
      <li><button type="button" data-i="${i}">
        <span class="i-title">${s.dataset.title}</span>
        <span class="i-client">${s.dataset.client}</span>
        <span class="i-type">${s.dataset.type}</span>
        <span class="i-year">${s.dataset.yr}</span>
      </button></li>`).join('');
    $$('button', index).forEach(b => b.addEventListener('click', () => openShot(Number(b.dataset.i))));
  }

  const viewBtns = $$('[data-view]');
  viewBtns.forEach(btn => btn.addEventListener('click', () => {
    const view = btn.dataset.view;
    viewBtns.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== view; });
    if (view === 'index') shots.forEach(s => $('video', s).pause());
  }));

  /* ---------- Player ---------- */
  const player = $('.player');
  const pVideo = player && $('.player__video', player);
  const pTitle = player && $('.player__title', player);
  const pCount = player && $('.player__count', player);
  const pNav = player && $('.player__nav', player);
  let current = -1; // index into shots, -1 = reel

  const show = (src, title, count) => {
    pTitle.textContent = title;
    pCount.textContent = count;
    pVideo.src = src;
    if (!player.open) {
      if (typeof player.showModal === 'function') player.showModal();
      else player.setAttribute('open', '');
    }
    pVideo.play().catch(() => {});
  };

  function openShot(i) {
    if (!player || !shots.length) return;
    current = (i + shots.length) % shots.length;
    const s = shots[current];
    pNav.hidden = false;
    show(s.dataset.video,
      `${s.dataset.title} — ${s.dataset.client}, ${s.dataset.type.toLowerCase()}, ${s.dataset.yr}`,
      `${current + 1} / ${shots.length}`);
  }

  const openReel = () => {
    if (!player) return;
    current = -1;
    pNav.hidden = true;
    show('assets/media/hero.mp4', 'Reel 2026', '');
  };

  if (player) {
    $('.player__close', player).addEventListener('click', () => player.close());
    $$('[data-step]', player).forEach(b =>
      b.addEventListener('click', () => openShot(current + Number(b.dataset.step))));
    player.addEventListener('keydown', (e) => {
      // Arrow keys on the video itself seek; elsewhere they switch films
      if (current < 0 || e.target === pVideo) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); openShot(current + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); openShot(current - 1); }
    });
    player.addEventListener('close', () => {
      pVideo.pause();
      pVideo.removeAttribute('src');
      pVideo.load();
    });
  }
  $$('[data-reel]').forEach(b => b.addEventListener('click', openReel));

  /* ---------- Rates tabs ---------- */
  const tabs = $$('.rates [role="tab"]');
  const activate = (tab) => {
    tabs.forEach(t => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      next.focus();
      activate(next);
    });
  });

  /* ---------- Brief → prefilled email (static site, no backend) ---------- */
  const form = $('.brief');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = new FormData(form);
      const v = (k) => (d.get(k) || '').toString().trim();
      const subject = `Project inquiry: ${v('type') || 'New project'}${v('company') ? ` / ${v('company')}` : ''}`;
      const body = [
        `Name: ${v('name')}`,
        `Email: ${v('email')}`,
        v('company') ? `Company: ${v('company')}` : null,
        `Project: ${v('type')}`,
        v('budget') ? `Budget: ${v('budget')}` : null,
        v('dates') ? `Dates: ${v('dates')}` : null,
        '',
        v('message'),
      ].filter(line => line !== null).join('\n');
      window.location.href =
        `mailto:${form.dataset.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    });
  }
})();
