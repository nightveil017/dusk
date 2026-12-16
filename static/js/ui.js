// Core UI helpers, modals, context menus, layout, navigation, and panel rendering
import { state, audio, COMPANION_ENABLED, COVER_PLACEHOLDER } from './state.js';
import { withToken, deletePlaylistCoverByUrl } from './api.js';
import { ACTIVE_LANG, translateStr } from './i18n.js';
import {
  saveStorage, saveSession, applySettings, toggleSetting, filterSettings, renderHotkeysEditor, loadIntegrationsStatus,
} from './settings.js';
import { loadAudioOutputs, openEqModal } from './audioGraph.js';
import {
  renderLibrary, renderHistoryList, renderStats, renderSidebarPlaylists, refreshVisibleLists,
  openPlaylistDetail, openArtistPage, openAlbumPage, searchTracks, searchCurrentArtist, loadHome,
  pickPlaylistCover, renamePlaylist, deletePlaylist, removeTrackFromPlaylist,
  addTrackToPlaylist, createPlaylistPrompt, openImportModal, isSameTrack,
  isLiked, toggleLike, hideArtist, getCacheKey, downloadTrackOffline, removeTrackOffline,
  loadCacheStats,
} from './library.js';
import {
  startQueue, playTrack, togglePlay, nextTrack, startTrackRadio,
  insertIntoQueue, removeFromQueue, moveQueueItem,
  playNextInQueue, addToQueue, deleteLocalFileFromDisk, saveQueueAsPlaylist,
  closeSleepMenu,
} from './player.js';
import { ensureLyricsLoaded, mountLyricsInto } from './lyrics.js';

let toastTimer = null;

