// Library, playlists, custom covers, favorites, history, offline cache, local files, search, artist & album pages
import { state, COVER_PLACEHOLDER } from './state.js';
import { ACTIVE_LANG } from './i18n.js';
import { withToken, uploadPlaylistCover, deletePlaylistCoverByUrl } from './api.js';
import { saveStorage, applySettings, syncGlobalHotkeys } from './settings.js';
import {
  escapeHtml, showToast, setCoverImg, parseDurationSec, formatTime,
  openInputModal, openConfirmModal, openAddModal, setCustomDragGhost,
  switchTab, pushNavState, addSearchHistory, closeSearchHistory, renderPanels,
  applyCollapsedStates, goHomeResetSearch, toggleZenMode,
} from './ui.js';
import { startQueue, playTrack, playNextInQueue, addToQueue } from './player.js';

    /* ИМПОРТ ПЛЕЙЛИСТОВ (URL + JSON/CSV) */
export function openImportModal() {
      document.getElementById('importStatusText').innerText = '';
      document.getElementById('importModal').classList.add('open');
      setTimeout(() => document.getElementById('importUrlInput').focus(), 30);
    }
export function closeImportModal() { document.getElementById('importModal').classList.remove('open'); }

export function switchImportGuide(tab) {
      document.querySelectorAll('.guide-tab').forEach(b => b.classList.toggle('active', b.dataset.gtab === tab));
      document.querySelectorAll('.guide-pane').forEach(p => p.classList.remove('active'));
      document.getElementById(`gpane-${tab}`)?.classList.add('active');
    }

