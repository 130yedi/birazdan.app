// The home page: the countdown at its top and the board of stops, both with real times (times.js), and
// the phone that changes with the steps of a trip.
(function () {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- The countdown: the minutes to the next bus at a real stop, on a drum that turns as they pass. ----
  const drum = document.querySelector('[data-drum]');
  const faces = new Map();
  let at = null;
  let turning = 0;

  function face(n) {
    if (!faces.has(n)) {
      const el = document.createElement('span');
      el.className = 'drum-n';
      el.textContent = n;
      drum.append(el);
      faces.set(n, el);
    }
    return faces.get(n);
  }

  // The drum with `v` in front (3.4: between two minutes): the minutes to come on the right, those gone on the left.
  function turn(v) {
    at = v;
    const size = parseFloat(getComputedStyle(drum).fontSize);
    const wide = v >= 9.5 ? 1.45 : 1;
    const near = Math.max(drum.clientWidth * 0.2, size * 1.24) * wide;
    const radius = near / Math.sin((19 * Math.PI) / 180);
    for (const n of new Set([...faces.keys(), ...[-3, -2, -1, 0, 1, 2, 3].map((k) => Math.round(v) + k)])) {
      const k = v - n;
      const far = Math.abs(k);
      if (n < 1 || far > 2.6) {
        faces.get(n)?.remove();
        faces.delete(n);
        continue;
      }
      const angle = (k * 19 * Math.PI) / 180;
      const el = face(n);
      const front = Math.max(0, 1 - far);
      el.style.transform = `translate(-50%, -50%) translate3d(${Math.sin(angle) * radius}px, 0, ${(Math.cos(angle) - 1) * radius}px) rotateY(${k * 19}deg)`;
      el.style.opacity = far <= 1 ? 1 - far * 0.2 : Math.max(0, 0.8 - (far - 1) * 0.42);
      el.style.filter = far > 1 ? `blur(${(far - 1) * 1.6}px)` : '';
      el.style.setProperty('--front', front.toFixed(3));
    }
  }

  function turnTo(n) {
    cancelAnimationFrame(turning);
    if (at === null && !still) at = n + 2;
    if (still || at === n) return turn(n);
    const from = at;
    const start = performance.now();
    const length = 700 + Math.min(3, Math.abs(from - n)) * 450;
    (function step(now) {
      const t = Math.min(1, Math.max(0, (now - start) / length));
      turn(from + (n - from) * (1 - Math.pow(1 - t, 4)));
      if (t < 1) turning = requestAnimationFrame(step);
    })(start);
  }

  function count(data) {
    const next = (data.arrivals || []).find((a) => a.minutes >= 1 && a.minutes <= 60);
    const hero = document.querySelector('[data-count]');
    hero.hidden = false;
    hero.dataset.status = next ? next.status : 'none';
    const line = hero.querySelector('[data-line]');
    if (!next) {
      drum.classList.add('is-empty');
      line.textContent = 'Bu durakta yakında sefer yok';
      return;
    }
    drum.classList.remove('is-empty');
    drum.style.setProperty('--digits', String(next.minutes).length);
    turnTo(next.minutes);
    const name = document.createElement('strong');
    name.textContent = Times.heading(next);
    line.replaceChildren(window.lineMark(next), name);
    hero.querySelector('[data-said]').textContent = `${next.minutes} dakika, ${Times.markOf(next.status).said}`;
  }
  addEventListener('resize', () => at !== null && turn(at));

  // ---- The board: real stops of both cities. The countdown is of the first one. ----
  const board = document.querySelector('[data-board]');
  const el = (name) => board.querySelector(`[data-${name}]`);
  const stops = [...board.querySelectorAll('[data-stop]')];
  const first = stops[0].dataset.stop;
  let stop = first;

  // What is on its way to the stop, each at its minutes on the line. A vehicle still coming keeps its mark, which
  // glides nearer as the times are asked again.
  const track = el('track');
  const marks = new Map();
  function lay(data) {
    const coming = (data.arrivals || []).filter((a) => a.minutes >= 1).slice(0, 9);
    const last = coming.length ? coming[coming.length - 1].minutes : 0;
    const span = Math.min(40, Math.max(15, Math.ceil(last / 5) * 5));
    const x = (minutes) => (minutes / span) * 100;
    const step = span > 25 ? 10 : 5;
    track.querySelectorAll('.track-tick').forEach((t) => t.remove());
    for (let m = step; m <= span; m += step) {
      const tick = document.createElement('span');
      tick.className = 'track-tick';
      tick.style.setProperty('--x', x(m) + '%');
      tick.textContent = m + (m + step > span ? ' dk' : '');
      track.append(tick);
    }
    const wide = Math.max(240, track.clientWidth);
    const free = [-Infinity, -Infinity];
    const times = {};
    const kept = new Set();
    for (const a of coming) {
      if (a.minutes > span) break;
      const line = a.route_code === 'Marmaray' ? 'B1' : a.route_code;
      const key = `${line}|${a.headsign}|${(times[line + a.headsign] = (times[line + a.headsign] || 0) + 1)}`;
      kept.add(key);
      let mark = marks.get(key);
      if (!mark) {
        mark = document.createElement('span');
        mark.innerHTML = '<span class="dot"></span><span class="track-code"></span>';
        marks.set(key, mark);
      }
      if (!mark.isConnected) track.append(mark);
      // Its line over it (a ferry has none: where it goes), on one of two heights, where there is room.
      const at = x(a.minutes);
      const label = line === 'Vapur' ? Times.heading(a) : line;
      const half = ((label.length * 9.2 + 12) / 2 / wide) * 100;
      const level = at + half > 104 ? -1 : free.findIndex((end) => at - half >= end);
      // A line down from the higher one, unless the lower one stands in its way.
      const over = level === 1 && at < free[0];
      if (level === 1 && !over) free[0] = Math.max(free[0], at + 0.5);
      if (level >= 0) free[level] = at + half;
      mark.className = 'track-mark' + (level === 1 ? ' is-high' : '') + (over ? ' is-over' : '');
      mark.style.setProperty('--x', at + '%');
      mark.firstChild.className = 'dot ' + Times.markOf(a.status).dot;
      mark.lastChild.textContent = level < 0 ? '' : label;
    }
    for (const [key, mark] of marks) if (!kept.has(key)) (mark.remove(), marks.delete(key));
  }

  function empty() {
    marks.forEach((m) => m.remove());
    marks.clear();
  }

  async function load() {
    const asked = stop === first ? [stop] : [stop, first];
    await Promise.all(asked.map(async (id) => {
      try {
        const data = await Times.load(id);
        if (id === first) count(data);
        if (id !== stop) return;
        Times.show(el('rows'), el('status'), data, 5);
        lay(data);
      } catch (e) {
        if (id === stop) (Times.fail(el('rows'), el('status')), empty());
        if (id === first && at === null) {
          drum.classList.add('is-empty');
          document.querySelector('[data-count]').dataset.status = 'none';
        }
      }
    }));
  }

  stops.forEach((button) => button.addEventListener('click', () => {
    if (stop === button.dataset.stop) return;
    stop = button.dataset.stop;
    stops.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    const row = button.parentElement;
    if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: button.offsetLeft - row.offsetLeft - 60, behavior: still ? 'auto' : 'smooth' });
    el('board-name').textContent = button.dataset.name;
    el('board-side').textContent = button.dataset.side;
    el('rows').replaceChildren();
    el('status').textContent = 'Süreler yükleniyor…';
    empty();
    load();
  }));
  Times.every(load);

  // ---- The trip: on a wide page one phone stays beside the steps and shows the one being read. ----
  const trip = document.querySelector('[data-trip]');
  const steps = [...trip.querySelectorAll('li')];
  const stage = trip.querySelector('[data-stage]');
  steps.forEach((step) => {
    const shot = step.querySelector('img').cloneNode();
    shot.alt = '';
    stage.querySelector('.phone').prepend(shot);
    step.shot = shot;
  });
  trip.classList.add('is-staged');
  // The step nearest the middle of the window, however the page got there.
  let asked = 0;
  function read() {
    asked = 0;
    const off = (s) => { const r = s.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - innerHeight / 2); };
    const now = steps.reduce((a, b) => (off(b) < off(a) ? b : a));
    for (const s of steps) for (const e of [s, s.shot]) e.classList.toggle('is-on', s === now);
  }
  addEventListener('scroll', () => (asked = asked || requestAnimationFrame(read)), { passive: true });
  read();

  // The modes' icons beside their names, as the app draws them (lines.js).
  document.querySelectorAll('[data-mode]').forEach((li) => {
    li.prepend(window.lineMark({ mode: li.dataset.mode, color: li.dataset.color, route_code: '' }));
  });

  // The reader's own store first.
  if (/android/i.test(navigator.userAgent)) document.querySelectorAll('[data-stores]').forEach((s) => s.prepend(s.lastElementChild));
})();
