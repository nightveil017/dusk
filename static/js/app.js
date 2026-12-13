    const audio = document.getElementById('audio');

    let _lastErrLogMsg = '';
    let _lastErrLogTs = 0;
    function reportClientError(source, detail) {
      const msg = String(detail || '').trim().slice(0, 600);
      if (!msg) return;
      const now = Date.now();
      if (msg === _lastErrLogMsg && now - _lastErrLogTs < 8000) return;
      _lastErrLogMsg = msg;
      _lastErrLogTs = now;
      fetch('/api/system/log_error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source, message: msg })
      }).catch(() => {});
    }

    window.addEventListener('error', (e) => {
      reportClientError('window', `${e.message || 'Error'} (${e.filename || ''}:${e.lineno || 0})`);
    });
    window.addEventListener('unhandledrejection', (e) => {
      const r = e.reason;
      reportClientError('promise', r?.stack || r?.message || String(r || 'Unhandled rejection'));
    });

    function escapeHtml(value) {
      return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    const COVER_PLACEHOLDER = "data:image/svg+xml;utf8," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
      '<rect width="120" height="120" fill="#11131c"/>' +
      '<path d="M74 63.5A24 24 0 1 1 56.5 40 19 19 0 0 0 74 63.5z" fill="#fbbf24" opacity="0.28"/>' +
      '</svg>'
    );

    const DEFAULT_HOTKEYS = {
      playPause: 'Space', nextTrack: 'Shift+ArrowRight', prevTrack: 'Shift+ArrowLeft',
      seekFwd: 'ArrowRight', seekBack: 'ArrowLeft', mute: 'KeyM',
      duck: 'KeyD',
      search: 'Ctrl+KeyK', zen: 'KeyZ', toggleRight: 'KeyB'
    };

    const HOTKEY_LABELS = [
      { key: 'playPause', name: 'Пауза / Продолжить' },
      { key: 'nextTrack', name: 'Следующий трек' },
      { key: 'prevTrack', name: 'Предыдущий трек' },
      { key: 'seekFwd', name: 'Перемотка вперёд (+5 сек)' },
      { key: 'seekBack', name: 'Перемотка назад (-5 сек)' },
      { key: 'mute', name: 'Выключить / включить звук' },
      { key: 'duck', name: 'Приглушить звук (Ducking)' },
      { key: 'search', name: 'Быстрый фокус на поиск' },
      { key: 'zen', name: 'Открыть / закрыть полноэкранный плеер' },
      { key: 'toggleRight', name: 'Показать / скрыть боковой плеер' }
    ];

    const DEFAULT_GLOBAL_HOTKEYS = {
      playPause: 'Ctrl+Alt+Space', nextTrack: 'Ctrl+Alt+ArrowRight', prevTrack: 'Ctrl+Alt+ArrowLeft',
      volUp: 'Ctrl+Alt+ArrowUp', volDown: 'Ctrl+Alt+ArrowDown', mute: 'Ctrl+Alt+KeyM',
      duck: 'Ctrl+Alt+KeyD'
    };

    const GLOBAL_HOTKEY_LABELS = [
      { key: 'playPause', name: 'Пауза / Продолжить' },
      { key: 'nextTrack', name: 'Следующий трек' },
      { key: 'prevTrack', name: 'Предыдущий трек' },
      { key: 'volUp', name: 'Громче (+10%)' },
      { key: 'volDown', name: 'Тише (-10%)' },
      { key: 'mute', name: 'Выключить / включить звук' },
      { key: 'duck', name: 'Приглушить звук (Ducking)' }
    ];

    const EQ_FREQS = [60, 230, 910, 3600, 14000];
    const EQ_LABELS = ['60 Гц', '230 Гц', '910 Гц', '3.6 кГц', '14 кГц'];
    const EQ_PRESETS = {
      flat: [0, 0, 0, 0, 0],
      bass: [6, 4, 0, -1, 1],
      night: [3, 1, -2, -1, 2],
      vocal: [-2, 0, 4, 3, 1]
    };

    const DEFAULT_SETTINGS = {
      theme: 'midnight', coverAccent: true, fixedAccent: '#7c5cff', seekStyle: 'wave',
      ambientGlow: true, hideBadges: false, lyricBlur: true, zenLayout: 'split',
      playerLayout: 'sidebar', timerMode: 'menu', minimizeToTray: true,
      crossfade: true, crossfadeSec: 3, preservesPitch: true, discordRpc: true,
      liveVisualizer: true, normalizeVolume: true,
      eqEnabled: false, eqPreset: 'flat', eqBands: [0, 0, 0, 0, 0],
      startTab: 'home', autoRadio: true, keepSpeed: false, lyricDelay: 10,
      swapPanels: false, leftCollapsed: false, rightOpen: true,
      leftWidth: 240, rightWidth: 360, srcYt: true, srcSc: true, srcSp: true,
      miniProgStyle: 'line', miniBorderAnim: 'none',
      audioSinkId: '', cacheLimitMb: 500, duckLevel: 18,
      hotkeys: { ...DEFAULT_HOTKEYS },
      globalHotkeysEnabled: true,
      globalHotkeys: { ...DEFAULT_GLOBAL_HOTKEYS }
    };
    const PALETTE = ['#7c5cff', '#2563eb', '#db2777', '#059669', '#d97706', '#0891b2', '#ef4444', '#a855f7'];

    let savedSettings = JSON.parse(localStorage.getItem('mh_settings') || '{}');
    let settings = Object.assign({}, DEFAULT_SETTINGS, savedSettings);
    settings.hotkeys = Object.assign({}, DEFAULT_HOTKEYS, savedSettings.hotkeys || {});
    settings.globalHotkeys = Object.assign({}, DEFAULT_GLOBAL_HOTKEYS, savedSettings.globalHotkeys || {});
    if (!Array.isArray(settings.eqBands) || settings.eqBands.length !== 5) settings.eqBands = [0, 0, 0, 0, 0];

    let viewMode = localStorage.getItem('mh_view') || 'list';
    let favorites = JSON.parse(localStorage.getItem('mh_favs') || '[]');
    let playlists = JSON.parse(localStorage.getItem('mh_playlists') || '[]');
    let blockedArtists = JSON.parse(localStorage.getItem('mh_blocked') || '[]');
    let historyTracks = JSON.parse(localStorage.getItem('mh_history') || '[]');
    let searchHistory = JSON.parse(localStorage.getItem('mh_search_hist') || '[]');
    let collapsedSections = JSON.parse(localStorage.getItem('mh_collapsed') || '{}');
    let lyricOffsets = JSON.parse(localStorage.getItem('mh_lyric_offsets') || '{}');
    let statsData = JSON.parse(localStorage.getItem('mh_stats') || '{"totalSec":0,"totalPlays":0,"tracks":{},"artists":{},"dailySec":{},"sources":{}}');
    if (!statsData.dailySec) statsData.dailySec = {};
    if (!statsData.sources) statsData.sources = {};
let lastStatTick = 0;
let offlineCache = {}, isMiniMode = false, activeMainTab = 'home';
let miniPinned = JSON.parse(localStorage.getItem('mh_mini_pinned') ?? 'true');
let miniPos = JSON.parse(localStorage.getItem('mh_mini_pos') || 'null');
let miniVolTimer = null;
    let lastSeed = JSON.parse(localStorage.getItem('mh_last_seed') || 'null');

    let cachedHomeTracks = [], popularTracks = [], recTracks = [], searchResults = [];
    let isSearchMode = false, detailTracks = [], activePlaylistIndex = null, playlistSort = 'default', playlistOfflineOnly = false;
    let queue = [], originalQueue = [], currentIndex = -1, currentTrack = null;
    let isShuffle = false, repeatMode = localStorage.getItem('mh_repeat_mode') || 'all', currentSpeed = 1.0;
    let targetVolume = 0.8, lastVolume = 0.8, fadeTimer = null;
    let trackToAdd = null, coverTargetPlIdx = null, activePanelTab = 'queue';
    let dragSrcIndex = null, dragPlSrcIdx = null, draggedTrack = null;
    let pendingResumeTime = 0, lastSessionSave = 0, lastRpcSync = 0;
    let recordingHotkey = null, latestUpdateInfo = null;
    let inputModalResolve = null, confirmModalResolve = null;

    const WAVE_COUNT = 46, VOL_STEPS = 12;
    let isDraggingWave = false, isDraggingVol = false;

    let lyricsTrackKey = null, syncedLines = [], plainLyrics = null, activeLyricIdx = -1;
    let lyricsCandidates = [], lyricsCandidateIdx = 0;
    let lyricsManualScroll = false, lyricsResumeTimer = null, isAutoScrollingLyrics = false;

    const sleepCycleModes = [0, 15, 30, 60, -1];
    let activeSleepMins = 0, sleepTimerId = null;

    let audioCtx = null, audioSourceNode = null, eqFilters = [];
