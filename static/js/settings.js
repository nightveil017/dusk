// Storage sync, settings UI, hotkeys, integrations, updates, and feedback
import {
  state, audio, COMPANION_ENABLED,
  DEFAULT_SETTINGS, DEFAULT_HOTKEYS, HOTKEY_LABELS,
  DEFAULT_GLOBAL_HOTKEYS, GLOBAL_HOTKEY_LABELS, PALETTE,
} from './state.js';
import { initAudioGraph, applyAudioEffects, applyEqGains, applyAudioSink, loadAudioOutputs } from './audioGraph.js';
import {
  initWaveSeek, updateWaveUI, drawMainSeek, drawMiniWave,
  startVisualizer, stopVisualizer, syncMiniPreview,
} from './visualizer.js';
import { updateLangRestartNotice } from './i18n.js';
import {
  escapeHtml, showToast, formatTime, openConfirmModal, setCoverImg,
  applyAccent, applyLayout, applyCollapsedStates, setZenBackdrop, extractCoverColor,
  switchTab, renderPanels,
} from './ui.js';
import {
  deduplicateAllPlaylists, renderSidebarPlaylists, refreshVisibleLists,
  updateNowLikeUI, parseCsvLine, extractTracksFromExternalJson, migrateLegacyPlaylistCovers,
  renderLibrary, openPlaylistDetail, closeImportModal,
} from './library.js';
import { syncDiscordRpc, setVolume } from './player.js';

export async function saveDiscordClientId() {
      const id = document.getElementById('dcClientIdInput').value.trim();
      if (!id) { showToast('Вставьте Discord Application ID'); return; }
      await fetch('/api/integrations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ discord_client_id: id })
      });
      state.settings.discordRpc = true; saveStorage(); applySettings();
      loadIntegrationsStatus(); syncDiscordRpc(true);
      showToast('Discord Application ID сохранён');
    }

export async function clearDiscordClientId() {
      await fetch('/api/integrations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ discord_client_id: '' })
      });
      document.getElementById('dcClientIdInput').value = '';
      loadIntegrationsStatus(); syncDiscordRpc(true);
      showToast('Discord RPC отключён');
    }


    let _storageSyncTimer = null;
export function _collectStoragePayload() {
      return {
        mh_settings: state.settings,
        mh_favs: state.favorites,
        mh_playlists: state.playlists,
        mh_blocked: state.blockedArtists,
        mh_history: state.historyTracks,
        mh_search_hist: state.searchHistory,
        mh_collapsed: state.collapsedSections,
        mh_lyric_offsets: state.lyricOffsets,
        mh_stats: state.statsData,
      }
    }

export function syncStorageToDisk() {
      clearTimeout(_storageSyncTimer);
      _storageSyncTimer = setTimeout(() => {
        fetch('/api/storage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(_collectStoragePayload()),
        }).catch(() => {});
      }, 600);
    }

export async function hydrateStorageFromDisk() {
      try {
        const res = await fetch('/api/storage');
        if (!res.ok) return;
        const json = await res.json();
        const d = json && json.data;
        if (!d || typeof d !== 'object') return;
        const hasDiskData = Object.keys(d).length > 0;
        const hasLocalLibrary = state.favorites.length > 0 || state.playlists.length > 0 || state.historyTracks.length > 0;
        if (!hasDiskData) {
          syncStorageToDisk();
          return;
        }
        if (!hasLocalLibrary) {
          if (d.mh_settings && typeof d.mh_settings === 'object') {
            state.settings = Object.assign({}, DEFAULT_SETTINGS, d.mh_settings);
            state.settings.hotkeys = Object.assign({}, DEFAULT_HOTKEYS, d.mh_settings.hotkeys || {});
            state.settings.globalHotkeys = Object.assign({}, DEFAULT_GLOBAL_HOTKEYS, d.mh_settings.globalHotkeys || {});
          }
          if (Array.isArray(d.mh_favs)) state.favorites = d.mh_favs;
          if (Array.isArray(d.mh_playlists)) state.playlists = d.mh_playlists;
          if (Array.isArray(d.mh_blocked)) state.blockedArtists = d.mh_blocked;
          if (Array.isArray(d.mh_history)) state.historyTracks = d.mh_history;
          if (Array.isArray(d.mh_search_hist)) state.searchHistory = d.mh_search_hist;
          if (d.mh_collapsed && typeof d.mh_collapsed === 'object') state.collapsedSections = d.mh_collapsed;
          if (d.mh_lyric_offsets && typeof d.mh_lyric_offsets === 'object') state.lyricOffsets = d.mh_lyric_offsets;
          if (d.mh_stats && typeof d.mh_stats === 'object') state.statsData = d.mh_stats;
          saveStorage();
          applySettings();
          renderSidebarPlaylists();
          refreshVisibleLists();
          migrateLegacyPlaylistCovers();
        }
      } catch {}
    }

