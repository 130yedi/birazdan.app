// A stop's next departures for the pages that show them (the home page, a shared stop): asked from the
// app's own server and shown as the app shows them. The server allows birazdan.app to read (CORS) and
// keeps each stop for 20 s. After lines.js.
(function () {
  const API = 'https://api.birazdan.app/v1/';
  const LIVE_MS = 5 * 60000;
  const GONE_MS = 15 * 60000;
  // Where the lines of the home page's Ankara stops head, as the app names them (its own data has it).
  const ANKARA = {
    12206: { 407: 'Çankaya', 408: 'Birlik Mahallesi', 413: 'Çankaya', 442: 'AŞTİ', 600: 'Koru Metro', '403-6': 'Birlik Mahallesi', '413-7': 'Çankaya', '439-5': 'Çankaya' },
    12224: { 300: 'Dikimevi', '220-7': 'Mamak', '297-7': 'Mutlu Mahallesi', '298-7': 'Mutlu Mahallesi' },
  };
  const MARKS = {
    live: { dot: 'dot-live', said: 'canlı' },
    stale: { dot: 'dot-stale', said: 'konum eski, süre değişebilir' },
    scheduled: { dot: 'dot-scheduled', said: 'tarifeden' },
  };
  const markOf = (status) => MARKS[status] || MARKS.scheduled;

  // "Harem Peronlar 2": where it heads is Harem.
  const heading = (a) => (a.headsign || '').replace(/ Peronlar( \d+)?$/, '');

  async function json(path) {
    const res = await fetch(API + path);
    if (!res.ok) throw Object.assign(new Error(String(res.status)), { status: res.status });
    return res.json();
  }

  // "22.12.2026 15:08:26", Ankara's clock.
  function clock(text) {
    const m = /^(\d\d)\.(\d\d)\.(\d{4}) (\d\d):(\d\d):(\d\d)$/.exec(text || '');
    return m ? Date.parse(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:${m[6]}+03:00`) : NaN;
  }

  // The buses on their way to an Ankara stop, in the shape İstanbul's stops come in.
  function fromAnkara(data, stop) {
    const lines = ANKARA[stop] || {};
    const arrivals = [];
    for (const r of data.table || []) {
      const age = data.at - clock(r.konum_tarihi);
      const seconds = Number(r.saniye);
      if (!lines[r.hat_kod] || !(age < GONE_MS) || r.durum || !(seconds > 0 && seconds <= 7200)) continue;
      arrivals.push({ route_code: r.hat_kod, headsign: lines[r.hat_kod], minutes: Math.ceil(seconds / 60), status: age < LIVE_MS ? 'live' : 'stale', mode: 'bus' });
    }
    arrivals.sort((a, b) => a.minutes - b.minutes);
    return { arrivals, source: 'live', last_live_at: arrivals.length ? new Date(data.at).toISOString() : null };
  }

  function ago(iso) {
    const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (s < 5) return 'az önce';
    if (s < 60) return s + ' sn önce';
    return Math.floor(s / 60) + ' dk önce';
  }

  // One row per line and direction, the soonest first, as the app's stop screen.
  function firsts(arrivals, count) {
    const seen = new Set();
    return arrivals.filter((a) => {
      const key = (a.route_id || a.route_code) + '|' + a.headsign;
      return !seen.has(key) && seen.add(key);
    }).slice(0, count);
  }

  function row(a) {
    const li = document.createElement('li');
    const mark = markOf(a.status);
    li.innerHTML =
      '<span class="headsign"></span>' +
      `<span class="time"><span class="dot ${mark.dot}" aria-hidden="true"></span>` +
      '<span class="min"></span><span class="unit">dk</span></span>';
    // The line's icon and code, as in the app (lines.js).
    li.prepend(window.lineMark(a));
    li.querySelector('.headsign').textContent = heading(a);
    li.querySelector('.min').textContent = String(a.minutes);
    li.setAttribute('aria-label', `${a.route_code}, ${heading(a)}, ${a.minutes} dakika, ${mark.said}`);
    return li;
  }

  function status(data, rows) {
    if (!rows.length) return 'Yakında sefer yok.';
    const dot = (name) => `<span class="dot ${name}" aria-hidden="true"></span> `;
    if (data.last_live_at && rows.some((a) => a.status === 'live')) return dot('dot-live') + 'Canlı, ' + ago(data.last_live_at) + ' güncellendi';
    if (rows.some((a) => a.status === 'stale')) return dot('dot-stale') + 'Konum eski, süre değişebilir';
    return dot('dot-scheduled') + (data.source === 'schedule' ? 'Süreler tarifeden' : 'Canlı veri yok, süreler tarifeden');
  }

  window.Times = {
    /** "222002", "rail-122", "ferry-kadikoy"; an Ankara stop as "ankara-12206". */
    async load(id) {
      const ankara = /^ankara-(\d{5})$/.exec(id);
      return ankara
        ? fromAnkara(await json(`ankara/stops/${ankara[1]}/buses`), ankara[1])
        : json(`stops/${encodeURIComponent(id)}/arrivals`);
    },
    stop: (id) => json('stops/' + encodeURIComponent(id)),
    show(rowsEl, statusEl, data, count) {
      const rows = firsts(data.arrivals || [], count);
      rowsEl.replaceChildren(...rows.map(row));
      statusEl.innerHTML = status(data, rows);
    },
    fail(rowsEl, statusEl) {
      rowsEl.replaceChildren();
      statusEl.textContent = 'Süreler şu an alınamadı. Birazdan tekrar denenecek.';
    },
    markOf,
    heading,
    /** Runs `load` now, every 20 s while the page is seen, and when it is seen again. Returns how to stop. */
    every(load) {
      load();
      const timer = setInterval(() => document.hidden || load(), 20000);
      const seen = () => document.hidden || load();
      document.addEventListener('visibilitychange', seen);
      return () => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', seen);
      };
    },
  };
})();