export function escapeHtml(value) {
      return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    /* УПРАВЛЕНИЕ ОКНОМ (PYWEBVIEW) */
export function winMinimize() { window.pywebview?.api?.minimize(); }
export function winToggleMax() { window.pywebview?.api?.toggle_maximize(); }
export function winClose() {
      if (window.pywebview?.api?.close_window) window.pywebview.api.close_window(!!state.settings.minimizeToTray);
      else window.close();
    }


export function parseDurationSec(durStr) {
      if (!durStr || typeof durStr !== 'string') return 0;
      const parts = durStr.split(':').map(Number);
      if (parts.some(isNaN)) return 0;
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      return 0;
    }

    /* МОДАЛКА ВВОДА */
export function openInputModal(title, defaultValue = '', placeholder = '', type = 'text') {
      return new Promise((resolve) => {
        state.inputModalResolve = resolve;
        document.getElementById('inputModalTitle').innerText = title;
        const field = document.getElementById('inputModalField');
        field.type = type; field.value = defaultValue; field.placeholder = placeholder;
        document.getElementById('inputModal').classList.add('open');
        setTimeout(() => { field.focus(); field.select(); }, 20);
      });
    }

export function closeInputModal(value = null) {
      const modal = document.getElementById('inputModal');
      if (!modal.classList.contains('open')) return;
      modal.classList.remove('open');
      if (state.inputModalResolve) { const res = state.inputModalResolve; state.inputModalResolve = null; res(value); }
    }
export function submitInputModal() { closeInputModal(document.getElementById('inputModalField').value); }

    /* МОДАЛКА ПОДТВЕРЖДЕНИЯ */
export function openConfirmModal(title, text, okLabel = 'Подтвердить') {
      return new Promise((resolve) => {
        state.confirmModalResolve = resolve;
        document.getElementById('confirmModalTitle').innerText = title;
        document.getElementById('confirmModalText').innerText = text;
        document.getElementById('confirmModalOk').innerText = okLabel;
        document.getElementById('confirmModal').classList.add('open');
      });
    }

export function closeConfirmModal(confirmed = false) {
      const modal = document.getElementById('confirmModal');
      if (!modal || !modal.classList.contains('open')) return;
      modal.classList.remove('open');
      if (state.confirmModalResolve) { const res = state.confirmModalResolve; state.confirmModalResolve = null; res(!!confirmed); }
    }



export function showToast(msg, undoLabel = null, onUndo = null) {
      msg = ACTIVE_LANG === 'en' ? translateStr(String(msg || ''), 'en') : msg;
      if (undoLabel && ACTIVE_LANG === 'en') undoLabel = translateStr(String(undoLabel), 'en');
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

export async function copyText(text, label = 'Скопировано') {
      if (!text) return;
      try { await navigator.clipboard.writeText(text); showToast(`${label}: ${text}`); }
      catch { showToast('Не удалось скопировать'); }
    }
export function copyCurrentFull() { if (state.currentTrack) copyText(`${state.currentTrack.artist} — ${state.currentTrack.title}`, 'Скопировано'); }

export function setCustomDragGhost(e, track) {
      const ghost = document.getElementById('dragGhost');
      setCoverImg(document.getElementById('dgImg'), track.cover);
      document.getElementById('dgTitle').innerText = track.title || '';
      document.getElementById('dgArtist').innerText = track.artist || '';
      e.dataTransfer.setDragImage(ghost, 24, 24);
    }

export function setZenBackdrop(url) {
      const el = document.getElementById('zenBg');
      if (!el) return;
      if (!url) { el.style.backgroundImage = ''; return; }
      const safe = String(url).replace(/['"\\()\r\n]/g, encodeURIComponent);
      el.style.backgroundImage = `url("${safe}")`;
    }


export function applyAccent(color) {
      state.accentColor = (color || '').trim() || '#fbbf24';
      document.documentElement.style.setProperty('--accent', state.accentColor);
      document.documentElement.style.setProperty('--accent-glow', state.accentColor + '44');
    }

export function extractCoverColor(coverUrl) {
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
          if (state.settings.coverAccent) applyAccent(hex);
        } catch {}
      };
      img.src = withToken(`/api/img_proxy?url=${encodeURIComponent(coverUrl)}`);
    }

    /* МОДУЛЬНАЯ РАСКЛАДКА */
export function applyLayout() {
      const ws = document.getElementById('workspace');
      const left = document.getElementById('leftSidebar');
      const right = document.getElementById('rightPanel');
      const rSplit = document.getElementById('rightSplitter');
      const lSplit = document.getElementById('leftSplitter');
      const isStandard = state.settings.playerLayout === 'standard';
      const showRight = !isStandard && !!state.settings.rightOpen;

      ws.classList.toggle('swapped', !!state.settings.swapPanels);
      left.classList.toggle('collapsed', !!state.settings.leftCollapsed);
      left.style.width = state.settings.leftCollapsed ? '68px' : `${state.settings.leftWidth}px`;
      lSplit.style.display = state.settings.leftCollapsed ? 'none' : 'block';

      right.classList.toggle('hidden', !showRight);
      right.style.width = `${state.settings.rightWidth}px`;
      rSplit.style.display = showRight ? 'block' : 'none';

      document.getElementById('toggleRightBtn').style.display = isStandard ? 'none' : 'flex';
      document.getElementById('toggleRightBtn').classList.toggle('active', showRight);
      document.getElementById('rightOpenRow').style.display = isStandard ? 'none' : 'flex';
      document.getElementById('barExpandBtn').style.display = isStandard ? 'flex' : 'none';
    }

export function toggleSidebarCollapse() { state.settings.leftCollapsed = !state.settings.leftCollapsed; saveStorage(); applyLayout(); }
export function toggleRightPanel(force = null) {
      if (state.settings.playerLayout === 'standard') { toggleZenMode(); return; }
      state.settings.rightOpen = force !== null ? force : !state.settings.rightOpen;
      saveStorage(); applyLayout(); applySettings();
      if (state.settings.rightOpen) renderPanels();
      window.dispatchEvent(new CustomEvent('dusk:companion-dock-change'));
    }

export function setupSplitter(splitterId, side) {
      const el = document.getElementById(splitterId);
      el.addEventListener('dblclick', () => {
        if (side === 'left') state.settings.leftWidth = 240; else state.settings.rightWidth = 360;
        saveStorage(); applyLayout(); showToast('Ширина панели сброшена');
      });
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const startX = e.clientX, startW = side === 'left' ? state.settings.leftWidth : state.settings.rightWidth;
        document.body.classList.add('resizing'); el.classList.add('active');
        const onMove = (ev) => {
          const rawDx = ev.clientX - startX, dir = state.settings.swapPanels ? -1 : 1;
          if (side === 'left') {
            state.settings.leftWidth = Math.max(180, Math.min(360, startW + rawDx * dir));
            document.getElementById('leftSidebar').style.width = `${state.settings.leftWidth}px`;
          } else {
            state.settings.rightWidth = Math.max(270, Math.min(560, startW - rawDx * dir));
            document.getElementById('rightPanel').style.width = `${state.settings.rightWidth}px`;
          }
        };
        const onUp = () => {
          document.body.classList.remove('resizing'); el.classList.remove('active');
          saveStorage(); window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
      });
    }


    /* ИСТОРИЯ ПОИСКА */
export function addSearchHistory(q) {
      state.searchHistory = state.searchHistory.filter(x => x.toLowerCase() !== q.toLowerCase());
      state.searchHistory.unshift(q); if (state.searchHistory.length > 7) state.searchHistory = state.searchHistory.slice(0, 7);
      saveStorage();
    }
export function openSearchHistory() {
      if (state.activeMainTab === 'settings') return;
      const dd = document.getElementById('searchDropdown');
      if (!state.searchHistory.length) { dd.classList.remove('open'); return; }
      dd.innerHTML = '';
      state.searchHistory.forEach(q => {
        const item = document.createElement('div'); item.className = 'sh-item';
        item.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><span class="sh-text">${escapeHtml(q)}</span><button class="sh-del" title="Удалить">×</button>`;
        item.querySelector('.sh-del').onclick = (e) => { e.stopPropagation(); state.searchHistory = state.searchHistory.filter(x => x !== q); saveStorage(); openSearchHistory(); };
        item.onclick = () => { document.getElementById('searchInput').value = q; dd.classList.remove('open'); searchTracks(); };
        dd.appendChild(item);
      });
      dd.classList.add('open');
    }
export function closeSearchHistory() { document.getElementById('searchDropdown').classList.remove('open'); }

    /* КОНТЕКСТНОЕ МЕНЮ */
    const ctxMenu = document.getElementById('ctxMenu');
export function closeCtxMenu() { ctxMenu.classList.remove('open'); }
export function openCtxMenu(x, y, items) {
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


    const COPY_ICON = '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
export function buildCopyItems(t) {
      return [
        { label: 'Копировать название', icon: COPY_ICON, action: () => copyText(t.title, 'Название') },
        { label: 'Копировать артиста', icon: COPY_ICON, action: () => copyText(t.artist, 'Артист') },
        { label: 'Копировать «Артист — Трек»', icon: COPY_ICON, action: () => copyText(`${t.artist} — ${t.title}`, 'Скопировано') }
      ];
    }

    /* НАВИГАЦИЯ */
export function applyCollapsedStates() { ['recent', 'rec', 'popular'].forEach(k => document.getElementById(`sec-${k}`)?.classList.toggle('collapsed', !!state.collapsedSections[k])); }
export function toggleSection(k) { state.collapsedSections[k] = !state.collapsedSections[k]; saveStorage(); applyCollapsedStates(); }
export function toggleMoreMenu(e) { e.stopPropagation(); closeCtxMenu(); closeSleepMenu(); document.getElementById('nowMoreMenu').classList.toggle('open'); }
export function closeMoreMenu() { document.getElementById('nowMoreMenu').classList.remove('open'); }

export function setViewMode(mode) {
      state.viewMode = mode; localStorage.setItem('mh_view', mode);
      document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
      document.getElementById(`v-${mode}`).classList.add('active');
      ['recentList', 'recList', 'mainList', 'searchList'].forEach(id => {
        const el = document.getElementById(id); if (el) el.className = `tracks-container ${mode}`;
      });
    }


export function handleTopSearchInput() {
  if (state.activeMainTab === 'settings') filterSettings(document.getElementById('searchInput').value);
}


export function goHomeResetSearch() {
      toggleZenMode(false); closeSearchHistory();
      document.getElementById('searchInput').value = ''; state.isSearchMode = false;
      document.getElementById('homeSections').style.display = 'block';
      document.getElementById('searchResultsView').style.display = 'none';
      switchTab('home'); refreshVisibleLists();
    }

export function toggleZenMode(force = null) {
      const el = document.getElementById('zenOverlay');
      const next = force !== null ? force : !el.classList.contains('open');
      el.classList.toggle('open', next);
      document.getElementById('barExpandBtn')?.classList.toggle('active', next);
      if (next) renderPanels();
      window.dispatchEvent(new CustomEvent('dusk:companion-dock-change'));
    }

export function switchPanelTab(tab) {
      if (tab === 'companion' && !COMPANION_ENABLED) tab = 'queue';
      state.activePanelTab = tab;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.ptab === tab));
      renderPanels();
      window.dispatchEvent(new CustomEvent('dusk:companion-dock-change'));
    }


export async function renderTabInto(body) {
      body.classList.toggle('lyrics-mode', state.activePanelTab === 'lyrics');
      body.classList.toggle('companion-mode', state.activePanelTab === 'companion');
      if (state.activePanelTab === 'companion' && COMPANION_ENABLED) {
        if (body.id === 'panelBody') {
          if (!body.querySelector('#companion-dock')) {
            body.innerHTML = '<div id="companion-dock" class="companion-dock"><div class="companion-floor"></div></div>';
          }
          window.dispatchEvent(new CustomEvent('dusk:companion-dock-change'));
        } else {
          body.innerHTML = '';
        }
        return;
      }
      if (state.activePanelTab === 'queue') {
        body.innerHTML = '';
        if (!state.queue.length) { body.innerHTML = '<div class="empty-msg">Очередь пуста • перетащите трек сюда</div>'; return; }
        state.queue.forEach((t, i) => {
          const el = document.createElement('div');
          el.className = `upnext-item ${i === state.currentIndex ? 'active' : ''}`;
          el.draggable = true; el.dataset.ctx = 'queue'; el.dataset.qIdx = i;
          el.innerHTML = `
            <div class="drag-handle" title="Перетащить">
              <svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.5" fill="currentColor"/><circle cx="15" cy="6" r="1.5" fill="currentColor"/><circle cx="9" cy="12" r="1.5" fill="currentColor"/><circle cx="15" cy="12" r="1.5" fill="currentColor"/><circle cx="9" cy="18" r="1.5" fill="currentColor"/><circle cx="15" cy="18" r="1.5" fill="currentColor"/></svg>
            </div>
            <img src="${escapeHtml(t.cover || COVER_PLACEHOLDER)}" loading="lazy" decoding="async" draggable="false" />
            <div class="upnext-meta"><div class="upnext-t">${escapeHtml(t.title)}</div><div class="upnext-a">${escapeHtml(t.artist)}</div></div>
            <button class="q-del-btn" title="Удалить"><svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
          `;
          setCoverImg(el.querySelector('img'), t.cover);
          el.querySelector('.q-del-btn').onclick = (e) => removeFromQueue(i, e);
          el.onclick = () => { state.currentIndex = i; playTrack(state.queue[i]); };
          el.addEventListener('dragstart', (e) => { state.dragSrcIndex = i; state.draggedTrack = null; state.dragPlSrcIdx = null; el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; setCustomDragGhost(e, t); });
          el.addEventListener('dragend', () => { state.dragSrcIndex = null; el.classList.remove('dragging'); document.querySelectorAll('.upnext-item').forEach(n => n.classList.remove('drag-over')); });
          el.addEventListener('dragover', (e) => { if (state.dragSrcIndex !== null || state.draggedTrack) { e.preventDefault(); el.classList.add('drag-over'); } });
          el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
          el.addEventListener('drop', (e) => {
            e.preventDefault(); e.stopPropagation(); el.classList.remove('drag-over'); body.classList.remove('queue-drop-active');
            if (state.dragSrcIndex !== null) moveQueueItem(state.dragSrcIndex, i);
            else if (state.draggedTrack) { insertIntoQueue(state.draggedTrack, i); state.draggedTrack = null; }
          });
          body.appendChild(el);
        });
      } else if (state.activePanelTab === 'lyrics') {
        if (!state.currentTrack) { body.innerHTML = '<div class="empty-msg">Включите трек</div>'; return; }
        if (state.lyricsTrackKey !== `${state.currentTrack.title}__${state.currentTrack.artist}`) {
          body.innerHTML = '<div class="empty-msg">Поиск текста...</div>';
          await ensureLyricsLoaded();
          if (state.activePanelTab !== 'lyrics') return;
        }
        mountLyricsInto(body);
      } else if (state.activePanelTab === 'related') {
        body.innerHTML = '';
        if (!state.recTracks.length) { body.innerHTML = '<div class="empty-msg">Похожие появятся после запуска песни</div>'; return; }
        state.recTracks.forEach((t, i) => {
          const el = document.createElement('div');
          el.className = 'upnext-item'; el.draggable = true; el.dataset.ctx = 'track'; el._trackObj = t;
          el.innerHTML = `<img src="${escapeHtml(t.cover || COVER_PLACEHOLDER)}" draggable="false" /><div class="upnext-meta"><div class="upnext-t">${escapeHtml(t.title)}</div><div class="upnext-a">${escapeHtml(t.artist)}</div></div>`;
          setCoverImg(el.querySelector('img'), t.cover);
          el.onclick = () => startQueue(state.recTracks, i);
          el.addEventListener('dragstart', (e) => { state.draggedTrack = t; state.dragSrcIndex = null; state.dragPlSrcIdx = null; setCustomDragGhost(e, t); });
          el.addEventListener('dragend', () => { state.draggedTrack = null; });
          body.appendChild(el);
        });
      }
    }

export async function renderPanels() {
      document.querySelectorAll('.upnext-cnt').forEach(el => el.innerText = state.queue.length);
      if (state.settings.playerLayout === 'sidebar' && state.settings.rightOpen) {
        await renderTabInto(document.getElementById('panelBody'));
      }
      if (document.getElementById('zenOverlay').classList.contains('open') && state.settings.zenLayout !== 'cover') {
        await renderTabInto(document.getElementById('zenPanelBody'));
      }
    }


export function openAddModal(track, e = null) {
      if (e) e.stopPropagation();
      state.trackToAdd = track;
      const list = document.getElementById('modalPlaylistList'); list.innerHTML = '';
      if (!state.playlists.length) list.innerHTML = '<div class="empty-msg" style="padding:8px 0">Плейлистов пока нет</div>';
      else state.playlists.forEach((pl, i) => {
        const exists = pl.tracks.some(ex => isSameTrack(ex, state.trackToAdd));
        const item = document.createElement('div');
        item.className = 'modal-item'; item.style.opacity = exists ? '0.55' : '1';
        item.innerHTML = `<span>${escapeHtml(pl.name)}</span><span style="opacity:0.75">${exists ? 'Добавлен' : pl.tracks.length}</span>`;
        item.onclick = () => { addTrackToPlaylist(i, state.trackToAdd); closeModal(); };
        list.appendChild(item);
      });
      document.getElementById('playlistModal').classList.add('open');
    }

export async function createPlaylistFromModal() {
      const name = await openInputModal('Новый плейлист', '', 'Введите название...');
      if (!name || !name.trim()) return;
      state.playlists.push({ name: name.trim(), tracks: state.trackToAdd ? [{ ...state.trackToAdd }] : [] });
      saveStorage(); closeModal(); renderSidebarPlaylists();
      showToast(`Создан плейлист «${name.trim()}»`);
    }
export function closeModal() { document.getElementById('playlistModal').classList.remove('open'); }


export function formatTime(sec) {
      if (!sec || isNaN(sec)) return '0:00';
      return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
    }

export function closeSettings() {
      const sv = document.getElementById('settingsView');
      if (!sv || !sv.classList.contains('open')) return;
      sv.classList.remove('open');
      state.recordingHotkey = null;
      const sInp = document.getElementById('setSearchInput');
      if (sInp) sInp.value = '';
      filterSettings('');
      document.getElementById('nav-settings')?.classList.remove('active');
      document.getElementById(`nav-${state.lastNonSettingsTab}`)?.classList.add('active');
      state.activeMainTab = state.lastNonSettingsTab;
    }

    const navHistory = [];
    let navHistoryIdx = -1;
    let isNavigatingHistory = false;

export function updateNavHistButtons() {
      const backBtn = document.getElementById('navBackBtn');
      const fwdBtn = document.getElementById('navFwdBtn');
      if (backBtn) backBtn.disabled = state.navHistoryIdx <= 0;
      if (fwdBtn) fwdBtn.disabled = state.navHistoryIdx >= state.navHistory.length - 1;
    }

export function pushNavState(entry) {
      if (state.isNavigatingHistory) return;
      const cur = state.navHistory[state.navHistoryIdx];
      if (cur && JSON.stringify(cur) === JSON.stringify(entry)) return;
      state.navHistory.splice(state.navHistoryIdx + 1);
      state.navHistory.push(entry);
      if (state.navHistory.length > 40) state.navHistory.shift();
      state.navHistoryIdx = state.navHistory.length - 1;
      updateNavHistButtons();
    }

export function applyNavState(entry) {
      if (!entry) return;
      state.isNavigatingHistory = true;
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
        state.isNavigatingHistory = false;
        updateNavHistButtons();
      }
    }

export function navBack() {
      if (state.navHistoryIdx > 0) { state.navHistoryIdx--; applyNavState(state.navHistory[state.navHistoryIdx]); }
    }
export function navForward() {
      if (state.navHistoryIdx < state.navHistory.length - 1) { state.navHistoryIdx++; applyNavState(state.navHistory[state.navHistoryIdx]); }
    }



export function setCoverImg(el, url) {
  if (!el) return;
  el.referrerPolicy = 'no-referrer';
  if (!url) {
    el.onerror = null;
    el.src = COVER_PLACEHOLDER;
    return;
  }
  const safeUrl = withToken(url);
  const proxyUrl = withToken(`/api/img_proxy?url=${encodeURIComponent(url)}`);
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
  el.src = safeUrl;
}

export function switchTab(tab) {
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
    loadCacheStats();
    return;
  }
  state.lastNonSettingsTab = tab;
  document.getElementById('settingsView')?.classList.remove('open');

  const av = document.getElementById('artistView');
  if (av) av.style.display = 'none';
  const alv = document.getElementById('albumView');
  if (alv) alv.style.display = 'none';

  state.recordingHotkey = null;
  const prevTab = state.activeMainTab;
  state.activeMainTab = tab;
  const sInp = document.getElementById('searchInput');
  if (sInp) {
    if (prevTab === 'settings') {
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

  if (tab === 'library') renderLibrary(); else state.activePlaylistIndex = null;
  if (tab === 'history') renderHistoryList();
  if (tab === 'stats') renderStats();
  renderSidebarPlaylists();
  pushNavState({ type: 'tab', tab });
}


export function bindUiEvents() {
  const sv = document.getElementById('settingsView');
  if (sv && sv.parentElement !== document.body) {
    document.body.appendChild(sv);
  }
  window.addEventListener('mouseup', (e) => {
    if (e.button === 3) { e.preventDefault(); navBack(); }
    else if (e.button === 4) { e.preventDefault(); navForward(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !state.recordingHotkey) {
      const hasOpenModal = document.querySelector('.modal-bg.open');
      const svEl = document.getElementById('settingsView');
      if (!hasOpenModal && svEl && svEl.classList.contains('open')) {
        closeSettings();
      }
    }
  });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.more-wrap')) closeMoreMenu();
      if (!e.target.closest('.ctx-menu')) { closeCtxMenu(); closeSleepMenu(); }
      if (!e.target.closest('#searchWrap')) closeSearchHistory();
    });

    document.addEventListener('contextmenu', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      e.preventDefault(); closeMoreMenu(); closeSearchHistory(); closeSleepMenu();

      const plEl = e.target.closest('[data-ctx="playlist"]');
      if (plEl) {
        const idx = Number(plEl.dataset.plIdx), isFav = idx === -1;
        const list = isFav ? state.favorites : state.playlists[idx].tracks;
        const items = [{ label: 'Включить плейлист', icon: '<svg viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>', action: () => { if (list.length) startQueue(list, 0); else showToast('Плейлист пуст'); } }];
        if (!isFav) {
          items.push({ sep: true });
          items.push({ label: 'Изменить обложку', icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>', action: () => pickPlaylistCover(idx) });
          if (state.playlists[idx].customCover) items.push({ label: 'Сбросить обложку', icon: '<svg viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>', action: () => { deletePlaylistCoverByUrl(state.playlists[idx].customCover); state.playlists[idx].customCover = null; saveStorage(); renderLibrary(); renderSidebarPlaylists(); showToast('Обложка сброшена'); } });
          items.push({ label: 'Переименовать', icon: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>', action: () => renamePlaylist(idx) });
          items.push({ label: 'Удалить плейлист', danger: true, icon: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>', action: () => deletePlaylist(idx) });
        }
        return openCtxMenu(e.clientX, e.clientY, items);
      }

      const qEl = e.target.closest('[data-ctx="queue"]');
      if (qEl) {
        const qIdx = Number(qEl.dataset.qIdx), t = state.queue[qIdx];
        if (!t) return;
        return openCtxMenu(e.clientX, e.clientY, [
          { label: 'Включить сейчас', icon: '<svg viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>', action: () => { state.currentIndex = qIdx; playTrack(state.queue[qIdx]); } },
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
          ...(!t.local_file && !t.local_path ? [state.offlineCache[getCacheKey(t)]
  ? { label: 'Удалить из офлайн-кэша', icon: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>', action: () => removeTrackOffline(t) }
  : { label: 'Сохранить офлайн', icon: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>', action: () => downloadTrackOffline(t) }
] : (t.local_file ? [{ label: 'Удалить файл с диска', danger: true, icon: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>', action: () => deleteLocalFileFromDisk(t) }] : [])),
          { sep: true }, ...buildCopyItems(t)
        ];
        if (tEl.dataset.plRemovable === '1' && state.activePlaylistIndex !== null && state.activePlaylistIndex >= 0) {
          items.push({ sep: true });
          items.push({ label: 'Удалить из плейлиста', danger: true, icon: '<svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>', action: () => removeTrackFromPlaylist(state.activePlaylistIndex, t) });
        } else {
          items.push({ sep: true });
          items.push({ label: 'Скрыть артиста', danger: true, icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>', action: () => hideArtist(t.artist) });
        }
        return openCtxMenu(e.clientX, e.clientY, items);
      }

      if (e.target.closest('#rpNowCard, .zen-left') && state.currentTrack) {
        return openCtxMenu(e.clientX, e.clientY, [
          ...buildCopyItems(state.currentTrack), { sep: true },
          { label: 'Найти треки артиста', icon: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>', action: () => { toggleZenMode(false); searchCurrentArtist(); } },
          { label: 'Радио по треку', icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49"/></svg>', action: () => startTrackRadio(state.currentTrack) }
        ]);
      }

      if (e.target.closest('#leftSidebar')) {
        return openCtxMenu(e.clientX, e.clientY, [
          { label: 'Создать плейлист', icon: '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>', action: () => createPlaylistPrompt() },
          { label: 'Импорт плейлиста', icon: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>', action: () => openImportModal() },
          { label: state.settings.leftCollapsed ? 'Развернуть панель' : 'Свернуть панель', icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>', action: () => toggleSidebarCollapse() },
          { sep: true },
          { label: 'Поменять панели местами', icon: '<svg viewBox="0 0 24 24"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>', action: () => toggleSetting('swapPanels') }
        ]);
      }

      if (e.target.closest('#mainArea')) {
        const allCollapsed = ['recent', 'rec', 'popular'].every(k => state.collapsedSections[k]);
        return openCtxMenu(e.clientX, e.clientY, [
          { label: 'Обновить популярное', icon: '<svg viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>', action: () => loadHome() },
          { sep: true },
          { label: 'Вид: Список', icon: '<svg viewBox="0 0 24 24"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/></svg>', action: () => setViewMode('list') },
          { label: 'Вид: Плитка', icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>', action: () => setViewMode('grid') },
          { label: 'Вид: Компактный', icon: '<svg viewBox="0 0 24 24"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>', action: () => setViewMode('compact') },
          { sep: true },
          { label: allCollapsed ? 'Развернуть все отделы' : 'Свернуть все отделы', icon: '<svg viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>', action: () => {
            ['recent', 'rec', 'popular'].forEach(k => state.collapsedSections[k] = !allCollapsed);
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
        if (state.settings.playerLayout === 'sidebar') {
          items.push({ label: state.settings.rightOpen ? 'Скрыть панель плеера' : 'Показать панель плеера', icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="15" y1="3" x2="15" y2="21"/></svg>', action: () => toggleRightPanel() });
        }
        if (state.queue.length) {
          items.push({ label: 'Сохранить очередь в плейлист', icon: '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>', action: () => saveQueueAsPlaylist() });
        }
        items.push({ label: 'Очистить очередь', danger: true, icon: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>', action: () => {
          state.queue = state.currentTrack ? [state.currentTrack] : []; state.originalQueue = [...state.queue];
          state.currentIndex = state.currentTrack ? 0 : -1; saveSession(true); renderPanels(); showToast('Очередь очищена');
        }});
        return openCtxMenu(e.clientX, e.clientY, items);
      }
    });

}