export function saveStorage() {
      localStorage.setItem('mh_settings', JSON.stringify(state.settings));
      localStorage.setItem('mh_favs', JSON.stringify(state.favorites));
      localStorage.setItem('mh_playlists', JSON.stringify(state.playlists));
      localStorage.setItem('mh_blocked', JSON.stringify(state.blockedArtists));
      localStorage.setItem('mh_history', JSON.stringify(state.historyTracks));
      localStorage.setItem('mh_search_hist', JSON.stringify(state.searchHistory));
      localStorage.setItem('mh_collapsed', JSON.stringify(state.collapsedSections));
      localStorage.setItem('mh_lyric_offsets', JSON.stringify(state.lyricOffsets));
      localStorage.setItem('mh_stats', JSON.stringify(state.statsData));
      syncStorageToDisk();
    }


    /* НАСТРОЙКИ, ХОТКЕИ, ПЛОЩАДКИ И ОБНОВЛЕНИЯ */
export function switchSettingsCat(cat) {
      state.recordingHotkey = null;
      document.querySelectorAll('.set-tab-btn').forEach(b => b.classList.remove('active'));
      document.getElementById(`stab-${cat}`)?.classList.add('active');
      document.querySelectorAll('.set-pane').forEach(p => p.classList.remove('active'));
      document.getElementById(`spane-${cat}`)?.classList.add('active');
      if (cat === 'hotkeys') renderHotkeysEditor();
      if (cat === 'player') loadAudioOutputs(false);
      if (cat === 'integrations' || cat === 'data') loadIntegrationsStatus();
    }