export async function runUrlImport() {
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

        state.playlists.push({ name: data.name || 'Импортированный плейлист', tracks });
        deduplicateAllPlaylists(); saveStorage(); renderSidebarPlaylists();
        const newIdx = state.playlists.length - 1;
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

export function parseCsvLine(line) {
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

export function extractTracksFromExternalJson(data) {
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


export function isSameTrack(a, b) {
      if (!a || !b) return false;
      if (a.id && b.id && a.id === b.id) return true;
      if (a.sc_url && b.sc_url && a.sc_url === b.sc_url) return true;
      if (a.local_file && b.local_file && a.local_file === b.local_file) return true;
      if (a.local_path && b.local_path && a.local_path === b.local_path) return true;
      return (a.title || '').trim().toLowerCase() === (b.title || '').trim().toLowerCase()
          && (a.artist || '').trim().toLowerCase() === (b.artist || '').trim().toLowerCase();
    }

export function deduplicateAllPlaylists() {
      let changed = false;
      state.playlists.forEach(pl => {
        const unique = [];
        (pl.tracks || []).forEach(t => { if (!unique.some(u => isSameTrack(u, t))) unique.push(t); else changed = true; });
        pl.tracks = unique;
      });
      if (changed) saveStorage();
    }


    /* ПЛЕЙЛИСТЫ */
export function pickPlaylistCover(plIdx) { state.coverTargetPlIdx = plIdx; document.getElementById('coverFile').click(); }
export function handleCoverFile(e) {
      const file = e.target.files[0];
      const plIdx = state.coverTargetPlIdx;
      if (!file || plIdx === null || !state.playlists[plIdx]) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 300;
          canvas.height = 300;
          const ctx = canvas.getContext('2d');
          const min = Math.min(img.width, img.height);
          ctx.drawImage(img, (img.width - min) / 2, (img.height - min) / 2, min, min, 0, 0, 300, 300);
          canvas.toBlob(async (blob) => {
            if (!blob || !state.playlists[plIdx]) return;
            try {
              const prevCover = state.playlists[plIdx].customCover;
              const url = await uploadPlaylistCover(blob);
              if (prevCover && prevCover !== url) deletePlaylistCoverByUrl(prevCover);
              state.playlists[plIdx].customCover = url;
              saveStorage();
              renderLibrary();
              renderSidebarPlaylists();
              showToast('Обложка обновлена');
            } catch (err) {
              showToast(`Ошибка загрузки обложки: ${err?.message || ''}`);
            }
          }, 'image/jpeg', 0.82);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    }

export async function migrateLegacyPlaylistCovers() {
  let changed = false;
  for (const pl of state.playlists) {
    if (!pl || typeof pl.customCover !== 'string' || !pl.customCover.startsWith('data:image/')) continue;
    try {
      const res = await fetch(pl.customCover);
      const blob = await res.blob();
      const url = await uploadPlaylistCover(blob);
      pl.customCover = url;
      changed = true;
    } catch {
      // Leave intact if migration fails; will retry on next startup
    }
  }
  if (changed) {
    saveStorage();
    renderSidebarPlaylists();
    if (state.activeMainTab === 'library') renderLibrary();
  }
}

export function buildPlaylistArtHTML(pl, isFav) {
      if (isFav) return `<div class="pl-art" style="background:linear-gradient(135deg, #f43f5e, #181a24)"><svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></div>`;
      if (pl.customCover) return `<div class="pl-art"><img src="${escapeHtml(withToken(pl.customCover))}" loading="lazy" decoding="async" /></div>`;
      const covers = [];
      for (const t of (pl.tracks || [])) { if (t.cover && !covers.includes(t.cover)) covers.push(t.cover); if (covers.length === 4) break; }
      if (covers.length >= 4) return `<div class="pl-art"><div class="pl-mosaic">${covers.map(c => `<img src="${escapeHtml(withToken(c))}" loading="lazy" decoding="async" />`).join('')}</div></div>`;
      if (covers.length >= 1) return `<div class="pl-art"><img src="${escapeHtml(withToken(covers[0]))}" loading="lazy" decoding="async" /></div>`;
      return `<div class="pl-art"><svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg></div>`;
    }

export function addTrackToPlaylist(plIdx, track) {
      const pl = state.playlists[plIdx]; if (!pl || !track) return false;
      if (pl.tracks.some(existing => isSameTrack(existing, track))) { showToast(`Уже есть в «${pl.name}»`); return false; }
      pl.tracks.push({ ...track });
      saveStorage(); renderSidebarPlaylists();
      if (state.activePlaylistIndex === plIdx) openPlaylistDetail(plIdx);
      showToast(`Добавлено в «${pl.name}»`);
      return true;
    }

export function renderSidebarPlaylists() {
      const box = document.getElementById('sidebarPlaylists'); box.innerHTML = '';
      const makeItem = (idx, name, count, isFav, thumb) => {
        const el = document.createElement('div');
        el.className = `sb-pl-item ${state.activePlaylistIndex === idx && document.getElementById('playlistDetail').style.display === 'block' ? 'active' : ''}`;
        el.dataset.ctx = 'playlist'; el.dataset.plIdx = idx; el.title = name;
        const iconInner = isFav
          ? '<svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
          : (thumb ? `<img src="${escapeHtml(withToken(thumb))}" />` : '<svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>');
        el.innerHTML = `<div class="sb-pl-icon ${isFav ? 'fav' : ''}">${iconInner}</div><span class="sb-pl-name">${escapeHtml(name)}</span><span class="sb-pl-cnt">${count}</span>`;
        el.onclick = () => { switchTab('library'); openPlaylistDetail(idx); };
        el.addEventListener('dragover', (e) => { if (!state.draggedTrack) return; e.preventDefault(); el.classList.add('drop-target'); });
        el.addEventListener('dragleave', () => el.classList.remove('drop-target'));
        el.addEventListener('drop', (e) => {
          e.preventDefault(); el.classList.remove('drop-target');
          if (!state.draggedTrack) return;
          if (isFav) {
            if (isLiked(state.draggedTrack)) showToast('Трек уже в любимом');
            else { toggleLike(state.draggedTrack); showToast(`В любимом: ${state.draggedTrack.title}`); }
          } else addTrackToPlaylist(idx, state.draggedTrack);
          state.draggedTrack = null;
        });
        box.appendChild(el);
      };
      makeItem(-1, 'Любимые треки', state.favorites.length, true, null);
      state.playlists.forEach((pl, i) => makeItem(i, pl.name, pl.tracks.length, false, pl.customCover || (pl.tracks[0] && pl.tracks[0].cover)));
    }

export async function renamePlaylist(idx) {
      const next = await openInputModal('Переименовать плейлист', state.playlists[idx].name, 'Название плейлиста');
      if (!next || !next.trim()) return;
      state.playlists[idx].name = next.trim(); saveStorage(); renderSidebarPlaylists();
      if (document.getElementById('libraryView').style.display === 'block') {
        if (state.activePlaylistIndex === idx) document.getElementById('detailTitle').innerText = state.playlists[idx].name;
        else renderLibrary();
      }
      showToast('Плейлист переименован');
    }

export async function deletePlaylist(idx) {
      const name = state.playlists[idx]?.name || '';
      const ok = await openConfirmModal('Удалить плейлист?', `Плейлист «${name}» будет удалён без возможности восстановления.`, 'Удалить');
      if (!ok) return;
      const oldCover = state.playlists[idx]?.customCover;
      if (oldCover) deletePlaylistCoverByUrl(oldCover);
      state.playlists.splice(idx, 1); saveStorage();
      if (state.activePlaylistIndex === idx) { state.activePlaylistIndex = null; renderLibrary(); }
      else if (document.getElementById('libOverview').style.display === 'block') renderLibrary();
      renderSidebarPlaylists(); showToast(`Удалён плейлист «${name}»`);
    }

export function removeTrackFromPlaylist(plIdx, trackObj) {
      if (!state.playlists[plIdx]) return;
      const prevIdx = state.playlists[plIdx].tracks.findIndex(t => isSameTrack(t, trackObj));
      if (prevIdx < 0) return;
      const [removed] = state.playlists[plIdx].tracks.splice(prevIdx, 1);
      saveStorage(); renderSidebarPlaylists(); openPlaylistDetail(plIdx);
      showToast('Трек удалён из плейлиста', 'Отменить', () => {
        if (!state.playlists[plIdx]) return;
        state.playlists[plIdx].tracks.splice(Math.min(prevIdx, state.playlists[plIdx].tracks.length), 0, removed);
        saveStorage(); renderSidebarPlaylists();
        if (state.activePlaylistIndex === plIdx) openPlaylistDetail(plIdx);
      });
    }

export function reorderPlaylistTrack(plIdx, fromIdx, toIdx) {
      if (fromIdx === toIdx || fromIdx === null || toIdx === null || !state.playlists[plIdx]) return;
      const arr = state.playlists[plIdx].tracks, [moved] = arr.splice(fromIdx, 1);
      arr.splice(toIdx, 0, moved); saveStorage(); openPlaylistDetail(plIdx);
    }

export function setPlaylistSort(mode) {
      state.playlistSort = mode;
      ['default', 'title', 'artist'].forEach(m => document.getElementById(`ps-${m}`)?.classList.toggle('active', m === mode));
      if (state.activePlaylistIndex !== null) openPlaylistDetail(state.activePlaylistIndex);
    }



export function isLiked(t) { return t && state.favorites.some(f => isSameTrack(f, t)); }
export function toggleLike(track, e = null) {
      if (e) e.stopPropagation();
      const idx = state.favorites.findIndex(f => isSameTrack(f, track));
      if (idx >= 0) state.favorites.splice(idx, 1);
      else {
        state.favorites.unshift({ ...track });
        updateRecommendations(track);
        window.dispatchEvent(new CustomEvent('dusk:track-liked', { detail: track }));
      }
      saveStorage(); updateNowLikeUI(); renderSidebarPlaylists(); refreshVisibleLists();
    }
export function toggleCurrentLike() { if (state.currentTrack) toggleLike(state.currentTrack); }
export function updateNowLikeUI() {
      const liked = isLiked(state.currentTrack);
      ['nowLikeBtn', 'rpLikeBtn', 'zenLikeBtn', 'miniLikeBtn'].forEach(id => document.getElementById(id)?.classList.toggle('liked', liked));
    }

export function hideArtist(artist) {
      if (!state.blockedArtists.includes(artist)) { state.blockedArtists.push(artist); saveStorage(); }
      state.popularTracks = state.popularTracks.filter(t => t.artist !== artist);
      state.recTracks = state.recTracks.filter(t => t.artist !== artist);
      refreshVisibleLists(); showToast(`Артист скрыт: ${artist}`);
    }

export function addToHistory(track) {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      state.historyTracks = state.historyTracks.filter(r => !isSameTrack(r, track));
      state.historyTracks.unshift({ ...track, playedAt: timeStr });
      if (state.historyTracks.length > 100) state.historyTracks = state.historyTracks.slice(0, 100);
      saveStorage();
    }

export function renderHistoryList() {
      const q = (document.getElementById('histFilterInput')?.value || '').trim().toLowerCase();
      const filtered = q ? state.historyTracks.filter(t => (t.title + ' ' + t.artist).toLowerCase().includes(q)) : state.historyTracks;
      renderTracks('historyList', filtered, false, true);
    }
export async function clearHistory() {
      const ok = await openConfirmModal('Очистить историю?', 'Вся история прослушиваний будет удалена.', 'Очистить');
      if (!ok) return;
      state.historyTracks = []; saveStorage(); renderHistoryList(); refreshVisibleLists(); showToast('История очищена');
    }

export function renderTracks(containerId, tracks, isPlaylistRemovable = false, showPlayedAt = false) {
      const box = document.getElementById(containerId); box.innerHTML = '';
      if (!tracks || !tracks.length) { box.innerHTML = '<div class="empty-msg">Список пуст</div>'; return; }

      const canReorderPlaylist = isPlaylistRemovable && state.playlistSort === 'default' && !(document.getElementById('plFilterInput')?.value || '').trim();
      tracks.forEach((t, idx) => {
        const playing = isSameTrack(state.currentTrack, t), liked = isLiked(t);
        const srcClass = t.source === 'SoundCloud' ? 'sc' : (t.source === 'Spotify' ? 'sp' : '');
        const row = document.createElement('div');
        row.className = `track ${playing ? 'playing' : ''}`;
        row.draggable = true; row.dataset.ctx = 'track';
        if (isPlaylistRemovable) row.dataset.plRemovable = '1';
        row._trackObj = t;

        const numHtml = playing ? '<div class="eq-bars"><span></span><span></span><span></span></div>' : (idx + 1);
        const isOfflineReady = Boolean(t.local_file || t.local_path || state.offlineCache[getCacheKey(t)]);
        const offlineBadge = isOfflineReady
          ? '<span class="t-offline-dot" title="Доступно офлайн"><svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg></span>'
          : '';
        row.innerHTML = `
          <div class="t-num">${numHtml}</div>
          <img class="t-cover" src="${escapeHtml(t.cover || COVER_PLACEHOLDER)}" loading="lazy" decoding="async" draggable="false" />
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
        row.addEventListener('dragstart', (e) => { state.draggedTrack = t; state.dragSrcIndex = null; state.dragPlSrcIdx = canReorderPlaylist ? idx : null; e.dataTransfer.effectAllowed = 'copyMove'; setCustomDragGhost(e, t); });
        row.addEventListener('dragend', () => { state.draggedTrack = null; state.dragPlSrcIdx = null; box.querySelectorAll('.track').forEach(n => n.classList.remove('drag-over')); });
        if (canReorderPlaylist) {
          row.addEventListener('dragover', (e) => { if (state.dragPlSrcIdx !== null) { e.preventDefault(); row.classList.add('drag-over'); } });
          row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
          row.addEventListener('drop', (e) => { if (state.dragPlSrcIdx !== null) { e.preventDefault(); row.classList.remove('drag-over'); reorderPlaylistTrack(state.activePlaylistIndex, state.dragPlSrcIdx, idx); } });
        }
        box.appendChild(row);
      });
    }

export function refreshVisibleLists() {
      const recentSlice = state.historyTracks.slice(0, 10);
      if (recentSlice.length) {
        document.getElementById('sec-recent').style.display = 'block';
        document.getElementById('recentCount').innerText = recentSlice.length;
        renderTracks('recentList', recentSlice);
      } else document.getElementById('sec-recent').style.display = 'none';

      if (state.recTracks.length) {
        document.getElementById('sec-rec').style.display = 'block';
        document.getElementById('recCount').innerText = state.recTracks.length;
        renderTracks('recList', state.recTracks);
      } else document.getElementById('sec-rec').style.display = 'none';

      document.getElementById('popularCount').innerText = state.popularTracks.length;
      renderTracks('mainList', state.popularTracks);
      if (state.isSearchMode) renderTracks('searchList', state.searchResults);
      if (document.getElementById('playlistDetail').style.display === 'block' && state.activePlaylistIndex !== null) openPlaylistDetail(state.activePlaylistIndex);
      if (document.getElementById('historyView').style.display === 'block') renderHistoryList();
      if (state.activePanelTab === 'queue') renderPanels();
      applyCollapsedStates();
    }


export async function updateRecommendations(seedTrack) {
      if (!seedTrack) return;
      if (isSameTrack(state.lastSeed, seedTrack) && state.recTracks.length > 0) return;
      state.lastSeed = seedTrack; localStorage.setItem('mh_last_seed', JSON.stringify(seedTrack));

      const params = new URLSearchParams();
      if (seedTrack.id) params.set('video_id', seedTrack.id);
      if (seedTrack.artist) params.set('artist', seedTrack.artist);
      const res = await fetch(`/api/recommend?${params.toString()}`);
      const data = await res.json();
      const filtered = (data.tracks || []).filter(t =>
        !state.blockedArtists.includes(t.artist) && !isSameTrack(t, seedTrack) && !state.queue.some(q => isSameTrack(q, t))
      );

      if (filtered.length) {
        state.recTracks = filtered;
        document.getElementById('recTitle').innerText = `Похоже на ${seedTrack.artist}`;
        refreshVisibleLists();
        if (state.activePanelTab === 'related') renderPanels();
      }
    }

    /* БИБЛИОТЕКА */
export function renderLibrary() {
      state.activePlaylistIndex = null;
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
      addCard(-1, 'Любимые треки', state.favorites.length, true, null);
      state.playlists.forEach((pl, i) => addCard(i, pl.name, pl.tracks.length, false, pl));
      renderSidebarPlaylists();
    }

export function formatTotalDuration(tracks) {
      let totalSec = 0;
      (tracks || []).forEach(t => { totalSec += parseDurationSec(t.duration); });
      const count = (tracks || []).length;
      const isEn = (typeof ACTIVE_LANG !== 'undefined' && ACTIVE_LANG === 'en') || state.settings.lang === 'en';
      if (!totalSec) return isEn ? `Tracks: ${count}` : `Треков: ${count}`;
      const mins = Math.round(totalSec / 60);
      const hrs = Math.floor(mins / 60);
      const timeStr = isEn
        ? (hrs > 0 ? `${hrs}h ${mins % 60}m` : `${mins} min`)
        : (hrs > 0 ? `${hrs} ч ${mins % 60} м` : `${mins} мин`);
      return isEn ? `Tracks: ${count} • ${timeStr}` : `Треков: ${count} • ${timeStr}`;
    }

export function togglePlaylistOfflineFilter() {
      state.playlistOfflineOnly = !state.playlistOfflineOnly;
      document.getElementById('plOfflineOnlyBtn')?.classList.toggle('active', state.playlistOfflineOnly);
      if (state.activePlaylistIndex !== null) openPlaylistDetail(state.activePlaylistIndex);
    }

export function openPlaylistDetail(idx) {
      state.activePlaylistIndex = idx;
      const isFav = idx === -1;
      const raw = isFav ? state.favorites : (state.playlists[idx] ? state.playlists[idx].tracks : []);
      const q = (document.getElementById('plFilterInput')?.value || '').trim().toLowerCase();
      let list = q ? raw.filter(t => (t.title + ' ' + t.artist).toLowerCase().includes(q)) : [...raw];
      if (state.playlistOfflineOnly) list = list.filter(t => Boolean(t.local_file || t.local_path || state.offlineCache[getCacheKey(t)]));
      state.detailTracks = list;
      document.getElementById('plOfflineOnlyBtn')?.classList.toggle('active', state.playlistOfflineOnly);
      if (state.playlistSort === 'title') state.detailTracks.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
      else if (state.playlistSort === 'artist') state.detailTracks.sort((a, b) => (a.artist || '').localeCompare(b.artist || ''));

      document.getElementById('libOverview').style.display = 'none';
      document.getElementById('playlistDetail').style.display = 'block';
      document.getElementById('detailTitle').innerText = isFav ? 'Любимые треки' : state.playlists[idx].name;
      const metaEl = document.getElementById('detailMeta');
      if (metaEl) metaEl.innerText = formatTotalDuration(state.detailTracks);
      renderTracks('detailTracks', state.detailTracks, !isFav);
      renderSidebarPlaylists();
    }

export function playDetailList() { if (state.detailTracks.length) startQueue(state.detailTracks, 0); }
export function playDetailShuffled() {
      if (!state.detailTracks.length) return;
      const arr = [...detailTracks];
      for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
      startQueue(arr, 0);
    }

export function playLibraryMix() {
      const pool = [...favorites];
      state.playlists.forEach(pl => (pl.tracks || []).forEach(t => {
        if (!pool.some(ex => isSameTrack(ex, t))) pool.push(t);
      }));
      if (!pool.length) { showToast('Добавь треки в любимое или плейлисты'); return; }
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      startQueue(pool.slice(0, 60), 0);
      showToast(`Микс из библиотеки: ${Math.min(60, pool.length)} треков`);
    }

export async function createPlaylistPrompt() {
      const name = await openInputModal('Новый плейлист', '', 'Введите название...');
      if (!name || !name.trim()) return;
      state.playlists.push({ name: name.trim(), tracks: [] });
      saveStorage(); renderSidebarPlaylists();
      if (document.getElementById('libraryView').style.display === 'block') renderLibrary();
    }


export async function handleLocalAudioFiles(e) {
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

  let targetIdx = (state.activePlaylistIndex !== null && state.activePlaylistIndex >= 0)
    ? state.activePlaylistIndex
    : state.playlists.findIndex(p => p.name === 'Локальные треки');
  if (targetIdx < 0) {
    state.playlists.push({ name: 'Локальные треки', tracks: [] });
    targetIdx = state.playlists.length - 1;
  }
  added.forEach(t => {
    if (!state.playlists[targetIdx].tracks.some(ex => isSameTrack(ex, t))) {
      state.playlists[targetIdx].tracks.push(t);
    }
  });
  saveStorage(); renderSidebarPlaylists();
  switchTab('library'); openPlaylistDetail(targetIdx);
  showToast(`Добавлено локальных треков: ${added.length}`);
}

export function recordTrackPlay(track) {
  if (!track) return;
  state.statsData.totalPlays = (state.statsData.totalPlays || 0) + 1;
  const key = `${track.artist || ''}__${track.title || ''}`.toLowerCase();
  if (!state.statsData.tracks[key]) {
    state.statsData.tracks[key] = { ...track, count: 0 };
  }
  state.statsData.tracks[key].count++;
  state.statsData.tracks[key].cover = track.cover || state.statsData.tracks[key].cover;

  const mainArtist = (track.artist || 'Неизвестен').split(',')[0].trim();
  state.statsData.artists[mainArtist] = (state.statsData.artists[mainArtist] || 0) + 1;
  const srcName = track.source || 'YT Music';
  if (!state.statsData.sources) state.statsData.sources = {};
  state.statsData.sources[srcName] = (state.statsData.sources[srcName] || 0) + 1;
  state.lastStatTick = Date.now();
  saveStorage();
}

export function renderStats() {
  const mins = Math.floor((state.statsData.totalSec || 0) / 60);
  const hrs = Math.floor(mins / 60);
  const timeText = hrs > 0 ? `${hrs} ч ${mins % 60} м` : `${mins} мин`;
  const uniqueTracks = Object.keys(state.statsData.tracks || {}).length;
  const uniqueArtists = Object.keys(state.statsData.artists || {}).length;

  const daily = state.statsData.dailySec || {};
  let streak = 0;
  const dCursor = new Date();
  for (let i = 0; i < 365; i++) {
    const key = dCursor.toISOString().slice(0, 10);
    if ((daily[key] || 0) >= 15) { streak++; dCursor.setDate(dCursor.getDate() - 1); }
    else if (i === 0) { dCursor.setDate(dCursor.getDate() - 1); }
    else break;
  }

  const isEn = (typeof ACTIVE_LANG !== 'undefined' && ACTIVE_LANG === 'en') || state.settings.lang === 'en';
  const streakText = isEn ? `${streak} ${streak === 1 ? 'day' : 'days'}` : `${streak} дн.`;
  const timeTextEn = hrs > 0 ? `${hrs}h ${mins % 60}m` : `${mins} min`;

  document.getElementById('statsSummary').innerHTML = `
    <div class="stat-card"><div class="stat-val">${isEn ? timeTextEn : timeText}</div><div class="stat-lbl">Время прослушивания</div></div>
    <div class="stat-card"><div class="stat-val">${state.statsData.totalPlays || 0}</div><div class="stat-lbl">Запусков треков</div></div>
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
    const entries = Object.entries(state.statsData.sources || {}).sort((a, b) => b[1] - a[1]);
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

  const topTracks = Object.values(state.statsData.tracks || {}).sort((a, b) => b.count - a.count).slice(0, 10);
  const tBox = document.getElementById('statsTopTracks');
  tBox.innerHTML = topTracks.length ? '' : '<div class="empty-msg">Пока нет данных</div>';
  topTracks.forEach((t, i) => {
    const row = document.createElement('div'); row.className = 'stat-row';
    row.innerHTML = `<div class="stat-rank">${i + 1}</div><img src="${escapeHtml(t.cover || COVER_PLACEHOLDER)}" /><div class="stat-meta"><div class="stat-name">${escapeHtml(t.title)}</div><div class="stat-sub">${escapeHtml(t.artist)}</div></div><div class="stat-cnt">${t.count}×</div>`;
    setCoverImg(row.querySelector('img'), t.cover);
    row.onclick = () => startQueue(topTracks, i);
    tBox.appendChild(row);
  });

  const topArtists = Object.entries(state.statsData.artists || {}).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const aBox = document.getElementById('statsTopArtists');
  aBox.innerHTML = topArtists.length ? '' : '<div class="empty-msg">Пока нет данных</div>';
  topArtists.forEach(([name, cnt], i) => {
    const row = document.createElement('div'); row.className = 'stat-row';
    row.innerHTML = `<div class="stat-rank">${i + 1}</div><div class="stat-meta"><div class="stat-name">${escapeHtml(name)}</div></div><div class="stat-cnt">${cnt}×</div>`;
    row.onclick = () => { document.getElementById('searchInput').value = name; searchTracks(); };
    aBox.appendChild(row);
  });
}

export async function resetStats() {
  const ok = await openConfirmModal('Сбросить статистику?', 'Вся статистика прослушиваний (время, топ треков и артистов) будет обнулена.', 'Сбросить');
  if (!ok) return;
  state.statsData = { totalSec: 0, totalPlays: 0, tracks: {}, artists: {}, dailySec: {}, sources: {} };
  saveStorage(); renderStats(); showToast('Статистика сброшена');
}

export async function pickMusicFolder() {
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
    state.playlists.push({ name: data.folder_name || 'Локальная папка', tracks });
    deduplicateAllPlaylists(); saveStorage(); renderSidebarPlaylists();
    switchTab('library'); openPlaylistDetail(state.playlists.length - 1);
    showToast(`Добавлено из папки: ${tracks.length} треков`);
  } catch (err) {
    showToast(err?.message || 'Не удалось просканировать папку');
  }
}

export function getCacheKey(t) {
  if (!t) return '';
  if (t.id) return `yt_${t.id}`;
  const raw = String(t.sc_url || `${t.artist || ''}_${t.title || ''}`).toLowerCase();
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) { h ^= raw.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `tr_${(h >>> 0).toString(36)}`;
}

export async function loadOfflineCache() {
  try {
    const res = await fetch('/api/cache/list');
    const data = await res.json();
    state.offlineCache = data.files || {};
  } catch {}
}

export async function downloadTrackOffline(track, silent = false) {
  if (!track || track.local_file) return false;
  const key = getCacheKey(track);
  if (state.offlineCache[key]) { if (!silent) showToast('Уже сохранено офлайн'); return true; }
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
    state.offlineCache[key] = data.filename;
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

export async function removeTrackOffline(track) {
  const key = getCacheKey(track);
  await fetch(`/api/cache/item/${encodeURIComponent(key)}`, { method: 'DELETE' }).catch(() => {});
  delete state.offlineCache[key];
  refreshVisibleLists();
  loadCacheStats();
  showToast(`Удалено из офлайн-кэша: ${track.title}`);
}

export async function pruneOfflineCache(silent = false) {
  const maxMb = Number(state.settings.cacheLimitMb ?? 500);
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

export function setCacheLimit(mb) {
  state.settings.cacheLimitMb = Number(mb) || 0;
  saveStorage(); applySettings();
  if (state.settings.cacheLimitMb > 0) pruneOfflineCache(false);
}

export async function downloadPlaylistOffline() {
  const list = state.detailTracks.filter(t => !t.local_file && !state.offlineCache[getCacheKey(t)]);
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

export async function clearOfflineCache() {
  const ok = await openConfirmModal('Очистить офлайн-кэш?', 'Все сохранённые офлайн треки будут удалены с диска.', 'Очистить');
  if (!ok) return;
  await fetch('/api/cache/clear', { method: 'DELETE' }).catch(() => {});
  state.offlineCache = {};
  refreshVisibleLists();
  showToast('Офлайн-кэш очищен');
  loadCacheStats();
}


export async function loadHome() {
      const box = document.getElementById('mainList');
      box.innerHTML = '<div class="empty-msg">Загрузка...</div>';
      try {
        const res = await fetch('/api/home');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        state.cachedHomeTracks = data.tracks || [];
        state.popularTracks = state.cachedHomeTracks.filter(t => !state.blockedArtists.includes(t.artist));
        refreshVisibleLists();
        if (state.lastSeed) updateRecommendations(state.lastSeed);
      } catch {
        box.innerHTML = '<div class="empty-msg">Не удалось загрузить треки. Проверьте подключение к сети.<br><button class="ghost-btn" style="margin-top:10px;" onclick="loadHome()">Повторить</button></div>';
      }
    }
    

export function setSearchKind(kind) {
      state.searchKind = kind || 'songs';
      ['songs', 'albums', 'artists'].forEach(k => document.getElementById(`skind-${k}`)?.classList.toggle('active', k === state.searchKind));
      if (state.isSearchMode && document.getElementById('searchInput').value.trim()) searchTracks();
    }

export async function searchTracks() {
      const q = document.getElementById('searchInput').value.trim();
      closeSearchHistory();
      if (!q) return goHomeResetSearch();
      addSearchHistory(q);
      switchTab('home');
      state.isSearchMode = true;
      document.getElementById('homeSections').style.display = 'none';
      document.getElementById('searchResultsView').style.display = 'block';
      document.getElementById('searchTitle').innerText = `Результаты поиска: ${q}`;

      const listEl = document.getElementById('searchList');
      const gridEl = document.getElementById('searchCardsGrid');
      if (state.searchKind === 'songs') {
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
      if (state.settings.srcYt) srcs.push('yt');
      if (state.settings.srcSc) srcs.push('sc');
      if (state.settings.srcSp) srcs.push('sp');
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&sources=${srcs.join(',')}&kind=${encodeURIComponent(state.searchKind)}`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (state.searchKind === 'albums' && gridEl) {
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
        } else if (state.searchKind === 'artists' && gridEl) {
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
          state.searchResults = data.tracks || [];
          renderTracks('searchList', state.searchResults);
        }
      } catch {
        const target = state.searchKind === 'songs' ? listEl : (gridEl || listEl);
        target.innerHTML = '<div class="empty-msg">Ошибка поиска. Проверьте подключение к сети.<br><button class="ghost-btn" style="margin-top:10px;" onclick="searchTracks()">Повторить</button></div>';
      }
    }

export async function openAlbumPage(browseId) {
      pushNavState({ type: 'album', browseId });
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
        state.albumPageTracks = data.tracks || [];
        state.albumPageArtist = data.artist || '';
        document.getElementById('albumTitle').innerText = data.title || 'Альбом';
        document.getElementById('albumArtist').innerText = data.artist || '';
        document.getElementById('albumMeta').innerText = [data.year, data.track_count ? `Треков: ${data.track_count}` : ''].filter(Boolean).join(' • ');
        setCoverImg(document.getElementById('albumCover'), data.cover);
        renderTracks('albumTracksList', state.albumPageTracks);
      } catch {
        document.getElementById('albumTracksList').innerHTML = '<div class="empty-msg">Не удалось загрузить альбом</div>';
      }
    }

export function playAlbumTracks() {
      if (state.albumPageTracks.length) startQueue(state.albumPageTracks, 0);
    }


export async function openArtistPage(name, browseId = null) {
      pushNavState({ type: 'artist', name, browseId });
      const cleanName = (name || '').split(',')[0].trim();
      if (!cleanName && !browseId) return;
      state.artistPageName = cleanName;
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

        state.artistPageName = data.name || cleanName;
        state.artistPageTracks = data.tracks || [];
        document.getElementById('artistName').innerText = state.artistPageName;
        document.getElementById('artistSubs').innerText = data.subscribers ? `Подписчиков: ${data.subscribers}` : '';
        document.getElementById('artistDesc').innerText = data.description || '';
        setCoverImg(document.getElementById('artistAvatar'), data.avatar);
        renderTracks('artistTracksList', state.artistPageTracks);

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

export function playArtistTracks() {
      if (state.artistPageTracks.length) startQueue(state.artistPageTracks, 0);
    }

export function searchArtistFallback() {
      if (!state.artistPageName) return;
      document.getElementById('searchInput').value = state.artistPageName;
      searchTracks();
    }

export function searchCurrentArtist() {
      if (!state.currentTrack || !state.currentTrack.artist) return;
      openArtistPage(state.currentTrack.artist);
    }

    syncGlobalHotkeys();

export async function loadCacheStats() {
      const el = document.getElementById('cacheSizeLabel');
      if (!el) return;
      try {
        const res = await fetch('/api/cache/stats');
        const data = await res.json();
        const mb = (data.size_bytes / (1024 * 1024)).toFixed(1);
        el.innerText = data.count ? `• ${mb} МБ (${data.count} шт.)` : '• пусто';
      } catch {}
    }

export async function openAppDataDir() {
      try {
        const res = await fetch('/api/system/open_data_dir', { method: 'POST' });
        if (!res.ok) throw new Error();
      } catch {
        showToast('Не удалось открыть папку данных');
      }
    }

