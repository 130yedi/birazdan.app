// A stop shared from the app (birazdan.app/durak/?id=…): its next departures, live (times.js).
(function () {
  const board = document.querySelector('[data-stop-board]');
  if (!board) return;
  const el = (name) => board.querySelector(`[data-${name}]`);
  const statusEl = el('status');
  const rowsEl = el('rows');
  const openApp = document.querySelector('[data-open-app]');
  const id = new URLSearchParams(location.search).get('id');

  if (!id) {
    statusEl.textContent = 'Bu bağlantıda bir durak yok. Uygulamada bir durağın "Paylaş" düğmesiyle paylaşılır.';
    return;
  }
  // Opens the stop in the app where it is installed (its birazdan:// links).
  openApp.href = 'birazdan://stop/' + encodeURIComponent(id);
  openApp.hidden = false;

  function side(stop) {
    const parts = [];
    if (stop.mode === 'ferry') parts.push('Vapur iskelesi');
    else if (stop.mode && stop.mode !== 'bus' && stop.mode !== 'metrobus') parts.push('İstasyon');
    if (stop.towards) parts.push(stop.towards + ' yönü');
    else if (stop.platform) parts.push(stop.platform);
    if (stop.district) parts.push(stop.district);
    return parts.join(' · ');
  }

  async function known() {
    try {
      const stop = await Times.stop(id);
      el('name').textContent = stop.name;
      el('side').textContent = side(stop);
      document.title = stop.name + ' · Birazdan';
    } catch (e) {
      // Any other failure: the name stays as it is; the times say what is wrong.
      if (e.status !== 404) return true;
      statusEl.textContent = 'Bu durak bulunamadı. Durak kodu değişmiş olabilir.';
      openApp.hidden = true;
      return false;
    }
    return true;
  }

  known().then((found) => {
    if (!found) return;
    Times.every(async () => {
      try {
        Times.show(rowsEl, statusEl, await Times.load(id), 8);
      } catch (e) {
        Times.fail(rowsEl, statusEl);
      }
    });
  });
})();