export function formatComboDisplay(combo) {
      if (!combo) return 'Не задано';
      const map = { Space: 'Пробел', ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓' };
      return combo.split('+').map(p => map[p] || (p.startsWith('Key') ? p.slice(3) : (p.startsWith('Digit') ? p.slice(5) : p))).join(' + ');
    }

export function eventToCombo(e) {
      const mods = [];
      if (e.ctrlKey || e.metaKey) mods.push('Ctrl');
      if (e.altKey) mods.push('Alt');
      if (e.shiftKey) mods.push('Shift');
      const ignore = ['ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'];
      if (ignore.includes(e.code)) return null;
      mods.push(e.code);
      return mods.join('+');
    }

export function syncGlobalHotkeys() {
  window.pywebview?.api?.set_global_hotkeys(!!state.settings.globalHotkeysEnabled, state.settings.globalHotkeys);
}

export function renderHotkeysEditor() {
  const box = document.getElementById('hotkeysList'); box.innerHTML = '';
  HOTKEY_LABELS.forEach(item => {
    const isRec = state.recordingHotkey === item.key;
    const row = document.createElement('div'); row.className = 'set-row';
    row.innerHTML = `<div class="set-info"><div class="set-name">${item.name}</div></div><button class="hotkey-btn ${isRec ? 'recording' : ''}">${isRec ? 'Нажмите клавишу...' : formatComboDisplay(state.settings.hotkeys[item.key])}</button>`;
    row.querySelector('.hotkey-btn').onclick = () => { state.recordingHotkey = isRec ? null : item.key; renderHotkeysEditor(); };
    box.appendChild(row);
  });

  const gBox = document.getElementById('globalHotkeysList');
  if (gBox) {
    gBox.innerHTML = '';
    GLOBAL_HOTKEY_LABELS.forEach(item => {
      const recKey = `global:${item.key}`;
      const isRec = state.recordingHotkey === recKey;
      const row = document.createElement('div'); row.className = 'set-row';
      row.innerHTML = `<div class="set-info"><div class="set-name">${item.name}</div></div><button class="hotkey-btn ${isRec ? 'recording' : ''}">${isRec ? 'Нажмите комбинацию...' : formatComboDisplay(state.settings.globalHotkeys[item.key])}</button>`;
      row.querySelector('.hotkey-btn').onclick = () => { state.recordingHotkey = isRec ? null : recKey; renderHotkeysEditor(); };
      gBox.appendChild(row);
    });
  }
  document.getElementById('searchKbdHint').innerText = formatComboDisplay(state.settings.hotkeys.search);
}

export function resetHotkeys() {
  state.settings.hotkeys = { ...DEFAULT_HOTKEYS }; state.recordingHotkey = null;
  saveStorage(); renderHotkeysEditor(); showToast('Локальные клавиши сброшены');
}

export function resetGlobalHotkeys() {
  state.settings.globalHotkeys = { ...DEFAULT_GLOBAL_HOTKEYS }; state.recordingHotkey = null;
  saveStorage(); renderHotkeysEditor(); syncGlobalHotkeys(); showToast('Глобальные клавиши сброшены');
}

export async function loadIntegrationsStatus() {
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

        if (COMPANION_ENABLED && data.companion_available && !window.__duskCompanionBooted) {
          window.__duskCompanionBooted = true;
          import('/companion-src/index.js')
            .then((mod) => mod?.initCompanion?.())
            .catch(() => {});
        }
      } catch {}
    }

export async function saveProxyUrl() {
      const val = document.getElementById('proxyUrlInput')?.value.trim() || '';
      await fetch('/api/integrations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proxy_url: val })
      });
      loadIntegrationsStatus();
      showToast(val ? 'Прокси сохранён' : 'Прокси отключён');
    }

export async function clearProxyUrl() {
      await fetch('/api/integrations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proxy_url: '' })
      });
      const inp = document.getElementById('proxyUrlInput');
      if (inp) inp.value = '';
      loadIntegrationsStatus();
      showToast('Прокси отключён');
    }