let compressorNode = null, analyserNode = null, vizRaf = null, vizData = null;

    /* УПРАВЛЕНИЕ ОКНОМ (PYWEBVIEW) */
    function winMinimize() { window.pywebview?.api?.minimize(); }
    function winToggleMax() { window.pywebview?.api?.toggle_maximize(); }
    function winClose() {
      if (window.pywebview?.api?.close_window) window.pywebview.api.close_window(!!settings.minimizeToTray);
      else window.close();
    }

    function setCoverImg(el, url) {
      if (!el) return;
      el.onerror = () => { if (el.src !== COVER_PLACEHOLDER) el.src = COVER_PLACEHOLDER; };
      el.src = url || COVER_PLACEHOLDER;
    }

    function parseDurationSec(durStr) {
      if (!durStr || typeof durStr !== 'string') return 0;
      const parts = durStr.split(':').map(Number);
      if (parts.some(isNaN)) return 0;
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      return 0;
    }

    /* ЭКВАЛАЙЗЕР (WEB AUDIO API) */
    function initAudioGraph() {
      if (audioCtx) {
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        applyAudioEffects();
        return true;
      }
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new Ctx();
        audioSourceNode = audioCtx.createMediaElementSource(audio);
        eqFilters = EQ_FREQS.map((freq, idx) => {
          const f = audioCtx.createBiquadFilter();
          f.type = idx === 0 ? 'lowshelf' : (idx === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking');
          f.frequency.value = freq;
          f.Q.value = 1.0;
          f.gain.value = settings.eqEnabled ? (settings.eqBands[idx] || 0) : 0;
          return f;
        });

        compressorNode = audioCtx.createDynamicsCompressor();
        analyserNode = audioCtx.createAnalyser();
        analyserNode.fftSize = 128;
        analyserNode.smoothingTimeConstant = 0.78;
        vizData = new Uint8Array(analyserNode.frequencyBinCount);

        let node = audioSourceNode;
        eqFilters.forEach(f => { node.connect(f); node = f; });
        node.connect(compressorNode);
        compressorNode.connect(analyserNode);
        analyserNode.connect(audioCtx.destination);

        applyAudioEffects();
        return true;
      } catch {
        audioCtx = null;
        return false;
      }
    }

    function applyAudioEffects() {
      if (!compressorNode) return;
      if (settings.normalizeVolume) {
        compressorNode.threshold.value = -18;
        compressorNode.knee.value = 24;
        compressorNode.ratio.value = 6;
        compressorNode.attack.value = 0.005;
        compressorNode.release.value = 0.2;
      } else {
        compressorNode.threshold.value = 0;
        compressorNode.ratio.value = 1;
      }
    }

    function applyEqGains() {
      if (!eqFilters.length) return;
      eqFilters.forEach((f, idx) => {
        f.gain.value = settings.eqEnabled ? (Number(settings.eqBands[idx]) || 0) : 0;
      });
    }

    function startVisualizer() {}
    function stopVisualizer() {}

    function renderEqUI() {
      document.getElementById('sw-eqEnabled')?.classList.toggle('on', !!settings.eqEnabled);
      document.getElementById('eqOpenBtn')?.classList.toggle('active', !!settings.eqEnabled);
      ['flat', 'bass', 'night', 'vocal'].forEach(p => {
        document.getElementById(`eqp-${p}`)?.classList.toggle('active', settings.eqPreset === p);
      });
      const box = document.getElementById('eqBandsBox');
      if (!box) return;
      box.innerHTML = '';
      EQ_LABELS.forEach((lbl, idx) => {
        const val = Number(settings.eqBands[idx]) || 0;
        const col = document.createElement('div');
        col.className = 'eq-band';
        col.innerHTML = `
          <div class="eq-val" id="eqVal-${idx}">${val > 0 ? '+' + val : val} дБ</div>
          <div class="eq-slider-wrap">
            <input class="eq-slider" type="range" min="-12" max="12" step="1" value="${val}" />
          </div>
          <div class="eq-freq">${lbl}</div>
        `;
        col.querySelector('input').oninput = (e) => {
          const v = Number(e.target.value);
          settings.eqBands[idx] = v;
          settings.eqPreset = 'custom';
          if (!settings.eqEnabled) {
            settings.eqEnabled = true;
            initAudioGraph();
          }
          document.getElementById(`eqVal-${idx}`).innerText = `${v > 0 ? '+' + v : v} дБ`;
          ['flat', 'bass', 'night', 'vocal'].forEach(p => document.getElementById(`eqp-${p}`)?.classList.remove('active'));
          document.getElementById('sw-eqEnabled')?.classList.add('on');
          document.getElementById('eqOpenBtn')?.classList.add('active');
          applyEqGains(); saveStorage();
        };
        box.appendChild(col);
      });
    }

    function openEqModal() { renderEqUI(); document.getElementById('eqModal').classList.add('open'); }
    function closeEqModal() { document.getElementById('eqModal').classList.remove('open'); }

    function toggleEqEnabled() {
      settings.eqEnabled = !settings.eqEnabled;
      if (settings.eqEnabled) initAudioGraph();
      applyEqGains(); saveStorage(); renderEqUI();
      showToast(settings.eqEnabled ? 'Эквалайзер включён' : 'Эквалайзер выключен');
    }

    function applyEqPreset(name) {
      if (!EQ_PRESETS[name]) return;
      settings.eqPreset = name;
      settings.eqBands = [...EQ_PRESETS[name]];
      if (name !== 'flat') {
        settings.eqEnabled = true;
        initAudioGraph();
      }
      applyEqGains(); saveStorage(); renderEqUI();
    }

    /* DISCORD RICH PRESENCE */
    function syncDiscordRpc(force = false) {
      const now = Date.now();
      if (!force && now - lastRpcSync < 4000) return;
      lastRpcSync = now;
      const payload = {
        enabled: !!settings.discordRpc && !!currentTrack,
        playing: !audio.paused && !!currentTrack,
        title: currentTrack ? (currentTrack.title || '') : '',
        artist: currentTrack ? (currentTrack.artist || '') : '',
        cover: currentTrack ? (currentTrack.cover || '') : '',
        duration: audio.duration || (currentTrack ? parseDurationSec(currentTrack.duration) : 0),
        position: audio.currentTime || 0
      };
      fetch('/api/discord/update', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(() => {});
    }

    async function saveDiscordClientId() {
      const id = document.getElementById('dcClientIdInput').value.trim();
      if (!id) { showToast('Вставьте Discord Application ID'); return; }
      await fetch('/api/integrations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ discord_client_id: id })
      });
      settings.discordRpc = true; saveStorage(); applySettings();
      loadIntegrationsStatus(); syncDiscordRpc(true);
      showToast('Discord Application ID сохранён');
    }

    async function clearDiscordClientId() {
      await fetch('/api/integrations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ discord_client_id: '' })
      });
      document.getElementById('dcClientIdInput').value = '';
      loadIntegrationsStatus(); syncDiscordRpc(true);
      showToast('Discord RPC отключён');
    }

    /* ИМПОРТ ПЛЕЙЛИСТОВ (URL + JSON/CSV) */
    function openImportModal() {
      document.getElementById('importStatusText').innerText = '';
      document.getElementById('importModal').classList.add('open');
      setTimeout(() => document.getElementById('importUrlInput').focus(), 30);
    }
    function closeImportModal() { document.getElementById('importModal').classList.remove('open'); }

    function switchImportGuide(tab) {
      document.querySelectorAll('.guide-tab').forEach(b => b.classList.toggle('active', b.dataset.gtab === tab));
      document.querySelectorAll('.guide-pane').forEach(p => p.classList.remove('active'));
      document.getElementById(`gpane-${tab}`)?.classList.add('active');
    }

    async function runUrlImport() {
      const url = document.getElementById('importUrlInput').value.trim();
      const statusEl = document.getElementById('importStatusText');
      const btn = document.getElementById('importUrlBtn');
      if (!url) { statusEl.innerText = 'Вставь ссылку на плейлист.'; return; }

      btn.disabled = true;
      statusEl.innerText = 'Загружаю треки из плейлиста...';
      try {
        const res = await fetch('/api/import/url', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Не удалось импортировать');

        const tracks = data.tracks || [];
        if (!tracks.length) throw new Error('В плейлисте не найдено треков');

        playlists.push({ name: data.name || 'Импортированный плейлист', tracks });
        deduplicateAllPlaylists(); saveStorage(); renderSidebarPlaylists();
        const newIdx = playlists.length - 1;
        document.getElementById('importUrlInput').value = '';
        closeImportModal();
        switchTab('library');
        openPlaylistDetail(newIdx);
        showToast(`Импортировано: ${tracks.length} треков (${data.source})`);
      } catch (err) {
        statusEl.innerText = err.message || 'Ошибка импорта. Проверь, что плейлист публичный.';
      } finally {
        btn.disabled = false;
      }
    }

    function parseCsvLine(line) {
      const out = []; let cur = '', inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
          else inQ = !inQ;
        } else if (ch === ',' && !inQ) { out.push(cur.trim()); cur = ''; }
        else cur += ch;
      }
      out.push(cur.trim());
      return out;
    }

    function extractTracksFromExternalJson(data) {
      const tracks = [];
      const visit = (node) => {
        if (!node) return;
        if (Array.isArray(node)) { node.forEach(visit); return; }
        if (typeof node !== 'object') return;

        const urlStr = node['Video url'] || node.videoUrl || node.titleUrl || node.url || node.link || '';
        const urlMatch = typeof urlStr === 'string'
          ? urlStr.match(/(?:[?&]v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/)
          : null;
        const vid = node.videoId || node.video_id
          || (node.snippet && node.snippet.resourceId && node.snippet.resourceId.videoId)
          || (urlMatch ? urlMatch[1] : null)
          || (typeof node.id === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(node.id) ? node.id : null);

        let title = node.Title || node.title || node.trackName || node.song || node.name
          || (node.snippet && node.snippet.title) || '';
        if (typeof title === 'string') {
          title = title.replace(/^(Watched|Просмотрено:?|Вы посмотрели видео)\s+/i, '').trim();
        }

        let artist = node['Channel name'] || node.artist || node.artistName || node.channelName || node.uploader || node.author
          || (node.snippet && node.snippet.videoOwnerChannelTitle) || '';
        if (!artist && Array.isArray(node.subtitles) && node.subtitles[0]?.name) {
          artist = node.subtitles[0].name;
        }
        if (!artist && Array.isArray(node.artists)) {
          artist = node.artists.map(a => typeof a === 'string' ? a : (a.name || '')).filter(Boolean).join(', ');
        }
        if (typeof artist === 'string') {
          artist = artist.replace(/\s*-\s*Topic$/i, '').trim();
        }

        const isTrack = vid || (title && artist);
        if (isTrack && title && title !== 'Deleted video' && title !== 'Private video') {
          tracks.push({
            id: vid || null,
            sc_url: node.sc_url || null,
            title: String(title).trim(),
            artist: String(artist || 'YT Music').trim(),
            duration: node['Duration in timestamp'] || node.duration || '',
            cover: node['Thumbnail url'] || node.cover || (vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : ''),
            source: node.source || 'YT Music'
          });
          return;
        }

        Object.values(node).forEach(v => { if (v && typeof v === 'object') visit(v); });
      };
      visit(data);
      return tracks;
    }

    /* МОДАЛКА ВВОДА */
    function openInputModal(title, defaultValue = '', placeholder = '', type = 'text') {
      return new Promise((resolve) => {
        inputModalResolve = resolve;
        document.getElementById('inputModalTitle').innerText = title;
        const field = document.getElementById('inputModalField');
        field.type = type; field.value = defaultValue; field.placeholder = placeholder;
        document.getElementById('inputModal').classList.add('open');
        setTimeout(() => { field.focus(); field.select(); }, 20);
      });
    }

    function closeInputModal(value = null) {
      const modal = document.getElementById('inputModal');
      if (!modal.classList.contains('open')) return;
      modal.classList.remove('open');
      if (inputModalResolve) { const res = inputModalResolve; inputModalResolve = null; res(value); }
    }
    function submitInputModal() { closeInputModal(document.getElementById('inputModalField').value); }

    /* МОДАЛКА ПОДТВЕРЖДЕНИЯ */
    function openConfirmModal(title, text, okLabel = 'Подтвердить') {
      return new Promise((resolve) => {
        confirmModalResolve = resolve;
        document.getElementById('confirmModalTitle').innerText = title;
        document.getElementById('confirmModalText').innerText = text;
        document.getElementById('confirmModalOk').innerText = okLabel;
        document.getElementById('confirmModal').classList.add('open');
      });
    }

    function closeConfirmModal(confirmed = false) {
      const modal = document.getElementById('confirmModal');
      if (!modal || !modal.classList.contains('open')) return;
      modal.classList.remove('open');
      if (confirmModalResolve) { const res = confirmModalResolve; confirmModalResolve = null; res(!!confirmed); }
    }

    function isSameTrack(a, b) {
      if (!a || !b) return false;
      if (a.id && b.id && a.id === b.id) return true;
      if (a.sc_url && b.sc_url && a.sc_url === b.sc_url) return true;
      if (a.local_file && b.local_file && a.local_file === b.local_file) return true;
      if (a.local_path && b.local_path && a.local_path === b.local_path) return true;
      return (a.title || '').trim().toLowerCase() === (b.title || '').trim().toLowerCase()
          && (a.artist || '').trim().toLowerCase() === (b.artist || '').trim().toLowerCase();
    }

    function deduplicateAllPlaylists() {
      let changed = false;
      playlists.forEach(pl => {
        const unique = [];
        (pl.tracks || []).forEach(t => { if (!unique.some(u => isSameTrack(u, t))) unique.push(t); else changed = true; });
        pl.tracks = unique;
      });
      if (changed) saveStorage();
    }

    function showToast(msg, undoLabel = null, onUndo = null) {
      const t = document.getElementById('toast');
      t.innerHTML = '';
      const span = document.createElement('span');
      span.innerText = msg;
      t.appendChild(span);
      if (undoLabel && typeof onUndo === 'function') {
        const btn = document.createElement('button');
        btn.className = 'toast-undo-btn';
        btn.innerText = undoLabel;
        btn.onclick = () => {
          t.classList.remove('show');
          onUndo();
        };
        t.appendChild(btn);
      }
      t.classList.add('show');
      clearTimeout(t._timer);
      t._timer = setTimeout(() => t.classList.remove('show'), undoLabel ? 4500 : 2500);
    }

    async function copyText(text, label = 'Скопировано') {
      if (!text) return;
      try { await navigator.clipboard.writeText(text); showToast(`${label}: ${text}`); }
      catch { showToast('Не удалось скопировать'); }
    }
    function copyCurrentFull() { if (currentTrack) copyText(`${currentTrack.artist} — ${currentTrack.title}`, 'Скопировано'); }
    function searchCurrentArtist() {
      if (!currentTrack || !currentTrack.artist) return;
      document.getElementById('searchInput').value = currentTrack.artist.split(',')[0].trim();
      searchTracks();
    }

    function setCustomDragGhost(e, track) {
      const ghost = document.getElementById('dragGhost');
      setCoverImg(document.getElementById('dgImg'), track.cover);
      document.getElementById('dgTitle').innerText = track.title || '';
      document.getElementById('dgArtist').innerText = track.artist || '';
      e.dataTransfer.setDragImage(ghost, 24, 24);
    }

    let _storageSyncTimer = null;
    function _collectStoragePayload() {
      return {
        mh_settings: settings,
        mh_favs: favorites,
        mh_playlists: playlists,
        mh_blocked: blockedArtists,
        mh_history: historyTracks,
        mh_search_hist: searchHistory,
        mh_collapsed: collapsedSections,
        mh_lyric_offsets: lyricOffsets,
        mh_stats: statsData,
      };
    }

    function syncStorageToDisk() {
      clearTimeout(_storageSyncTimer);
      _storageSyncTimer = setTimeout(() => {
        fetch('/api/storage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(_collectStoragePayload()),
        }).catch(() => {});
      }, 600);
    }

    async function hydrateStorageFromDisk() {
      try {
        const res = await fetch('/api/storage');
        if (!res.ok) return;
        const json = await res.json();
        const d = json && json.data;
        if (!d || typeof d !== 'object') return;
        const hasDiskData = Object.keys(d).length > 0;
        const hasLocalLibrary = favorites.length > 0 || playlists.length > 0 || historyTracks.length > 0;
        if (!hasDiskData) {
          syncStorageToDisk();
          return;
        }
        if (!hasLocalLibrary) {
          if (d.mh_settings && typeof d.mh_settings === 'object') {
            settings = Object.assign({}, DEFAULT_SETTINGS, d.mh_settings);
            settings.hotkeys = Object.assign({}, DEFAULT_HOTKEYS, d.mh_settings.hotkeys || {});
            settings.globalHotkeys = Object.assign({}, DEFAULT_GLOBAL_HOTKEYS, d.mh_settings.globalHotkeys || {});
          }
          if (Array.isArray(d.mh_favs)) favorites = d.mh_favs;
          if (Array.isArray(d.mh_playlists)) playlists = d.mh_playlists;
          if (Array.isArray(d.mh_blocked)) blockedArtists = d.mh_blocked;
          if (Array.isArray(d.mh_history)) historyTracks = d.mh_history;
          if (Array.isArray(d.mh_search_hist)) searchHistory = d.mh_search_hist;
          if (d.mh_collapsed && typeof d.mh_collapsed === 'object') collapsedSections = d.mh_collapsed;
          if (d.mh_lyric_offsets && typeof d.mh_lyric_offsets === 'object') lyricOffsets = d.mh_lyric_offsets;
          if (d.mh_stats && typeof d.mh_stats === 'object') statsData = d.mh_stats;
          saveStorage();
          applySettings();
          renderSidebarPlaylists();
          refreshVisibleLists();
        }
      } catch {}
    }

    function saveStorage() {
      localStorage.setItem('mh_settings', JSON.stringify(settings));
      localStorage.setItem('mh_favs', JSON.stringify(favorites));
      localStorage.setItem('mh_playlists', JSON.stringify(playlists));
      localStorage.setItem('mh_blocked', JSON.stringify(blockedArtists));
      localStorage.setItem('mh_history', JSON.stringify(historyTracks));
      localStorage.setItem('mh_search_hist', JSON.stringify(searchHistory));
      localStorage.setItem('mh_collapsed', JSON.stringify(collapsedSections));
      localStorage.setItem('mh_lyric_offsets', JSON.stringify(lyricOffsets));
      localStorage.setItem('mh_stats', JSON.stringify(statsData));
      syncStorageToDisk();
    }

    /* ТАЙМЕР СНА */
    function closeSleepMenu() { document.getElementById('sleepMenu').classList.remove('open'); }

    function setSleepTimer(mins) {
      clearTimeout(sleepTimerId); sleepTimerId = null;
      activeSleepMins = mins;
      const isOn = mins !== 0;
      const lblText = mins === 0 ? 'Таймер' : (mins === -1 ? 'Конец' : `${mins}м`);

      ['sleepBtn', 'zenSleepBtn'].forEach(id => document.getElementById(id)?.classList.toggle('active', isOn));
      ['sleepLabel', 'zenSleepLabel'].forEach(id => { const el = document.getElementById(id); if (el) el.innerText = lblText; });

      if (mins === 0) showToast('Таймер сна выключен');
      else if (mins === -1) showToast('Пауза в конце текущего трека');
      else {
        showToast(`Таймер сна: ${mins} мин`);
        sleepTimerId = setTimeout(() => {
          audio.pause(); setPlayIcon(false); setSleepTimer(0);
          showToast('Воспроизведение остановлено по таймеру');
        }, mins * 60 * 1000);
      }
    }

    function handleSleepClick(e) {
      e.stopPropagation();
      closeCtxMenu(); closeMoreMenu();
      if (settings.timerMode === 'cycle') {
        const idx = sleepCycleModes.indexOf(activeSleepMins);
        setSleepTimer(sleepCycleModes[(idx + 1) % sleepCycleModes.length]);
        return;
      }
      const menu = document.getElementById('sleepMenu');
      if (menu.classList.contains('open')) { closeSleepMenu(); return; }

      const opts = [
        { label: '15 минут', val: 15 },
        { label: '30 минут', val: 30 },
        { label: '60 минут', val: 60 },
        { label: 'До конца трека', val: -1 },
        { label: 'Своё время...', val: 'custom' },
        { sep: true },
        { label: 'Выключить таймер', val: 0, danger: true }
      ];
      menu.innerHTML = '';
      opts.forEach(o => {
        if (o.sep) { const s = document.createElement('div'); s.className = 'ctx-sep'; menu.appendChild(s); return; }
        const btn = document.createElement('button');
        btn.className = `ctx-item ${o.danger ? 'danger' : ''} ${activeSleepMins === o.val && o.val !== 0 ? 'active' : ''}`;
        btn.innerHTML = `<span>${o.label}</span>${activeSleepMins === o.val && o.val !== 0 ? '<span>●</span>' : ''}`;
        btn.onclick = async () => {
          closeSleepMenu();
          if (o.val === 'custom') {
            const raw = await openInputModal('Таймер сна (минут)', '20', 'Например: 20', 'number');
            const num = parseInt(raw, 10);
            if (num > 0 && num <= 720) setSleepTimer(num);
          } else setSleepTimer(o.val);
        };
        menu.appendChild(btn);
      });

      const rect = e.currentTarget.getBoundingClientRect();
      menu.classList.add('open');
      const mRect = menu.getBoundingClientRect();
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - mRect.width - 10));
      const top = rect.bottom + mRect.height + 10 < window.innerHeight ? rect.bottom + 8 : rect.top - mRect.height - 8;
      menu.style.left = `${left}px`; menu.style.top = `${Math.max(40, top)}px`;
    }

    /* НАСТРОЙКИ, ХОТКЕИ, ПЛОЩАДКИ И ОБНОВЛЕНИЯ */
    function switchSettingsCat(cat) {
      recordingHotkey = null;
      document.querySelectorAll('.set-tab-btn').forEach(b => b.classList.remove('active'));
      document.getElementById(`stab-${cat}`)?.classList.add('active');
      document.querySelectorAll('.set-pane').forEach(p => p.classList.remove('active'));
      document.getElementById(`spane-${cat}`)?.classList.add('active');
      if (cat === 'hotkeys') renderHotkeysEditor();
      if (cat === 'integrations' || cat === 'data') loadIntegrationsStatus();
    }

    function formatComboDisplay(combo) {
      if (!combo) return 'Не задано';
      const map = { Space: 'Пробел', ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓' };
      return combo.split('+').map(p => map[p] || (p.startsWith('Key') ? p.slice(3) : (p.startsWith('Digit') ? p.slice(5) : p))).join(' + ');
    }

    function eventToCombo(e) {
      const mods = [];
      if (e.ctrlKey || e.metaKey) mods.push('Ctrl');
      if (e.altKey) mods.push('Alt');
      if (e.shiftKey) mods.push('Shift');
      const ignore = ['ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'];
      if (ignore.includes(e.code)) return null;
      mods.push(e.code);
      return mods.join('+');
    }

    function syncGlobalHotkeys() {
  window.pywebview?.api?.set_global_hotkeys(!!settings.globalHotkeysEnabled, settings.globalHotkeys);
}

function renderHotkeysEditor() {
  const box = document.getElementById('hotkeysList'); box.innerHTML = '';
  HOTKEY_LABELS.forEach(item => {
    const isRec = recordingHotkey === item.key;
    const row = document.createElement('div'); row.className = 'set-row';
    row.innerHTML = `<div class="set-info"><div class="set-name">${item.name}</div></div><button class="hotkey-btn ${isRec ? 'recording' : ''}">${isRec ? 'Нажмите клавишу...' : formatComboDisplay(settings.hotkeys[item.key])}</button>`;
    row.querySelector('.hotkey-btn').onclick = () => { recordingHotkey = isRec ? null : item.key; renderHotkeysEditor(); };
    box.appendChild(row);
  });

  const gBox = document.getElementById('globalHotkeysList');
  if (gBox) {
    gBox.innerHTML = '';
    GLOBAL_HOTKEY_LABELS.forEach(item => {
      const recKey = `global:${item.key}`;
      const isRec = recordingHotkey === recKey;
      const row = document.createElement('div'); row.className = 'set-row';
      row.innerHTML = `<div class="set-info"><div class="set-name">${item.name}</div></div><button class="hotkey-btn ${isRec ? 'recording' : ''}">${isRec ? 'Нажмите комбинацию...' : formatComboDisplay(settings.globalHotkeys[item.key])}</button>`;
      row.querySelector('.hotkey-btn').onclick = () => { recordingHotkey = isRec ? null : recKey; renderHotkeysEditor(); };
      gBox.appendChild(row);
    });
  }
  document.getElementById('searchKbdHint').innerText = formatComboDisplay(settings.hotkeys.search);
}

function resetHotkeys() {
  settings.hotkeys = { ...DEFAULT_HOTKEYS }; recordingHotkey = null;
  saveStorage(); renderHotkeysEditor(); showToast('Локальные клавиши сброшены');
}

function resetGlobalHotkeys() {
  settings.globalHotkeys = { ...DEFAULT_GLOBAL_HOTKEYS }; recordingHotkey = null;
  saveStorage(); renderHotkeysEditor(); syncGlobalHotkeys(); showToast('Глобальные клавиши сброшены');
}

    async function loadIntegrationsStatus() {
      try {
        const res = await fetch('/api/integrations');
        const data = await res.json();
        if (data.version) {
          const verPill = document.getElementById('verPill');
          if (verPill) verPill.innerText = `v${data.version}`;
          const sbVer = document.getElementById('setSbVer');
          if (sbVer) sbVer.innerText = `Dusk v${data.version}`;
          checkWhatsNewPopup(data.version);
        }

        const spPill = document.getElementById('spStatusPill');
        spPill.innerText = data.spotify_connected ? 'Подключён' : 'Не подключён';
        spPill.classList.toggle('ok', !!data.spotify_connected);
        if (data.spotify_client_id) document.getElementById('spClientIdInput').value = data.spotify_client_id;
        const ghInp = document.getElementById('ghRepoInput');
        if (ghInp && data.github_repo) ghInp.value = data.github_repo;
        loadAutostartStatus();

        const dcPill = document.getElementById('dcStatusPill');
        if (!data.discord_available) { dcPill.innerText = 'Нет pypresence'; dcPill.className = 'status-pill warn'; }
        else if (data.discord_client_id) { dcPill.innerText = 'ID подключён'; dcPill.className = 'status-pill ok'; document.getElementById('dcClientIdInput').value = data.discord_client_id; }
        else { dcPill.innerText = 'Не настроен'; dcPill.className = 'status-pill'; }

        const scPill = document.getElementById('scStatusPill');
        scPill.innerText = data.soundcloud_has_token ? 'Токен подключён' : 'Работает без аккаунта';
        scPill.classList.add('ok');

        const pxPill = document.getElementById('proxyStatusPill');
        const pxInp = document.getElementById('proxyUrlInput');
        if (pxPill) {
          pxPill.innerText = data.proxy_url ? 'Активен' : 'Не задан';
          pxPill.className = data.proxy_url ? 'status-pill ok' : 'status-pill';
        }
        if (pxInp) pxInp.value = data.proxy_url || '';
      } catch {}
    }

    async function saveProxyUrl() {
      const val = document.getElementById('proxyUrlInput')?.value.trim() || '';
      await fetch('/api/integrations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proxy_url: val })
      });
      loadIntegrationsStatus();
      showToast(val ? 'Прокси сохранён' : 'Прокси отключён');
    }

    async function clearProxyUrl() {
      await fetch('/api/integrations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proxy_url: '' })
      });
      const inp = document.getElementById('proxyUrlInput');
      if (inp) inp.value = '';
      loadIntegrationsStatus();
      showToast('Прокси отключён');
    }

    async function saveSpotifyCreds() {
      const id = document.getElementById('spClientIdInput').value.trim();
      const secret = document.getElementById('spClientSecretInput').value.trim();
      if (!id || !secret) { showToast('Введите Client ID и Client Secret'); return; }
      const res = await fetch('/api/integrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spotify_client_id: id, spotify_client_secret: secret }) });
      const data = await res.json();
      document.getElementById('spClientSecretInput').value = '';
      loadIntegrationsStatus();
      showToast(data.spotify_connected ? 'Spotify подключён' : 'Ключи сохранены, но Spotify не ответил');
    }

    async function clearSpotifyCreds() {
      await fetch('/api/integrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spotify_client_id: '', spotify_client_secret: '' }) });
      document.getElementById('spClientIdInput').value = ''; document.getElementById('spClientSecretInput').value = '';
      loadIntegrationsStatus(); showToast('Spotify отключён');
    }

    async function saveSoundCloudToken() {
      const token = document.getElementById('scTokenInput').value.trim();
      if (!token) { showToast('Вставьте oauth_token'); return; }
      await fetch('/api/integrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soundcloud_token: token }) });
      document.getElementById('scTokenInput').value = '';
      loadIntegrationsStatus(); showToast('Токен SoundCloud сохранён');
    }

    async function clearSoundCloudToken() {
      await fetch('/api/integrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soundcloud_token: '' }) });
      document.getElementById('scTokenInput').value = '';
      loadIntegrationsStatus(); showToast('Токен SoundCloud удалён');
    }

    async function saveGithubRepo() {
      const repo = document.getElementById('ghRepoInput').value.trim();
      await fetch('/api/integrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ github_repo: repo }) });
      showToast(repo ? `Репозиторий сохранён: ${repo}` : 'Репозиторий очищен');
    }

    async function checkForUpdates(silent = false) {
      const statusEl = document.getElementById('updateStatusText');
      const btn = document.getElementById('installUpdateBtn');
      if (!silent) statusEl.innerText = 'Проверка обновлений...';
      try {
        const res = await fetch('/api/update/check');
        const data = await res.json();
        if (!data.configured) {
          if (!silent) statusEl.innerText = 'Сначала укажи репозиторий GitHub (username/repo) и нажми «Сохранить».';
          return;
        }
        if (data.error) {
          if (!silent) statusEl.innerText = 'Не удалось проверить релизы (проверь имя репозитория и наличие релиза на GitHub).';
          return;
        }
        if (data.has_update && data.download_url) {
          latestUpdateInfo = data;
          statusEl.innerText = `Доступна новая версия v${data.latest_version} (установлена v${data.current_version}).`;
          btn.style.display = 'inline-flex';
          btn.innerText = `Установить v${data.latest_version}`;
          document.getElementById('verPill').className = 'status-pill warn';
          showToast(`Доступно обновление Dusk v${data.latest_version}`);
        } else {
          btn.style.display = 'none';
          if (!silent) statusEl.innerText = `У тебя актуальная версия (v${data.current_version}).`;
        }
      } catch {
        if (!silent) statusEl.innerText = 'Ошибка соединения при проверке обновлений.';
      }
    }

    async function installLatestUpdate(customUrl = null, customFile = null) {
      const url = customUrl || latestUpdateInfo?.download_url;
      const filename = customFile || latestUpdateInfo?.filename || 'Dusk_update.zip';
      if (!url) return;
      document.getElementById('updateStatusText').innerText = 'Скачивание и установка обновления...';
      showToast('Скачивание обновления...');
      try {
        const res = await fetch('/api/update/install', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ download_url: url, filename })
        });
        const data = await res.json().catch(() => ({}));
        const detail = Array.isArray(data.detail)
          ? data.detail.map(d => d.msg || JSON.stringify(d)).join('; ')
          : (typeof data.detail === 'object' && data.detail ? JSON.stringify(data.detail) : data.detail);
        if (!res.ok) throw new Error(detail || 'Не удалось скачать обновление');
        showToast('Обновление скачано, Dusk перезапускается...');
      } catch (err) {
        const msg = err.message || 'Не удалось скачать обновление.';
        document.getElementById('updateStatusText').innerText = msg;
        showToast(msg);
      }
    }

    function formatReleaseBody(md) {
      if (!md) return '<span style="color:var(--muted)">Описание изменений не указано.</span>';
      const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const inline = s => esc(s)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');

      const lines = md.split(/\r?\n/);
      let html = '', inList = false;
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) {
          if (inList) { html += '</ul>'; inList = false; }
          continue;
        }
        if (/^[-*•]\s+/.test(line)) {
          if (!inList) { html += '<ul>'; inList = true; }
          html += `<li>${inline(line.replace(/^[-*•]\s+/, ''))}</li>`;
        } else {
          if (inList) { html += '</ul>'; inList = false; }
          if (/^#{1,4}\s+/.test(line)) {
            html += `<h4>${inline(line.replace(/^#{1,4}\s+/, ''))}</h4>`;
          } else {
            html += `<div>${inline(line)}</div>`;
          }
        }
      }
      if (inList) html += '</ul>';
      return html;
    }

    function closeChangelogModal() {
      document.getElementById('changelogModal')?.classList.remove('open');
    }

    let feedbackCategory = 'bug';

    function setFeedbackCat(cat) {
      feedbackCategory = cat || 'bug';
      ['bug', 'feature', 'improve', 'remove'].forEach(c => {
        document.getElementById(`fbc-${c}`)?.classList.toggle('active', c === feedbackCategory);
      });
    }

    function openFeedbackModal() {
      setFeedbackCat(feedbackCategory);
      const st = document.getElementById('fbStatusText');
      if (st) st.innerText = '';
      document.getElementById('feedbackModal')?.classList.add('open');
      setTimeout(() => document.getElementById('fbMessageInput')?.focus(), 30);
    }

    function closeFeedbackModal() {
      document.getElementById('feedbackModal')?.classList.remove('open');
    }

    async function sendFeedback() {
      const msgEl = document.getElementById('fbMessageInput');
      const contactEl = document.getElementById('fbContactInput');
      const logsEl = document.getElementById('fbLogsCheck');
      const stEl = document.getElementById('fbStatusText');
      const btn = document.getElementById('fbSubmitBtn');
      const message = (msgEl?.value || '').trim();

      if (message.length < 5) {
        if (stEl) stEl.innerText = 'Напишите хотя бы пару слов (минимум 5 символов).';
        return;
      }

      btn.disabled = true;
      if (stEl) stEl.innerText = 'Отправка...';
      try {
        const res = await fetch('/api/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: feedbackCategory,
            message,
            contact: (contactEl?.value || '').trim(),
            include_logs: Boolean(logsEl?.checked)
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || 'Не удалось отправить сообщение');
        if (msgEl) msgEl.value = '';
        closeFeedbackModal();
        showToast('Спасибо! Сообщение отправлено');
      } catch (err) {
        if (stEl) stEl.innerText = err?.message || 'Ошибка отправки. Попробуйте позже.';
      } finally {
        btn.disabled = false;
      }
    }

    async function openChangelogModal() {
      const modal = document.getElementById('changelogModal');
      const box = document.getElementById('changelogList');
      modal.classList.add('open');
      box.innerHTML = '<div class="empty-msg">Загрузка релизов с GitHub...</div>';

      try {
        const res = await fetch('/api/update/releases');
        const data = await res.json();
        if (!data.configured) {
          box.innerHTML = '<div class="empty-msg">Сначала укажи GitHub репозиторий (например, nightveil017/dusk) и нажми «Сохранить».</div>';
          return;
        }
        if (data.error) {
          box.innerHTML = '<div class="empty-msg">Не удалось загрузить релизы. Проверь имя репозитория и интернет.</div>';
          return;
        }
        const list = data.releases || [];
        if (!list.length) {
          box.innerHTML = '<div class="empty-msg">На GitHub пока нет опубликованных релизов.</div>';
          return;
        }
        box.innerHTML = '';
        list.forEach(rel => {
          const card = document.createElement('div');
          card.className = `rel-card ${rel.is_newer ? 'rel-new' : ''}`;
          const badge = rel.is_current
            ? '<span class="status-pill ok">Текущая</span>'
            : (rel.is_newer ? '<span class="status-pill warn">Новая</span>' : '');
          card.innerHTML = `
            <div class="rel-head">
              <div class="rel-ver"><span>${escapeHtml(rel.name)}</span>${badge}</div>
              <div class="rel-date">${escapeHtml(rel.date || '')}</div>
            </div>
            <div class="rel-body">${formatReleaseBody(rel.body)}</div>
          `;
          if (rel.is_newer && rel.download_url) {
            const btn = document.createElement('button');
            btn.className = 'primary-btn';
            btn.style.alignSelf = 'flex-start';
            btn.style.marginTop = '4px';
            btn.innerText = `Обновить до v${rel.version}`;
            btn.onclick = () => { closeChangelogModal(); installLatestUpdate(rel.download_url, rel.filename); };
            card.appendChild(btn);
          }
          box.appendChild(card);
        });
      } catch {
        box.innerHTML = '<div class="empty-msg">Ошибка соединения с GitHub.</div>';
      }
    }

    function saveSession(force = false) {
      const now = Date.now();
      if (!force && now - lastSessionSave < 2500) return;
      lastSessionSave = now;
      if (!currentTrack) return;
      localStorage.setItem('mh_session', JSON.stringify({
        queue: queue.slice(0, 60), currentIndex, currentTrack,
        currentTime: audio.src ? audio.currentTime : pendingResumeTime, isShuffle
      }));
    }

    function setZenBackdrop(url) {
      const el = document.getElementById('zenBg');
      if (!el) return;
      if (!url) { el.style.backgroundImage = ''; return; }
      const safe = String(url).replace(/['"\\()\r\n]/g, encodeURIComponent);
      el.style.backgroundImage = `url("${safe}")`;
    }

    function restoreSession() {
      try {
        const s = JSON.parse(localStorage.getItem('mh_session') || 'null');
        if (!s || !s.currentTrack) {
          ['nowCover', 'rpCover', 'zenCover', 'miniCover'].forEach(id => setCoverImg(document.getElementById(id), null));
          return;
        }
        queue = Array.isArray(s.queue) && s.queue.length ? s.queue : [s.currentTrack];
        currentIndex = Math.max(0, Math.min(s.currentIndex || 0, queue.length - 1));
        currentTrack = queue[currentIndex] || s.currentTrack;
        pendingResumeTime = Number(s.currentTime) || 0;
        isShuffle = !!s.isShuffle;
        document.getElementById('shuffleBtn').classList.toggle('active', isShuffle);

        initWaveSeek(`${currentTrack.title}_${currentTrack.artist}`);
        ['nowTitle', 'rpTitle', 'zenTitle', 'miniTitle'].forEach(id => document.getElementById(id).innerText = currentTrack.title);
        ['nowArtist', 'rpArtist', 'zenArtist', 'miniArtist'].forEach(id => document.getElementById(id).innerText = currentTrack.artist);
        ['nowCover', 'rpCover', 'zenCover', 'miniCover'].forEach(id => setCoverImg(document.getElementById(id), currentTrack.cover));
        if (currentTrack.cover) {
          setZenBackdrop(currentTrack.cover);
          if (settings.coverAccent) extractCoverColor(currentTrack.cover);
        }
        document.getElementById('curTime').innerText = formatTime(pendingResumeTime);
        document.getElementById('totTime').innerText = currentTrack.duration || '0:00';
        updateNowLikeUI(); renderPanels();
      } catch {
        ['nowCover', 'rpCover', 'zenCover', 'miniCover'].forEach(id => setCoverImg(document.getElementById(id), null));
      }
    }

    function applyAccent(color) {
      document.documentElement.style.setProperty('--accent', color);
      document.documentElement.style.setProperty('--accent-glow', color + '44');
    }

    function extractCoverColor(coverUrl) {
      if (!coverUrl) return;
      const img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas'); canvas.width = 24; canvas.height = 24;
          const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0, 24, 24);
          const data = ctx.getImageData(0, 0, 24, 24).data;
          let bestScore = -1, bestR = 124, bestG = 92, bestB = 255;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i], g = data[i + 1], b = data[i + 2];
            const max = Math.max(r, g, b), min = Math.min(r, g, b), lum = (max + min) / 2;
            const sat = max === min ? 0 : (max - min) / (255 - Math.abs(2 * lum - 255));
            if (lum < 35 || lum > 225) continue;
            const score = sat * 1.6 + (1 - Math.abs(lum - 135) / 135) * 0.5;
            if (score > bestScore) { bestScore = score; bestR = r; bestG = g; bestB = b; }
          }
          const boost = Math.max(bestR, bestG, bestB) < 130 ? 1.45 : 1.0;
          const clamp = v => Math.min(255, Math.round(v * boost));
          const hex = '#' + [clamp(bestR), clamp(bestG), clamp(bestB)].map(x => x.toString(16).padStart(2, '0')).join('');
          if (settings.coverAccent) applyAccent(hex);
        } catch {}
      };
      img.src = `/api/img_proxy?url=${encodeURIComponent(coverUrl)}`;
    }

    /* МОДУЛЬНАЯ РАСКЛАДКА */
    function applyLayout() {
      const ws = document.getElementById('workspace');
      const left = document.getElementById('leftSidebar');
      const right = document.getElementById('rightPanel');
      const rSplit = document.getElementById('rightSplitter');
      const lSplit = document.getElementById('leftSplitter');
      const isStandard = settings.playerLayout === 'standard';
      const showRight = !isStandard && !!settings.rightOpen;

      ws.classList.toggle('swapped', !!settings.swapPanels);
      left.classList.toggle('collapsed', !!settings.leftCollapsed);
      left.style.width = settings.leftCollapsed ? '68px' : `${settings.leftWidth}px`;
      lSplit.style.display = settings.leftCollapsed ? 'none' : 'block';

      right.classList.toggle('hidden', !showRight);
      right.style.width = `${settings.rightWidth}px`;
      rSplit.style.display = showRight ? 'block' : 'none';

      document.getElementById('toggleRightBtn').style.display = isStandard ? 'none' : 'flex';
      document.getElementById('toggleRightBtn').classList.toggle('active', showRight);
      document.getElementById('rightOpenRow').style.display = isStandard ? 'none' : 'flex';
      document.getElementById('barExpandBtn').style.display = isStandard ? 'flex' : 'none';
    }

    function toggleSidebarCollapse() { settings.leftCollapsed = !settings.leftCollapsed; saveStorage(); applyLayout(); }
    function toggleRightPanel(force = null) {
      if (settings.playerLayout === 'standard') { toggleZenMode(); return; }
      settings.rightOpen = force !== null ? force : !settings.rightOpen;
      saveStorage(); applyLayout(); applySettings();
      if (settings.rightOpen) renderPanels();
    }

    function setupSplitter(splitterId, side) {
      const el = document.getElementById(splitterId);
      el.addEventListener('dblclick', () => {
        if (side === 'left') settings.leftWidth = 240; else settings.rightWidth = 360;
        saveStorage(); applyLayout(); showToast('Ширина панели сброшена');
      });
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const startX = e.clientX, startW = side === 'left' ? settings.leftWidth : settings.rightWidth;
        document.body.classList.add('resizing'); el.classList.add('active');
        const onMove = (ev) => {
          const rawDx = ev.clientX - startX, dir = settings.swapPanels ? -1 : 1;
          if (side === 'left') {
            settings.leftWidth = Math.max(180, Math.min(360, startW + rawDx * dir));
            document.getElementById('leftSidebar').style.width = `${settings.leftWidth}px`;
          } else {
            settings.rightWidth = Math.max(270, Math.min(560, startW - rawDx * dir));
            document.getElementById('rightPanel').style.width = `${settings.rightWidth}px`;
          }
        };
        const onUp = () => {
          document.body.classList.remove('resizing'); el.classList.remove('active');
          saveStorage(); window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
      });
    }

    function setOpt(key, val) {
      settings[key] = val; saveStorage(); applySettings();
      if (key === 'playerLayout' || key === 'zenLayout') renderPanels();
    }
    function toggleSetting(key) {
      settings[key] = !settings[key];
      if (!settings.srcYt && !settings.srcSc && !settings.srcSp) { settings.srcYt = true; showToast('Нужна хотя бы одна площадка'); }
      saveStorage(); applySettings();
      if (key === 'coverAccent' && settings.coverAccent && currentTrack && currentTrack.cover) extractCoverColor(currentTrack.cover);
      if (key === 'discordRpc') syncDiscordRpc(true);
      if (key === 'globalHotkeysEnabled') syncGlobalHotkeys();
      if (key === 'normalizeVolume') { if (settings.normalizeVolume) initAudioGraph(); applyAudioEffects(); }
if (key === 'liveVisualizer') {
  if (settings.liveVisualizer) { initAudioGraph(); if (!audio.paused) startVisualizer(); }
  else stopVisualizer();
}
    }

    function updatePitchUI() {
      const keep = !!settings.preservesPitch;
      audio.preservesPitch = keep;
      audio.mozPreservesPitch = keep;
      audio.webkitPreservesPitch = keep;
      ['pitchBtn', 'zenPitchBtn'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.innerText = keep ? 'Тон: обычный' : 'Тон: Slowed / Nightcore';
        el.classList.toggle('slowed', !keep);
      });
    }

    function togglePitchPreserve() {
      settings.preservesPitch = !settings.preservesPitch;
      saveStorage(); updatePitchUI();
      showToast(settings.preservesPitch ? 'Сохранение тона включено' : 'Режим Slowed / Nightcore (тон меняется со скоростью)');
    }

    function applySettings() {
      document.body.dataset.theme = settings.theme || 'midnight';
      document.body.classList.toggle('no-glow', !settings.ambientGlow);
      document.body.classList.toggle('no-lyric-blur', !settings.lyricBlur);
      document.body.classList.toggle('hide-badges', !!settings.hideBadges);
      document.getElementById('waveSeek').classList.toggle('line-mode', settings.seekStyle === 'line');
      document.getElementById('zenBody').classList.toggle('cover-only', settings.zenLayout === 'cover');
      if (!settings.coverAccent) applyAccent(settings.fixedAccent);

      ['coverAccent', 'ambientGlow', 'hideBadges', 'lyricBlur', 'autoRadio', 'keepSpeed', 'swapPanels', 'rightOpen', 'minimizeToTray', 'crossfade', 'liveVisualizer', 'normalizeVolume', 'discordRpc', 'globalHotkeysEnabled', 'srcYt', 'srcSc', 'srcSp'].forEach(k => {
        document.getElementById(`sw-${k}`)?.classList.toggle('on', !!settings[k]);
      });

      document.getElementById('fixedColorRow').style.opacity = settings.coverAccent ? '0.45' : '1';
      ['midnight', 'oled', 'graphite'].forEach(v => document.getElementById(`th-${v}`)?.classList.toggle('active', settings.theme === v));
      ['wave', 'line'].forEach(v => document.getElementById(`sk-${v}`)?.classList.toggle('active', settings.seekStyle === v));
      ['split', 'cover'].forEach(v => document.getElementById(`zn-${v}`)?.classList.toggle('active', settings.zenLayout === v));
      ['sidebar', 'standard'].forEach(v => document.getElementById(`plm-${v}`)?.classList.toggle('active', settings.playerLayout === v));
      ['menu', 'cycle'].forEach(v => document.getElementById(`tm-${v}`)?.classList.toggle('active', settings.timerMode === v));
      ['home', 'library', 'history'].forEach(v => document.getElementById(`st-${v}`)?.classList.toggle('active', settings.startTab === v));
      [5, 10, 15].forEach(s => document.getElementById(`ld-${s}`)?.classList.toggle('active', settings.lyricDelay === s));
      [2, 3, 5].forEach(s => document.getElementById(`cf-${s}`)?.classList.toggle('active', (settings.crossfadeSec || 3) === s));
      [10, 18, 30].forEach(v => document.getElementById(`dk-${v}`)?.classList.toggle('active', (settings.duckLevel || 18) === v));
      [0, 250, 500, 1024, 2048].forEach(mb => document.getElementById(`cl-${mb}`)?.classList.toggle('active', (settings.cacheLimitMb ?? 500) === mb));
      document.getElementById('searchKbdHint').innerText = formatComboDisplay(settings.hotkeys.search);
      document.getElementById('eqOpenBtn')?.classList.toggle('active', !!settings.eqEnabled);

      updatePitchUI(); applyLayout(); renderSwatches(); renderBlockedArtists();
    }

    function renderSwatches() {
      const box = document.getElementById('colorSwatches'); box.innerHTML = '';
      PALETTE.forEach(c => {
        const s = document.createElement('div');
        s.className = `swatch ${settings.fixedAccent === c ? 'active' : ''}`;
        s.style.background = c; s.style.color = c;
        s.onclick = () => { settings.fixedAccent = c; settings.coverAccent = false; saveStorage(); applySettings(); };
        box.appendChild(s);
      });
    }

    function renderBlockedArtists() {
      const box = document.getElementById('blockedArtistsBox'); box.innerHTML = '';
      if (!blockedArtists.length) { box.innerHTML = '<span style="font-size:12px; color:var(--muted)">Список пуст</span>'; return; }
      blockedArtists.forEach(artist => {
        const chip = document.createElement('div'); chip.className = 'blocked-chip';
        chip.innerHTML = `<span>${escapeHtml(artist)}</span><button title="Вернуть">×</button>`;
        chip.querySelector('button').onclick = () => {
          blockedArtists = blockedArtists.filter(a => a !== artist);
          saveStorage(); renderBlockedArtists();
          popularTracks = cachedHomeTracks.filter(t => !blockedArtists.includes(t.artist));
          refreshVisibleLists(); showToast(`Артист возвращён: ${artist}`);
        };
        box.appendChild(chip);
      });
    }

    function exportBackup() {
      const payload = { favorites, playlists, blockedArtists, historyTracks, searchHistory, settings, collapsedSections, lyricOffsets };
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'dusk-backup.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('Бэкап сохранён');
    }

    function handleImportFile(e) {
      const file = e.target.files[0]; if (!file) return;
      const baseName = file.name.replace(/\.(json|csv)$/i, '') || 'Импорт';
      const reader = new FileReader();
      reader.onload = () => {
        try {
          if (file.name.toLowerCase().endsWith('.csv')) {
            const lines = String(reader.result || '').split(/\r?\n/).filter(l => l.trim());
            if (lines.length < 2) throw new Error();
            const headers = parseCsvLine(lines[0]).map(h => h.toLowerCase());
            const vidIdx = headers.findIndex(h => h.includes('video id') || h === 'id');
            const titleIdx = headers.findIndex(h => h.includes('title') || h.includes('track') || h.includes('назв'));
            const artistIdx = headers.findIndex(h => h.includes('artist') || h.includes('channel') || h.includes('артист'));
            const tracks = [];
            for (let i = 1; i < lines.length; i++) {
              const cols = parseCsvLine(lines[i]);
              const vid = vidIdx >= 0 ? cols[vidIdx] : null;
              const title = (titleIdx >= 0 ? cols[titleIdx] : '') || (vid ? `YouTube Track (${vid})` : '');
              const artist = (artistIdx >= 0 ? cols[artistIdx] : '') || 'YT Music';
              if (!title && !vid) continue;
              tracks.push({
                id: vid || null, sc_url: null, title, artist, duration: '',
                cover: vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : '', source: 'YT Music'
              });
            }
            if (!tracks.length) { showToast('В CSV не найдено треков'); return; }
            playlists.push({ name: baseName, tracks });
            deduplicateAllPlaylists(); saveStorage(); renderSidebarPlaylists(); closeImportModal();
            switchTab('library'); openPlaylistDetail(playlists.length - 1);
            showToast(`Импортирован плейлист «${baseName}» (${tracks.length} треков)`);
            return;
          }

          const data = JSON.parse(reader.result);
          const isDuskBackup = data && typeof data === 'object' && !Array.isArray(data) &&
            (Boolean(data.settings) || (Array.isArray(data.favorites) && Array.isArray(data.playlists)));

          if (isDuskBackup) {
            if (Array.isArray(data.favorites)) favorites = data.favorites;
            if (Array.isArray(data.playlists)) playlists = data.playlists;
            if (Array.isArray(data.blockedArtists)) blockedArtists = data.blockedArtists;
            if (Array.isArray(data.historyTracks)) historyTracks = data.historyTracks;
            if (Array.isArray(data.searchHistory)) searchHistory = data.searchHistory;
            if (data.lyricOffsets) lyricOffsets = data.lyricOffsets;
            if (data.settings) {
              settings = Object.assign({}, DEFAULT_SETTINGS, data.settings);
              settings.hotkeys = Object.assign({}, DEFAULT_HOTKEYS, data.settings.hotkeys || {});
              settings.globalHotkeys = Object.assign({}, DEFAULT_GLOBAL_HOTKEYS, data.settings.globalHotkeys || {});
              if (!Array.isArray(settings.eqBands) || settings.eqBands.length !== 5) settings.eqBands = [0, 0, 0, 0, 0];
            }
            if (data.collapsedSections) collapsedSections = data.collapsedSections;
            deduplicateAllPlaylists(); saveStorage(); applySettings(); renderSidebarPlaylists(); refreshVisibleLists(); closeImportModal();
            showToast('Бэкап Dusk восстановлен');
          } else {
            const tracks = extractTracksFromExternalJson(data);
            if (!tracks.length) { showToast('Формат JSON не распознан — используй импорт по ссылке'); return; }
            playlists.push({ name: baseName, tracks });
            deduplicateAllPlaylists(); saveStorage(); renderSidebarPlaylists(); closeImportModal();
            switchTab('library'); openPlaylistDetail(playlists.length - 1);
            showToast(`Импортировано: ${tracks.length} треков`);
          }
        } catch { showToast('Ошибка чтения файла'); }
      };
      reader.readAsText(file); e.target.value = '';
    }

    async function resetAllSettings() {
      const ok = await openConfirmModal('Сбросить настройки?', 'Все настройки оформления, плеера и клавиш вернутся к значениям по умолчанию. Плейлисты и любимые треки сохранятся.', 'Сбросить');
      if (!ok) return;
      const keepLang = settings.lang || 'ru';
      settings = Object.assign({}, DEFAULT_SETTINGS, {
        lang: keepLang,
        hotkeys: { ...DEFAULT_HOTKEYS },
        globalHotkeys: { ...DEFAULT_GLOBAL_HOTKEYS },
        eqBands: [0, 0, 0, 0, 0]
      });
      collapsedSections = {};
      saveStorage(); applySettings(); applyEqGains(); applyCollapsedStates(); renderHotkeysEditor(); syncGlobalHotkeys();
      if (typeof applyAudioSink === 'function') applyAudioSink('', true);
      showToast('Настройки сброшены');
    }

    /* ИСТОРИЯ ПОИСКА */
    function addSearchHistory(q) {
      searchHistory = searchHistory.filter(x => x.toLowerCase() !== q.toLowerCase());
      searchHistory.unshift(q); if (searchHistory.length > 7) searchHistory = searchHistory.slice(0, 7);
      saveStorage();
    }
    function openSearchHistory() {
      if (activeMainTab === 'settings') return;
      const dd = document.getElementById('searchDropdown');
      if (!searchHistory.length) { dd.classList.remove('open'); return; }
      dd.innerHTML = '';
      searchHistory.forEach(q => {
        const item = document.createElement('div'); item.className = 'sh-item';
        item.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><span class="sh-text">${escapeHtml(q)}</span><button class="sh-del" title="Удалить">×</button>`;
        item.querySelector('.sh-del').onclick = (e) => { e.stopPropagation(); searchHistory = searchHistory.filter(x => x !== q); saveStorage(); openSearchHistory(); };
        item.onclick = () => { document.getElementById('searchInput').value = q; dd.classList.remove('open'); searchTracks(); };
        dd.appendChild(item);
      });
      dd.classList.add('open');
    }
    function closeSearchHistory() { document.getElementById('searchDropdown').classList.remove('open'); }

    /* КОНТЕКСТНОЕ МЕНЮ */
    const ctxMenu = document.getElementById('ctxMenu');
    function closeCtxMenu() { ctxMenu.classList.remove('open'); }
    function openCtxMenu(x, y, items) {
      ctxMenu.innerHTML = '';
      items.forEach(item => {
        if (item.sep) { const s = document.createElement('div'); s.className = 'ctx-sep'; ctxMenu.appendChild(s); return; }
        const btn = document.createElement('button');
        btn.className = `ctx-item ${item.danger ? 'danger' : ''}`;
        btn.innerHTML = `<span class="ctx-item-left">${item.icon || ''}<span>${item.label}</span></span>`;
        btn.onclick = () => { closeCtxMenu(); item.action(); };
        ctxMenu.appendChild(btn);
      });
      ctxMenu.classList.add('open');
      const rect = ctxMenu.getBoundingClientRect();
      ctxMenu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - rect.width - 10))}px`;
      ctxMenu.style.top = `${Math.max(40, Math.min(y, window.innerHeight - rect.height - 10))}px`;
    }

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.more-wrap')) closeMoreMenu();
      if (!e.target.closest('.ctx-menu')) { closeCtxMenu(); closeSleepMenu(); }
      if (!e.target.closest('#searchWrap')) closeSearchHistory();
    });

    const COPY_ICON = '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
    function buildCopyItems(t) {
      return [
        { label: 'Копировать название', icon: COPY_ICON, action: () => copyText(t.title, 'Название') },
        { label: 'Копировать артиста', icon: COPY_ICON, action: () => copyText(t.artist, 'Артист') },
        { label: 'Копировать «Артист — Трек»', icon: COPY_ICON, action: () => copyText(`${t.artist} — ${t.title}`, 'Скопировано') }
      ];
    }

    document.addEventListener('contextmenu', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      e.preventDefault(); closeMoreMenu(); closeSearchHistory(); closeSleepMenu();

      const plEl = e.target.closest('[data-ctx="playlist"]');
      if (plEl) {
        const idx = Number(plEl.dataset.plIdx), isFav = idx === -1;
        const list = isFav ? favorites : playlists[idx].tracks;
        const items = [{ label: 'Включить плейлист', icon: '<svg viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>', action: () => { if (list.length) startQueue(list, 0); else showToast('Плейлист пуст'); } }];
        if (!isFav) {
          items.push({ sep: true });
          items.push({ label: 'Изменить обложку', icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>', action: () => pickPlaylistCover(idx) });
          if (playlists[idx].customCover) items.push({ label: 'Сбросить обложку', icon: '<svg viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>', action: () => { playlists[idx].customCover = null; saveStorage(); renderLibrary(); showToast('Обложка сброшена'); } });
          items.push({ label: 'Переименовать', icon: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>', action: () => renamePlaylist(idx) });
          items.push({ label: 'Удалить плейлист', danger: true, icon: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>', action: () => deletePlaylist(idx) });
        }
        return openCtxMenu(e.clientX, e.clientY, items);
      }

      const qEl = e.target.closest('[data-ctx="queue"]');
      if (qEl) {
        const qIdx = Number(qEl.dataset.qIdx), t = queue[qIdx];
        if (!t) return;
        return openCtxMenu(e.clientX, e.clientY, [
          { label: 'Включить сейчас', icon: '<svg viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>', action: () => { currentIndex = qIdx; playTrack(queue[qIdx]); } },
          { label: 'Радио по треку', icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49"/></svg>', action: () => startTrackRadio(t) },
          { sep: true }, ...buildCopyItems(t), { sep: true },
          { label: 'Удалить из очереди', danger: true, icon: '<svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>', action: () => removeFromQueue(qIdx) }
        ]);
      }

      const tEl = e.target.closest('[data-ctx="track"]');
      if (tEl && tEl._trackObj) {
        const t = tEl._trackObj, liked = isLiked(t);
        const items = [
          { label: 'Играть следующим', icon: '<svg viewBox="0 0 24 24"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>', action: () => playNextInQueue(t) },
          { label: 'Добавить в очередь', icon: '<svg viewBox="0 0 24 24"><line x1="3" y1="6" x2="15" y2="6"/><line x1="3" y1="12" x2="15" y2="12"/><line x1="3" y1="18" x2="11" y2="18"/><line x1="18" y1="14" x2="18" y2="20"/><line x1="15" y1="17" x2="21" y2="17"/></svg>', action: () => addToQueue(t) },
          { label: 'Радио по треку', icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49"/></svg>', action: () => startTrackRadio(t) },
          { label: liked ? 'Убрать из любимого' : 'В любимое', icon: '<svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>', action: () => toggleLike(t) },
          { label: 'Добавить в плейлист', icon: '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>', action: () => openAddModal(t) },
          ...(!t.local_file && !t.local_path ? [offlineCache[getCacheKey(t)]
  ? { label: 'Удалить из офлайн-кэша', icon: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>', action: () => removeTrackOffline(t) }
  : { label: 'Сохранить офлайн', icon: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>', action: () => downloadTrackOffline(t) }
] : (t.local_file ? [{ label: 'Удалить файл с диска', danger: true, icon: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>', action: () => deleteLocalFileFromDisk(t) }] : [])),
          { sep: true }, ...buildCopyItems(t)
        ];
        if (tEl.dataset.plRemovable === '1' && activePlaylistIndex !== null && activePlaylistIndex >= 0) {
          items.push({ sep: true });
          items.push({ label: 'Удалить из плейлиста', danger: true, icon: '<svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>', action: () => removeTrackFromPlaylist(activePlaylistIndex, t) });
        } else {
          items.push({ sep: true });
          items.push({ label: 'Скрыть артиста', danger: true, icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>', action: () => hideArtist(t.artist) });
        }
        return openCtxMenu(e.clientX, e.clientY, items);
      }

      if (e.target.closest('#rpNowCard, .zen-left') && currentTrack) {
        return openCtxMenu(e.clientX, e.clientY, [
          ...buildCopyItems(currentTrack), { sep: true },
          { label: 'Найти треки артиста', icon: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>', action: () => { toggleZenMode(false); searchCurrentArtist(); } },
          { label: 'Радио по треку', icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49"/></svg>', action: () => startTrackRadio(currentTrack) }
        ]);
      }

      if (e.target.closest('#leftSidebar')) {
        return openCtxMenu(e.clientX, e.clientY, [
          { label: 'Создать плейлист', icon: '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>', action: () => createPlaylistPrompt() },
          { label: 'Импорт плейлиста', icon: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>', action: () => openImportModal() },
          { label: settings.leftCollapsed ? 'Развернуть панель' : 'Свернуть панель', icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>', action: () => toggleSidebarCollapse() },
          { sep: true },
          { label: 'Поменять панели местами', icon: '<svg viewBox="0 0 24 24"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>', action: () => toggleSetting('swapPanels') }
        ]);
      }

      if (e.target.closest('#mainArea')) {
        const allCollapsed = ['recent', 'rec', 'popular'].every(k => collapsedSections[k]);
        return openCtxMenu(e.clientX, e.clientY, [
          { label: 'Обновить популярное', icon: '<svg viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>', action: () => loadHome() },
          { sep: true },
          { label: 'Вид: Список', icon: '<svg viewBox="0 0 24 24"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/></svg>', action: () => setViewMode('list') },
          { label: 'Вид: Плитка', icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>', action: () => setViewMode('grid') },
          { label: 'Вид: Компактный', icon: '<svg viewBox="0 0 24 24"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>', action: () => setViewMode('compact') },
          { sep: true },
          { label: allCollapsed ? 'Развернуть все отделы' : 'Свернуть все отделы', icon: '<svg viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>', action: () => {
            ['recent', 'rec', 'popular'].forEach(k => collapsedSections[k] = !allCollapsed);
            saveStorage(); applyCollapsedStates();
          }}
        ]);
      }

      if (e.target.closest('#rightPanel, #playerBar, #zenOverlay')) {
        const items = [
          { label: audio.paused ? 'Продолжить' : 'Пауза', icon: '<svg viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>', action: () => togglePlay() },
          { label: 'Следующий трек', icon: '<svg viewBox="0 0 24 24"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>', action: () => nextTrack() },
          { label: 'Эквалайзер', icon: '<svg viewBox="0 0 24 24"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/></svg>', action: () => openEqModal() },
          { label: 'Полноэкранный плеер', icon: '<svg viewBox="0 0 24 24"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/></svg>', action: () => toggleZenMode() },
          { sep: true }
        ];
        if (settings.playerLayout === 'sidebar') {
          items.push({ label: settings.rightOpen ? 'Скрыть панель плеера' : 'Показать панель плеера', icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="15" y1="3" x2="15" y2="21"/></svg>', action: () => toggleRightPanel() });
        }
        if (queue.length) {
          items.push({ label: 'Сохранить очередь в плейлист', icon: '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>', action: () => saveQueueAsPlaylist() });
        }
        items.push({ label: 'Очистить очередь', danger: true, icon: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>', action: () => {
          queue = currentTrack ? [currentTrack] : []; originalQueue = [...queue];
          currentIndex = currentTrack ? 0 : -1; saveSession(true); renderPanels(); showToast('Очередь очищена');
        }});
        return openCtxMenu(e.clientX, e.clientY, items);
      }
    });

    /* ПЛЕЙЛИСТЫ */
    function pickPlaylistCover(plIdx) { coverTargetPlIdx = plIdx; document.getElementById('coverFile').click(); }
    function handleCoverFile(e) {
      const file = e.target.files[0]; if (!file || coverTargetPlIdx === null || !playlists[coverTargetPlIdx]) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas'); canvas.width = 300; canvas.height = 300;
          const ctx = canvas.getContext('2d'), min = Math.min(img.width, img.height);
          ctx.drawImage(img, (img.width - min) / 2, (img.height - min) / 2, min, min, 0, 0, 300, 300);
          playlists[coverTargetPlIdx].customCover = canvas.toDataURL('image/jpeg', 0.82);
          saveStorage(); renderLibrary(); showToast('Обложка обновлена');
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file); e.target.value = '';
    }

    function buildPlaylistArtHTML(pl, isFav) {
      if (isFav) return `<div class="pl-art" style="background:linear-gradient(135deg, #f43f5e, #181a24)"><svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></div>`;
      if (pl.customCover) return `<div class="pl-art"><img src="${pl.customCover}" /></div>`;
      const covers = [];
      for (const t of (pl.tracks || [])) { if (t.cover && !covers.includes(t.cover)) covers.push(t.cover); if (covers.length === 4) break; }
      if (covers.length >= 4) return `<div class="pl-art"><div class="pl-mosaic">${covers.map(c => `<img src="${c}" />`).join('')}</div></div>`;
      if (covers.length >= 1) return `<div class="pl-art"><img src="${covers[0]}" /></div>`;
      return `<div class="pl-art"><svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg></div>`;
    }

    function addTrackToPlaylist(plIdx, track) {
      const pl = playlists[plIdx]; if (!pl || !track) return false;
      if (pl.tracks.some(existing => isSameTrack(existing, track))) { showToast(`Уже есть в «${pl.name}»`); return false; }
      pl.tracks.push({ ...track });
      saveStorage(); renderSidebarPlaylists();
      if (activePlaylistIndex === plIdx) openPlaylistDetail(plIdx);
      showToast(`Добавлено в «${pl.name}»`);
      return true;
    }

    function renderSidebarPlaylists() {
      const box = document.getElementById('sidebarPlaylists'); box.innerHTML = '';
      const makeItem = (idx, name, count, isFav, thumb) => {
        const el = document.createElement('div');
        el.className = `sb-pl-item ${activePlaylistIndex === idx && document.getElementById('playlistDetail').style.display === 'block' ? 'active' : ''}`;
        el.dataset.ctx = 'playlist'; el.dataset.plIdx = idx; el.title = name;
        const iconInner = isFav
          ? '<svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
          : (thumb ? `<img src="${escapeHtml(thumb)}" />` : '<svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>');
        el.innerHTML = `<div class="sb-pl-icon ${isFav ? 'fav' : ''}">${iconInner}</div><span class="sb-pl-name">${escapeHtml(name)}</span><span class="sb-pl-cnt">${count}</span>`;
        el.onclick = () => { switchTab('library'); openPlaylistDetail(idx); };
        el.addEventListener('dragover', (e) => { if (!draggedTrack) return; e.preventDefault(); el.classList.add('drop-target'); });
        el.addEventListener('dragleave', () => el.classList.remove('drop-target'));
        el.addEventListener('drop', (e) => {
          e.preventDefault(); el.classList.remove('drop-target');
          if (!draggedTrack) return;
          if (isFav) {
            if (isLiked(draggedTrack)) showToast('Трек уже в любимом');
            else { toggleLike(draggedTrack); showToast(`В любимом: ${draggedTrack.title}`); }
          } else addTrackToPlaylist(idx, draggedTrack);
          draggedTrack = null;
        });
        box.appendChild(el);
      };
      makeItem(-1, 'Любимые треки', favorites.length, true, null);
      playlists.forEach((pl, i) => makeItem(i, pl.name, pl.tracks.length, false, pl.customCover || (pl.tracks[0] && pl.tracks[0].cover)));
    }

    async function renamePlaylist(idx) {
      const next = await openInputModal('Переименовать плейлист', playlists[idx].name, 'Название плейлиста');
      if (!next || !next.trim()) return;
      playlists[idx].name = next.trim(); saveStorage(); renderSidebarPlaylists();
      if (document.getElementById('libraryView').style.display === 'block') {
        if (activePlaylistIndex === idx) document.getElementById('detailTitle').innerText = playlists[idx].name;
        else renderLibrary();
      }
      showToast('Плейлист переименован');
    }

    async function deletePlaylist(idx) {
      const name = playlists[idx]?.name || '';
      const ok = await openConfirmModal('Удалить плейлист?', `Плейлист «${name}» будет удалён без возможности восстановления.`, 'Удалить');
      if (!ok) return;
      playlists.splice(idx, 1); saveStorage();
      if (activePlaylistIndex === idx) { activePlaylistIndex = null; renderLibrary(); }
      else if (document.getElementById('libOverview').style.display === 'block') renderLibrary();
      renderSidebarPlaylists(); showToast(`Удалён плейлист «${name}»`);
    }

    function removeTrackFromPlaylist(plIdx, trackObj) {
      if (!playlists[plIdx]) return;
      const prevIdx = playlists[plIdx].tracks.findIndex(t => isSameTrack(t, trackObj));
      if (prevIdx < 0) return;
      const [removed] = playlists[plIdx].tracks.splice(prevIdx, 1);
      saveStorage(); renderSidebarPlaylists(); openPlaylistDetail(plIdx);
      showToast('Трек удалён из плейлиста', 'Отменить', () => {
        if (!playlists[plIdx]) return;
        playlists[plIdx].tracks.splice(Math.min(prevIdx, playlists[plIdx].tracks.length), 0, removed);
        saveStorage(); renderSidebarPlaylists();
        if (activePlaylistIndex === plIdx) openPlaylistDetail(plIdx);
      });
    }

    function reorderPlaylistTrack(plIdx, fromIdx, toIdx) {
      if (fromIdx === toIdx || fromIdx === null || toIdx === null || !playlists[plIdx]) return;
      const arr = playlists[plIdx].tracks, [moved] = arr.splice(fromIdx, 1);
      arr.splice(toIdx, 0, moved); saveStorage(); openPlaylistDetail(plIdx);
    }

    function setPlaylistSort(mode) {
      playlistSort = mode;
      ['default', 'title', 'artist'].forEach(m => document.getElementById(`ps-${m}`)?.classList.toggle('active', m === mode));
      if (activePlaylistIndex !== null) openPlaylistDetail(activePlaylistIndex);
    }

    /* ВОЛНА И ГРОМКОСТЬ */
    function initWaveSeek(seedText = 'Dusk') {
      const wave = document.getElementById('waveSeek');
      wave.querySelectorAll('.wave-bar').forEach(b => b.remove());
      let seed = 0;
      for (let i = 0; i < seedText.length; i++) seed = (seed * 31 + seedText.charCodeAt(i)) % 10000;
      for (let i = 0; i < WAVE_COUNT; i++) {
        seed = (seed * 16807) % 2147483647;
        const h = Math.round(22 + (((seed % 100) / 100) * 58 + Math.sin((i / (WAVE_COUNT - 1)) * Math.PI) * 20));
        const bar = document.createElement('div');
        bar.className = 'wave-bar'; bar.style.height = `${Math.min(100, h)}%`;
        wave.appendChild(bar);
      }
      updateWaveUI(audio.duration ? audio.currentTime / audio.duration : 0);
    }

    function updateWaveUI(ratio) {
      const c = Math.max(0, Math.min(1, ratio || 0));
      const bars = document.querySelectorAll('#waveSeek .wave-bar');
      const played = Math.round(c * bars.length);
      bars.forEach((b, i) => b.classList.toggle('played', i < played));
      document.getElementById('waveNeedle').style.left = `${c * 100}%`;
      document.getElementById('waveLineFill').style.width = `${c * 100}%`;
      const mp = document.getElementById('miniProgFill');
      if (mp) mp.style.width = `${c * 100}%`;
    }

    function getWaveRatio(x) {
      const r = document.getElementById('waveSeek').getBoundingClientRect();
      return Math.max(0, Math.min(1, (x - r.left) / r.width));
    }

    const waveEl = document.getElementById('waveSeek');
    waveEl.addEventListener('mousedown', (e) => { isDraggingWave = true; const r = getWaveRatio(e.clientX); updateWaveUI(r); if (audio.duration) { audio.currentTime = r * audio.duration; syncDiscordRpc(true); } });
    waveEl.addEventListener('mousemove', (e) => {
      const r = getWaveRatio(e.clientX), tip = document.getElementById('waveTip');
      tip.style.left = `${r * 100}%`; tip.innerText = audio.duration ? formatTime(r * audio.duration) : '0:00';
      const bars = document.querySelectorAll('#waveSeek .wave-bar'), idx = Math.round(r * bars.length);
      bars.forEach((b, i) => b.classList.toggle('preview', !b.classList.contains('played') && i < idx));
    });
    waveEl.addEventListener('mouseleave', () => document.querySelectorAll('#waveSeek .wave-bar').forEach(b => b.classList.remove('preview')));

    function initVolMeter() {
      const meter = document.getElementById('volMeter'); meter.innerHTML = '';
      for (let i = 0; i < VOL_STEPS; i++) {
        const s = document.createElement('div');
        s.className = 'vol-step'; s.style.height = `${34 + Math.round((i / (VOL_STEPS - 1)) * 66)}%`;
        meter.appendChild(s);
      }
      const savedVol = Number(localStorage.getItem('mh_volume'));
      setVolume(!isNaN(savedVol) && localStorage.getItem('mh_volume') !== null ? savedVol : 0.8);
    }

    function getVolFromEvent(x) {
      const r = document.getElementById('volMeter').getBoundingClientRect();
      return Math.max(0, Math.min(1, (x - r.left) / r.width));
    }
    document.getElementById('volMeter').addEventListener('mousedown', (e) => { isDraggingVol = true; setVolume(getVolFromEvent(e.clientX)); });
    window.addEventListener('mousemove', (e) => {
      if (isDraggingWave) { const r = getWaveRatio(e.clientX); updateWaveUI(r); if (audio.duration) audio.currentTime = r * audio.duration; }
      if (isDraggingVol) setVolume(getVolFromEvent(e.clientX));
    });
    window.addEventListener('mouseup', () => {
      if (isDraggingWave) syncDiscordRpc(true);
      isDraggingWave = false; isDraggingVol = false;
    });

    /* НАВИГАЦИЯ */
    function applyCollapsedStates() { ['recent', 'rec', 'popular'].forEach(k => document.getElementById(`sec-${k}`)?.classList.toggle('collapsed', !!collapsedSections[k])); }
    function toggleSection(k) { collapsedSections[k] = !collapsedSections[k]; saveStorage(); applyCollapsedStates(); }
    function toggleMoreMenu(e) { e.stopPropagation(); closeCtxMenu(); closeSleepMenu(); document.getElementById('nowMoreMenu').classList.toggle('open'); }
    function closeMoreMenu() { document.getElementById('nowMoreMenu').classList.remove('open'); }

    function setViewMode(mode) {
      viewMode = mode; localStorage.setItem('mh_view', mode);
      document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
      document.getElementById(`v-${mode}`).classList.add('active');
      ['recentList', 'recList', 'mainList', 'searchList'].forEach(id => {
        const el = document.getElementById(id); if (el) el.className = `tracks-container ${mode}`;
      });
    }

    function switchTab(tab) {
      recordingHotkey = null;
      const prevTab = activeMainTab;
activeMainTab = tab;
const sInp = document.getElementById('searchInput');
if (sInp) {
  if (tab === 'settings') {
    sInp.value = '';
    sInp.placeholder = 'Поиск по настройкам...';
    closeSearchHistory();
    filterSettings('');
  } else if (prevTab === 'settings') {
    sInp.value = '';
    sInp.placeholder = 'Поиск треков и исполнителей...';
    filterSettings('');
  }
}
      document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
      document.getElementById(`nav-${tab}`)?.classList.add('active');
      document.getElementById('homeView').style.display = tab === 'home' ? 'block' : 'none';
      document.getElementById('libraryView').style.display = tab === 'library' ? 'block' : 'none';
      document.getElementById('historyView').style.display = tab === 'history' ? 'block' : 'none';
      document.getElementById('statsView').style.display = tab === 'stats' ? 'block' : 'none';
      document.getElementById('settingsView').style.display = tab === 'settings' ? 'block' : 'none';
      document.getElementById('globalViewSwitcher').style.display = tab === 'home' ? 'flex' : 'none';

      if (tab === 'library') renderLibrary(); else activePlaylistIndex = null;
      if (tab === 'history') renderHistoryList();
      if (tab === 'stats') renderStats();
      if (tab === 'settings') { applySettings(); renderHotkeysEditor(); loadIntegrationsStatus(); }
      renderSidebarPlaylists();
    }

    function handleTopSearchInput() {
  if (activeMainTab === 'settings') filterSettings(document.getElementById('searchInput').value);
}

    function filterSettings(raw) {}

    function goHomeResetSearch() {
      toggleZenMode(false); closeSearchHistory();
      document.getElementById('searchInput').value = ''; isSearchMode = false;
      document.getElementById('homeSections').style.display = 'block';
      document.getElementById('searchResultsView').style.display = 'none';
      switchTab('home'); refreshVisibleLists();
    }

    function toggleZenMode(force = null) {
      const el = document.getElementById('zenOverlay');
      const next = force !== null ? force : !el.classList.contains('open');
      el.classList.toggle('open', next);
      document.getElementById('barExpandBtn')?.classList.toggle('active', next);
      if (next) renderPanels();
    }

    function switchPanelTab(tab) {
      activePanelTab = tab;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.ptab === tab));
      renderPanels();
    }

    /* ОЧЕРЕДЬ */
    function insertIntoQueue(track, atIdx = null) {
      if (atIdx === null || atIdx >= queue.length) queue.push({ ...track });
      else { queue.splice(atIdx, 0, { ...track }); if (atIdx <= currentIndex) currentIndex++; }
      if (!isShuffle) originalQueue = [...queue];
      saveSession(true); prefetchNext(); renderPanels();
      showToast(`В очереди: ${track.title}`);
    }
    function addToQueue(track) { insertIntoQueue(track, null); }
    function playNextInQueue(track) {
      if (!track) return;
      if (!queue.length) { startQueue([track], 0); return; }
      const targetIdx = currentIndex >= 0 ? currentIndex + 1 : 0;
      insertIntoQueue(track, targetIdx);
      showToast(`Следующим: ${track.title}`);
    }

    async function saveQueueAsPlaylist() {
      if (!queue.length) { showToast('Очередь пуста'); return; }
      const name = await openInputModal('Сохранить очередь как плейлист', 'Очередь Dusk', 'Название плейлиста');
      if (!name || !name.trim()) return;
      playlists.push({ name: name.trim(), tracks: queue.map(t => ({ ...t })) });
      deduplicateAllPlaylists(); saveStorage(); renderSidebarPlaylists();
      showToast(`Создан плейлист «${name.trim()}»`);
    }

    async function deleteLocalFileFromDisk(track) {
      if (!track || !track.local_file) return;
      const ok = await openConfirmModal('Удалить локальный файл?', `Файл «${track.title}» будет удалён с диска и убран из всех плейлистов.`, 'Удалить');
      if (!ok) return;
      try {
        await fetch(`/api/local/file/${encodeURIComponent(track.local_file)}`, { method: 'DELETE' });
      } catch {}
      favorites = favorites.filter(f => f.local_file !== track.local_file);
      playlists.forEach(pl => { pl.tracks = (pl.tracks || []).filter(t => t.local_file !== track.local_file); });
      historyTracks = historyTracks.filter(h => h.local_file !== track.local_file);
      saveStorage(); renderSidebarPlaylists(); refreshVisibleLists();
      showToast('Локальный файл удалён');
    }

    function removeFromQueue(idx, e = null) {
      if (e) e.stopPropagation();
      if (idx < 0 || idx >= queue.length) return;
      const [removed] = queue.splice(idx, 1);
      if (!isShuffle) originalQueue = [...queue];
      if (idx < currentIndex) currentIndex--;
      else if (idx === currentIndex) {
        if (!queue.length) currentIndex = -1;
        else { currentIndex = Math.min(idx, queue.length - 1); playTrack(queue[currentIndex]); return; }
      }
      saveSession(true); prefetchNext(); renderPanels();
      showToast(`Убрано из очереди: ${removed.title}`, 'Отменить', () => {
        queue.splice(Math.min(idx, queue.length), 0, removed);
        if (idx <= currentIndex) currentIndex++;
        if (!isShuffle) originalQueue = [...queue];
        saveSession(true); prefetchNext(); renderPanels();
      });
    }

    function moveQueueItem(fromIdx, toIdx) {
      if (fromIdx === toIdx || fromIdx === null || toIdx === null) return;
      const [moved] = queue.splice(fromIdx, 1); queue.splice(toIdx, 0, moved);
      if (currentIndex === fromIdx) currentIndex = toIdx;
      else if (fromIdx < currentIndex && toIdx >= currentIndex) currentIndex--;
      else if (fromIdx > currentIndex && toIdx <= currentIndex) currentIndex++;
      if (!isShuffle) originalQueue = [...queue];
      saveSession(true); prefetchNext(); renderPanels();
    }

    function toggleShuffle() {
      isShuffle = !isShuffle;
      document.getElementById('shuffleBtn').classList.toggle('active', isShuffle);
      if (queue.length > 1) {
        if (isShuffle) {
          originalQueue = [...queue];
          const cur = currentIndex >= 0 ? queue[currentIndex] : null;
          const rest = queue.filter((_, i) => i !== currentIndex);
          for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
          queue = cur ? [cur, ...rest] : rest; currentIndex = cur ? 0 : -1;
        } else if (originalQueue.length) {
          queue = [...originalQueue];
          currentIndex = currentTrack ? queue.findIndex(t => isSameTrack(t, currentTrack)) : -1;
          if (currentIndex < 0 && queue.length) currentIndex = 0;
        }
        saveSession(true); prefetchNext(); renderPanels();
      }
    }

    function attachQueueDropTarget(el) {
      el.addEventListener('dragover', (e) => { if (activePanelTab === 'queue' && draggedTrack) { e.preventDefault(); el.classList.add('queue-drop-active'); } });
      el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('queue-drop-active'); });
      el.addEventListener('drop', (e) => {
        el.classList.remove('queue-drop-active');
        if (activePanelTab === 'queue' && draggedTrack && !e.target.closest('.upnext-item')) { e.preventDefault(); insertIntoQueue(draggedTrack, null); draggedTrack = null; }
      });
    }
    attachQueueDropTarget(document.getElementById('panelBody'));
    attachQueueDropTarget(document.getElementById('zenPanelBody'));

    /* ТЕКСТ ПЕСНИ + СДВИГ ТАЙМИНГА */
    function parseLRC(lrcText) {
      const lines = [], regex = /\[(\d{2}):(\d{2})(?:\.(\d{2,3}))?\](.*)/;
      lrcText.split('\n').forEach(line => {
        const m = line.match(regex); if (!m) return;
        const t = parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + (m[3] ? parseInt(m[3].padEnd(3, '0'), 10) / 1000 : 0);
        const text = m[4].trim();
        if (text) lines.push({ time: t, text });
      });
      return lines;
    }

    function getCurrentLyricOffset() {
      return lyricsTrackKey ? (Number(lyricOffsets[lyricsTrackKey]) || 0) : 0;
    }

    function shiftLyricOffset(delta) {
      if (!lyricsTrackKey) return;
      const next = delta === 0 ? 0 : Math.round((getCurrentLyricOffset() + delta) * 10) / 10;
      if (next === 0) delete lyricOffsets[lyricsTrackKey];
      else lyricOffsets[lyricsTrackKey] = next;
      saveStorage();
      document.querySelectorAll('.lyric-offset-val').forEach(el => {
        el.innerText = `Сдвиг: ${next > 0 ? '+' : ''}${next.toFixed(1)}с`;
      });
      activeLyricIdx = -1;
      syncLyricsHighlight();
    }

    async function ensureLyricsLoaded() {
      if (!currentTrack) return;
      const key = `${currentTrack.title}__${currentTrack.artist}`;
      if (lyricsTrackKey === key) return;
      const params = new URLSearchParams({ title: currentTrack.title || '', artist: currentTrack.artist || '' });
      if (currentTrack.id) params.set('video_id', currentTrack.id);
      const dur = audio.duration || parseDurationSec(currentTrack.duration);
      if (dur > 0) params.set('duration', String(Math.round(dur)));

      const res = await fetch(`/api/lyrics?${params.toString()}`);
      const data = await res.json();
      lyricsTrackKey = key;
      lyricsCandidates = Array.isArray(data.candidates) ? data.candidates : [];
      lyricsCandidateIdx = 0;
      syncedLines = data.synced ? parseLRC(data.synced) : [];
      plainLyrics = data.plain || null;
      activeLyricIdx = -1; lyricsManualScroll = false; clearTimeout(lyricsResumeTimer);
    }

    function switchLyricsCandidate(delta) {
      if (lyricsCandidates.length <= 1) return;
      lyricsCandidateIdx = (lyricsCandidateIdx + delta + lyricsCandidates.length) % lyricsCandidates.length;
      const cand = lyricsCandidates[lyricsCandidateIdx];
      syncedLines = cand?.synced ? parseLRC(cand.synced) : [];
      plainLyrics = cand?.plain || plainLyrics;
      activeLyricIdx = -1;
      lyricsManualScroll = false;
      renderPanels();
    }

    function mountLyricsInto(container) {
      container.innerHTML = '';
      if (!currentTrack) { container.innerHTML = '<div class="empty-msg">Включите трек, чтобы увидеть текст</div>'; return; }
      if (syncedLines.length) {
        const off = getCurrentLyricOffset();
        const bar = document.createElement('div');
        bar.className = 'lyric-sync-bar';
        const candControls = lyricsCandidates.length > 1
          ? `<div class="lyric-sync-btns" title="${escapeHtml(lyricsCandidates[lyricsCandidateIdx]?.label || '')}">
               <button class="sync-btn" onclick="switchLyricsCandidate(-1)" title="Предыдущий вариант">‹</button>
               <span style="font-size:11px;color:var(--muted);padding:0 3px;">${lyricsCandidateIdx + 1}/${lyricsCandidates.length}</span>
               <button class="sync-btn" onclick="switchLyricsCandidate(1)" title="Другой вариант текста">›</button>
             </div>`
          : '';
        bar.innerHTML = `
          <span class="lyric-offset-val">Сдвиг: ${off > 0 ? '+' : ''}${off.toFixed(1)}с</span>
          ${candControls}
          <div class="lyric-sync-btns">
            <button class="sync-btn" onclick="shiftLyricOffset(-0.5)" title="Текст позже (-0.5с)">-0.5с</button>
            <button class="sync-btn" onclick="shiftLyricOffset(0.5)" title="Текст раньше (+0.5с)">+0.5с</button>
            <button class="sync-btn" onclick="shiftLyricOffset(0)" title="Сбросить сдвиг">0</button>
            <button class="sync-btn" onclick="toggleLyricsFont()" title="Размер шрифта текста">Aa</button>
            <button class="sync-btn" onclick="copyAllLyrics()" title="Копировать весь текст">Коп.</button>
          </div>
        `;
        container.appendChild(bar);

        const wrap = document.createElement('div'); wrap.className = 'synced-lyrics';
        syncedLines.forEach(line => {
          const p = document.createElement('div'); p.className = 'lyric-line'; p.innerText = line.text;
          p.onclick = () => {
            lyricsManualScroll = false; clearTimeout(lyricsResumeTimer);
            audio.currentTime = Math.max(0, line.time - getCurrentLyricOffset());
          };
          wrap.appendChild(p);
        });
        container.appendChild(wrap); activeLyricIdx = -1; syncLyricsHighlight();
      } else if (plainLyrics) {
        container.innerHTML = `
          <div class="lyric-sync-bar" style="justify-content:flex-end;">
            <div class="lyric-sync-btns">
              <button class="sync-btn" onclick="toggleLyricsFont()" title="Размер шрифта текста">Aa</button>
              <button class="sync-btn" onclick="copyAllLyrics()" title="Копировать весь текст">Коп.</button>
            </div>
          </div>
          <div class="plain-lyrics"></div>`;
        container.querySelector('.plain-lyrics').innerText = plainLyrics;
      } else container.innerHTML = '<div class="empty-msg">Текст для этого трека не найден</div>';
    }

    function toggleLyricsFont() {
      const lg = document.body.classList.toggle('lyrics-font-lg');
      localStorage.setItem('mh_lyrics_lg', lg ? '1' : '0');
    }
    if (localStorage.getItem('mh_lyrics_lg') === '1') document.body.classList.add('lyrics-font-lg');

    function copyAllLyrics() {
      const text = syncedLines.length ? syncedLines.map(l => l.text).join('\n') : (plainLyrics || '');
      if (!text) return;
      copyText(text, 'Текст скопирован');
    }

    function scrollLyricsContainer(container, force = false) {
      if (lyricsManualScroll && !force) return;
      const nodes = container.querySelectorAll('.lyric-line');
      if (activeLyricIdx >= 0 && nodes[activeLyricIdx]) {
        isAutoScrollingLyrics = true;
        nodes[activeLyricIdx].scrollIntoView({ behavior: 'smooth', block: 'center' });
        clearTimeout(scrollLyricsContainer._t);
        scrollLyricsContainer._t = setTimeout(() => { isAutoScrollingLyrics = false; }, 650);
      }
    }

    function pauseLyricsAutoScroll() {
      if (!syncedLines.length || activePanelTab !== 'lyrics') return;
      lyricsManualScroll = true; clearTimeout(lyricsResumeTimer);
      lyricsResumeTimer = setTimeout(() => {
        lyricsManualScroll = false;
        [document.getElementById('panelBody'), document.getElementById('zenPanelBody')].forEach(c => scrollLyricsContainer(c, true));
      }, (settings.lyricDelay || 10) * 1000);
    }

    ['panelBody', 'zenPanelBody'].forEach(id => {
      const el = document.getElementById(id);
      el.addEventListener('wheel', pauseLyricsAutoScroll, { passive: true });
      el.addEventListener('touchmove', pauseLyricsAutoScroll, { passive: true });
      el.addEventListener('scroll', () => { if (!isAutoScrollingLyrics) pauseLyricsAutoScroll(); }, { passive: true });
    });

    function syncLyricsHighlight() {
      if (!syncedLines.length || activePanelTab !== 'lyrics') return;
      const t = audio.currentTime + 0.2 + getCurrentLyricOffset();
      let idx = -1;
      for (let i = 0; i < syncedLines.length; i++) { if (syncedLines[i].time <= t) idx = i; else break; }
      if (idx === activeLyricIdx) return;
      activeLyricIdx = idx;
      [document.getElementById('panelBody'), document.getElementById('zenPanelBody')].forEach(cont => {
        const nodes = cont.querySelectorAll('.lyric-line'); if (!nodes.length) return;
        nodes.forEach((el, i) => { el.classList.toggle('active', i === idx); el.classList.toggle('past', i < idx); });
        scrollLyricsContainer(cont, false);
      });
    }

    async function renderTabInto(body) {
      body.classList.toggle('lyrics-mode', activePanelTab === 'lyrics');
      if (activePanelTab === 'queue') {
        body.innerHTML = '';
        if (!queue.length) { body.innerHTML = '<div class="empty-msg">Очередь пуста • перетащите трек сюда</div>'; return; }
        queue.forEach((t, i) => {
          const el = document.createElement('div');
          el.className = `upnext-item ${i === currentIndex ? 'active' : ''}`;
          el.draggable = true; el.dataset.ctx = 'queue'; el.dataset.qIdx = i;
          el.innerHTML = `
            <div class="drag-handle" title="Перетащить">
              <svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.5" fill="currentColor"/><circle cx="15" cy="6" r="1.5" fill="currentColor"/><circle cx="9" cy="12" r="1.5" fill="currentColor"/><circle cx="15" cy="12" r="1.5" fill="currentColor"/><circle cx="9" cy="18" r="1.5" fill="currentColor"/><circle cx="15" cy="18" r="1.5" fill="currentColor"/></svg>
            </div>
            <img src="${escapeHtml(t.cover || COVER_PLACEHOLDER)}" draggable="false" />
            <div class="upnext-meta"><div class="upnext-t">${escapeHtml(t.title)}</div><div class="upnext-a">${escapeHtml(t.artist)}</div></div>
            <button class="q-del-btn" title="Удалить"><svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
          `;
          setCoverImg(el.querySelector('img'), t.cover);
          el.querySelector('.q-del-btn').onclick = (e) => removeFromQueue(i, e);
          el.onclick = () => { currentIndex = i; playTrack(queue[i]); };
          el.addEventListener('dragstart', (e) => { dragSrcIndex = i; draggedTrack = null; dragPlSrcIdx = null; el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; setCustomDragGhost(e, t); });
          el.addEventListener('dragend', () => { dragSrcIndex = null; el.classList.remove('dragging'); document.querySelectorAll('.upnext-item').forEach(n => n.classList.remove('drag-over')); });
          el.addEventListener('dragover', (e) => { if (dragSrcIndex !== null || draggedTrack) { e.preventDefault(); el.classList.add('drag-over'); } });
          el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
          el.addEventListener('drop', (e) => {
            e.preventDefault(); e.stopPropagation(); el.classList.remove('drag-over'); body.classList.remove('queue-drop-active');
            if (dragSrcIndex !== null) moveQueueItem(dragSrcIndex, i);
            else if (draggedTrack) { insertIntoQueue(draggedTrack, i); draggedTrack = null; }
          });
          body.appendChild(el);
        });
      } else if (activePanelTab === 'lyrics') {
        if (!currentTrack) { body.innerHTML = '<div class="empty-msg">Включите трек</div>'; return; }
        if (lyricsTrackKey !== `${currentTrack.title}__${currentTrack.artist}`) {
          body.innerHTML = '<div class="empty-msg">Поиск текста...</div>';
          await ensureLyricsLoaded();
          if (activePanelTab !== 'lyrics') return;
        }
        mountLyricsInto(body);
      } else if (activePanelTab === 'related') {
        body.innerHTML = '';
        if (!recTracks.length) { body.innerHTML = '<div class="empty-msg">Похожие появятся после запуска песни</div>'; return; }
        recTracks.forEach((t, i) => {
          const el = document.createElement('div');
          el.className = 'upnext-item'; el.draggable = true; el.dataset.ctx = 'track'; el._trackObj = t;
          el.innerHTML = `<img src="${escapeHtml(t.cover || COVER_PLACEHOLDER)}" draggable="false" /><div class="upnext-meta"><div class="upnext-t">${escapeHtml(t.title)}</div><div class="upnext-a">${escapeHtml(t.artist)}</div></div>`;
          setCoverImg(el.querySelector('img'), t.cover);
          el.onclick = () => startQueue(recTracks, i);
          el.addEventListener('dragstart', (e) => { draggedTrack = t; dragSrcIndex = null; dragPlSrcIdx = null; setCustomDragGhost(e, t); });
          el.addEventListener('dragend', () => { draggedTrack = null; });
          body.appendChild(el);
        });
      }
    }

    async function renderPanels() {
      document.querySelectorAll('.upnext-cnt').forEach(el => el.innerText = queue.length);
      if (settings.playerLayout === 'sidebar' && settings.rightOpen) {
        await renderTabInto(document.getElementById('panelBody'));
      }
      if (document.getElementById('zenOverlay').classList.contains('open') && settings.zenLayout !== 'cover') {
        await renderTabInto(document.getElementById('zenPanelBody'));
      }
    }

    async function startTrackRadio(track, e = null, appendOnly = false) {
      if (e) e.stopPropagation(); if (!track) return false;
      if (!appendOnly) showToast(`Запуск радио: ${track.title}`);
      const params = new URLSearchParams();
      if (track.id) params.set('video_id', track.id);
      else params.set('query', `${track.artist} - ${track.title}`);

      try {
        const res = await fetch(`/api/radio?${params.toString()}`);
        const data = await res.json();
        const radioTracks = (data.tracks || []).filter(t =>
          !blockedArtists.includes(t.artist) && !isSameTrack(t, track) && (!appendOnly || !queue.some(q => isSameTrack(q, t)))
        );
        if (!radioTracks.length) { if (!appendOnly) showToast('Не удалось подобрать треки'); return false; }

        if (appendOnly) {
          queue.push(...radioTracks); if (!isShuffle) originalQueue = [...queue];
          currentIndex++; await playTrack(queue[currentIndex]);
          showToast('Авто-радио: добавлены похожие треки'); return true;
        }
        const isSame = isSameTrack(currentTrack, track);
        queue = [track, ...radioTracks]; originalQueue = [...queue]; currentIndex = 0;
        if (!isSame) await playTrack(track);
        else { saveSession(true); prefetchNext(); renderPanels(); }
        showToast(`Радио готово: ${radioTracks.length} треков`); return true;
      } catch { if (!appendOnly) showToast('Ошибка радио'); return false; }
    }

    function setSpeed(rate) {
      currentSpeed = rate;
      audio.playbackRate = rate;
      updatePitchUI();
      const xMap = { 0.75: 0, 0.85: 48, 1: 96, 1.25: 144, 1.5: 192 };
      const x = xMap[rate] ?? 96;
      document.querySelectorAll('.speed-opt').forEach(b => b.classList.toggle('active', Number(b.dataset.spd) === rate));
      ['speedThumb', 'zenSpeedThumb'].forEach(id => { const el = document.getElementById(id); if (el) el.style.transform = `translateX(${x}px)`; });
    }

    function isLiked(t) { return t && favorites.some(f => isSameTrack(f, t)); }
    function toggleLike(track, e = null) {
      if (e) e.stopPropagation();
      const idx = favorites.findIndex(f => isSameTrack(f, track));
      if (idx >= 0) favorites.splice(idx, 1);
      else { favorites.unshift({ ...track }); updateRecommendations(track); }
      saveStorage(); updateNowLikeUI(); renderSidebarPlaylists(); refreshVisibleLists();
    }
    function toggleCurrentLike() { if (currentTrack) toggleLike(currentTrack); }
    function updateNowLikeUI() {
      const liked = isLiked(currentTrack);
      ['nowLikeBtn', 'rpLikeBtn', 'zenLikeBtn', 'miniLikeBtn'].forEach(id => document.getElementById(id)?.classList.toggle('liked', liked));
    }

    function hideArtist(artist) {
      if (!blockedArtists.includes(artist)) { blockedArtists.push(artist); saveStorage(); }
      popularTracks = popularTracks.filter(t => t.artist !== artist);
      recTracks = recTracks.filter(t => t.artist !== artist);
      refreshVisibleLists(); showToast(`Артист скрыт: ${artist}`);
    }

    function addToHistory(track) {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      historyTracks = historyTracks.filter(r => !isSameTrack(r, track));
      historyTracks.unshift({ ...track, playedAt: timeStr });
      if (historyTracks.length > 100) historyTracks = historyTracks.slice(0, 100);
      saveStorage();
    }

    function renderHistoryList() {
      const q = (document.getElementById('histFilterInput')?.value || '').trim().toLowerCase();
      const filtered = q ? historyTracks.filter(t => (t.title + ' ' + t.artist).toLowerCase().includes(q)) : historyTracks;
      renderTracks('historyList', filtered, false, true);
    }
    async function clearHistory() {
      const ok = await openConfirmModal('Очистить историю?', 'Вся история прослушиваний будет удалена.', 'Очистить');
      if (!ok) return;
      historyTracks = []; saveStorage(); renderHistoryList(); refreshVisibleLists(); showToast('История очищена');
    }

    function renderTracks(containerId, tracks, isPlaylistRemovable = false, showPlayedAt = false) {
      const box = document.getElementById(containerId); box.innerHTML = '';
      if (!tracks || !tracks.length) { box.innerHTML = '<div class="empty-msg">Список пуст</div>'; return; }

      const canReorderPlaylist = isPlaylistRemovable && playlistSort === 'default' && !(document.getElementById('plFilterInput')?.value || '').trim();
      tracks.forEach((t, idx) => {
        const playing = isSameTrack(currentTrack, t), liked = isLiked(t);
        const srcClass = t.source === 'SoundCloud' ? 'sc' : (t.source === 'Spotify' ? 'sp' : '');
        const row = document.createElement('div');
        row.className = `track ${playing ? 'playing' : ''}`;
        row.draggable = true; row.dataset.ctx = 'track';
        if (isPlaylistRemovable) row.dataset.plRemovable = '1';
        row._trackObj = t;

        const numHtml = playing ? '<div class="eq-bars"><span></span><span></span><span></span></div>' : (idx + 1);
        const isOfflineReady = Boolean(t.local_file || t.local_path || offlineCache[getCacheKey(t)]);
        const offlineBadge = isOfflineReady
          ? '<span class="t-offline-dot" title="Доступно офлайн"><svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg></span>'
          : '';
        row.innerHTML = `
          <div class="t-num">${numHtml}</div>
          <img class="t-cover" src="${escapeHtml(t.cover || COVER_PLACEHOLDER)}" draggable="false" />
          <div class="t-info"><div class="t-title" style="display:flex;align-items:center;"><span>${escapeHtml(t.title)}</span>${offlineBadge}</div><div class="t-artist">${escapeHtml(t.artist)}</div></div>
          <div class="t-src ${srcClass}">${escapeHtml(t.source)}</div>
          <div class="t-dur">${escapeHtml(showPlayedAt && t.playedAt ? t.playedAt : (t.duration || ''))}</div>
          <div class="t-actions">
            <button class="icon-btn ${liked ? 'liked' : ''}" data-act="like" title="В любимое">
              <svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
            </button>
          </div>
        `;
        setCoverImg(row.querySelector('.t-cover'), t.cover);
        row.querySelector('[data-act="like"]').onclick = (e) => toggleLike(t, e);
        row.onclick = () => startQueue(tracks, idx);
        row.addEventListener('dragstart', (e) => { draggedTrack = t; dragSrcIndex = null; dragPlSrcIdx = canReorderPlaylist ? idx : null; e.dataTransfer.effectAllowed = 'copyMove'; setCustomDragGhost(e, t); });
        row.addEventListener('dragend', () => { draggedTrack = null; dragPlSrcIdx = null; box.querySelectorAll('.track').forEach(n => n.classList.remove('drag-over')); });
        if (canReorderPlaylist) {
          row.addEventListener('dragover', (e) => { if (dragPlSrcIdx !== null) { e.preventDefault(); row.classList.add('drag-over'); } });
          row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
          row.addEventListener('drop', (e) => { if (dragPlSrcIdx !== null) { e.preventDefault(); row.classList.remove('drag-over'); reorderPlaylistTrack(activePlaylistIndex, dragPlSrcIdx, idx); } });
        }
        box.appendChild(row);
      });
    }

    function refreshVisibleLists() {
      const recentSlice = historyTracks.slice(0, 10);
      if (recentSlice.length) {
        document.getElementById('sec-recent').style.display = 'block';
        document.getElementById('recentCount').innerText = recentSlice.length;
        renderTracks('recentList', recentSlice);
      } else document.getElementById('sec-recent').style.display = 'none';

      if (recTracks.length) {
        document.getElementById('sec-rec').style.display = 'block';
        document.getElementById('recCount').innerText = recTracks.length;
        renderTracks('recList', recTracks);
      } else document.getElementById('sec-rec').style.display = 'none';

      document.getElementById('popularCount').innerText = popularTracks.length;
      renderTracks('mainList', popularTracks);
      if (isSearchMode) renderTracks('searchList', searchResults);
      if (document.getElementById('playlistDetail').style.display === 'block' && activePlaylistIndex !== null) openPlaylistDetail(activePlaylistIndex);
      if (document.getElementById('historyView').style.display === 'block') renderHistoryList();
      if (activePanelTab === 'queue') renderPanels();
      applyCollapsedStates();
    }

    async function startQueue(list, index) {
      originalQueue = [...list];
      if (isShuffle && list.length > 1) {
        const chosen = list[index], rest = list.filter((_, i) => i !== index);
        for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
        queue = [chosen, ...rest]; currentIndex = 0;
      } else { queue = [...list]; currentIndex = index; }
      await playTrack(queue[currentIndex]);
    }

    function buildStreamParams(t, force = false) {
      const fb = encodeURIComponent(`${t.artist || ''} - ${t.title || ''}`);
      const f = force ? '&force=1' : '';
      if (t.sc_url) return `sc_url=${encodeURIComponent(t.sc_url)}&fallback_query=${fb}${f}`;
      if (t.id) return `video_id=${encodeURIComponent(t.id)}&fallback_query=${fb}${f}`;
      return `query=${fb}${f}`;
    }

    function prefetchNext() {
      if (queue.length <= 1 || currentIndex < 0) return;
      const nextT = queue[(currentIndex + 1) % queue.length];
      if (nextT) fetch(`/api/stream?${buildStreamParams(nextT)}`).catch(() => {});
    }

    function updateMediaSession(track) {
      if (!('mediaSession' in navigator)) return;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title, artist: track.artist, album: 'Dusk',
        artwork: track.cover ? [{ src: track.cover, sizes: '512x512', type: 'image/jpeg' }] : []
      });
      navigator.mediaSession.setActionHandler('play', () => togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => togglePlay());
      navigator.mediaSession.setActionHandler('previoustrack', () => prevTrack());
      navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack());
      navigator.mediaSession.setActionHandler('seekbackward', () => { audio.currentTime = Math.max(0, audio.currentTime - 5); });
      navigator.mediaSession.setActionHandler('seekforward', () => { if (audio.duration) audio.currentTime = Math.min(audio.duration, audio.currentTime + 5); });
      try {
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (details.seekTime != null && audio.duration) audio.currentTime = details.seekTime;
        });
      } catch {}
    }

    function setLoadingState(loading) {
      const btn = document.getElementById('playPauseBtn');
      btn.classList.toggle('loading', loading);
      if (loading) document.getElementById('playIcon').innerHTML = '<circle cx="12" cy="12" r="9" stroke-dasharray="32" stroke-dashoffset="12"/>';
    }

    function fadeVolumeTo(goal, durationMs = 450) {
      clearInterval(fadeTimer);
      const steps = Math.max(6, Math.round(durationMs / 25));
      const start = audio.volume;
      let i = 0;
      return new Promise(resolve => {
        fadeTimer = setInterval(() => {
          i++;
          audio.volume = Math.max(0, Math.min(1, start + ((goal - start) * i) / steps));
          if (i >= steps) { clearInterval(fadeTimer); audio.volume = goal; resolve(); }
        }, 25);
      });
    }

    let _playToken = 0;
    let _streamAbort = null;

    async function playTrack(track, seekTo = 0, retryCount = 0, tokenOverride = null) {
      const myToken = tokenOverride ?? (++_playToken);
      if (_streamAbort) { try { _streamAbort.abort(); } catch {} _streamAbort = null; }
      clearInterval(fadeTimer); pendingResumeTime = 0;

      if (retryCount === 0 && settings.crossfade && !audio.paused && audio.src) {
        const outMs = Math.min(700, Math.round((settings.crossfadeSec || 3) * 140));
        await fadeVolumeTo(0, outMs);
        if (myToken !== _playToken) return;
      }

      const nowArtistEl = document.getElementById('nowArtist');
      const cachedFile = (!track.local_file && !track.local_path) ? offlineCache[getCacheKey(track)] : null;
      try {
        currentTrack = track;
        lyricsTrackKey = null; syncedLines = []; plainLyrics = null; activeLyricIdx = -1;
        lyricsManualScroll = false; clearTimeout(lyricsResumeTimer);

        initWaveSeek(`${track.title}_${track.artist}`);

        ['nowTitle', 'rpTitle', 'zenTitle', 'miniTitle'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.innerText = track.title || '';
        });
        ['rpArtist', 'zenArtist', 'miniArtist'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.innerText = track.artist || '';
        });
        if (nowArtistEl) {
          nowArtistEl.innerText = 'Загрузка...';
          nowArtistEl.title = 'Найти треки исполнителя';
        }
        ['nowCover', 'rpCover', 'zenCover', 'miniCover'].forEach(id => setCoverImg(document.getElementById(id), track.cover));
        if (track.cover) {
          setZenBackdrop(track.cover);
          if (settings.coverAccent) extractCoverColor(track.cover);
        } else {
          setZenBackdrop('');
        }

        if (!settings.keepSpeed) setSpeed(1.0);
        updateNowLikeUI(); refreshVisibleLists(); setLoadingState(true); saveSession(true);

        let directUrl = '';
        if (track.local_path) {
          directUrl = `/api/local/path?path=${encodeURIComponent(track.local_path)}`;
        } else if (track.local_file) {
          directUrl = `/api/local/file/${encodeURIComponent(track.local_file)}`;
        } else if (cachedFile) {
          directUrl = `/api/cache/file/${encodeURIComponent(cachedFile)}`;
        } else {
          const ctrl = new AbortController();
          _streamAbort = ctrl;
          const timer = setTimeout(() => ctrl.abort(), 16000);
          try {
            const res = await fetch(`/api/stream?${buildStreamParams(track, retryCount > 0)}`, { signal: ctrl.signal });
            const data = await res.json();
            if (!res.ok || !data.stream_url) throw new Error(data.detail || 'Нет потока');
            if (data.resolved_id && !track.id) track.id = data.resolved_id;
            directUrl = data.stream_url;
          } finally {
            clearTimeout(timer);
            if (_streamAbort === ctrl) _streamAbort = null;
          }
        }
        if (myToken !== _playToken) return;

        const needGraph = !!settings.eqEnabled || !!settings.liveVisualizer || !!settings.normalizeVolume;
        if (needGraph) initAudioGraph();
        const isLocal = Boolean(track.local_file || track.local_path);
        const useProxy = !isLocal && !cachedFile && (retryCount > 0 || !!audioCtx || needGraph);
        if (useProxy || isLocal || cachedFile) audio.crossOrigin = 'anonymous';
        else audio.removeAttribute('crossorigin');
        audio.src = useProxy ? `/api/audio_proxy?url=${encodeURIComponent(directUrl)}` : directUrl;
        audio.playbackRate = currentSpeed;
        updatePitchUI();
        audio.volume = settings.crossfade ? 0 : targetVolume;

        if (seekTo > 0) {
          audio.addEventListener('loadedmetadata', () => {
            if (audio.duration && seekTo < audio.duration - 2) audio.currentTime = seekTo;
          }, { once: true });
        }
        await Promise.race([
          audio.play(),
          new Promise((_, rej) => setTimeout(() => rej(new Error('Таймаут запуска аудио')), 15000))
        ]);
        if (myToken !== _playToken) return;

        if (settings.crossfade) {
          const inMs = Math.min(2500, Math.round((settings.crossfadeSec || 3) * 350));
          fadeVolumeTo(targetVolume, inMs);
        }

        addToHistory(track);
        recordTrackPlay(track);
        setLoadingState(false); setPlayIcon(true);
        if (nowArtistEl) nowArtistEl.innerText = track.artist;

        updateMediaSession(track); updateRecommendations(track); prefetchNext(); refreshVisibleLists(); renderPanels();
        syncDiscordRpc(true);
      } catch (err) {
        if (myToken !== _playToken || err?.name === 'AbortError') return;
        if (retryCount === 0 && !track.local_file && !track.local_path && !cachedFile) {
          return playTrack(track, seekTo, 1, myToken);
        }
        setLoadingState(false); setPlayIcon(false);
        if (nowArtistEl) {
          nowArtistEl.innerText = 'Ошибка загрузки';
          nowArtistEl.title = err?.message || 'Ошибка воспроизведения';
        }
        reportClientError('player', `${track.source || ''} | ${track.artist || ''} - ${track.title || ''} | id=${track.id || ''} | ${err?.message || 'Load error'}`);
      }
    }

    async function updateRecommendations(seedTrack) {
      if (!seedTrack) return;
      if (isSameTrack(lastSeed, seedTrack) && recTracks.length > 0) return;
      lastSeed = seedTrack; localStorage.setItem('mh_last_seed', JSON.stringify(seedTrack));

      const params = new URLSearchParams();
      if (seedTrack.id) params.set('video_id', seedTrack.id);
      if (seedTrack.artist) params.set('artist', seedTrack.artist);
      const res = await fetch(`/api/recommend?${params.toString()}`);
      const data = await res.json();
      const filtered = (data.tracks || []).filter(t =>
        !blockedArtists.includes(t.artist) && !isSameTrack(t, seedTrack) && !queue.some(q => isSameTrack(q, t))
      );

      if (filtered.length) {
        recTracks = filtered;
        document.getElementById('recTitle').innerText = `Похоже на ${seedTrack.artist}`;
        refreshVisibleLists();
        if (activePanelTab === 'related') renderPanels();
      }
    }

    /* БИБЛИОТЕКА */
    function renderLibrary() {
      activePlaylistIndex = null;
      document.getElementById('libOverview').style.display = 'block';
      document.getElementById('playlistDetail').style.display = 'none';
      const grid = document.getElementById('playlistsGrid'); grid.innerHTML = '';

      const addCard = (idx, title, count, isFav, plObj) => {
        const card = document.createElement('div');
        card.className = 'pl-card'; card.dataset.ctx = 'playlist'; card.dataset.plIdx = idx;
        card.innerHTML = `${buildPlaylistArtHTML(plObj, isFav)}<div class="pl-title">${escapeHtml(title)}</div><div class="pl-sub">Треков: ${count}</div>`;
        card.onclick = () => { document.getElementById('plFilterInput').value = ''; openPlaylistDetail(idx); };
        grid.appendChild(card);
      };
      addCard(-1, 'Любимые треки', favorites.length, true, null);
      playlists.forEach((pl, i) => addCard(i, pl.name, pl.tracks.length, false, pl));
      renderSidebarPlaylists();
    }

    function formatTotalDuration(tracks) {
      let totalSec = 0;
      (tracks || []).forEach(t => { totalSec += parseDurationSec(t.duration); });
      const count = (tracks || []).length;
      const isEn = (typeof ACTIVE_LANG !== 'undefined' && ACTIVE_LANG === 'en') || settings.lang === 'en';
      if (!totalSec) return isEn ? `Tracks: ${count}` : `Треков: ${count}`;
      const mins = Math.round(totalSec / 60);
      const hrs = Math.floor(mins / 60);
      const timeStr = isEn
        ? (hrs > 0 ? `${hrs}h ${mins % 60}m` : `${mins} min`)
        : (hrs > 0 ? `${hrs} ч ${mins % 60} м` : `${mins} мин`);
      return isEn ? `Tracks: ${count} • ${timeStr}` : `Треков: ${count} • ${timeStr}`;
    }

    function togglePlaylistOfflineFilter() {
      playlistOfflineOnly = !playlistOfflineOnly;
      document.getElementById('plOfflineOnlyBtn')?.classList.toggle('active', playlistOfflineOnly);
      if (activePlaylistIndex !== null) openPlaylistDetail(activePlaylistIndex);
    }

    function openPlaylistDetail(idx) {
      activePlaylistIndex = idx;
      const isFav = idx === -1;
      const raw = isFav ? favorites : (playlists[idx] ? playlists[idx].tracks : []);
      const q = (document.getElementById('plFilterInput')?.value || '').trim().toLowerCase();
      let list = q ? raw.filter(t => (t.title + ' ' + t.artist).toLowerCase().includes(q)) : [...raw];
      if (playlistOfflineOnly) list = list.filter(t => Boolean(t.local_file || t.local_path || offlineCache[getCacheKey(t)]));
      detailTracks = list;
      document.getElementById('plOfflineOnlyBtn')?.classList.toggle('active', playlistOfflineOnly);
      if (playlistSort === 'title') detailTracks.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
      else if (playlistSort === 'artist') detailTracks.sort((a, b) => (a.artist || '').localeCompare(b.artist || ''));

      document.getElementById('libOverview').style.display = 'none';
      document.getElementById('playlistDetail').style.display = 'block';
      document.getElementById('detailTitle').innerText = isFav ? 'Любимые треки' : playlists[idx].name;
      const metaEl = document.getElementById('detailMeta');
      if (metaEl) metaEl.innerText = formatTotalDuration(detailTracks);
      renderTracks('detailTracks', detailTracks, !isFav);
      renderSidebarPlaylists();
    }

    function playDetailList() { if (detailTracks.length) startQueue(detailTracks, 0); }
    function playDetailShuffled() {
      if (!detailTracks.length) return;
      const arr = [...detailTracks];
      for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
      startQueue(arr, 0);
    }

    function playLibraryMix() {
      const pool = [...favorites];
      playlists.forEach(pl => (pl.tracks || []).forEach(t => {
        if (!pool.some(ex => isSameTrack(ex, t))) pool.push(t);
      }));
      if (!pool.length) { showToast('Добавь треки в любимое или плейлисты'); return; }
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      startQueue(pool.slice(0, 60), 0);
      showToast(`Микс из библиотеки: ${Math.min(60, pool.length)} треков`);
    }

    async function createPlaylistPrompt() {
      const name = await openInputModal('Новый плейлист', '', 'Введите название...');
      if (!name || !name.trim()) return;
      playlists.push({ name: name.trim(), tracks: [] });
      saveStorage(); renderSidebarPlaylists();
      if (document.getElementById('libraryView').style.display === 'block') renderLibrary();
    }

    function openAddModal(track, e = null) {
      if (e) e.stopPropagation();
      trackToAdd = track;
      const list = document.getElementById('modalPlaylistList'); list.innerHTML = '';
      if (!playlists.length) list.innerHTML = '<div class="empty-msg" style="padding:8px 0">Плейлистов пока нет</div>';
      else playlists.forEach((pl, i) => {
        const exists = pl.tracks.some(ex => isSameTrack(ex, trackToAdd));
        const item = document.createElement('div');
        item.className = 'modal-item'; item.style.opacity = exists ? '0.55' : '1';
        item.innerHTML = `<span>${escapeHtml(pl.name)}</span><span style="opacity:0.75">${exists ? 'Добавлен' : pl.tracks.length}</span>`;
        item.onclick = () => { addTrackToPlaylist(i, trackToAdd); closeModal(); };
        list.appendChild(item);
      });
      document.getElementById('playlistModal').classList.add('open');
    }

    async function createPlaylistFromModal() {
      const name = await openInputModal('Новый плейлист', '', 'Введите название...');
      if (!name || !name.trim()) return;
      playlists.push({ name: name.trim(), tracks: trackToAdd ? [{ ...trackToAdd }] : [] });
      saveStorage(); closeModal(); renderSidebarPlaylists();
      showToast(`Создан плейлист «${name.trim()}»`);
    }
    function closeModal() { document.getElementById('playlistModal').classList.remove('open'); }

    /* УПРАВЛЕНИЕ ПЛЕЕРОМ */
    function setPlayIcon(playing) {
  const html = playing
    ? '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'
    : '<polygon points="5 3 19 12 5 21 5 3"/>';
  document.getElementById('playIcon').innerHTML = html;
  const mini = document.getElementById('miniPlayIcon');
  if (mini) mini.innerHTML = html;
}
    audio.addEventListener('play', () => {
      document.body.classList.add('is-playing'); setPlayIcon(true);
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
      syncDiscordRpc(true); startVisualizer();
    });
    audio.addEventListener('pause', () => {
      document.body.classList.remove('is-playing'); setPlayIcon(false); saveSession(true);
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
      syncDiscordRpc(true); cancelAnimationFrame(vizRaf);
    });

    function togglePlay() {
      if (!audio.src) { if (currentTrack) playTrack(currentTrack, pendingResumeTime); return; }
      clearInterval(fadeTimer);
      if (audio.paused) {
        audio.volume = 0; audio.play(); setPlayIcon(true);
        fadeVolumeTo(targetVolume, 180);
      } else {
        setPlayIcon(false);
        fadeVolumeTo(0, 180).then(() => { audio.pause(); audio.volume = targetVolume; });
      }
    }

    async function nextTrack(fromAutoEnd = false) {
      if (!queue.length) return;
      if (currentIndex >= queue.length - 1) {
        if (settings.autoRadio && currentTrack) {
          if (await startTrackRadio(currentTrack, null, true)) return;
        }
        if (fromAutoEnd && repeatMode === 'off') {
          setPlayIcon(false);
          return;
        }
      }
      currentIndex = (currentIndex + 1) % queue.length;
      playTrack(queue[currentIndex]);
    }
    function prevTrack() {
      if (!queue.length) return;
      if (audio.currentTime > 3) { audio.currentTime = 0; return; }
      currentIndex = (currentIndex - 1 + queue.length) % queue.length;
      playTrack(queue[currentIndex]);
    }
    function applyRepeatUI() {
      const btn = document.getElementById('repeatBtn');
      audio.loop = repeatMode === 'one';
      if (!btn) return;
      btn.classList.toggle('active', repeatMode !== 'off');
      btn.classList.toggle('repeat-one', repeatMode === 'one');
      btn.title = repeatMode === 'one' ? 'Повтор: один трек' : (repeatMode === 'all' ? 'Повтор: вся очередь' : 'Повтор: выкл');
    }
    function toggleRepeat() {
      const order = ['off', 'all', 'one'];
      repeatMode = order[(order.indexOf(repeatMode) + 1) % order.length];
      localStorage.setItem('mh_repeat_mode', repeatMode);
      applyRepeatUI();
      showToast(repeatMode === 'one' ? 'Повтор одного трека' : (repeatMode === 'all' ? 'Повтор очереди' : 'Повтор выключен'));
    }

    function setVolume(v) {
      clearInterval(fadeTimer);
      const val = Math.max(0, Math.min(1, Number(v)));
      targetVolume = val; audio.volume = val;
      if (val > 0) lastVolume = val;
      try { localStorage.setItem('mh_volume', String(val)); } catch {}
      const steps = document.querySelectorAll('#volMeter .vol-step'), active = Math.round(val * VOL_STEPS);
      steps.forEach((s, i) => s.classList.toggle('on', i < active));
      document.getElementById('volIcon').innerHTML = val === 0
        ? '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>'
        : '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>';
    }
    function toggleMute() { targetVolume > 0 ? (lastVolume = targetVolume, setVolume(0)) : setVolume(lastVolume || 0.8); }
    function changeVolume(delta) { setVolume(targetVolume + delta); }

    function formatTime(sec) {
      if (!sec || isNaN(sec)) return '0:00';
      return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
    }

    audio.addEventListener('timeupdate', () => {
      if (!audio.duration || isDraggingWave) return;
      updateWaveUI(audio.currentTime / audio.duration);
      document.getElementById('curTime').innerText = formatTime(audio.currentTime);
      document.getElementById('totTime').innerText = formatTime(audio.duration);
      const nowMs = Date.now();
if (!audio.paused && lastStatTick > 0) {
  const dt = (nowMs - lastStatTick) / 1000;
  if (dt > 0 && dt < 2.5) {
    statsData.totalSec = (statsData.totalSec || 0) + dt;
    const todayKey = new Date().toISOString().slice(0, 10);
    if (!statsData.dailySec) statsData.dailySec = {};
    statsData.dailySec[todayKey] = (statsData.dailySec[todayKey] || 0) + dt;
  }
}
lastStatTick = nowMs;
      if ('mediaSession' in navigator && typeof navigator.mediaSession.setPositionState === 'function' && isFinite(audio.duration) && audio.duration > 0) {
        try {
          navigator.mediaSession.setPositionState({
            duration: audio.duration,
            playbackRate: audio.playbackRate || 1,
            position: Math.min(audio.currentTime || 0, audio.duration)
          });
        } catch {}
      }
      syncLyricsHighlight(); saveSession(false);
      if (!audio.paused && (!window._lastTrayProgressSync || nowMs - window._lastTrayProgressSync >= 1000)) {
        window._lastTrayProgressSync = nowMs;
        window.pushTrayWidgetState?.();
      }
    });

    audio.addEventListener('ended', () => {
      if (activeSleepMins === -1) { setSleepTimer(0); setPlayIcon(false); showToast('Остановлено в конце трека'); return; }
      if (repeatMode !== 'one') nextTrack(true);
    });

    /* ГОРЯЧИЕ КЛАВИШИ */
    document.addEventListener('keydown', (e) => {
      if (recordingHotkey) {
        e.preventDefault();
        if (e.code === 'Escape') { recordingHotkey = null; renderHotkeysEditor(); return; }
        const combo = eventToCombo(e); if (!combo) return;
        if (recordingHotkey.startsWith('global:')) {
  const isMediaKey = ['MediaPlayPause', 'MediaNextTrack', 'MediaPrevTrack', 'MediaStop'].includes(e.code);
  if (!isMediaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
    showToast('Для глобальной клавиши нужен Ctrl, Alt или Shift');
    return;
  }
  const gKey = recordingHotkey.slice(7);
  settings.globalHotkeys[gKey] = combo;
  recordingHotkey = null;
  saveStorage(); renderHotkeysEditor(); syncGlobalHotkeys();
  showToast(`Глобально: ${formatComboDisplay(combo)}`);
} else {
  settings.hotkeys[recordingHotkey] = combo; recordingHotkey = null;
  saveStorage(); renderHotkeysEditor(); showToast(`Назначено: ${formatComboDisplay(combo)}`);
}
        return;
      }

      if (e.code === 'Escape') {
        toggleZenMode(false); closeModal(); closeInputModal(null); closeConfirmModal(false); closeEqModal(); closeImportModal(); closeChangelogModal(); closeFeedbackModal();
        closeMoreMenu(); closeCtxMenu(); closeSleepMenu(); closeSearchHistory();
        return;
      }

      const combo = eventToCombo(e); if (!combo) return;
      const inInput = document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA');
      const hk = settings.hotkeys;

      if (combo === hk.search && (!inInput || e.ctrlKey || e.altKey || e.metaKey)) {
        e.preventDefault(); toggleZenMode(false);
        const inp = document.getElementById('searchInput'); inp.focus(); inp.select(); return;
      }
      if (inInput) return;

      if (combo === hk.playPause) { e.preventDefault(); togglePlay(); }
      else if (combo === hk.nextTrack) { e.preventDefault(); nextTrack(); }
      else if (combo === hk.prevTrack) { e.preventDefault(); prevTrack(); }
      else if (combo === hk.seekFwd && audio.duration) { e.preventDefault(); audio.currentTime = Math.min(audio.duration, audio.currentTime + 5); }
      else if (combo === hk.seekBack && audio.duration) { e.preventDefault(); audio.currentTime = Math.max(0, audio.currentTime - 5); }
      else if (combo === hk.mute) { e.preventDefault(); toggleMute(); }
      else if (combo === hk.duck) { e.preventDefault(); toggleDuck(); }
      else if (combo === hk.zen) { e.preventDefault(); toggleZenMode(); }
      else if (combo === hk.toggleRight) { e.preventDefault(); toggleRightPanel(); }
    });

async function handleLocalAudioFiles(e) {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  showToast(`Загрузка файлов (${files.length})...`);
  const added = [];
  for (const f of files) {
    try {
      const res = await fetch(`/api/local/upload?filename=${encodeURIComponent(f.name)}`, {
        method: 'POST', body: f
      });
      if (!res.ok) continue;
      const data = await res.json();
      const base = f.name.replace(/\.[^.]+$/, '');
      const parts = base.split(/\s+[-—–]\s+/);
      const fallbackArtist = parts.length > 1 ? parts[0].trim() : 'Локальный файл';
      const fallbackTitle = parts.length > 1 ? parts.slice(1).join(' - ').trim() : base.trim();
      added.push({
        id: null, sc_url: null, local_file: data.filename,
        title: data.title || fallbackTitle,
        artist: data.artist || fallbackArtist,
        duration: data.duration || '',
        cover: data.cover || '',
        source: 'Локальный'
      });
    } catch {}
  }
  e.target.value = '';
  if (!added.length) { showToast('Не удалось загрузить файлы'); return; }

  let targetIdx = (activePlaylistIndex !== null && activePlaylistIndex >= 0)
    ? activePlaylistIndex
    : playlists.findIndex(p => p.name === 'Локальные треки');
  if (targetIdx < 0) {
    playlists.push({ name: 'Локальные треки', tracks: [] });
    targetIdx = playlists.length - 1;
  }
  added.forEach(t => {
    if (!playlists[targetIdx].tracks.some(ex => isSameTrack(ex, t))) {
      playlists[targetIdx].tracks.push(t);
    }
  });
  saveStorage(); renderSidebarPlaylists();
  switchTab('library'); openPlaylistDetail(targetIdx);
  showToast(`Добавлено локальных треков: ${added.length}`);
}

function recordTrackPlay(track) {
  if (!track) return;
  statsData.totalPlays = (statsData.totalPlays || 0) + 1;
  const key = `${track.artist || ''}__${track.title || ''}`.toLowerCase();
  if (!statsData.tracks[key]) {
    statsData.tracks[key] = { ...track, count: 0 };
  }
  statsData.tracks[key].count++;
  statsData.tracks[key].cover = track.cover || statsData.tracks[key].cover;

  const mainArtist = (track.artist || 'Неизвестен').split(',')[0].trim();
  statsData.artists[mainArtist] = (statsData.artists[mainArtist] || 0) + 1;
  const srcName = track.source || 'YT Music';
  if (!statsData.sources) statsData.sources = {};
  statsData.sources[srcName] = (statsData.sources[srcName] || 0) + 1;
  lastStatTick = Date.now();
  saveStorage();
}

function renderStats() {
  const mins = Math.floor((statsData.totalSec || 0) / 60);
  const hrs = Math.floor(mins / 60);
  const timeText = hrs > 0 ? `${hrs} ч ${mins % 60} м` : `${mins} мин`;
  const uniqueTracks = Object.keys(statsData.tracks || {}).length;
  const uniqueArtists = Object.keys(statsData.artists || {}).length;

  const daily = statsData.dailySec || {};
  let streak = 0;
  const dCursor = new Date();
  for (let i = 0; i < 365; i++) {
    const key = dCursor.toISOString().slice(0, 10);
    if ((daily[key] || 0) >= 15) { streak++; dCursor.setDate(dCursor.getDate() - 1); }
    else if (i === 0) { dCursor.setDate(dCursor.getDate() - 1); }
    else break;
  }

  const isEn = (typeof ACTIVE_LANG !== 'undefined' && ACTIVE_LANG === 'en') || settings.lang === 'en';
  const streakText = isEn ? `${streak} ${streak === 1 ? 'day' : 'days'}` : `${streak} дн.`;
  const timeTextEn = hrs > 0 ? `${hrs}h ${mins % 60}m` : `${mins} min`;

  document.getElementById('statsSummary').innerHTML = `
    <div class="stat-card"><div class="stat-val">${isEn ? timeTextEn : timeText}</div><div class="stat-lbl">Время прослушивания</div></div>
    <div class="stat-card"><div class="stat-val">${statsData.totalPlays || 0}</div><div class="stat-lbl">Запусков треков</div></div>
    <div class="stat-card"><div class="stat-val">${uniqueTracks}</div><div class="stat-lbl">Уникальных треков</div></div>
    <div class="stat-card"><div class="stat-val">${streakText}</div><div class="stat-lbl">Стрик прослушиваний</div></div>
  `;

  const chartBox = document.getElementById('statsDailyChart');
  if (chartBox) {
    chartBox.innerHTML = '';
    const days = [];
    const dayNames = isEn ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const minSuffix = isEn ? 'm' : 'м';
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      days.push({ label: dayNames[d.getDay()], mins: Math.round((daily[key] || 0) / 60) });
    }
    const maxMins = Math.max(1, ...days.map(x => x.mins));
    days.forEach(d => {
      const col = document.createElement('div');
      col.className = 'stats-bar-col';
      const pct = Math.max(6, Math.round((d.mins / maxMins) * 100));
      col.innerHTML = `<div class="stats-bar-val">${d.mins ? d.mins + minSuffix : ''}</div><div class="stats-bar-fill" style="height:${pct}%"></div><div class="stats-bar-lbl">${d.label}</div>`;
      chartBox.appendChild(col);
    });
  }

  const srcBox = document.getElementById('statsSourcesBar');
  if (srcBox) {
    const entries = Object.entries(statsData.sources || {}).sort((a, b) => b[1] - a[1]);
    const totalSrc = entries.reduce((acc, e) => acc + e[1], 0);
    srcBox.innerHTML = entries.length ? '' : '<div class="empty-msg">Пока нет данных</div>';
    entries.forEach(([name, cnt]) => {
      const pct = totalSrc ? Math.round((cnt / totalSrc) * 100) : 0;
      const row = document.createElement('div');
      row.className = 'stats-src-row';
      row.innerHTML = `<div class="stats-src-head"><span>${escapeHtml(name)}</span><span>${pct}% (${cnt})</span></div><div class="stats-src-track"><div class="stats-src-fill" style="width:${pct}%"></div></div>`;
      srcBox.appendChild(row);
    });
  }

  const topTracks = Object.values(statsData.tracks || {}).sort((a, b) => b.count - a.count).slice(0, 10);
  const tBox = document.getElementById('statsTopTracks');
  tBox.innerHTML = topTracks.length ? '' : '<div class="empty-msg">Пока нет данных</div>';
  topTracks.forEach((t, i) => {
    const row = document.createElement('div'); row.className = 'stat-row';
    row.innerHTML = `<div class="stat-rank">${i + 1}</div><img src="${escapeHtml(t.cover || COVER_PLACEHOLDER)}" /><div class="stat-meta"><div class="stat-name">${escapeHtml(t.title)}</div><div class="stat-sub">${escapeHtml(t.artist)}</div></div><div class="stat-cnt">${t.count}×</div>`;
    setCoverImg(row.querySelector('img'), t.cover);
    row.onclick = () => startQueue(topTracks, i);
    tBox.appendChild(row);
  });

  const topArtists = Object.entries(statsData.artists || {}).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const aBox = document.getElementById('statsTopArtists');
  aBox.innerHTML = topArtists.length ? '' : '<div class="empty-msg">Пока нет данных</div>';
  topArtists.forEach(([name, cnt], i) => {
    const row = document.createElement('div'); row.className = 'stat-row';
    row.innerHTML = `<div class="stat-rank">${i + 1}</div><div class="stat-meta"><div class="stat-name">${escapeHtml(name)}</div></div><div class="stat-cnt">${cnt}×</div>`;
    row.onclick = () => { document.getElementById('searchInput').value = name; searchTracks(); };
    aBox.appendChild(row);
  });
}

async function resetStats() {
  const ok = await openConfirmModal('Сбросить статистику?', 'Вся статистика прослушиваний (время, топ треков и артистов) будет обнулена.', 'Сбросить');
  if (!ok) return;
  statsData = { totalSec: 0, totalPlays: 0, tracks: {}, artists: {}, dailySec: {}, sources: {} };
  saveStorage(); renderStats(); showToast('Статистика сброшена');
}

async function pickMusicFolder() {
  if (!window.pywebview?.api?.pick_music_folder) {
    showToast('Выбор папки доступен в окне приложения Dusk');
    return;
  }
  const folder = await window.pywebview.api.pick_music_folder();
  if (!folder) return;
  showToast('Сканирование папки...');
  try {
    const res = await fetch('/api/local/scan_folder', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'Ошибка сканирования');
    const tracks = data.tracks || [];
    if (!tracks.length) { showToast('В папке не найдено аудиофайлов'); return; }
    playlists.push({ name: data.folder_name || 'Локальная папка', tracks });
    deduplicateAllPlaylists(); saveStorage(); renderSidebarPlaylists();
    switchTab('library'); openPlaylistDetail(playlists.length - 1);
    showToast(`Добавлено из папки: ${tracks.length} треков`);
  } catch (err) {
    showToast(err?.message || 'Не удалось просканировать папку');
  }
}

function getCacheKey(t) {
  if (!t) return '';
  if (t.id) return `yt_${t.id}`;
  const raw = String(t.sc_url || `${t.artist || ''}_${t.title || ''}`).toLowerCase();
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) { h ^= raw.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `tr_${(h >>> 0).toString(36)}`;
}

async function loadOfflineCache() {
  try {
    const res = await fetch('/api/cache/list');
    const data = await res.json();
    offlineCache = data.files || {};
  } catch {}
}

async function downloadTrackOffline(track, silent = false) {
  if (!track || track.local_file) return false;
  const key = getCacheKey(track);
  if (offlineCache[key]) { if (!silent) showToast('Уже сохранено офлайн'); return true; }
  if (!silent) showToast(`Скачиваю офлайн: ${track.title}`);
  try {
    const res = await fetch('/api/cache/download', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cache_key: key,
        video_id: track.id || null,
        sc_url: track.sc_url || null,
        query: `${track.artist || ''} - ${track.title || ''}`
      })
    });
    const data = await res.json();
    if (!res.ok || !data.filename) throw new Error(data.detail || 'Ошибка');
    offlineCache[key] = data.filename;
    if (!silent) {
      showToast(`Сохранено офлайн: ${track.title}`);
      refreshVisibleLists();
      pruneOfflineCache(true);
    }
    return true;
  } catch {
    if (!silent) showToast(`Не удалось скачать: ${track.title}`);
    return false;
  }
}

async function removeTrackOffline(track) {
  const key = getCacheKey(track);
  await fetch(`/api/cache/item/${encodeURIComponent(key)}`, { method: 'DELETE' }).catch(() => {});
  delete offlineCache[key];
  refreshVisibleLists();
  loadCacheStats();
  showToast(`Удалено из офлайн-кэша: ${track.title}`);
}

async function pruneOfflineCache(silent = false) {
  const maxMb = Number(settings.cacheLimitMb ?? 500);
  if (!maxMb || maxMb <= 0) return;
  try {
    const res = await fetch('/api/cache/prune', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ max_mb: maxMb })
    });
    const data = await res.json();
    if (data.removed > 0) {
      await loadOfflineCache();
      refreshVisibleLists();
      if (!silent) showToast(`Автоочистка кэша: удалено ${data.removed}`);
    }
    loadCacheStats();
  } catch {}
}

function setCacheLimit(mb) {
  settings.cacheLimitMb = Number(mb) || 0;
  saveStorage(); applySettings();
  if (settings.cacheLimitMb > 0) pruneOfflineCache(false);
}

async function downloadPlaylistOffline() {
  const list = detailTracks.filter(t => !t.local_file && !offlineCache[getCacheKey(t)]);
  if (!list.length) { showToast('Все треки уже в офлайн-кэше'); return; }
  let ok = 0;
  for (let i = 0; i < list.length; i++) {
    showToast(`Офлайн-кэш: ${i + 1} / ${list.length}...`);
    if (await downloadTrackOffline(list[i], true)) ok++;
  }
  refreshVisibleLists();
  await pruneOfflineCache(true);
  showToast(`Сохранено офлайн: ${ok} из ${list.length}`);
}

async function clearOfflineCache() {
  const ok = await openConfirmModal('Очистить офлайн-кэш?', 'Все сохранённые офлайн треки будут удалены с диска.', 'Очистить');
  if (!ok) return;
  await fetch('/api/cache/clear', { method: 'DELETE' }).catch(() => {});
  offlineCache = {};
  refreshVisibleLists();
  showToast('Офлайн-кэш очищен');
}

async function toggleMiniMode(force = null) {
  const next = force !== null ? force : !isMiniMode;
  isMiniMode = next;
  document.body.classList.toggle('mini-mode', next);
  document.getElementById('miniPinBtn')?.classList.toggle('active', miniPinned);
  if (next) toggleZenMode(false);
  try { await window.pywebview?.api?.toggle_mini_mode(next, miniPinned, miniPos); } catch {}
}

function toggleMiniPin() {
  miniPinned = !miniPinned;
  localStorage.setItem('mh_mini_pinned', JSON.stringify(miniPinned));
  document.getElementById('miniPinBtn')?.classList.toggle('active', miniPinned);
  try { window.pywebview?.api?.set_mini_pinned(miniPinned); } catch {}
}

function saveMiniPos(x, y) {
  miniPos = [Math.round(x), Math.round(y)];
  localStorage.setItem('mh_mini_pos', JSON.stringify(miniPos));
}

    async function loadHome() {
      const box = document.getElementById('mainList');
      box.innerHTML = '<div class="empty-msg">Загрузка...</div>';
      try {
        const res = await fetch('/api/home');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        cachedHomeTracks = data.tracks || [];
        popularTracks = cachedHomeTracks.filter(t => !blockedArtists.includes(t.artist));
        refreshVisibleLists();
        if (lastSeed) updateRecommendations(lastSeed);
      } catch {
        box.innerHTML = '<div class="empty-msg">Не удалось загрузить треки. Проверьте подключение к сети.<br><button class="ghost-btn" style="margin-top:10px;" onclick="loadHome()">Повторить</button></div>';
      }
    }
    
function startMiniDrag(e) {
  if (e.button !== 0) return;
  e.preventDefault();
  window.pywebview?.api?.start_drag();
}

    let searchKind = 'songs';
    let albumPageTracks = [];
    let albumPageArtist = '';

    function setSearchKind(kind) {
      searchKind = kind || 'songs';
      ['songs', 'albums', 'artists'].forEach(k => document.getElementById(`skind-${k}`)?.classList.toggle('active', k === searchKind));
      if (isSearchMode && document.getElementById('searchInput').value.trim()) searchTracks();
    }

    async function searchTracks() {
      const q = document.getElementById('searchInput').value.trim();
      closeSearchHistory();
      if (!q) return goHomeResetSearch();
      addSearchHistory(q);
      switchTab('home');
      isSearchMode = true;
      document.getElementById('homeSections').style.display = 'none';
      document.getElementById('searchResultsView').style.display = 'block';
      document.getElementById('searchTitle').innerText = `Результаты поиска: ${q}`;

      const listEl = document.getElementById('searchList');
      const gridEl = document.getElementById('searchCardsGrid');
      if (searchKind === 'songs') {
        listEl.style.display = '';
        if (gridEl) gridEl.style.display = 'none';
        listEl.innerHTML = '<div class="empty-msg">Поиск по площадкам...</div>';
      } else {
        listEl.style.display = 'none';
        if (gridEl) {
          gridEl.style.display = 'grid';
          gridEl.innerHTML = '<div class="empty-msg">Поиск по площадкам...</div>';
        }
      }

      const srcs = [];
      if (settings.srcYt) srcs.push('yt');
      if (settings.srcSc) srcs.push('sc');
      if (settings.srcSp) srcs.push('sp');
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&sources=${srcs.join(',')}&kind=${encodeURIComponent(searchKind)}`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (searchKind === 'albums' && gridEl) {
          const albums = data.albums || [];
          gridEl.innerHTML = albums.length ? '' : '<div class="empty-msg">Альбомы не найдены</div>';
          albums.forEach(a => {
            const card = document.createElement('div');
            card.className = 'related-card';
            card.innerHTML = `<img src="${escapeHtml(a.cover || COVER_PLACEHOLDER)}" style="border-radius:10px;" /><div class="related-name">${escapeHtml(a.title)}</div><div class="related-sub">${escapeHtml([a.artist, a.year].filter(Boolean).join(' • '))}</div>`;
            setCoverImg(card.querySelector('img'), a.cover);
            card.onclick = () => openAlbumPage(a.browse_id);
            gridEl.appendChild(card);
          });
        } else if (searchKind === 'artists' && gridEl) {
          const artists = data.artists || [];
          gridEl.innerHTML = artists.length ? '' : '<div class="empty-msg">Исполнители не найдены</div>';
          artists.forEach(a => {
            const card = document.createElement('div');
            card.className = 'related-card';
            card.innerHTML = `<img src="${escapeHtml(a.avatar || COVER_PLACEHOLDER)}" /><div class="related-name">${escapeHtml(a.name)}</div><div class="related-sub">${escapeHtml(a.subscribers || '')}</div>`;
            setCoverImg(card.querySelector('img'), a.avatar);
            card.onclick = () => openArtistPage(a.name, a.browse_id);
            gridEl.appendChild(card);
          });
        } else {
          searchResults = data.tracks || [];
          renderTracks('searchList', searchResults);
        }
      } catch {
        const target = searchKind === 'songs' ? listEl : (gridEl || listEl);
        target.innerHTML = '<div class="empty-msg">Ошибка поиска. Проверьте подключение к сети.<br><button class="ghost-btn" style="margin-top:10px;" onclick="searchTracks()">Повторить</button></div>';
      }
    }

    async function openAlbumPage(browseId) {
      if (!browseId) return;
      toggleZenMode(false);
      closeSearchHistory();
      document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
      ['homeView', 'libraryView', 'historyView', 'statsView', 'settingsView', 'artistView'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
      document.getElementById('globalViewSwitcher').style.display = 'none';
      document.getElementById('albumView').style.display = 'block';
      document.getElementById('mainArea').scrollTop = 0;

      document.getElementById('albumTitle').innerText = 'Загрузка...';
      document.getElementById('albumArtist').innerText = '';
      document.getElementById('albumMeta').innerText = '';
      setCoverImg(document.getElementById('albumCover'), null);
      document.getElementById('albumTracksList').innerHTML = '<div class="empty-msg">Загрузка треков...</div>';

      try {
        const res = await fetch(`/api/album?browse_id=${encodeURIComponent(browseId)}`);
        if (!res.ok) throw new Error();
        const data = await res.json();
        albumPageTracks = data.tracks || [];
        albumPageArtist = data.artist || '';
        document.getElementById('albumTitle').innerText = data.title || 'Альбом';
        document.getElementById('albumArtist').innerText = data.artist || '';
        document.getElementById('albumMeta').innerText = [data.year, data.track_count ? `Треков: ${data.track_count}` : ''].filter(Boolean).join(' • ');
        setCoverImg(document.getElementById('albumCover'), data.cover);
        renderTracks('albumTracksList', albumPageTracks);
      } catch {
        document.getElementById('albumTracksList').innerHTML = '<div class="empty-msg">Не удалось загрузить альбом</div>';
      }
    }

    function playAlbumTracks() {
      if (albumPageTracks.length) startQueue(albumPageTracks, 0);
    }

    deduplicateAllPlaylists();
    setupSplitter('leftSplitter', 'left');
    setupSplitter('rightSplitter', 'right');
    initWaveSeek();
    initVolMeter();
    applyRepeatUI();
    applySettings();
    setViewMode(viewMode);
    renderSidebarPlaylists();
    applyCollapsedStates();
    restoreSession();
    renderPanels();
    loadHome();
    loadOfflineCache();
    loadIntegrationsStatus();
    setTimeout(() => checkForUpdates(true), 2500);
    if (settings.startTab && settings.startTab !== 'home') switchTab(settings.startTab);
    window.addEventListener('pywebviewready', syncGlobalHotkeys);
syncGlobalHotkeys();
document.getElementById('settingsView').addEventListener('click', (e) => {
      const tile = e.target.closest('.set-row.tile');
      if (!tile || e.target.closest('button')) return;
      document.getElementById(tile.dataset.tileSw)?.click();
    });

    document.getElementById('miniPlayer').addEventListener('wheel', (e) => {
  e.preventDefault();
  changeVolume(e.deltaY < 0 ? 0.05 : -0.05);
  const hud = document.getElementById('miniVolHud');
  if (hud) {
    hud.textContent = `${Math.round(audio.volume * 100)}%`;
    hud.classList.add('show');
    clearTimeout(miniVolTimer);
    miniVolTimer = setTimeout(() => hud.classList.remove('show'), 900);
  }
}, { passive: false });

if (!settings.miniProgStyle) settings.miniProgStyle = 'line';
    if (!settings.miniBorderAnim) settings.miniBorderAnim = 'none';

    let staticWaveHeights = new Array(WAVE_COUNT).fill(0.45);
    let smoothBins = new Array(WAVE_COUNT).fill(0.2);
    let hoverWaveRatio = -1;
    let isDraggingMiniProg = false;
    let lastSeekRatio = 0;

    function getBalancedSpectrum(count) {
      if (!analyserNode || !vizData || audio.paused || !settings.liveVisualizer) return null;
      analyserNode.getByteFrequencyData(vizData);
      const maxBin = Math.min(vizData.length - 1, 44);
      const out = new Array(count);
      for (let i = 0; i < count; i++) {
        const norm = i / (count - 1);
        const bin = Math.min(maxBin, Math.max(1, Math.floor(Math.pow(maxBin, norm))));
        const prev = vizData[Math.max(1, bin - 1)] || 0;
        const curr = vizData[bin] || 0;
        const next = vizData[Math.min(maxBin, bin + 1)] || 0;
        const avg = (prev * 0.25 + curr * 0.5 + next * 0.25) / 255;
        out[i] = Math.min(1, avg * (0.85 + norm * 0.65));
      }
      return out;
    }

    function getIdleSpectrum(count, now) {
      const t = now / 900;
      const out = new Array(count);
      for (let i = 0; i < count; i++) {
        const w1 = 0.5 + 0.5 * Math.sin(t * 2.2 - i * 0.28);
        const w2 = 0.5 + 0.5 * Math.cos(t * 1.3 + i * 0.17);
        out[i] = 0.15 + (w1 * 0.6 + w2 * 0.4) * 0.42;
      }
      return out;
    }

    function ensureMainCanvas() {
      const wrap = document.getElementById('waveSeek');
      if (!wrap) return null;
      let canvas = document.getElementById('waveCanvas');
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = 'waveCanvas';
        wrap.appendChild(canvas);
      }
      return { wrap, canvas };
    }

    function drawMainSeek(ratioOverride = null, liveVals = null) {
      const ref = ensureMainCanvas();
      if (!ref) return;
      const { wrap, canvas } = ref;
      const style = settings.seekStyle || 'wave';
      if (style === 'line') { wrap.classList.remove('canvas-viz'); return; }

      wrap.classList.add('canvas-viz');
      const dpr = window.devicePixelRatio || 1;
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (w <= 0 || h <= 0) return;

      const padX = 6, padY = 8;
      const cw = Math.round((w + padX * 2) * dpr), ch = Math.round((h + padY * 2) * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, padX * dpr, padY * dpr);
      ctx.clearRect(-padX, -padY, w + padX * 2, h + padY * 2);

      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#fbbf24';
      const ratio = ratioOverride !== null ? ratioOverride : (audio.duration ? audio.currentTime / audio.duration : lastSeekRatio);
      const splitX = Math.max(0, Math.min(w, ratio * w));

      const vals = new Array(WAVE_COUNT);
      for (let i = 0; i < WAVE_COUNT; i++) {
        const target = liveVals ? (0.16 + liveVals[i] * 0.84) : staticWaveHeights[i];
        smoothBins[i] += (target - smoothBins[i]) * (liveVals ? 0.35 : 0.6);
        vals[i] = smoothBins[i];
      }

      if (style === 'wave') {
        const gap = 3;
        const barW = Math.max(2, (w - gap * (WAVE_COUNT - 1)) / WAVE_COUNT);
        const drawBars = (fill) => {
          ctx.fillStyle = fill;
          for (let i = 0; i < WAVE_COUNT; i++) {
            const bh = Math.max(4, vals[i] * (h - 2));
            ctx.beginPath();
            ctx.roundRect(i * (barW + gap), (h - bh) / 2, barW, bh, barW / 2);
            ctx.fill();
          }
        };

        drawBars('rgba(255,255,255,0.16)');
        if (hoverWaveRatio > ratio) {
          ctx.save(); ctx.beginPath(); ctx.rect(splitX, -padY, (hoverWaveRatio * w) - splitX, h + padY * 2); ctx.clip();
          drawBars('rgba(255,255,255,0.34)'); ctx.restore();
        }
        if (splitX > 0) {
          ctx.save(); ctx.beginPath(); ctx.rect(-padX, -padY, splitX + padX, h + padY * 2); ctx.clip();
          ctx.shadowColor = accent; ctx.shadowBlur = 5; drawBars(accent);
          const hl = ctx.createLinearGradient(splitX - Math.min(54, splitX), 0, splitX, 0);
          hl.addColorStop(0, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(255,255,255,0.38)');
          ctx.shadowBlur = 0; drawBars(hl); ctx.restore();
        }
      } else if (style === 'curve') {
        const mid = h / 2;
        const pts = vals.map((v, i) => ({
          x: (i / (WAVE_COUNT - 1)) * w,
          y: mid + (i % 2 === 0 ? -1 : 1) * (v - 0.14) * (h * 0.46)
        }));
        const traceCurve = () => {
          ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 0; i < pts.length - 1; i++) {
            ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
          }
          ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        };

        ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 2.2;
        ctx.strokeStyle = 'rgba(255,255,255,0.2)'; traceCurve(); ctx.stroke();
        if (hoverWaveRatio > ratio) {
          ctx.save(); ctx.beginPath(); ctx.rect(splitX, -padY, (hoverWaveRatio * w) - splitX, h + padY * 2); ctx.clip();
          ctx.strokeStyle = 'rgba(255,255,255,0.42)'; traceCurve(); ctx.stroke(); ctx.restore();
        }
        if (splitX > 0) {
          ctx.save(); ctx.beginPath(); ctx.rect(-padX, -padY, splitX + padX, h + padY * 2); ctx.clip();
          ctx.strokeStyle = accent; ctx.lineWidth = 2.5; ctx.shadowColor = accent; ctx.shadowBlur = 7;
          traceCurve(); ctx.stroke(); ctx.restore();
        }
      }
    }

    function drawMiniWave(ratioOverride = null, liveVals = null) {
      if ((settings.miniProgStyle || 'line') !== 'wave') return;
      const canvas = document.getElementById('miniWaveCanvas');
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (w <= 0 || h <= 0) return;

      const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#fbbf24';
      const ratio = ratioOverride !== null ? ratioOverride : (audio.duration ? audio.currentTime / audio.duration : lastSeekRatio);
      const splitX = Math.max(0, Math.min(w, ratio * w));
      const count = 42, gap = 2, barW = Math.max(2, (w - gap * (count - 1)) / count);

      const drawBars = (fill) => {
        ctx.fillStyle = fill;
        for (let i = 0; i < count; i++) {
          const srcIdx = Math.min(WAVE_COUNT - 1, Math.floor((i / count) * WAVE_COUNT));
          const v = liveVals ? (0.2 + liveVals[srcIdx] * 0.8) : staticWaveHeights[srcIdx];
          const bh = Math.max(2, v * (h - 2));
          ctx.beginPath(); ctx.roundRect(i * (barW + gap), h - bh, barW, bh, 1.5); ctx.fill();
        }
      };

      drawBars('rgba(255,255,255,0.16)');
      if (splitX > 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, splitX, h); ctx.clip();
        drawBars(accent); ctx.restore();
      }
    }

    initWaveSeek = function(seedText = 'Dusk') {
      let seed = 0;
      for (let i = 0; i < seedText.length; i++) seed = (seed * 31 + seedText.charCodeAt(i)) % 10000;
      for (let i = 0; i < WAVE_COUNT; i++) {
        seed = (seed * 16807) % 2147483647;
        staticWaveHeights[i] = Math.min(1, (22 + (((seed % 100) / 100) * 58 + Math.sin((i / (WAVE_COUNT - 1)) * Math.PI) * 20)) / 100);
        smoothBins[i] = staticWaveHeights[i];
      }
      updateWaveUI(audio.duration ? audio.currentTime / audio.duration : 0);
    };

    updateWaveUI = function(ratio) {
      const c = Math.max(0, Math.min(1, ratio || 0));
      lastSeekRatio = c;
      document.getElementById('waveNeedle').style.left = `${c * 100}%`;
      document.getElementById('waveLineFill').style.width = `${c * 100}%`;
      const mp = document.getElementById('miniProgFill'); if (mp) mp.style.width = `${c * 100}%`;
      const mb = document.getElementById('miniBgFill'); if (mb) mb.style.width = `${c * 100}%`;
      if (audio.paused || !settings.liveVisualizer) { drawMainSeek(c, null); drawMiniWave(c, null); }
    };

    startVisualizer = function() {
      cancelAnimationFrame(vizRaf);
      if (document.hidden) return;
      const needMiniFx = isMiniMode && (settings.miniBorderAnim === 'pulse' || settings.miniBorderAnim === 'edges');
      if (!settings.liveVisualizer && !needMiniFx) {
        document.getElementById('waveSeek')?.style.setProperty('--beat-glow', '0px');
        document.getElementById('miniPlayer')?.style.setProperty('--mini-bass', '0');
        drawMainSeek(null, null); drawMiniWave(null, null);
        return;
      }

      const tick = (now) => {
        const miniFx = isMiniMode && (settings.miniBorderAnim === 'pulse' || settings.miniBorderAnim === 'edges');
        const vizOn = !!settings.liveVisualizer;
        if (document.hidden || (!vizOn && !miniFx)) {
          document.getElementById('waveSeek')?.style.setProperty('--beat-glow', '0px');
          document.getElementById('miniPlayer')?.style.setProperty('--mini-bass', '0');
          drawMainSeek(null, null); drawMiniWave(null, null);
          return;
        }
        const hasAudio = !audio.paused && !!analyserNode;
        const live = hasAudio ? getBalancedSpectrum(WAVE_COUNT) : getIdleSpectrum(WAVE_COUNT, now);
        const bass = (hasAudio && live)
          ? (live[0] + live[1] + live[2] + live[3]) / 4
          : (0.25 + 0.35 * (0.5 + 0.5 * Math.sin(now / 650)));

        if (isMiniMode) {
          if (miniFx) document.getElementById('miniPlayer')?.style.setProperty('--mini-bass', bass.toFixed(3));
          if (vizOn) drawMiniWave(null, live);
        } else if (vizOn) {
          if (settings.seekStyle === 'line') document.getElementById('waveSeek')?.style.setProperty('--beat-glow', `${Math.round(bass * 18)}px`);
          else drawMainSeek(null, live);
        }
        vizRaf = requestAnimationFrame(tick);
      };
      vizRaf = requestAnimationFrame(tick);
    };

    stopVisualizer = function() {
      cancelAnimationFrame(vizRaf);
      document.getElementById('waveSeek')?.style.setProperty('--beat-glow', '0px');
      drawMainSeek(null, null); drawMiniWave(null, null);
    };

    function initMiniPreviewWave() {
      const box = document.getElementById('mpvWaveBars');
      if (!box || box.children.length) return;
      [35,55,80,45,95,70,40,85,60,90,50,75,100,65,45,80,55,70,85,40,60,90,50,75,45,65,80,50,35,60].forEach((h, i, arr) => {
        const bar = document.createElement('i');
        bar.style.height = `${h}%`;
        if (i < Math.round(arr.length * 0.62)) bar.className = 'on';
        box.appendChild(bar);
      });
    }

    function syncMiniPreview() {
      initMiniPreviewWave();
      const card = document.getElementById('miniPreviewCard');
      if (card) {
        card.dataset.progStyle = settings.miniProgStyle || 'line';
        card.dataset.borderAnim = settings.miniBorderAnim || 'none';
      }
      document.getElementById('sw-miniPinned')?.classList.toggle('on', !!miniPinned);
      const t = currentTrack;
      const titleEl = document.getElementById('mpvTitle');
      const artistEl = document.getElementById('mpvArtist');
      if (titleEl) titleEl.innerText = t ? t.title : 'Midnight Echoes';
      if (artistEl) artistEl.innerText = t ? t.artist : 'Dusk Player';
      setCoverImg(document.getElementById('mpvCover'), t ? t.cover : null);
    }

    function resetMiniPosition() {
      miniPos = null;
      localStorage.removeItem('mh_mini_pos');
      showToast('Позиция мини-плеера сброшена');
    }

    const _origApplySettings = applySettings;
    applySettings = function() {
      _origApplySettings();
      const prog = settings.miniProgStyle || 'line';
      const anim = settings.miniBorderAnim || 'none';
      ['wave', 'curve', 'line'].forEach(v => document.getElementById(`sk-${v}`)?.classList.toggle('active', settings.seekStyle === v));
      ['line', 'fill', 'wave', 'none'].forEach(v => document.getElementById(`mp-${v}`)?.classList.toggle('active', prog === v));
      ['none', 'neon', 'pulse', 'aurora', 'edges'].forEach(v => document.getElementById(`mb-${v}`)?.classList.toggle('active', anim === v));

      const mpEl = document.getElementById('miniPlayer');
      if (mpEl) {
        mpEl.dataset.progStyle = prog;
        mpEl.dataset.borderAnim = anim;
        if (anim !== 'pulse' && anim !== 'edges') mpEl.style.setProperty('--mini-bass', '0');
      }
      if ((anim === 'pulse' || anim === 'edges') && !analyserNode) initAudioGraph();
      syncMiniPreview();
      drawMainSeek(null, null); drawMiniWave(null, null);
      startVisualizer();
    };

    const _origToggleMiniMode = toggleMiniMode;
    toggleMiniMode = async function(force = null) {
      await _origToggleMiniMode(force);
      setTimeout(() => { drawMainSeek(null, null); drawMiniWave(null, null); startVisualizer(); }, 130);
    };

    const _origToggleMiniPin = toggleMiniPin;
    toggleMiniPin = function() {
      _origToggleMiniPin();
      document.getElementById('sw-miniPinned')?.classList.toggle('on', !!miniPinned);
    };

    waveEl.addEventListener('mousemove', (e) => { hoverWaveRatio = getWaveRatio(e.clientX); if (audio.paused || !settings.liveVisualizer) drawMainSeek(null, null); });
    waveEl.addEventListener('mouseleave', () => { hoverWaveRatio = -1; if (audio.paused || !settings.liveVisualizer) drawMainSeek(null, null); });

    const miniProgEl = document.getElementById('miniProg');
    function getMiniRatio(x) { const r = miniProgEl.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)); }
    miniProgEl.addEventListener('mousedown', (e) => {
      e.stopPropagation(); isDraggingMiniProg = true;
      const r = getMiniRatio(e.clientX); updateWaveUI(r);
      if (audio.duration) { audio.currentTime = r * audio.duration; syncDiscordRpc(true); }
    });
    miniProgEl.addEventListener('mousemove', (e) => {
      const r = getMiniRatio(e.clientX), tip = document.getElementById('miniProgTip');
      if (tip) { tip.style.left = `${Math.max(8, Math.min(92, r * 100))}%`; tip.innerText = audio.duration ? formatTime(r * audio.duration) : '0:00'; }
    });
    window.addEventListener('mousemove', (e) => { if (!isDraggingMiniProg) return; const r = getMiniRatio(e.clientX); updateWaveUI(r); if (audio.duration) audio.currentTime = r * audio.duration; });
    window.addEventListener('mouseup', () => { if (isDraggingMiniProg) { isDraggingMiniProg = false; syncDiscordRpc(true); } });
    window.addEventListener('resize', () => { drawMainSeek(null, null); drawMiniWave(null, null); });
    audio.addEventListener('pause', () => startVisualizer());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelAnimationFrame(vizRaf);
      else startVisualizer();
    });

    applySettings();
    initWaveSeek(currentTrack ? `${currentTrack.title}_${currentTrack.artist}` : 'Dusk');

    /* === 1. ПРИГЛУШИТЬ (DUCKING) === */
    let isDucked = false;
    let preDuckVolume = 0.8;
    const DUCK_LEVEL = 0.18;

    const _origSetVolume = setVolume;
    setVolume = function(v) {
      if (isDucked) {
        isDucked = false;
        document.getElementById('duckBtn')?.classList.remove('active');
      }
      _origSetVolume(v);
    };

    function toggleDuck() {
      const duckPct = Number(settings.duckLevel || 18);
      const duckVal = Math.max(0.05, Math.min(0.5, duckPct / 100));
      if (!isDucked) {
        preDuckVolume = targetVolume > duckVal ? targetVolume : (lastVolume || 0.8);
        isDucked = true;
        document.getElementById('duckBtn')?.classList.add('active');
        targetVolume = duckVal;
        fadeVolumeTo(duckVal, 180);
        const steps = document.querySelectorAll('#volMeter .vol-step'), active = Math.round(duckVal * VOL_STEPS);
        steps.forEach((s, i) => s.classList.toggle('on', i < active));
        showToast(`Звук приглушён (${duckPct}%)`);
      } else {
        isDucked = false;
        document.getElementById('duckBtn')?.classList.remove('active');
        targetVolume = preDuckVolume;
        fadeVolumeTo(preDuckVolume, 220);
        const steps = document.querySelectorAll('#volMeter .vol-step'), active = Math.round(preDuckVolume * VOL_STEPS);
        steps.forEach((s, i) => s.classList.toggle('on', i < active));
        showToast(`Громкость восстановлена (${Math.round(preDuckVolume * 100)}%)`);
      }
    }

    /* Хоткей duck обрабатывается в основном слушателе keydown */

    /* === 2. ВЫБОР УСТРОЙСТВА ВЫВОДА ЗВУКА === */
    async function applyAudioSink(deviceId, silent = false) {
      const id = deviceId || '';
      settings.audioSinkId = id;
      saveStorage();
      let applied = false;
      try { if (typeof audio.setSinkId === 'function') { await audio.setSinkId(id); applied = true; } } catch {}
      try { if (audioCtx && typeof audioCtx.setSinkId === 'function') { await audioCtx.setSinkId(id); applied = true; } } catch {}
      if (!silent) showToast(applied ? 'Устройство вывода изменено' : 'Переключение вывода не поддерживается');
    }

    const _origInitAudioGraph = initAudioGraph;
    initAudioGraph = function() {
      const ok = _origInitAudioGraph();
      if (ok && settings.audioSinkId && audioCtx && typeof audioCtx.setSinkId === 'function') {
        audioCtx.setSinkId(settings.audioSinkId).catch(() => {});
      }
      return ok;
    };

    if (settings.audioSinkId) applyAudioSink(settings.audioSinkId, true);

    /* === 3. СТРАНИЦА АРТИСТА === */
    let artistPageTracks = [];
    let artistPageName = '';

    const _origSwitchTab = switchTab;
    switchTab = function(tab) {
      document.getElementById('artistView').style.display = 'none';
      const av = document.getElementById('albumView');
      if (av) av.style.display = 'none';
      _origSwitchTab(tab);
    };

    async function openArtistPage(name, browseId = null) {
      const cleanName = (name || '').split(',')[0].trim();
      if (!cleanName && !browseId) return;
      artistPageName = cleanName;
      toggleZenMode(false);
      closeSearchHistory();

      document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
      ['homeView', 'libraryView', 'historyView', 'statsView', 'settingsView', 'albumView'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
      document.getElementById('globalViewSwitcher').style.display = 'none';
      document.getElementById('artistView').style.display = 'block';
      document.getElementById('mainArea').scrollTop = 0;

      document.getElementById('artistName').innerText = cleanName || 'Загрузка...';
      document.getElementById('artistSubs').innerText = 'Загрузка профиля...';
      document.getElementById('artistDesc').innerText = '';
      setCoverImg(document.getElementById('artistAvatar'), null);
      document.getElementById('artistTracksList').innerHTML = '<div class="empty-msg">Загрузка треков...</div>';
      document.getElementById('artistRelatedSec').style.display = 'none';

      try {
        const params = new URLSearchParams();
        if (cleanName) params.set('name', cleanName);
        if (browseId) params.set('browse_id', browseId);
        const res = await fetch(`/api/artist?${params.toString()}`);
        const data = await res.json();

        artistPageName = data.name || cleanName;
        artistPageTracks = data.tracks || [];
        document.getElementById('artistName').innerText = artistPageName;
        document.getElementById('artistSubs').innerText = data.subscribers ? `Подписчиков: ${data.subscribers}` : '';
        document.getElementById('artistDesc').innerText = data.description || '';
        setCoverImg(document.getElementById('artistAvatar'), data.avatar);
        renderTracks('artistTracksList', artistPageTracks);

        const rel = data.related || [];
        const relGrid = document.getElementById('artistRelatedGrid');
        relGrid.innerHTML = '';
        if (rel.length) {
          document.getElementById('artistRelatedSec').style.display = 'block';
          rel.forEach(r => {
            const card = document.createElement('div');
            card.className = 'related-card';
            card.innerHTML = `<img src="${escapeHtml(r.avatar || COVER_PLACEHOLDER)}" /><div class="related-name">${escapeHtml(r.name)}</div><div class="related-sub">${escapeHtml(r.subscribers || '')}</div>`;
            setCoverImg(card.querySelector('img'), r.avatar);
            card.onclick = () => openArtistPage(r.name, r.browse_id);
            relGrid.appendChild(card);
          });
        }
      } catch {
        document.getElementById('artistTracksList').innerHTML = '<div class="empty-msg">Не удалось загрузить страницу артиста</div>';
      }
    }

    function playArtistTracks() {
      if (artistPageTracks.length) startQueue(artistPageTracks, 0);
    }

    function searchArtistFallback() {
      if (!artistPageName) return;
      document.getElementById('searchInput').value = artistPageName;
      searchTracks();
    }

    searchCurrentArtist = function() {
      if (!currentTrack || !currentTrack.artist) return;
      openArtistPage(currentTrack.artist);
    };

    syncGlobalHotkeys();
  
  /* === ФИКС КАРТИНОК (no-referrer + авто-фолбэк на /api/img_proxy) === */
    setCoverImg = function(el, url) {
      if (!el) return;
      el.referrerPolicy = 'no-referrer';
      if (!url) {
        el.onerror = null;
        el.src = COVER_PLACEHOLDER;
        return;
      }
      const proxyUrl = `/api/img_proxy?url=${encodeURIComponent(url)}`;
      el.dataset.proxyTried = '0';
      el.onerror = () => {
        if (el.dataset.proxyTried !== '1' && url.startsWith('http')) {
          el.dataset.proxyTried = '1';
          el.src = proxyUrl;
        } else if (el.src !== COVER_PLACEHOLDER) {
          el.onerror = null;
          el.src = COVER_PLACEHOLDER;
        }
      };
      el.src = url;
    };

    /* === РАБОЧИЙ ВЫБОР УСТРОЙСТВА ВЫВОДА В НАСТРОЙКАХ === */
    async function loadAudioOutputs(requestPerm = false) {
      const sel = document.getElementById('audioOutputSelect');
      if (!sel) return;
      if (!navigator.mediaDevices?.enumerateDevices) {
        sel.innerHTML = '<option value="">Не поддерживается</option>';
        return;
      }

      try {
        let devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput');
        const noLabels = devices.every(d => !d.label);
        if (requestPerm && (devices.length <= 1 || noLabels) && navigator.mediaDevices.getUserMedia) {
          try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            stream.getTracks().forEach(t => t.stop());
            devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput');
          } catch {
            showToast('Нет доступа к списку аудиоустройств');
          }
        }

        const curId = settings.audioSinkId || '';
        sel.innerHTML = '<option value="">По умолчанию (система)</option>';
        const seen = new Set(['', 'default']);
        devices.forEach((d, idx) => {
          if (seen.has(d.deviceId)) return;
          seen.add(d.deviceId);
          const opt = document.createElement('option');
          opt.value = d.deviceId;
          opt.textContent = d.label || `Устройство вывода ${idx + 1}`;
          if (d.deviceId === curId) opt.selected = true;
          sel.appendChild(opt);
        });
        if (!curId) sel.value = '';
        if (requestPerm) showToast(`Найдено устройств: ${Math.max(1, seen.size - 1)}`);
      } catch {
        if (requestPerm) showToast('Не удалось получить список устройств');
      }
    }

    const _origSwitchSettingsCat2 = switchSettingsCat;
    switchSettingsCat = function(cat) {
      _origSwitchSettingsCat2(cat);
      if (cat === 'player') loadAudioOutputs(false);
    };

    loadAudioOutputs(false);

    window.pushTrayWidgetState = function() {
      try {
        const api = window.pywebview?.api;
        if (!api?.sync_tray_state) return;
        const el = typeof audio !== 'undefined' ? audio : document.querySelector('audio');
        const tr = typeof currentTrack !== 'undefined' ? currentTrack : null;
        const ms = navigator.mediaSession?.metadata;
        const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ef4444';
        api.sync_tray_state({
          title: tr?.title || ms?.title || 'Dusk',
          artist: tr?.artist || ms?.artist || 'Ничего не играет',
          cover: tr?.cover || tr?.thumbnail || ms?.artwork?.[0]?.src || '',
          playing: el ? !el.paused : false,
          volume: el ? (el.muted ? 0 : (typeof targetVolume === 'number' ? targetVolume : el.volume)) : 0.8,
          progress: (el && el.duration > 0) ? Math.min(1, Math.max(0, el.currentTime / el.duration)) : 0,
          accent
        });
      } catch (e) {}
    };

    (function bindTraySync() {
      const el = typeof audio !== 'undefined' ? audio : document.querySelector('audio');
      if (el) {
        ['play', 'pause', 'volumechange', 'loadedmetadata', 'playing'].forEach(ev =>
          el.addEventListener(ev, window.pushTrayWidgetState)
        );
      }
      window.addEventListener('pywebviewready', () => setTimeout(window.pushTrayWidgetState, 300));
      setTimeout(window.pushTrayWidgetState, 1000);
    })();
  
  let isMiniTransitioning = false;
    const _prevToggleMiniMode = toggleMiniMode;
    toggleMiniMode = async function(force = null) {
      const next = force !== null ? force : !isMiniMode;
      if (isMiniTransitioning || next === isMiniMode) return;
      isMiniTransitioning = true;
      document.body.classList.add('mode-leaving');
      await new Promise(r => setTimeout(r, 140));
      try {
        await _prevToggleMiniMode(next);
      } finally {
        document.body.classList.remove('mode-leaving');
        document.body.classList.add('mode-entering');
        setTimeout(() => {
          document.body.classList.remove('mode-entering');
          isMiniTransitioning = false;
        }, 260);
      }
    };
  
  let whatsNewChecked = false;
    function checkWhatsNewPopup(curVer) {
      if (whatsNewChecked || !curVer) return;
      whatsNewChecked = true;
      const lastVer = localStorage.getItem('mh_last_version');
      localStorage.setItem('mh_last_version', curVer);
      if (lastVer && lastVer !== curVer) {
        setTimeout(() => {
          openChangelogModal();
          showToast(`Dusk обновлён до v${curVer}`);
        }, 1200);
      }
    }

    async function loadAutostartStatus() {
      try {
        const res = await fetch('/api/system/autostart');
        const data = await res.json();
        document.getElementById('sw-autostart')?.classList.toggle('on', !!data.enabled);
      } catch {}
    }

    async function toggleAutostart() {
      const btn = document.getElementById('sw-autostart');
      const next = !btn?.classList.contains('on');
      try {
        const res = await fetch('/api/system/autostart', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: next })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Ошибка');
        btn?.classList.toggle('on', !!data.enabled);
        showToast(data.enabled ? 'Автозапуск с Windows включён' : 'Автозапуск с Windows выключен');
      } catch (err) {
        showToast(err.message || 'Не удалось изменить автозапуск');
      }
    }
  
  /* === ПОЛНОЭКРАННЫЙ ОВЕРЛЕЙ НАСТРОЕК === */
    (function initSettingsOverlay() {
      const sv = document.getElementById('settingsView');
      if (sv && sv.parentElement !== document.body) {
        document.body.appendChild(sv);
      }
    })();

    let lastNonSettingsTab = 'home';

    function closeSettings() {
      const sv = document.getElementById('settingsView');
      if (!sv || !sv.classList.contains('open')) return;
      sv.classList.remove('open');
      recordingHotkey = null;
      const sInp = document.getElementById('setSearchInput');
      if (sInp) sInp.value = '';
      filterSettings('');
      document.getElementById('nav-settings')?.classList.remove('active');
      document.getElementById(`nav-${lastNonSettingsTab}`)?.classList.add('active');
      activeMainTab = lastNonSettingsTab;
    }

    const navHistory = [];
    let navHistoryIdx = -1;
    let isNavigatingHistory = false;

    function updateNavHistButtons() {
      const backBtn = document.getElementById('navBackBtn');
      const fwdBtn = document.getElementById('navFwdBtn');
      if (backBtn) backBtn.disabled = navHistoryIdx <= 0;
      if (fwdBtn) fwdBtn.disabled = navHistoryIdx >= navHistory.length - 1;
    }

    function pushNavState(entry) {
      if (isNavigatingHistory) return;
      const cur = navHistory[navHistoryIdx];
      if (cur && JSON.stringify(cur) === JSON.stringify(entry)) return;
      navHistory.splice(navHistoryIdx + 1);
      navHistory.push(entry);
      if (navHistory.length > 40) navHistory.shift();
      navHistoryIdx = navHistory.length - 1;
      updateNavHistButtons();
    }

    function applyNavState(entry) {
      if (!entry) return;
      isNavigatingHistory = true;
      try {
        if (entry.type === 'tab') {
          switchTab(entry.tab);
        } else if (entry.type === 'playlist') {
          switchTab('library');
          openPlaylistDetail(entry.idx);
        } else if (entry.type === 'artist') {
          openArtistPage(entry.name, entry.browseId || null);
        } else if (entry.type === 'album') {
          openAlbumPage(entry.browseId);
        }
      } finally {
        isNavigatingHistory = false;
        updateNavHistButtons();
      }
    }

    function navBack() {
      if (navHistoryIdx > 0) { navHistoryIdx--; applyNavState(navHistory[navHistoryIdx]); }
    }
    function navForward() {
      if (navHistoryIdx < navHistory.length - 1) { navHistoryIdx++; applyNavState(navHistory[navHistoryIdx]); }
    }

    window.addEventListener('mouseup', (e) => {
      if (e.button === 3) { e.preventDefault(); navBack(); }
      else if (e.button === 4) { e.preventDefault(); navForward(); }
    });

    const _origOpenPlDetailNav = openPlaylistDetail;
    openPlaylistDetail = function(idx) {
      _origOpenPlDetailNav(idx);
      pushNavState({ type: 'playlist', idx });
    };

    const _origOpenArtistNav = openArtistPage;
    openArtistPage = async function(name, browseId = null) {
      pushNavState({ type: 'artist', name, browseId });
      return _origOpenArtistNav(name, browseId);
    };

    const _origOpenAlbumNav = openAlbumPage;
    openAlbumPage = async function(browseId) {
      pushNavState({ type: 'album', browseId });
      return _origOpenAlbumNav(browseId);
    };

    const _origSwitchTabNav = switchTab;
    switchTab = function(tab) {
      _origSwitchTabNav(tab);
      if (tab !== 'settings') pushNavState({ type: 'tab', tab });
    };
    pushNavState({ type: 'tab', tab: settings.startTab || 'home' });

    const _origSwitchTabSettings = switchTab;
    switchTab = function(tab) {
      if (tab === 'settings') {
        toggleZenMode(false);
        const sv = document.getElementById('settingsView');
        if (sv.classList.contains('open')) { closeSettings(); return; }
        document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
        document.getElementById('nav-settings')?.classList.add('active');
        sv.classList.add('open');
        const content = document.getElementById('setContentArea');
        if (content) content.scrollTop = 0;
        applySettings();
        renderHotkeysEditor();
        loadIntegrationsStatus();
        loadAudioOutputs(false);
        return;
      }
      lastNonSettingsTab = tab;
      document.getElementById('settingsView')?.classList.remove('open');
      _origSwitchTabSettings(tab);
    };

    filterSettings = function(raw) {
      const q = (raw || '').trim().toLowerCase();
      const view = document.getElementById('settingsView');
      const emptyEl = document.getElementById('setSearchEmpty');
      if (!view) return;
      view.classList.toggle('searching', !!q);

      const groups = view.querySelectorAll('.set-group, .dusk-hero, .mini-stage');
      if (!q) {
        groups.forEach(g => {
          g.style.display = '';
          g.querySelectorAll('.set-row, .set-block, .set-int-card').forEach(r => r.style.display = '');
        });
        if (emptyEl) emptyEl.style.display = 'none';
        return;
      }

      let found = 0;
      groups.forEach(g => {
        const items = g.querySelectorAll('.set-row, .set-block, .set-int-card');
        const headMatch = (g.querySelector('.set-group-title')?.innerText || '').toLowerCase().includes(q);
        if (!items.length) {
          const m = g.innerText.toLowerCase().includes(q);
          g.style.display = m ? '' : 'none';
          if (m) found++;
          return;
        }
        let anyItem = false;
        items.forEach(it => {
          const m = headMatch || it.innerText.toLowerCase().includes(q);
          it.style.display = m ? '' : 'none';
          if (m) { anyItem = true; found++; }
        });
        g.style.display = anyItem ? '' : 'none';
      });
      if (emptyEl) emptyEl.style.display = found ? 'none' : 'block';
    };

    document.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && !recordingHotkey) {
        const hasOpenModal = document.querySelector('.modal-bg.open');
        const sv = document.getElementById('settingsView');
        if (!hasOpenModal && sv && sv.classList.contains('open')) {
          closeSettings();
        }
      }
    });
  
  /* === РАЗМЕР КЭША, ПАПКА ДАННЫХ И ТОЧКА ОБНОВЛЕНИЯ === */
    async function loadCacheStats() {
      const el = document.getElementById('cacheSizeLabel');
      if (!el) return;
      try {
        const res = await fetch('/api/cache/stats');
        const data = await res.json();
        const mb = (data.size_bytes / (1024 * 1024)).toFixed(1);
        el.innerText = data.count ? `• ${mb} МБ (${data.count} шт.)` : '• пусто';
      } catch {}
    }

    async function openAppDataDir() {
      try {
        const res = await fetch('/api/system/open_data_dir', { method: 'POST' });
        if (!res.ok) throw new Error();
      } catch {
        showToast('Не удалось открыть папку данных');
      }
    }

    const _origClearOfflineCache = clearOfflineCache;
    clearOfflineCache = async function(...args) {
      await _origClearOfflineCache.apply(this, args);
      loadCacheStats();
    };

    const _origSwitchTab043 = switchTab;
    switchTab = function(tab) {
      _origSwitchTab043(tab);
      if (tab === 'settings') loadCacheStats();
    };

    const _origCheckForUpdates043 = checkForUpdates;
    checkForUpdates = async function(...args) {
      const res = await _origCheckForUpdates043.apply(this, args);
      const btn = document.getElementById('installUpdateBtn');
      const hasUpd = !!(btn && btn.style.display !== 'none');
      document.getElementById('nav-settings')?.classList.toggle('has-update', hasUpd);
      document.getElementById('stab-data')?.classList.toggle('has-update', hasUpd);
      return res;
    };
  
  /* === ЛОКАЛИЗАЦИЯ ИНТЕРФЕЙСА (RU / EN) === */
    if (!settings.lang) settings.lang = 'ru';

    const I18N_MAP = {

      'Перезапустите Dusk, чтобы применить язык': 'Restart Dusk to apply the language',
      'Перезапустить': 'Restart',
      // Навигация и поиск
      'Главная': 'Home', 'Библиотека': 'Library', 'История': 'History', 'Статистика': 'Stats',
      'Плейлисты': 'Playlists', 'Настройки': 'Settings', 'Любимые треки': 'Liked Tracks',
      'Локальные треки': 'Local Tracks', 'Локальный файл': 'Local file', 'Локальный': 'Local',
      'Поиск треков и исполнителей...': 'Search tracks and artists...',
      'Поиск по настройкам...': 'Search settings...', 'Поиск настроек...': 'Search settings...',
      'По этому запросу в настройках ничего не найдено': 'No matching settings found',
      'На главную и сбросить поиск': 'Go home and clear search',
      'Свернуть / развернуть меню': 'Collapse / expand sidebar',
      'Вид списка': 'List view', 'Показать / скрыть боковую панель плеера': 'Show / hide player sidebar',

      // Главная, библиотека, история, статистика, артист
      'Недавно слушали': 'Recently Played', 'Похоже на ваши треки': 'Similar to Your Tracks',
      'Популярные треки': 'Popular Tracks', 'Результаты поиска': 'Search Results',
      'Сбросить': 'Reset', 'Моя библиотека': 'My Library', 'Импорт плейлиста': 'Import Playlist',
      'Локальные файлы': 'Local Files', 'Создать плейлист': 'Create Playlist', 'Назад': 'Back',
      'Плейлист': 'Playlist', 'Фильтр в плейлисте...': 'Filter playlist...',
      'По порядку': 'Default', 'Название': 'Title', 'Артист': 'Artist',
      'Скачать офлайн': 'Download Offline', 'Включить': 'Play',
      'История прослушивания': 'Listening History', 'Фильтр в истории...': 'Filter history...',
      'Очистить историю': 'Clear History', 'Моя статистика': 'My Stats',
      'Сбросить статистику': 'Reset Stats', 'Топ треков': 'Top Tracks', 'Топ артистов': 'Top Artists',
      'Время прослушивания': 'Listening Time', 'Запусков треков': 'Track Plays',
      'Уникальных треков': 'Unique Tracks', 'Исполнителей': 'Artists',
      'Пока нет данных': 'No data yet', 'Список пуст': 'List is empty', 'Загрузка...': 'Loading...',
      'Поиск по площадкам...': 'Searching sources...', 'Исполнитель': 'Artist',
      'Включить топ': 'Play Top', 'Искать на всех площадках': 'Search All Sources',
      'Похожие исполнители': 'Related Artists', 'Загрузка профиля...': 'Loading profile...',
      'Загрузка треков...': 'Loading tracks...', 'Не удалось загрузить страницу артиста': 'Failed to load artist page',

      // Сайдбар настроек и заголовки
      'Интерфейс': 'Interface', 'Оформление': 'Appearance', 'Мини-плеер': 'Mini-Player',
      'Воспроизведение': 'Playback', 'Плеер и звук': 'Player & Audio', 'Клавиши': 'Hotkeys',
      'Приложение': 'Application', 'Площадки': 'Sources', 'Система': 'System',
      'Закрыть настройки (Esc)': 'Close settings (Esc)',

      // 1. Оформление
      'Тема, акцентный цвет и расположение панелей': 'Theme, accent color, and panel layout',
      'Тема и цвет': 'Theme & Color', 'Полночь': 'Midnight', 'Графит': 'Graphite',
      'Цвет из обложки': 'Cover Accent Color', 'Подстраивает акцент под текущий трек': 'Adapts accent color to the current track',
      'Фиксированный акцент': 'Fixed Accent', 'Фоновое свечение': 'Ambient Glow',
      'Мягкий цветной градиент и тень обложки': 'Soft color gradient and cover shadow',
      'Скрыть бейджи источников': 'Hide Source Badges', 'Убрать метки YT Music / SoundCloud в списках': 'Hide YT Music / SoundCloud tags in lists',
      'Макет окна': 'Window Layout', 'Основной режим': 'Main Mode',
      'Боковая панель': 'Sidebar', 'На весь экран': 'Fullscreen',
      'Полноэкранный плеер (Zen)': 'Fullscreen Player (Zen)', 'С вкладками': 'With Tabs', 'Только обложка': 'Cover Only',
      'Боковая панель плеера': 'Player Side Panel', 'Очередь, текст и похожие треки сбоку': 'Queue, lyrics, and related tracks on the side',
      'Поменять панели местами': 'Swap Panels', 'Перенести боковой плеер налево, а меню направо': 'Move player panel left and menu right',

      // 2. Плеер и звук
      'Вывод аудио, визуализация и поведение воспроизведения': 'Audio output, visualizer, and playback behavior',
      'Эквалайзер': 'Equalizer', 'Звук и вывод': 'Audio & Output',
      'Устройство вывода': 'Output Device', 'Колонки или наушники для воспроизведения Dusk': 'Speakers or headphones for Dusk playback',
      'По умолчанию (система)': 'System Default', 'Не поддерживается': 'Not supported', 'Обновить': 'Refresh',
      'Нормализация громкости': 'Volume Normalization', 'Выравнивает тихие и громкие треки': 'Levels out quiet and loud tracks',
      'Кроссфейд': 'Crossfade', 'Плавный переход при смене трека': 'Smooth transition between tracks',
      'Полоса перемотки': 'Seek Bar', 'Живая волна': 'Live Wave', 'Жидкая кривая': 'Liquid Curve', 'Неоновая линия': 'Neon Line',
      'Живой визуализатор': 'Live Visualizer', 'Полоса реагирует на частоты в реальном времени': 'Bar reacts to audio frequencies in real time',
      'Воспроизведение и текст': 'Playback & Lyrics', 'Авто-радио': 'Auto-Radio',
      'Подгружать похожие треки в конце очереди': 'Queue similar tracks when the queue ends',
      'Сохранять скорость': 'Keep Speed', 'Не сбрасывать 0.75x–1.5x при смене трека': 'Keep 0.75x–1.5x speed across tracks',
      'Фокус текста': 'Lyrics Focus', 'Размытие неактивных строк караоке': 'Blur inactive synced lyric lines',
      'Автопрокрутка текста': 'Lyrics Auto-Scroll', 'Возврат к текущей строке после ручного скролла': 'Return to active line after manual scroll',
      'Кнопка таймера сна': 'Sleep Timer Button', 'Выбор через меню или быстрый перебор кликом': 'Choose via menu or cycle on click',
      'Меню': 'Menu', 'Клик': 'Cycle',
      'Сворачивать в трей': 'Minimize to Tray', 'Музыка продолжает играть после закрытия окна': 'Keep playing in background when closed',

      // 3. Мини-плеер
      'Компактное окно поверх браузера и игр': 'Compact window on top of browser and games',
      'Сбросить позицию': 'Reset Position', 'Открыть': 'Open',
      'Внешний вид и поведение': 'Appearance & Behavior', 'Полоса прогресса': 'Progress Bar',
      'Линия': 'Line', 'Заливка': 'Fill', 'Волна': 'Wave', 'Скрыть': 'Hide',
      'Анимация рамки': 'Border Animation', 'Выкл': 'Off', 'Неон': 'Neon',
      'Пульс': 'Pulse', 'Перелив': 'Aurora', 'Края': 'Edges',
      'Закреплять поверх всех окон': 'Always on Top', 'Можно также переключать булавкой в самом мини-плеере': 'Can also be toggled with the pin button',

      // 4. Клавиши
      'Горячие клавиши': 'Hotkeys', 'Нажми на кнопку справа, чтобы назначить новую комбинацию': 'Click a button on the right to bind a new key',
      'Внутри приложения': 'In-App', 'Глобальные (в играх и трее)': 'Global (In Games & Tray)',
      'Пауза / Продолжить': 'Play / Pause', 'Следующий трек': 'Next Track', 'Предыдущий трек': 'Previous Track',
      'Перемотка вперёд (+5 сек)': 'Seek Forward (+5s)', 'Перемотка назад (-5 сек)': 'Seek Backward (-5s)',
      'Выключить / включить звук': 'Mute / Unmute', 'Быстрый фокус на поиск': 'Focus Search',
      'Открыть / закрыть полноэкранный плеер': 'Toggle Fullscreen Player',
      'Показать / скрыть боковой плеер': 'Toggle Side Player', 'Приглушить звук (Ducking)': 'Duck Volume (18%)',
      'Громче (+10%)': 'Volume Up (+10%)', 'Тише (-10%)': 'Volume Down (-10%)',
      'Нажмите клавишу...': 'Press a key...', 'Нажмите комбинацию...': 'Press combo...',
      'Не задано': 'Unbound', 'Пробел': 'Space',

      // 5. Площадки
      'Площадки и интеграции': 'Sources & Integrations', 'Источники поиска и подключение внешних сервисов': 'Search sources and external services',
      'Источники поиска': 'Search Sources', 'Основной каталог без ключей': 'Main catalog, no keys required',
      'Ремиксы, андеграунд и редкие треки': 'Remixes, underground, and rare tracks',
      'Поиск по базе Spotify (требуются ключи API)': 'Search Spotify catalog (API keys required)',
      'Подключения': 'Connections', 'Не настроен': 'Not configured', 'ID подключён': 'ID connected',
      'Не подключён': 'Not connected', 'Подключён': 'Connected', 'Без аккаунта': 'No account',
      'Работает без аккаунта': 'Works without account', 'Токен подключён': 'Token active',
      'Показывать текущий трек в статусе Discord': 'Show current track in Discord status',
      'Сохранить': 'Save', 'Отключить': 'Disconnect', 'Подключить': 'Connect', 'Удалить': 'Remove',
      'Как получить Application ID?': 'How to get an Application ID?',
      'Как получить ключи Spotify?': 'How to get Spotify keys?',
      'Где взять oauth_token?': 'Where to find oauth_token?',

      // 6. Система
      'Обновления, автозапуск, резервные копии и кэш': 'Updates, autostart, backups, and cache',
      'Автообновление через GitHub Releases': 'Auto-updates via GitHub Releases',
      'История версий': 'Changelog', 'Проверить': 'Check', 'Установить': 'Install',
      'Проверка обновлений...': 'Checking for updates...', 'Скачивание и установка обновления...': 'Downloading and installing update...',
      'Запуск и окно': 'Startup & Window', 'Язык интерфейса': 'Interface Language',
      'Переключение языка меню, настроек и уведомлений': 'Switch language for menus, settings, and notifications',
      'Стартовая вкладка': 'Startup Tab', 'Экран, который открывается при запуске Dusk': 'Screen opened when Dusk starts',
      'Запускать вместе с Windows': 'Launch with Windows', 'Автоматически открывать Dusk при входе в систему': 'Automatically open Dusk at login',
      'Данные и хранилище': 'Data & Storage', 'Резервная копия и импорт': 'Backup & Import',
      'Перенос плейлистов по ссылке или через JSON / CSV': 'Transfer playlists via URL or JSON / CSV',
      'Импорт': 'Import', 'Экспорт': 'Export', 'Файл': 'File',
      'Офлайн-кэш': 'Offline Cache', 'Сохранённые треки и данные приложения в AppData': 'Saved tracks and app data in AppData',
      'Открыть папку': 'Open Folder', 'Очистить кэш': 'Clear Cache',
      'Сброс настроек': 'Reset Settings', 'Вернуть оформление и параметры плеера по умолчанию': 'Restore default appearance and player settings',
      'Скрытые артисты': 'Hidden Artists',

      // Плеер, правая панель, Zen, модалки, контекстные меню
      'Трек не выбран': 'No track selected', 'Выберите трек': 'Select a track', 'Ошибка загрузки': 'Load error',
      'Любимое': 'Like', 'Радио': 'Radio', 'Таймер': 'Timer', 'Конец': 'End',
      'Тон: обычный': 'Pitch: Normal', 'Тон: Slowed / Nightcore': 'Pitch: Slowed / Nightcore',
      'Очередь (': 'Queue (', 'Текст': 'Lyrics', 'Похожие': 'Related',
      'СЕЙЧАС ИГРАЕТ': 'NOW PLAYING', 'Свернуть': 'Collapse',
      'Очередь пуста • перетащите трек сюда': 'Queue is empty • drag tracks here',
      'Включите трек, чтобы увидеть текст': 'Play a track to see lyrics', 'Включите трек': 'Play a track',
      'Поиск текста...': 'Searching lyrics...', 'Текст для этого трека не найден': 'No lyrics found for this track',
      'Похожие появятся после запуска песни': 'Related tracks will appear once playing',
      'Радио по треку': 'Track Radio', 'Добавить в плейлист': 'Add to Playlist',
      'Копировать название': 'Copy Title', 'Копировать артиста': 'Copy Artist',
      'Копировать «Артист — Трек»': 'Copy "Artist — Title"', 'Полноэкранный плеер': 'Fullscreen Player',
      'Добавить в очередь': 'Add to Queue', 'Убрать из любимого': 'Remove from Liked', 'В любимое': 'Add to Liked',
      'Сохранить офлайн': 'Save Offline', 'Удалить из офлайн-кэша': 'Remove from Cache',
      'Удалить из плейлиста': 'Remove from Playlist', 'Скрыть артиста': 'Hide Artist',
      'Включить сейчас': 'Play Now', 'Удалить из очереди': 'Remove from Queue',
      'Включить плейлист': 'Play Playlist', 'Изменить обложку': 'Change Cover',
      'Сбросить обложку': 'Reset Cover', 'Переименовать': 'Rename', 'Удалить плейлист': 'Delete Playlist',
      'Найти треки артиста': 'Find Artist Tracks', 'Свернуть панель': 'Collapse Panel', 'Развернуть панель': 'Expand Panel',
      'Обновить популярное': 'Refresh Popular', 'Вид: Список': 'View: List', 'Вид: Плитка': 'View: Grid',
      'Вид: Компактный': 'View: Compact', 'Свернуть все отделы': 'Collapse All Sections', 'Развернуть все отделы': 'Expand All Sections',
      'Продолжить': 'Resume', 'Пауза': 'Pause', 'Скрыть панель плеера': 'Hide Player Panel',
      'Показать панель плеера': 'Show Player Panel', 'Очистить очередь': 'Clear Queue',
      '15 минут': '15 minutes', '30 минут': '30 minutes', '60 минут': '60 minutes',
      'До конца трека': 'End of track', 'Своё время...': 'Custom time...', 'Выключить таймер': 'Turn off timer',
      'Новый плейлист': 'New Playlist', 'Плейлистов пока нет': 'No playlists yet',
      'Отмена': 'Cancel', 'ОК': 'OK', 'Готово': 'Done', 'Вкл': 'On',
      'Импорт плейлиста в Dusk': 'Import Playlist to Dusk', 'Перенести по ссылке': 'Import by URL',
      'Загрузить файл (JSON / CSV)': 'Upload File (JSON / CSV)',
      'Вставь ссылку на плейлист (Spotify, YT Music или SoundCloud)...': 'Paste playlist URL (Spotify, YT Music, or SoundCloud)...',
      'История версий Dusk': 'Dusk Changelog', 'Загрузка списка версий...': 'Loading releases...',
      'Загрузка релизов с GitHub...': 'Loading GitHub releases...', 'Текущая': 'Current', 'Новая': 'New',
      'Описание изменений не указано.': 'No release notes provided.',
      'Перетащите, чтобы переместить окно': 'Drag to move window', 'Закрепить поверх всех окон': 'Pin always on top',
      'Развернуть Dusk': 'Expand Dusk', 'Громкость': 'Volume', 'Выключить звук': 'Mute',
      'Перемешать очередь': 'Shuffle', 'Вперёд': 'Next', 'Повтор': 'Repeat', 'Ещё': 'More',

      // Тосты
      'Таймер сна выключен': 'Sleep timer off', 'Пауза в конце текущего трека': 'Will pause after current track',
      'Воспроизведение остановлено по таймеру': 'Playback stopped by sleep timer',
      'Локальные клавиши сброшены': 'In-app hotkeys reset', 'Глобальные клавиши сброшены': 'Global hotkeys reset',
      'Эквалайзер включён': 'Equalizer enabled', 'Эквалайзер выключен': 'Equalizer disabled',
      'Настройки сброшены': 'Settings reset', 'Бэкап сохранён': 'Backup exported',
      'Бэкап Dusk восстановлен': 'Dusk backup restored', 'Очередь очищена': 'Queue cleared',
      'История очищена': 'History cleared', 'Статистика сброшена': 'Stats reset',
      'Офлайн-кэш очищен': 'Offline cache cleared', 'Позиция мини-плеера сброшена': 'Mini-player position reset',
      'Автозапуск с Windows включён': 'Windows autostart enabled', 'Автозапуск с Windows выключен': 'Windows autostart disabled',
      'Устройство вывода изменено': 'Output device changed', 'Звук приглушён (18%)': 'Volume ducked (18%)',
      'Сохранение тона включено': 'Pitch preservation enabled', 'Режим Slowed / Nightcore (тон меняется со скоростью)': 'Slowed / Nightcore mode (pitch follows speed)',
      'Скачивание обновления...': 'Downloading update...', 'Обновление скачано, Dusk перезапускается...': 'Update downloaded, restarting Dusk...',
      'Плейлист пуст': 'Playlist is empty', 'Плейлист переименован': 'Playlist renamed',
      'Трек удалён из плейлиста': 'Track removed from playlist', 'Обложка обновлена': 'Cover updated', 'Обложка сброшена': 'Cover reset',
      'Не удалось скопировать': 'Failed to copy', 'Не удалось открыть папку данных': 'Failed to open data folder',
      'Трек не найден': 'Track not found',
      'Не удалось найти источник для скачивания': 'Could not find a source to download',
      'Разрешены загрузки только с github.com': 'Downloads are only allowed from github.com',
      'Скачанный архив обновления повреждён': 'Downloaded update archive is corrupted',
      'Тихое автообновление работает только в установленном Dusk.exe (не из python desktop.py)': 'Silent auto-update only works in installed Dusk.exe',
      'Повторить': 'Retry',
      'Не удалось загрузить треки. Проверьте подключение к сети.': 'Failed to load tracks. Check your network connection.',
      'Ошибка поиска. Проверьте подключение к сети.': 'Search failed. Check your network connection.',
      'Играть следующим': 'Play Next',
      'Сохранить очередь в плейлист': 'Save Queue as Playlist',
      'Удалить файл с диска': 'Delete File from Disk',
      'Только офлайн': 'Offline Only',
      'Доступно офлайн': 'Available offline',
      'Подтверждение': 'Confirmation',
      'Подтвердить': 'Confirm',
      'Очистить': 'Clear',
      'Лимит офлайн-кэша': 'Offline Cache Limit',
      'Автоматически удалять самые старые файлы при превышении': 'Automatically remove oldest files when exceeded',
      'Без лимита': 'Unlimited',
      'Уровень приглушения (Ducking)': 'Ducking Volume Level',
      'Громкость при быстром приглушении кнопкой или клавишей': 'Volume when ducking via button or hotkey',
      'Повтор одного трека': 'Repeat one track',
      'Повтор очереди': 'Repeat queue',
      'Повтор выключен': 'Repeat off',
      'Повтор: один трек': 'Repeat: one track',
      'Повтор: вся очередь': 'Repeat: queue',
      'Повтор: выкл': 'Repeat: off',
      'Локальный файл удалён': 'Local file deleted',
      'Очередь пуста': 'Queue is empty',
      'Треки': 'Tracks',
      'Альбомы': 'Albums',
      'Исполнители': 'Artists',
      'Альбом': 'Album',
      'Включить альбом': 'Play Album',
      'Треки альбома': 'Album Tracks',
      'Альбомы не найдены': 'No albums found',
      'Исполнители не найдены': 'No artists found',
      'Не удалось загрузить альбом': 'Failed to load album',
      'Прокси (HTTP / SOCKS5)': 'Proxy (HTTP / SOCKS5)',
      'Не задан': 'Not set',
      'Активен': 'Active',
      'Прокси сохранён': 'Proxy saved',
      'Прокси отключён': 'Proxy disabled',
      'Микс из библиотеки': 'Library Mix',
      'Папка с музыкой': 'Music Folder',
      'Перемешать': 'Shuffle',
      'Вперёд': 'Forward',
      'Активность за 7 дней': 'Last 7 Days Activity',
      'Источники': 'Sources',
      'Стрик прослушиваний': 'Listening Streak',
      'Отменить': 'Undo',
      'Сканирование папки...': 'Scanning folder...',
      'В папке не найдено аудиофайлов': 'No audio files found in folder',
      'Текст скопирован': 'Lyrics copied',
      'Коп.': 'Copy',
      'Обратная связь': 'Feedback',
      'Напиши, что починить, добавить, улучшить или убрать в Dusk — сообщение уйдёт напрямую разработчику.': 'Tell us what to fix, add, improve, or remove in Dusk — your message goes straight to the developer.',
      'Баг': 'Bug',
      'Идея': 'Feature',
      'Улучшить': 'Improve',
      'Убрать': 'Remove',
      'Опишите проблему или предложение...': 'Describe the issue or suggestion...',
      'Контакт для ответа (Telegram / Email, необязательно)': 'Contact for reply (Telegram / Email, optional)',
      'Прикрепить версию Dusk и лог ошибок (если есть)': 'Attach Dusk version and error log (if any)',
      'Отправить': 'Send',
      'Отправка...': 'Sending...',
      'Спасибо! Сообщение отправлено': 'Thanks! Your feedback was sent',
      'Напишите хотя бы пару слов (минимум 5 символов).': 'Please write at least a few words (min 5 characters).',
      'Ошибка отправки. Попробуйте позже.': 'Failed to send. Please try again later.',
      'Сервер обратной связи ещё не настроен': 'Feedback server is not configured yet',
      'Подождите немного перед повторной отправкой': 'Please wait a moment before sending again',
      'Сообщение слишком короткое (минимум 5 символов)': 'Message is too short (min 5 characters)',
      '250 МБ': '250 MB', '500 МБ': '500 MB', '1 ГБ': '1 GB', '2 ГБ': '2 GB',
      'Удалить плейлист?': 'Delete playlist?',
      'Сбросить настройки?': 'Reset settings?',
      'Все настройки оформления, плеера и клавиш вернутся к значениям по умолчанию. Плейлисты и любимые треки сохранятся.': 'All appearance, player, and hotkey settings will be reset to defaults. Your playlists and liked tracks will be kept.',
      'Очистить историю?': 'Clear history?',
      'Вся история прослушиваний будет удалена.': 'Your entire listening history will be deleted.',
      'Очистить офлайн-кэш?': 'Clear offline cache?',
      'Все сохранённые офлайн треки будут удалены с диска.': 'All offline cached tracks will be removed from disk.',
      'Сбросить статистику?': 'Reset stats?',
      'Вся статистика прослушиваний (время, топ треков и артистов) будет обнулена.': 'All listening stats (time, top tracks, and artists) will be reset.',
      'Удалить локальный файл?': 'Delete local file?',
      'Добавь треки в любимое или плейлисты': 'Add tracks to Liked or playlists first',
      'Выбор папки доступен в окне приложения Dusk': 'Folder selection is available in the Dusk desktop app',
      'Случайный микс из любимых треков и плейлистов': 'Random mix from liked tracks and playlists',
      'Подключить папку с музыкой с диска без копирования': 'Add a music folder from disk without copying files',
      'Показать только треки, доступные офлайн': 'Show only tracks available offline',
      'Перемешать и включить': 'Shuffle and play',
      'Размер шрифта текста': 'Lyrics font size',
      'Копировать весь текст': 'Copy full lyrics',
      'Предыдущий вариант': 'Previous variant',
      'Другой вариант текста': 'Next lyrics variant',
      'Вс': 'Sun', 'Пн': 'Mon', 'Вт': 'Tue', 'Ср': 'Wed', 'Чт': 'Thu', 'Пт': 'Fri', 'Сб': 'Sat'
    };

    const I18N_PATTERNS = [
      [/^Треков: (\d+)$/, 'Tracks: $1'],
      [/^Результаты поиска: (.+)$/, 'Search Results: $1'],
      [/^Похоже на (.+)$/, 'Similar to $1'],
      [/^Подписчиков: (.+)$/, 'Subscribers: $1'],
      [/^Сдвиг: ([+-]?[\d.]+)с$/, 'Offset: $1s'],
      [/^• ([\d.]+) МБ \((\d+) шт\.\)$/, '• $1 MB ($2 files)'],
      [/^• пусто$/, '• empty'],
      [/^Доступна новая версия v([^\s]+) \(установлена v([^\s]+)\)\.$/, 'New version v$1 available (installed v$2).'],
      [/^У тебя актуальная версия \(v([^\s]+)\)\.$/, 'You are up to date (v$1).'],
      [/^Доступно обновление Dusk v(.+)$/, 'Dusk v$1 update available'],
      [/^Dusk обновлён до v(.+)$/, 'Dusk updated to v$1'],
      [/^Установить v(.+)$/, 'Install v$1'],
      [/^Обновить до v(.+)$/, 'Update to v$1'],
      [/^Таймер сна: (\d+) мин$/, 'Sleep timer: $1 min'],
      [/^Назначено: (.+)$/, 'Bound: $1'],
      [/^Глобально: (.+)$/, 'Global: $1'],
      [/^В очереди: (.+)$/, 'Queued: $1'],
      [/^Добавлено в «(.+)»$/, 'Added to "$1"'],
      [/^Уже есть в «(.+)»$/, 'Already in "$1"'],
      [/^Создан плейлист «(.+)»$/, 'Created playlist "$1"'],
      [/^Удалён плейлист «(.+)»$/, 'Deleted playlist "$1"'],
      [/^Артист скрыт: (.+)$/, 'Hidden artist: $1'],
      [/^Артист возвращён: (.+)$/, 'Restored artist: $1'],
      [/^Скопировано: (.+)$/, 'Copied: $1'],
      [/^Название: (.+)$/, 'Title: $1'],
      [/^Артист: (.+)$/, 'Artist: $1'],
      [/^Звук приглушён \((\d+)%\)$/, 'Volume ducked ($1%)'],
      [/^Следующим: (.+)$/, 'Playing next: $1'],
      [/^Автоочистка кэша: удалено (\d+)$/, 'Cache pruned: removed $1'],
      [/^Убрано из очереди: (.+)$/, 'Removed from queue: $1'],
      [/^Микс из библиотеки: (\d+) треков$/, 'Library Mix: $1 tracks'],
      [/^Добавлено из папки: (\d+) треков$/, 'Added from folder: $1 tracks'],
      [/^Плейлист «(.+)» будет удалён без возможности восстановления\.$/, 'Playlist "$1" will be permanently deleted.'],
      [/^Файл «(.+)» будет удалён с диска и убран из всех плейлистов\.$/, 'File "$1" will be deleted from disk and removed from all playlists.'],
      [/^(\d+) дн\.$/, '$1 d'],
      [/^Громкость восстановлена \((\d+)%\)$/, 'Volume restored ($1%)'],
      [/^Найдено устройств: (\d+)$/, 'Devices found: $1'],
      [/^Устройство вывода (\d+)$/, 'Output device $1'],
      [/^(\d+) ч (\d+) м$/, '$1h $2m'],
      [/^(\d+) мин$/, '$1 min'],
      [/^(\d+)м$/, '$1m'],
      [/^([+-]?\d+) дБ$/, '$1 dB'],
      [/^([+-]?[\d.]+)с$/, '$1s'],
      [/^(\d+)с$/, '$1s']
    ];

    function translateStr(str, lang = settings.lang) {
      if (!str || lang !== 'en') return str;
      const m = str.match(/^(\s*)([\s\S]*?)(\s*)$/);
      if (!m || !m[2]) return str;
      const core = m[2];
      if (I18N_MAP[core]) return m[1] + I18N_MAP[core] + m[3];
      for (const [rx, rep] of I18N_PATTERNS) {
        if (rx.test(core)) return m[1] + core.replace(rx, rep) + m[3];
      }
      if (core.includes('Пробел')) return m[1] + core.replace(/Пробел/g, 'Space') + m[3];
      return str;
    }

    const _i18nTextOrig = new WeakMap();
    const _i18nAttrOrig = new WeakMap();
    const _I18N_SKIP = 'script, style, code, #curTime, #totTime, #waveTip, #miniProgTip, #miniVolHud, .t-title, .t-artist, .upnext-t, .upnext-a, .stat-name, .stat-sub, .rel-body, .lyric-line, .plain-lyrics, #artistDesc';
    let _i18nBusy = false;

    function applyI18nToTree(root, lang = settings.lang) {
      if (!root) return;
      _i18nBusy = true;
      try {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const parent = node.parentElement;
          if (!parent || parent.closest(_I18N_SKIP)) continue;
          const val = node.nodeValue;
          if (!val || !val.trim()) continue;
          if (!_i18nTextOrig.has(node)) _i18nTextOrig.set(node, val);
          const orig = _i18nTextOrig.get(node);
          const next = lang === 'en' ? translateStr(orig, 'en') : orig;
          if (node.nodeValue !== next) node.nodeValue = next;
        }

        const els = root.nodeType === 1 ? [root, ...root.querySelectorAll('[placeholder],[title]')] : [];
        els.forEach(el => {
          if (el.closest(_I18N_SKIP)) return;
          ['placeholder', 'title'].forEach(attr => {
            if (!el.hasAttribute(attr)) return;
            let map = _i18nAttrOrig.get(el);
            if (!map) { map = {}; _i18nAttrOrig.set(el, map); }
            if (!(attr in map)) map[attr] = el.getAttribute(attr);
            const orig = map[attr];
            const next = lang === 'en' ? translateStr(orig, 'en') : orig;
            if (el.getAttribute(attr) !== next) el.setAttribute(attr, next);
          });
        });
      } finally {
        _i18nBusy = false;
      }
    }

    const ACTIVE_LANG = settings.lang === 'en' ? 'en' : 'ru';

    function updateLangRestartNotice() {
      const el = document.getElementById('langRestartNotice');
      if (el) el.style.display = settings.lang !== ACTIVE_LANG ? 'flex' : 'none';
    }

    function setLanguage(lang) {
      const next = lang === 'en' ? 'en' : 'ru';
      settings.lang = next;
      saveStorage();
      document.getElementById('lang-ru')?.classList.toggle('active', next === 'ru');
      document.getElementById('lang-en')?.classList.toggle('active', next === 'en');
      updateLangRestartNotice();

      // Передаём выбор в desktop.py, чтобы трей прочитал его после перезапуска
      window.pywebview?.api?.set_language?.(next);

      if (next !== ACTIVE_LANG) {
        showToast(ACTIVE_LANG === 'en'
          ? 'Restart Dusk to apply the new language'
          : 'Перезапустите Dusk для смены языка');
      }
    }

    function restartDuskApp() {
      if (window.pywebview?.api?.restart_app) {
        window.pywebview.api.restart_app();
      } else {
        showToast(ACTIVE_LANG === 'en'
          ? 'Close Dusk (including tray) and open it again'
          : 'Закройте Dusk (включая трей) и откройте заново');
      }
    }

    const _origShowToastI18n = showToast;
    showToast = function(msg, undoLabel = null, onUndo = null) {
      const m = ACTIVE_LANG === 'en' ? translateStr(String(msg || ''), 'en') : msg;
      const u = (undoLabel && ACTIVE_LANG === 'en') ? translateStr(String(undoLabel), 'en') : undoLabel;
      _origShowToastI18n(m, u, onUndo);
    };

    const _origApplySettingsI18n = applySettings;
    applySettings = function() {
      _origApplySettingsI18n();
      document.getElementById('lang-ru')?.classList.toggle('active', (settings.lang || 'ru') === 'ru');
      document.getElementById('lang-en')?.classList.toggle('active', settings.lang === 'en');
      updateLangRestartNotice();
    };

    // Язык передаётся в desktop.py при переключении в setLanguage()

    new MutationObserver((mutations) => {
      if (_i18nBusy || ACTIVE_LANG !== 'en') return;
      mutations.forEach(m => {
        if (m.type === 'childList') {
          m.addedNodes.forEach(n => {
            if (n.nodeType === 1) applyI18nToTree(n, 'en');
            else if (n.nodeType === 3 && n.parentElement) applyI18nToTree(n.parentElement, 'en');
          });
        } else if (m.type === 'characterData' && m.target.parentElement) {
          _i18nTextOrig.set(m.target, m.target.nodeValue);
          applyI18nToTree(m.target.parentElement, 'en');
        }
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });

    document.documentElement.lang = ACTIVE_LANG;
    applySettings();
    hydrateStorageFromDisk();
    if (ACTIVE_LANG === 'en') applyI18nToTree(document.body, 'en');
