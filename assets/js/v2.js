/* Artem Koshevarov — v2 interactions. No dependencies. */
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

  /* ---------- Hero letterbox ----------
     --bar: height of each black bar so the visible frame is 2.39:1
     (16:9 on narrow screens). --p: 0 → 1 as the bars open on scroll. */
  const hero = $('.hero');
  const stage = $('.hero__stage');
  if (hero && stage) {
    const measure = () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const ratio = w < 700 ? 16 / 9 : 2.39;
      const bar = Math.max(84, (h - w / ratio) / 2);
      hero.style.setProperty('--bar', `${bar.toFixed(1)}px`);
    };

    let ticking = false;
    const update = () => {
      ticking = false;
      const travel = hero.offsetHeight - stage.offsetHeight;
      if (travel <= 0) { hero.style.setProperty('--p', '0'); return; }
      const p = Math.min(1, Math.max(0, -hero.getBoundingClientRect().top / (travel * 0.75)));
      hero.style.setProperty('--p', p.toFixed(4));
    };
    const onScroll = () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    };

    measure();
    window.addEventListener('resize', () => { measure(); onScroll(); });
    if (!reduceMotion) {
      window.addEventListener('scroll', onScroll, { passive: true });
      update();
    }

    const heroVideo = $('.hero__video');
    if (heroVideo) {
      const tryPlay = () => heroVideo.play().catch(() => {});
      heroVideo.addEventListener('canplay', tryPlay, { once: true });
    }
  }

  /* ---------- Player ---------- */
  const player = $('.player');
  const playerVideo = player && $('.player__video', player);
  const playerTitle = player && $('.player__title', player);

  const openPlayer = (src, title) => {
    if (!player || !src) return;
    playerTitle.textContent = title;
    playerVideo.src = src;
    if (typeof player.showModal === 'function') player.showModal();
    else player.setAttribute('open', '');
    playerVideo.play().catch(() => {});
  };
  if (player) {
    $('.player__close', player).addEventListener('click', () => player.close());
    player.addEventListener('close', () => {
      playerVideo.pause();
      playerVideo.removeAttribute('src');
      playerVideo.load();
    });
  }

  $$('[data-reel]').forEach(btn =>
    btn.addEventListener('click', () => openPlayer('assets/media/hero.mp4', 'Reel 2026')));

  /* ---------- Work frames ---------- */
  const shots = $$('.shot');
  const shotLabel = (s) => `${s.dataset.title} · ${s.dataset.client} · ${s.dataset.type}, ${s.dataset.year}`;

  shots.forEach(shot => {
    const frame = $('.shot__frame', shot);
    const video = $('video', shot);
    frame.addEventListener('click', () => {
      video.pause();
      openPlayer(shot.dataset.video, shotLabel(shot));
    });
    if (finePointer && !reduceMotion) {
      frame.addEventListener('mouseenter', () => video.play().catch(() => {}));
      frame.addEventListener('mouseleave', () => video.pause());
    }
  });

  // Touch screens: play a frame while it is mostly on screen
  if (!finePointer && !reduceMotion && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        const v = e.target;
        if (e.intersectionRatio >= 0.6) v.play().catch(() => {});
        else v.pause();
      });
    }, { threshold: [0, 0.6] });
    shots.forEach(s => io.observe($('video', s)));
  }

  /* ---------- Frames / Index view ---------- */
  const index = $('.index');
  if (index) {
    index.innerHTML = shots.map((s, i) => `
      <li><button type="button" data-i="${i}">
        <span class="i-title">${s.dataset.title}</span>
        <span class="i-client">${s.dataset.client}</span>
        <span class="i-type">${s.dataset.type}</span>
        <span class="i-year">${s.dataset.year}</span>
      </button></li>`).join('');
    $$('button', index).forEach(b => b.addEventListener('click', () => {
      const s = shots[Number(b.dataset.i)];
      openPlayer(s.dataset.video, shotLabel(s));
    }));
  }

  const viewBtns = $$('[data-view]');
  viewBtns.forEach(btn => btn.addEventListener('click', () => {
    const view = btn.dataset.view;
    viewBtns.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== view; });
    if (view === 'index') shots.forEach(s => $('video', s).pause());
  }));

  /* ---------- Rates tabs ---------- */
  const tabs = $$('.tabs [role="tab"]');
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

  /* ---------- Brief form → prefilled email ----------
     Static site, no backend: compose the brief and hand it to the mail app. */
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
      const to = form.dataset.to;
      window.location.href =
        `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    });
  }
})();