export async function saveSpotifyCreds() {
      const id = document.getElementById('spClientIdInput').value.trim();
      const secret = document.getElementById('spClientSecretInput').value.trim();
      if (!id || !secret) { showToast('Введите Client ID и Client Secret'); return; }
      const res = await fetch('/api/integrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spotify_client_id: id, spotify_client_secret: secret }) });
      const data = await res.json();
      document.getElementById('spClientSecretInput').value = '';
      loadIntegrationsStatus();
      showToast(data.spotify_connected ? 'Spotify подключён' : 'Ключи сохранены, но Spotify не ответил');
    }

export async function clearSpotifyCreds() {
      await fetch('/api/integrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spotify_client_id: '', spotify_client_secret: '' }) });
      document.getElementById('spClientIdInput').value = ''; document.getElementById('spClientSecretInput').value = '';
      loadIntegrationsStatus(); showToast('Spotify отключён');
    }

export async function saveSoundCloudToken() {
      const token = document.getElementById('scTokenInput').value.trim();
      if (!token) { showToast('Вставьте oauth_token'); return; }
      await fetch('/api/integrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soundcloud_token: token }) });
      document.getElementById('scTokenInput').value = '';
      loadIntegrationsStatus(); showToast('Токен SoundCloud сохранён');
    }

export async function clearSoundCloudToken() {
      await fetch('/api/integrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soundcloud_token: '' }) });
      document.getElementById('scTokenInput').value = '';
      loadIntegrationsStatus(); showToast('Токен SoundCloud удалён');
    }

export async function saveGithubRepo() {
      const repo = document.getElementById('ghRepoInput').value.trim();
      await fetch('/api/integrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ github_repo: repo }) });
      showToast(repo ? `Репозиторий сохранён: ${repo}` : 'Репозиторий очищен');
    }

export async function checkForUpdates(silent = false) {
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
          state.latestUpdateInfo = data;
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

export async function installLatestUpdate(customUrl = null, customFile = null) {
      const url = customUrl || state.latestUpdateInfo?.download_url;
      const filename = customFile || state.latestUpdateInfo?.filename || 'Dusk_update.zip';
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

export function formatReleaseBody(md) {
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

export function closeChangelogModal() {
      document.getElementById('changelogModal')?.classList.remove('open');
    }

    let feedbackCategory = 'bug';

export function setFeedbackCat(cat) {
      feedbackCategory = cat || 'bug';
      ['bug', 'feature', 'improve', 'remove'].forEach(c => {
        document.getElementById(`fbc-${c}`)?.classList.toggle('active', c === feedbackCategory);
      });
    }

export function openFeedbackModal() {
      setFeedbackCat(feedbackCategory);
      const st = document.getElementById('fbStatusText');
      if (st) st.innerText = '';
      document.getElementById('feedbackModal')?.classList.add('open');
      setTimeout(() => document.getElementById('fbMessageInput')?.focus(), 30);
    }

export function closeFeedbackModal() {
      document.getElementById('feedbackModal')?.classList.remove('open');
    }

export async function sendFeedback() {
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

export async function openChangelogModal() {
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

export function saveSession(force = false) {
      const now = Date.now();
      if (!force && now - state.lastSessionSave < 2500) return;
      state.lastSessionSave = now;
      if (!state.currentTrack) return;
      localStorage.setItem('mh_session', JSON.stringify({
        queue: state.queue.slice(0, 60), currentIndex: state.currentIndex, currentTrack: state.currentTrack,
        currentTime: audio.src ? audio.currentTime : state.pendingResumeTime, isShuffle: state.isShuffle
      }));
    }


export function restoreSession() {
      try {
        const s = JSON.parse(localStorage.getItem('mh_session') || 'null');
        if (!s || !s.currentTrack) {
          ['nowCover', 'rpCover', 'zenCover', 'miniCover'].forEach(id => setCoverImg(document.getElementById(id), null));
          return;
        }
        state.queue = Array.isArray(s.queue) && s.queue.length ? s.queue : [s.currentTrack];
        state.currentIndex = Math.max(0, Math.min(s.currentIndex || 0, state.queue.length - 1));
        state.currentTrack = state.queue[state.currentIndex] || s.currentTrack;
        state.pendingResumeTime = Number(s.currentTime) || 0;
        state.isShuffle = !!s.isShuffle;
        document.getElementById('shuffleBtn').classList.toggle('active', state.isShuffle);

        initWaveSeek(`${state.currentTrack.title}_${state.currentTrack.artist}`);
        ['nowTitle', 'rpTitle', 'zenTitle', 'miniTitle'].forEach(id => document.getElementById(id).innerText = state.currentTrack.title);
        ['nowArtist', 'rpArtist', 'zenArtist', 'miniArtist'].forEach(id => document.getElementById(id).innerText = state.currentTrack.artist);
        ['nowCover', 'rpCover', 'zenCover', 'miniCover'].forEach(id => setCoverImg(document.getElementById(id), state.currentTrack.cover));
        if (state.currentTrack.cover) {
          setZenBackdrop(state.currentTrack.cover);
          if (state.settings.coverAccent) extractCoverColor(state.currentTrack.cover);
        }
        document.getElementById('curTime').innerText = formatTime(state.pendingResumeTime);
        document.getElementById('totTime').innerText = state.currentTrack.duration || '0:00';
        updateNowLikeUI(); renderPanels();
      } catch {
        ['nowCover', 'rpCover', 'zenCover', 'miniCover'].forEach(id => setCoverImg(document.getElementById(id), null));
      }
    }


export function setOpt(key, val) {
      state.settings[key] = val; saveStorage(); applySettings();
      if (key === 'playerLayout' || key === 'zenLayout') renderPanels();
    }
export function toggleSetting(key) {
      state.settings[key] = !state.settings[key];
      if (!state.settings.srcYt && !state.settings.srcSc && !state.settings.srcSp) { state.settings.srcYt = true; showToast('Нужна хотя бы одна площадка'); }
      saveStorage(); applySettings();
      if (key === 'coverAccent' && state.settings.coverAccent && state.currentTrack && state.currentTrack.cover) extractCoverColor(state.currentTrack.cover);
      if (key === 'discordRpc') syncDiscordRpc(true);
      if (key === 'globalHotkeysEnabled') syncGlobalHotkeys();
      if (key === 'normalizeVolume') { if (state.settings.normalizeVolume) initAudioGraph(); applyAudioEffects(); }
if (key === 'liveVisualizer') {
  if (state.settings.liveVisualizer) { initAudioGraph(); if (!audio.paused) startVisualizer(); }
  else stopVisualizer();
}
    }

export function updatePitchUI() {
      const keep = !!state.settings.preservesPitch;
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

export function togglePitchPreserve() {
      state.settings.preservesPitch = !state.settings.preservesPitch;
      saveStorage(); updatePitchUI();
      showToast(state.settings.preservesPitch ? 'Сохранение тона включено' : 'Режим Slowed / Nightcore (тон меняется со скоростью)');
    }

export function applySettings() {
      document.body.dataset.theme = state.settings.theme || 'midnight';
      document.body.classList.toggle('no-glow', !state.settings.ambientGlow);
      document.body.classList.toggle('no-lyric-blur', !state.settings.lyricBlur);
      document.body.classList.toggle('hide-badges', !!state.settings.hideBadges);
      document.getElementById('waveSeek').classList.toggle('line-mode', state.settings.seekStyle === 'line');
      document.getElementById('zenBody').classList.toggle('cover-only', state.settings.zenLayout === 'cover');
      if (!state.settings.coverAccent) applyAccent(state.settings.fixedAccent);

      ['coverAccent', 'ambientGlow', 'hideBadges', 'lyricBlur', 'autoRadio', 'keepSpeed', 'swapPanels', 'rightOpen', 'minimizeToTray', 'crossfade', 'liveVisualizer', 'normalizeVolume', 'discordRpc', 'globalHotkeysEnabled', 'srcYt', 'srcSc', 'srcSp'].forEach(k => {
        document.getElementById(`sw-${k}`)?.classList.toggle('on', !!state.settings[k]);
      });

      document.getElementById('fixedColorRow').style.opacity = state.settings.coverAccent ? '0.45' : '1';
      ['midnight', 'oled', 'graphite'].forEach(v => document.getElementById(`th-${v}`)?.classList.toggle('active', state.settings.theme === v));
      ['wave', 'line'].forEach(v => document.getElementById(`sk-${v}`)?.classList.toggle('active', state.settings.seekStyle === v));
      ['split', 'cover'].forEach(v => document.getElementById(`zn-${v}`)?.classList.toggle('active', state.settings.zenLayout === v));
      ['sidebar', 'standard'].forEach(v => document.getElementById(`plm-${v}`)?.classList.toggle('active', state.settings.playerLayout === v));
      ['menu', 'cycle'].forEach(v => document.getElementById(`tm-${v}`)?.classList.toggle('active', state.settings.timerMode === v));
      ['home', 'library', 'history'].forEach(v => document.getElementById(`st-${v}`)?.classList.toggle('active', state.settings.startTab === v));
      [5, 10, 15].forEach(s => document.getElementById(`ld-${s}`)?.classList.toggle('active', state.settings.lyricDelay === s));
      [2, 3, 5].forEach(s => document.getElementById(`cf-${s}`)?.classList.toggle('active', (state.settings.crossfadeSec || 3) === s));
      [10, 18, 30].forEach(v => document.getElementById(`dk-${v}`)?.classList.toggle('active', (state.settings.duckLevel || 18) === v));
      [0, 250, 500, 1024, 2048].forEach(mb => document.getElementById(`cl-${mb}`)?.classList.toggle('active', (state.settings.cacheLimitMb ?? 500) === mb));
      document.getElementById('searchKbdHint').innerText = formatComboDisplay(state.settings.hotkeys.search);
      document.getElementById('eqOpenBtn')?.classList.toggle('active', !!state.settings.eqEnabled);

      updatePitchUI(); applyLayout(); renderSwatches(); renderBlockedArtists();
      const prog = state.settings.miniProgStyle || 'line';
      const anim = state.settings.miniBorderAnim || 'none';
      ['wave', 'curve', 'line'].forEach(v => document.getElementById(`sk-${v}`)?.classList.toggle('active', state.settings.seekStyle === v));
      ['line', 'fill', 'wave', 'none'].forEach(v => document.getElementById(`mp-${v}`)?.classList.toggle('active', prog === v));
      ['none', 'neon', 'pulse', 'aurora', 'edges'].forEach(v => document.getElementById(`mb-${v}`)?.classList.toggle('active', anim === v));
      const mpEl = document.getElementById('miniPlayer');
      if (mpEl) {
        mpEl.dataset.progStyle = prog;
        mpEl.dataset.borderAnim = anim;
        if (anim !== 'pulse' && anim !== 'edges') mpEl.style.setProperty('--mini-bass', '0');
      }
      if ((anim === 'pulse' || anim === 'edges') && !state.analyserNode) initAudioGraph();
      syncMiniPreview();
      drawMainSeek(null, null); drawMiniWave(null, null);
      if (!audio.paused) startVisualizer();
      document.getElementById('lang-ru')?.classList.toggle('active', (state.settings.lang || 'ru') === 'ru');
      document.getElementById('lang-en')?.classList.toggle('active', state.settings.lang === 'en');
      updateLangRestartNotice();
    }

export function renderSwatches() {
      const box = document.getElementById('colorSwatches'); box.innerHTML = '';
      PALETTE.forEach(c => {
        const s = document.createElement('div');
        s.className = `swatch ${state.settings.fixedAccent === c ? 'active' : ''}`;
        s.style.background = c; s.style.color = c;
        s.onclick = () => { state.settings.fixedAccent = c; state.settings.coverAccent = false; saveStorage(); applySettings(); };
        box.appendChild(s);
      });
    }

export function renderBlockedArtists() {
      const box = document.getElementById('blockedArtistsBox'); box.innerHTML = '';
      if (!state.blockedArtists.length) { box.innerHTML = '<span style="font-size:12px; color:var(--muted)">Список пуст</span>'; return; }
      state.blockedArtists.forEach(artist => {
        const chip = document.createElement('div'); chip.className = 'blocked-chip';
        chip.innerHTML = `<span>${escapeHtml(artist)}</span><button title="Вернуть">×</button>`;
        chip.querySelector('button').onclick = () => {
          state.blockedArtists = state.blockedArtists.filter(a => a !== artist);
          saveStorage(); renderBlockedArtists();
          state.popularTracks = state.cachedHomeTracks.filter(t => !state.blockedArtists.includes(t.artist));
          refreshVisibleLists(); showToast(`Артист возвращён: ${artist}`);
        };
        box.appendChild(chip);
      });
    }

export function exportBackup() {
      const payload = {
        favorites: state.favorites,
        playlists: state.playlists,
        blockedArtists: state.blockedArtists,
        historyTracks: state.historyTracks,
        searchHistory: state.searchHistory,
        settings: state.settings,
        collapsedSections: state.collapsedSections,
        lyricOffsets: state.lyricOffsets,
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'dusk-backup.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('Бэкап сохранён');
    }

export function handleImportFile(e) {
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
            state.playlists.push({ name: baseName, tracks });
            deduplicateAllPlaylists(); saveStorage(); renderSidebarPlaylists(); closeImportModal();
            switchTab('library'); openPlaylistDetail(state.playlists.length - 1);
            showToast(`Импортирован плейлист «${baseName}» (${tracks.length} треков)`);
            return;
          }

          const data = JSON.parse(reader.result);
          const isDuskBackup = data && typeof data === 'object' && !Array.isArray(data) &&
            (Boolean(data.settings) || (Array.isArray(data.favorites) && Array.isArray(data.playlists)));

          if (isDuskBackup) {
            if (Array.isArray(data.favorites)) state.favorites = data.favorites;
            if (Array.isArray(data.playlists)) state.playlists = data.playlists;
            if (Array.isArray(data.blockedArtists)) state.blockedArtists = data.blockedArtists;
            if (Array.isArray(data.historyTracks)) state.historyTracks = data.historyTracks;
            if (Array.isArray(data.searchHistory)) state.searchHistory = data.searchHistory;
            if (data.lyricOffsets) state.lyricOffsets = data.lyricOffsets;
            if (data.settings) {
              state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings);
              state.settings.hotkeys = Object.assign({}, DEFAULT_HOTKEYS, data.settings.hotkeys || {});
              state.settings.globalHotkeys = Object.assign({}, DEFAULT_GLOBAL_HOTKEYS, data.settings.globalHotkeys || {});
              if (!Array.isArray(state.settings.eqBands) || state.settings.eqBands.length !== 5) state.settings.eqBands = [0, 0, 0, 0, 0];
            }
            if (data.collapsedSections) state.collapsedSections = data.collapsedSections;
            deduplicateAllPlaylists(); saveStorage(); applySettings(); renderSidebarPlaylists(); refreshVisibleLists(); closeImportModal();
            showToast('Бэкап Dusk восстановлен');
          } else {
            const tracks = extractTracksFromExternalJson(data);
            if (!tracks.length) { showToast('Формат JSON не распознан — используй импорт по ссылке'); return; }
            state.playlists.push({ name: baseName, tracks });
            deduplicateAllPlaylists(); saveStorage(); renderSidebarPlaylists(); closeImportModal();
            switchTab('library'); openPlaylistDetail(state.playlists.length - 1);
            showToast(`Импортировано: ${tracks.length} треков`);
          }
        } catch { showToast('Ошибка чтения файла'); }
      };
      reader.readAsText(file); e.target.value = '';
    }

export async function resetAllSettings() {
      const ok = await openConfirmModal('Сбросить настройки?', 'Все настройки оформления, плеера и клавиш вернутся к значениям по умолчанию. Плейлисты и любимые треки сохранятся.', 'Сбросить');
      if (!ok) return;
      const keepLang = state.settings.lang || 'ru';
      state.settings = Object.assign({}, DEFAULT_SETTINGS, {
        lang: keepLang,
        hotkeys: { ...DEFAULT_HOTKEYS },
        globalHotkeys: { ...DEFAULT_GLOBAL_HOTKEYS },
        eqBands: [0, 0, 0, 0, 0]
      });
      state.collapsedSections = {};
      saveStorage(); applySettings(); applyEqGains(); applyCollapsedStates(); renderHotkeysEditor(); syncGlobalHotkeys();
      if (typeof applyAudioSink === 'function') applyAudioSink('', true);
      showToast('Настройки сброшены');
    }


export function checkWhatsNewPopup(curVer) {
      if (state.whatsNewChecked || !curVer) return;
      state.whatsNewChecked = true;
      const lastVer = localStorage.getItem('mh_last_version');
      localStorage.setItem('mh_last_version', curVer);
      if (lastVer && lastVer !== curVer) {
        setTimeout(() => {
          openChangelogModal();
          showToast(`Dusk обновлён до v${curVer}`);
        }, 1200);
      }
    }

export async function loadAutostartStatus() {
      try {
        const res = await fetch('/api/system/autostart');
        const data = await res.json();
        document.getElementById('sw-autostart')?.classList.toggle('on', !!data.enabled);
      } catch {}
    }

export async function toggleAutostart() {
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
  

export function filterSettings(raw) {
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

