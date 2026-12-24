/* Standalone Runtime Shim (dunya-radyo) — zero-backend, zero-login, localStorage-only via VibeRuntime */
window.__VIBE_STANDALONE__ = true;
window.__VIBE_APP_ID__ = "dunya-radyo";
if (typeof window.isLoggedIn !== 'function') window.isLoggedIn = function () { return false; };
if (typeof window.getCurrentUser !== 'function') window.getCurrentUser = function () { return null; };
if (typeof window.syncAppUserData !== 'function') window.syncAppUserData = async function () { return null; };
if (typeof window.saveAppUserData !== 'function') window.saveAppUserData = async function (aid, k, v) {
  return window.VibeRuntime ? window.VibeRuntime.storage.set(aid, k, v) : false;
};

function isRadyoStandalone() {
  if (typeof window !== 'undefined' && window.__VIBE_STANDALONE__ === true) return true;
  if (typeof window !== 'undefined' && window.VibeRuntime && window.VibeRuntime.isStandalone === true) return true;
  try {
    const h = (window.location && window.location.hostname) || '';
    const p = (window.location && window.location.protocol) || '';
    return p === 'file:' || h.endsWith('.github.io');
  } catch (_) { return false; }
}

async function fetchRadioStandalone(country, tag, q) {
  const c = String(country || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
  const t = String(tag || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);
  const cleanQ = String(q || '').toLowerCase().replace(/[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ\s]/g, '').slice(0, 40);
  let qs = '?limit=36&hidebroken=true&order=clickcount&reverse=true';
  if (c && c !== 'ALL') qs += `&countrycode=${encodeURIComponent(c)}`;
  if (t && t !== 'all') qs += `&tag=${encodeURIComponent(t)}`;
  if (cleanQ) qs += `&name=${encodeURIComponent(cleanQ)}`;
  const hosts = ['https://de1.api.radio-browser.info', 'https://at1.api.radio-browser.info'];
  for (const h of hosts) {
    try {
      const res = await fetch(`${h}/json/stations/search${qs}`);
      if (!res.ok) continue;
      const list = await res.json();
      const stations = (Array.isArray(list) ? list : []).map(s => ({
        id: s.stationuuid || Math.random().toString(36).substring(2),
        name: s.name || 'İsimsiz Radyo',
        url: s.url_resolved || s.url,
        homepage: s.homepage || '',
        favicon: s.favicon || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=200&auto=format&fit=crop&q=80',
        tags: (s.tags || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 3),
        country: s.country || '',
        countryCode: s.countrycode || '',
        bitrate: s.bitrate || 128,
        votes: s.votes || 0
      })).filter(s => s.url && /^https?:\/\//i.test(s.url));
      return { success: true, count: stations.length, stations };
    } catch (_) {}
  }
  return { success: false, error: 'Radyo istasyonları yüklenemedi.' };
}

let currentStations = [];
// XSS Prevention: HTML escape utility
function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

        let activeStation = null;
        const audio = document.getElementById('audio-stream');

        async function loadStations() {
          const loading = document.getElementById('radio-loading');
          const grid = document.getElementById('stations-grid');
          const country = document.getElementById('radio-country').value;
          const tag = document.getElementById('radio-tag').value;
          const q = (document.getElementById('radio-search').value || '').trim();

          loading.classList.remove('hidden');
          grid.classList.add('hidden');

          try {
            const data = isRadyoStandalone()
              ? await fetchRadioStandalone(country, tag, q)
              : await (await fetch(`/api/radio/stations?country=${encodeURIComponent(country)}&tag=${encodeURIComponent(tag)}&q=${encodeURIComponent(q)}`)).json();

            if (!data.success) throw new Error(data.error);

            currentStations = data.stations || [];
            document.getElementById('radio-station-count').innerText = currentStations.length + ' Canlı İstasyon';

            loading.classList.add('hidden');
            grid.classList.remove('hidden');

            renderStations(currentStations);
          } catch(err) {
            loading.textContent = "İşlem başarısız: " + err.message;
          }
        }

        function safeRadioImg(url) {
          try {
            const u = new URL(String(url || ''));
            return (u.protocol === 'https:' || u.protocol === 'http:') ? escapeHtml(u.href) : '';
          } catch { return ''; }
        }

        function renderStations(list) {
          const grid = document.getElementById('stations-grid');
          if (list.length === 0) {
            window.vibeSetHTML(grid, '<div class="col-span-full py-12 text-center text-mistral-slate text-sm font-medium">Bu filtreye uygun radyo istasyonu bulunamadı.</div>');
            return;
          }

          window.vibeSetHTML(grid, list.map(s => {
            const isPlayingThis = activeStation && activeStation.id === s.id;
            const safeFavicon = safeRadioImg(s.favicon) || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=200&auto=format&fit=crop&q=80';
            return `
              <div class="p-4 rounded-xl bg-white border ${isPlayingThis ? 'border-mistral-orange shadow-sm bg-mistral-cream-light/40' : 'border-mistral-hairline'} hover:border-mistral-orange/40 hover:shadow-sm transition flex flex-col justify-between group">
                <div>
                  <div class="flex items-center gap-3 mb-3">
                    <img 
                      src="${safeFavicon}" 
                      alt="${escapeHtml(s.name)}" 
                      data-vibe-fallback-src="aHR0cHM6Ly9pbWFnZXMudW5zcGxhc2guY29tL3Bob3RvLTE1MTE2NzE3ODI3NzktYzk3ZDNkMjdhMWQ0P3c9MjAwJmF1dG89Zm9ybWF0JmZpdD1jcm9wJnE9ODA="
                      class="w-10 h-10 rounded-lg object-contain bg-mistral-cream p-1 border border-mistral-hairline shrink-0">
                    <div class="min-w-0">
                      <h4 class="font-bold text-sm font-editorial text-mistral-ink truncate group-hover:text-mistral-orange transition">${escapeHtml(s.name)}</h4>
                      <span class="text-[10px] text-mistral-stone block truncate">${escapeHtml(s.country || 'Global')} ${s.bitrate ? '• ' + escapeHtml(s.bitrate) + ' kbps' : ''}</span>
                    </div>
                  </div>

                  <div class="flex flex-wrap gap-1 mb-4">
                    ${(s.tags || []).map(t => `<span class="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-mistral-cream border border-mistral-beige-deep text-mistral-ink">${escapeHtml(t)}</span>`).join('')}
                  </div>
                </div>

                <div class="pt-2 border-t border-mistral-hairline flex items-center justify-between gap-2">
                  <button 
                    data-vibe-onclick="playStation|${window.vibeEncodeToken(s.id)}" 
                    class="flex-1 py-1.5 px-3 rounded-md text-xs font-semibold transition flex items-center justify-center gap-1.5 ${isPlayingThis ? 'bg-mistral-orange text-white' : 'text-mistral-ink font-bold bg-mistral-cream hover:bg-mistral-cream-deeper text-mistral-ink border border-mistral-beige-deep'}">
                    <span>${isPlayingThis ? 'Durdur' : '▶ Canlı Dinle'}</span>
                  </button>
                </div>
              </div>
            `;
          }).join(''));
        }

        function playStation(id) {
          const s = currentStations.find(x => x.id === id);
          if (!s) return;

          if (activeStation && activeStation.id === s.id && !audio.paused) {
            audio.pause();
            updatePlayerUI(false);
            return;
          }

          activeStation = s;
          audio.src = s.url;
          audio.play().then(() => {
            updatePlayerUI(true);
          }).catch(err => {
            (window.showToast ? window.showToast('Bu istasyon şu anda canlı yayın vermiyor veya format desteklenmiyor.') : console.warn('Bu istasyon şu anda canlı yayın vermiyor veya format desteklenmiyor.'));
            updatePlayerUI(false);
          });
        }

        function togglePlayPause() {
          if (!activeStation) {
            if (currentStations.length > 0) playStation(currentStations[0].id);
            return;
          }

          if (audio.paused) {
            audio.play().then(() => updatePlayerUI(true));
          } else {
            audio.pause();
            updatePlayerUI(false);
          }
        }

        function updatePlayerUI(isPlaying) {
          const status = document.getElementById('player-status');
          const title = document.getElementById('player-title');
          const country = document.getElementById('player-country');
          const logo = document.getElementById('player-logo');
          const playIcon = document.getElementById('play-icon');
          const eqBars = document.getElementById('equalizer-bars');

          if (activeStation) {
            title.innerText = activeStation.name;
            country.innerText = (activeStation.country || 'Global Yayın') + (activeStation.bitrate ? ' • ' + activeStation.bitrate + ' kbps HD Stream' : '');
            if (activeStation.favicon && /^https?:\/\//i.test(String(activeStation.favicon))) logo.src = activeStation.favicon;
          }

          if (isPlaying) {
            status.innerText = 'CANLI YAYINDA';
            status.className = 'text-[10px] font-bold text-emerald-600 uppercase tracking-wider block';
            playIcon.innerText = '⏸';
            eqBars.classList.remove('hidden');
            eqBars.classList.add('flex');
          } else {
            status.innerText = 'DURAKLATILDI';
            status.className = 'text-[10px] font-bold text-mistral-orange uppercase tracking-wider block';
            playIcon.innerText = '▶';
            eqBars.classList.add('hidden');
            eqBars.classList.remove('flex');
          }

          renderStations(currentStations);
        }

        function changeVolume(val) {
          audio.volume = parseFloat(val);
        }

        audio.addEventListener('error', () => {
          updatePlayerUI(false);
        });

        document.addEventListener('DOMContentLoaded', loadStations);
window.playStation = playStation;
