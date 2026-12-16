// Playback controller, queue, volume/ducking, mini-mode, sleep timer, Discord RPC, and shortcuts
import { state, audio, VOL_STEPS, sleepCycleModes } from './state.js';
import { withToken, reportClientError } from './api.js';
import { initAudioGraph, closeEqModal } from './audioGraph.js';
import {
  initWaveSeek, updateWaveUI, getWaveRatio, drawMainSeek, drawMiniWave,
  startVisualizer, stopVisualizer,
} from './visualizer.js';
import { syncLyricsHighlight } from './lyrics.js';
import {
  saveStorage, saveSession, updatePitchUI,
  formatComboDisplay, eventToCombo, renderHotkeysEditor, syncGlobalHotkeys,
  closeChangelogModal, closeFeedbackModal,
} from './settings.js';
import {
  showToast, formatTime, parseDurationSec, setCoverImg, setZenBackdrop, extractCoverColor,
  openInputModal, openConfirmModal, closeModal, closeInputModal, closeConfirmModal,
  closeMoreMenu, closeCtxMenu, closeSearchHistory,
  toggleZenMode, toggleRightPanel, renderPanels,
} from './ui.js';
import {
  isSameTrack, deduplicateAllPlaylists, getCacheKey, updateNowLikeUI, refreshVisibleLists,
  addToHistory, recordTrackPlay, updateRecommendations, renderSidebarPlaylists,
  renderLibrary, closeImportModal,
} from './library.js';

    /* DISCORD RICH PRESENCE */
export function syncDiscordRpc(force = false) {
      const now = Date.now();
      if (!force && now - state.lastRpcSync < 4000) return;
      state.lastRpcSync = now;
      const payload = {
        enabled: !!state.settings.discordRpc && !!state.currentTrack,
        playing: !audio.paused && !!state.currentTrack,
        title: state.currentTrack ? (state.currentTrack.title || '') : '',
        artist: state.currentTrack ? (state.currentTrack.artist || '') : '',
        cover: state.currentTrack ? (state.currentTrack.cover || '') : '',
        duration: audio.duration || (state.currentTrack ? parseDurationSec(state.currentTrack.duration) : 0),
        position: audio.currentTime || 0
      };
      fetch('/api/discord/update', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(() => {});
    }


    /* ТАЙМЕР СНА */
export function closeSleepMenu() { document.getElementById('sleepMenu').classList.remove('open'); }

export function setSleepTimer(mins) {
      clearTimeout(state.sleepTimerId); state.sleepTimerId = null;
      state.activeSleepMins = mins;
      const isOn = mins !== 0;
      const lblText = mins === 0 ? 'Таймер' : (mins === -1 ? 'Конец' : `${mins}м`);

      ['sleepBtn', 'zenSleepBtn'].forEach(id => document.getElementById(id)?.classList.toggle('active', isOn));
      ['sleepLabel', 'zenSleepLabel'].forEach(id => { const el = document.getElementById(id); if (el) el.innerText = lblText; });

      if (mins === 0) showToast('Таймер сна выключен');
      else if (mins === -1) showToast('Пауза в конце текущего трека');
      else {
        showToast(`Таймер сна: ${mins} мин`);
        state.sleepTimerId = setTimeout(() => {
          audio.pause(); setPlayIcon(false); setSleepTimer(0);
          showToast('Воспроизведение остановлено по таймеру');
        }, mins * 60 * 1000);
      }
    }

export function handleSleepClick(e) {
      e.stopPropagation();
      closeCtxMenu(); closeMoreMenu();
      if (state.settings.timerMode === 'cycle') {
        const idx = sleepCycleModes.indexOf(state.activeSleepMins);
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
        btn.className = `ctx-item ${o.danger ? 'danger' : ''} ${state.activeSleepMins === o.val && o.val !== 0 ? 'active' : ''}`;
        btn.innerHTML = `<span>${o.label}</span>${state.activeSleepMins === o.val && o.val !== 0 ? '<span>●</span>' : ''}`;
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


export function initVolMeter() {
      const meter = document.getElementById('volMeter'); meter.innerHTML = '';
      for (let i = 0; i < VOL_STEPS; i++) {
        const s = document.createElement('div');
        s.className = 'vol-step'; s.style.height = `${34 + Math.round((i / (VOL_STEPS - 1)) * 66)}%`;
        meter.appendChild(s);
      }
      const savedVol = Number(localStorage.getItem('mh_volume'));
      setVolume(!isNaN(savedVol) && localStorage.getItem('mh_volume') !== null ? savedVol : 0.8);
    }

export function getVolFromEvent(x) {
      const r = document.getElementById('volMeter').getBoundingClientRect();
      return Math.max(0, Math.min(1, (x - r.left) / r.width));
    }
    document.getElementById('volMeter').addEventListener('mousedown', (e) => { state.isDraggingVol = true; setVolume(getVolFromEvent(e.clientX)); });
    window.addEventListener('mousemove', (e) => {
      if (state.isDraggingWave) { const r = getWaveRatio(e.clientX); updateWaveUI(r); if (audio.duration) audio.currentTime = r * audio.duration; }
      if (state.isDraggingVol) setVolume(getVolFromEvent(e.clientX));
    });
    window.addEventListener('mouseup', () => {
      if (state.isDraggingWave) syncDiscordRpc(true);
      state.isDraggingWave = false; state.isDraggingVol = false;
    });


    /* ОЧЕРЕДЬ */
export function insertIntoQueue(track, atIdx = null) {
      if (atIdx === null || atIdx >= state.queue.length) state.queue.push({ ...track });
      else { state.queue.splice(atIdx, 0, { ...track }); if (atIdx <= state.currentIndex) state.currentIndex++; }
      if (!state.isShuffle) state.originalQueue = [...state.queue];
      saveSession(true); prefetchNext(); renderPanels();
      showToast(`В очереди: ${track.title}`);
    }
export function addToQueue(track) { insertIntoQueue(track, null); }
export function playNextInQueue(track) {
      if (!track) return;
      if (!state.queue.length) { startQueue([track], 0); return; }
      const targetIdx = state.currentIndex >= 0 ? state.currentIndex + 1 : 0;
      insertIntoQueue(track, targetIdx);
      showToast(`Следующим: ${track.title}`);
    }

export async function saveQueueAsPlaylist() {
      if (!state.queue.length) { showToast('Очередь пуста'); return; }
      const name = await openInputModal('Сохранить очередь как плейлист', 'Очередь Dusk', 'Название плейлиста');
      if (!name || !name.trim()) return;
      state.playlists.push({ name: name.trim(), tracks: state.queue.map(t => ({ ...t })) });
      deduplicateAllPlaylists(); saveStorage(); renderSidebarPlaylists();
      showToast(`Создан плейлист «${name.trim()}»`);
    }

export async function deleteLocalFileFromDisk(track) {
      if (!track || !track.local_file) return;
      const ok = await openConfirmModal('Удалить локальный файл?', `Файл «${track.title}» будет удалён с диска и убран из всех плейлистов.`, 'Удалить');
      if (!ok) return;
      try {
        await fetch(`/api/local/file/${encodeURIComponent(track.local_file)}`, { method: 'DELETE' });
      } catch {}
      state.favorites = state.favorites.filter(f => f.local_file !== track.local_file);
      state.playlists.forEach(pl => { pl.tracks = (pl.tracks || []).filter(t => t.local_file !== track.local_file); });
      state.historyTracks = state.historyTracks.filter(h => h.local_file !== track.local_file);
      saveStorage(); renderSidebarPlaylists(); refreshVisibleLists();
      showToast('Локальный файл удалён');
    }

export function removeFromQueue(idx, e = null) {
      if (e) e.stopPropagation();
      if (idx < 0 || idx >= state.queue.length) return;
      const [removed] = state.queue.splice(idx, 1);
      if (!state.isShuffle) state.originalQueue = [...state.queue];
      if (idx < state.currentIndex) state.currentIndex--;
      else if (idx === state.currentIndex) {
        if (!state.queue.length) state.currentIndex = -1;
        else { state.currentIndex = Math.min(idx, state.queue.length - 1); playTrack(state.queue[state.currentIndex]); return; }
      }
      saveSession(true); prefetchNext(); renderPanels();
      showToast(`Убрано из очереди: ${removed.title}`, 'Отменить', () => {
        state.queue.splice(Math.min(idx, state.queue.length), 0, removed);
        if (idx <= state.currentIndex) state.currentIndex++;
        if (!state.isShuffle) state.originalQueue = [...state.queue];
        saveSession(true); prefetchNext(); renderPanels();
      });
    }

export function moveQueueItem(fromIdx, toIdx) {
      if (fromIdx === toIdx || fromIdx === null || toIdx === null) return;
      const [moved] = state.queue.splice(fromIdx, 1); state.queue.splice(toIdx, 0, moved);
      if (state.currentIndex === fromIdx) state.currentIndex = toIdx;
      else if (fromIdx < state.currentIndex && toIdx >= state.currentIndex) state.currentIndex--;
      else if (fromIdx > state.currentIndex && toIdx <= state.currentIndex) state.currentIndex++;
      if (!state.isShuffle) state.originalQueue = [...state.queue];
      saveSession(true); prefetchNext(); renderPanels();
    }

export function toggleShuffle() {
      state.isShuffle = !state.isShuffle;
      document.getElementById('shuffleBtn').classList.toggle('active', state.isShuffle);
      if (state.queue.length > 1) {
        if (state.isShuffle) {
          state.originalQueue = [...state.queue];
          const cur = state.currentIndex >= 0 ? state.queue[state.currentIndex] : null;
          const rest = state.queue.filter((_, i) => i !== state.currentIndex);
          for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
          state.queue = cur ? [cur, ...rest] : rest; state.currentIndex = cur ? 0 : -1;
        } else if (state.originalQueue.length) {
          state.queue = [...state.originalQueue];
          state.currentIndex = state.currentTrack ? state.queue.findIndex(t => isSameTrack(t, state.currentTrack)) : -1;
          if (state.currentIndex < 0 && state.queue.length) state.currentIndex = 0;
        }
        saveSession(true); prefetchNext(); renderPanels();
      }
    }

export function attachQueueDropTarget(el) {
      el.addEventListener('dragover', (e) => { if (state.activePanelTab === 'queue' && state.draggedTrack) { e.preventDefault(); el.classList.add('queue-drop-active'); } });
      el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('queue-drop-active'); });
      el.addEventListener('drop', (e) => {
        el.classList.remove('queue-drop-active');
        if (state.activePanelTab === 'queue' && state.draggedTrack && !e.target.closest('.upnext-item')) { e.preventDefault(); insertIntoQueue(state.draggedTrack, null); state.draggedTrack = null; }
      });
    }
    attachQueueDropTarget(document.getElementById('panelBody'));
    attachQueueDropTarget(document.getElementById('zenPanelBody'));


export async function startTrackRadio(track, e = null, appendOnly = false) {
      if (e) e.stopPropagation(); if (!track) return false;
      if (!appendOnly) showToast(`Запуск радио: ${track.title}`);
      const params = new URLSearchParams();
      if (track.id) params.set('video_id', track.id);
      else params.set('query', `${track.artist} - ${track.title}`);

      try {
        const res = await fetch(`/api/radio?${params.toString()}`);
        const data = await res.json();
        const radioTracks = (data.tracks || []).filter(t =>
          !state.blockedArtists.includes(t.artist) && !isSameTrack(t, track) && (!appendOnly || !state.queue.some(q => isSameTrack(q, t)))
        );
        if (!radioTracks.length) { if (!appendOnly) showToast('Не удалось подобрать треки'); return false; }

        if (appendOnly) {
          state.queue.push(...radioTracks); if (!state.isShuffle) state.originalQueue = [...state.queue];
          state.currentIndex++; await playTrack(state.queue[state.currentIndex]);
          showToast('Авто-радио: добавлены похожие треки'); return true;
        }
        const isSame = isSameTrack(state.currentTrack, track);
        state.queue = [track, ...radioTracks]; state.originalQueue = [...state.queue]; state.currentIndex = 0;
        if (!isSame) await playTrack(track);
        else { saveSession(true); prefetchNext(); renderPanels(); }
        showToast(`Радио готово: ${radioTracks.length} треков`); return true;
      } catch { if (!appendOnly) showToast('Ошибка радио'); return false; }
    }

export function setSpeed(rate) {
      state.currentSpeed = rate;
      audio.playbackRate = rate;
      updatePitchUI();
      const xMap = { 0.75: 0, 0.85: 48, 1: 96, 1.25: 144, 1.5: 192 };
      const x = xMap[rate] ?? 96;
      document.querySelectorAll('.speed-opt').forEach(b => b.classList.toggle('active', Number(b.dataset.spd) === rate));
      ['speedThumb', 'zenSpeedThumb'].forEach(id => { const el = document.getElementById(id); if (el) el.style.transform = `translateX(${x}px)`; });
    }


export async function startQueue(list, index) {
      state.originalQueue = [...list];
      if (state.isShuffle && list.length > 1) {
        const chosen = list[index], rest = list.filter((_, i) => i !== index);
        for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
        state.queue = [chosen, ...rest]; state.currentIndex = 0;
      } else { state.queue = [...list]; state.currentIndex = index; }
      await playTrack(state.queue[state.currentIndex]);
    }

export function buildStreamParams(t, force = false) {
      const fb = encodeURIComponent(`${t.artist || ''} - ${t.title || ''}`);
      const f = force ? '&force=1' : '';
      if (t.sc_url) return `sc_url=${encodeURIComponent(t.sc_url)}&fallback_query=${fb}${f}`;
      if (t.id) return `video_id=${encodeURIComponent(t.id)}&fallback_query=${fb}${f}`;
      return `query=${fb}${f}`;
    }

export function prefetchNext() {
      if (state.queue.length <= 1 || state.currentIndex < 0) return;
      const nextT = state.queue[(state.currentIndex + 1) % state.queue.length];
      if (nextT) fetch(`/api/stream?${buildStreamParams(nextT)}`).catch(() => {});
    }

export function updateMediaSession(track) {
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

export function setLoadingState(loading) {
      const btn = document.getElementById('playPauseBtn');
      btn.classList.toggle('loading', loading);
      if (loading) document.getElementById('playIcon').innerHTML = '<circle cx="12" cy="12" r="9" stroke-dasharray="32" stroke-dashoffset="12"/>';
    }

export function fadeVolumeTo(goal, durationMs = 450) {
      clearInterval(state.fadeTimer);
      const steps = Math.max(6, Math.round(durationMs / 25));
      const start = audio.volume;
      let i = 0;
      return new Promise(resolve => {
        state.fadeTimer = setInterval(() => {
          i++;
          audio.volume = Math.max(0, Math.min(1, start + ((goal - start) * i) / steps));
          if (i >= steps) { clearInterval(state.fadeTimer); audio.volume = goal; resolve(); }
        }, 25);
      });
    }

export async function playTrack(track, seekTo = 0, retryCount = 0, tokenOverride = null) {
      const myToken = tokenOverride ?? (++_playToken);
      if (_streamAbort) { try { _streamAbort.abort(); } catch {} _streamAbort = null; }
      clearInterval(state.fadeTimer); state.pendingResumeTime = 0;

      if (retryCount === 0 && state.settings.crossfade && !audio.paused && audio.src) {
        const outMs = Math.min(700, Math.round((state.settings.crossfadeSec || 3) * 140));
        await fadeVolumeTo(0, outMs);
        if (myToken !== _playToken) return;
      }

      const nowArtistEl = document.getElementById('nowArtist');
      const cachedFile = (!track.local_file && !track.local_path) ? state.offlineCache[getCacheKey(track)] : null;
      try {
        state.currentTrack = track;
        emitPlaybackChange();
        state.lyricsTrackKey = null; state.syncedLines = []; state.plainLyrics = null; state.activeLyricIdx = -1;
        state.lyricsManualScroll = false; clearTimeout(state.lyricsResumeTimer);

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
          if (state.settings.coverAccent) extractCoverColor(track.cover);
        } else {
          setZenBackdrop('');
        }

        if (!state.settings.keepSpeed) setSpeed(1.0);
        updateNowLikeUI(); refreshVisibleLists(); setLoadingState(true); saveSession(true);

        let directUrl = '';
        if (track.local_path) {
          directUrl = withToken(`/api/local/path?path=${encodeURIComponent(track.local_path)}`);
        } else if (track.local_file) {
          directUrl = withToken(`/api/local/file/${encodeURIComponent(track.local_file)}`);
        } else if (cachedFile) {
          directUrl = withToken(`/api/cache/file/${encodeURIComponent(cachedFile)}`);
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

        const needGraph = !!state.settings.eqEnabled || !!state.settings.liveVisualizer || !!state.settings.normalizeVolume;
        if (needGraph) initAudioGraph();
        const isLocal = Boolean(track.local_file || track.local_path);
        const useProxy = !isLocal && !cachedFile && (retryCount > 0 || !!state.audioCtx || needGraph);
        if (useProxy || isLocal || cachedFile) audio.crossOrigin = 'anonymous';
        else audio.removeAttribute('crossorigin');
        audio.src = useProxy ? withToken(`/api/audio_proxy?url=${encodeURIComponent(directUrl)}`) : withToken(directUrl);
        audio.playbackRate = state.currentSpeed;
        updatePitchUI();
        audio.volume = state.settings.crossfade ? 0 : state.targetVolume;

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

        if (state.settings.crossfade) {
          const inMs = Math.min(2500, Math.round((state.settings.crossfadeSec || 3) * 350));
          fadeVolumeTo(state.targetVolume, inMs);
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


    /* УПРАВЛЕНИЕ ПЛЕЕРОМ */
export function setPlayIcon(playing) {
  const html = playing
    ? '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'
    : '<polygon points="5 3 19 12 5 21 5 3"/>';
  document.getElementById('playIcon').innerHTML = html;
  const mini = document.getElementById('miniPlayIcon');
  if (mini) mini.innerHTML = html;
}


export function togglePlay() {
      if (!audio.src) { if (state.currentTrack) playTrack(state.currentTrack, state.pendingResumeTime); return; }
      clearInterval(state.fadeTimer);
      if (audio.paused) {
        audio.volume = 0; audio.play(); setPlayIcon(true);
        fadeVolumeTo(state.targetVolume, 180);
      } else {
        setPlayIcon(false);
        fadeVolumeTo(0, 180).then(() => { audio.pause(); audio.volume = state.targetVolume; });
      }
    }

export async function nextTrack(fromAutoEnd = false) {
      if (!state.queue.length) return;
      if (state.currentIndex >= state.queue.length - 1) {
        if (state.settings.autoRadio && state.currentTrack) {
          if (await startTrackRadio(state.currentTrack, null, true)) return;
        }
        if (fromAutoEnd && state.repeatMode === 'off') {
          setPlayIcon(false);
          return;
        }
      }
      state.currentIndex = (state.currentIndex + 1) % state.queue.length;
      playTrack(state.queue[state.currentIndex]);
    }
export function prevTrack() {
      if (!state.queue.length) return;
      if (audio.currentTime > 3) { audio.currentTime = 0; return; }
      state.currentIndex = (state.currentIndex - 1 + state.queue.length) % state.queue.length;
      playTrack(state.queue[state.currentIndex]);
    }
export function applyRepeatUI() {
      const btn = document.getElementById('repeatBtn');
      audio.loop = state.repeatMode === 'one';
      if (!btn) return;
      btn.classList.toggle('active', state.repeatMode !== 'off');
      btn.classList.toggle('repeat-one', state.repeatMode === 'one');
      btn.title = state.repeatMode === 'one' ? 'Повтор: один трек' : (state.repeatMode === 'all' ? 'Повтор: вся очередь' : 'Повтор: выкл');
    }
export function toggleRepeat() {
      const order = ['off', 'all', 'one'];
      state.repeatMode = order[(order.indexOf(state.repeatMode) + 1) % order.length];
      localStorage.setItem('mh_repeat_mode', state.repeatMode);
      applyRepeatUI();
      showToast(state.repeatMode === 'one' ? 'Повтор одного трека' : (state.repeatMode === 'all' ? 'Повтор очереди' : 'Повтор выключен'));
    }

export function setVolume(v) {
      if (state.isDucked) {
        state.isDucked = false;
        document.getElementById('duckBtn')?.classList.remove('active');
      }
      clearInterval(state.fadeTimer);
      const val = Math.max(0, Math.min(1, Number(v)));
      state.targetVolume = val; audio.volume = val;
      if (val > 0) state.lastVolume = val;
      try { localStorage.setItem('mh_volume', String(val)); } catch {}
      const steps = document.querySelectorAll('#volMeter .vol-step'), active = Math.round(val * VOL_STEPS);
      steps.forEach((s, i) => s.classList.toggle('on', i < active));
      document.getElementById('volIcon').innerHTML = val === 0
        ? '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>'
        : '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>';
    }
export function toggleMute() { state.targetVolume > 0 ? (state.lastVolume = state.targetVolume, setVolume(0)) : setVolume(state.lastVolume || 0.8); }
export function changeVolume(delta) { setVolume(state.targetVolume + delta); }


export function emitPlaybackChange() {
      window.dispatchEvent(new CustomEvent('dusk:playback-change', {
        detail: { playing: !audio.paused, track: state.currentTrack }
      }));
    }


export function toggleMiniPin() {
  state.miniPinned = !state.miniPinned;
  localStorage.setItem('mh_mini_pinned', JSON.stringify(state.miniPinned));
  document.getElementById('miniPinBtn')?.classList.toggle('active', state.miniPinned);
  document.getElementById('sw-miniPinned')?.classList.toggle('on', !!state.miniPinned);
  try { window.pywebview?.api?.set_mini_pinned(state.miniPinned); } catch {}
}

export function saveMiniPos(x, y) {
  state.miniPos = [Math.round(x), Math.round(y)];
  localStorage.setItem('mh_mini_pos', JSON.stringify(state.miniPos));
}


export function startMiniDrag(e) {
  if (e.button !== 0) return;
  e.preventDefault();
  window.pywebview?.api?.start_drag();
}


export function toggleDuck() {
      const duckPct = Number(state.settings.duckLevel || 18);
      const duckVal = Math.max(0.05, Math.min(0.5, duckPct / 100));
      if (!state.isDucked) {
        state.preDuckVolume = state.targetVolume > duckVal ? state.targetVolume : (state.lastVolume || 0.8);
        state.isDucked = true;
        document.getElementById('duckBtn')?.classList.add('active');
        state.targetVolume = duckVal;
        fadeVolumeTo(duckVal, 180);
        const steps = document.querySelectorAll('#volMeter .vol-step'), active = Math.round(duckVal * VOL_STEPS);
        steps.forEach((s, i) => s.classList.toggle('on', i < active));
        showToast(`Звук приглушён (${duckPct}%)`);
      } else {
        state.isDucked = false;
        document.getElementById('duckBtn')?.classList.remove('active');
        state.targetVolume = state.preDuckVolume;
        fadeVolumeTo(state.preDuckVolume, 220);
        const steps = document.querySelectorAll('#volMeter .vol-step'), active = Math.round(state.preDuckVolume * VOL_STEPS);
        steps.forEach((s, i) => s.classList.toggle('on', i < active));
        showToast(`Громкость восстановлена (${Math.round(state.preDuckVolume * 100)}%)`);
      }
    }



let _playToken = 0;
let _streamAbort = null;

export async function toggleMiniMode(force = null) {
  const next = force !== null ? force : !state.isMiniMode;
  if (state.isMiniTransitioning || next === state.isMiniMode) return;
  state.isMiniTransitioning = true;
  document.body.classList.add('mode-leaving');
  await new Promise(r => setTimeout(r, 140));
  try {
    state.isMiniMode = next;
    document.body.classList.toggle('mini-mode', next);
    document.getElementById('miniPinBtn')?.classList.toggle('active', state.miniPinned);
    if (next) toggleZenMode(false);
    try { await window.pywebview?.api?.toggle_mini_mode(next, state.miniPinned, state.miniPos); } catch {}
    setTimeout(() => {
      drawMainSeek(null, null);
      drawMiniWave(null, null);
      if (!audio.paused) startVisualizer();
    }, 130);
  } finally {
    document.body.classList.remove('mode-leaving');
    document.body.classList.add('mode-entering');
    setTimeout(() => {
      document.body.classList.remove('mode-entering');
      state.isMiniTransitioning = false;
    }, 260);
  }
}

export function pushTrayWidgetState() {
  try {
    const api = window.pywebview?.api;
    if (!api?.sync_tray_state) return;
    const tr = state.currentTrack;
    const ms = navigator.mediaSession?.metadata;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ef4444';
    api.sync_tray_state({
      title: tr?.title || ms?.title || 'Dusk',
      artist: tr?.artist || ms?.artist || 'Ничего не играет',
      cover: tr?.cover || tr?.thumbnail || ms?.artwork?.[0]?.src || '',
      playing: !audio.paused,
      volume: audio.muted ? 0 : (typeof state.targetVolume === 'number' ? state.targetVolume : audio.volume),
      progress: (audio.duration > 0) ? Math.min(1, Math.max(0, audio.currentTime / audio.duration)) : 0,
      accent,
    });
  } catch {}
}

export function bindPlayerEvents() {
  const volEl = document.getElementById('volMeter');
  if (volEl) {
    volEl.addEventListener('mousedown', (e) => { state.isDraggingVol = true; setVolume(getVolFromEvent(e.clientX)); });
  }
  window.addEventListener('mousemove', (e) => {
    if (state.isDraggingVol) setVolume(getVolFromEvent(e.clientX));
  });
  window.addEventListener('mouseup', () => {
    if (state.isDraggingVol) state.isDraggingVol = false;
  });

  audio.addEventListener('play', () => {
    state.lastStatTick = Date.now();
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
    syncDiscordRpc(true);
    emitPlaybackChange();
    pushTrayWidgetState();
  });
  audio.addEventListener('pause', () => {
    state.lastStatTick = 0;
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
    syncDiscordRpc(true);
    emitPlaybackChange();
    pushTrayWidgetState();
  });
  ['volumechange', 'loadedmetadata', 'playing'].forEach(ev => audio.addEventListener(ev, pushTrayWidgetState));
  window.addEventListener('pywebviewready', () => setTimeout(pushTrayWidgetState, 300));
  setTimeout(pushTrayWidgetState, 1000);

    audio.addEventListener('timeupdate', () => {
      if (!audio.duration || state.isDraggingWave) return;
      updateWaveUI(audio.currentTime / audio.duration);
      document.getElementById('curTime').innerText = formatTime(audio.currentTime);
      document.getElementById('totTime').innerText = formatTime(audio.duration);
      const nowMs = Date.now();
if (!audio.paused && state.lastStatTick > 0) {
  const dt = (nowMs - state.lastStatTick) / 1000;
  if (dt > 0 && dt < 2.5) {
    state.statsData.totalSec = (state.statsData.totalSec || 0) + dt;
    const todayKey = new Date().toISOString().slice(0, 10);
    if (!state.statsData.dailySec) state.statsData.dailySec = {};
    state.statsData.dailySec[todayKey] = (state.statsData.dailySec[todayKey] || 0) + dt;
  }
}
state.lastStatTick = nowMs;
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
      emitPlaybackChange();
      if (state.activeSleepMins === -1) { setSleepTimer(0); setPlayIcon(false); showToast('Остановлено в конце трека'); return; }
      if (state.repeatMode !== 'one') nextTrack(true);
    });

    document.addEventListener('keydown', (e) => {
      if (state.recordingHotkey) {
        e.preventDefault();
        if (e.code === 'Escape') { state.recordingHotkey = null; renderHotkeysEditor(); return; }
        const combo = eventToCombo(e); if (!combo) return;
        if (state.recordingHotkey.startsWith('global:')) {
  const isMediaKey = ['MediaPlayPause', 'MediaNextTrack', 'MediaPrevTrack', 'MediaStop'].includes(e.code);
  if (!isMediaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
    showToast('Для глобальной клавиши нужен Ctrl, Alt или Shift');
    return;
  }
  const gKey = state.recordingHotkey.slice(7);
  state.settings.globalHotkeys[gKey] = combo;
  state.recordingHotkey = null;
  saveStorage(); renderHotkeysEditor(); syncGlobalHotkeys();
  showToast(`Глобально: ${formatComboDisplay(combo)}`);
} else {
  state.settings.hotkeys[state.recordingHotkey] = combo; state.recordingHotkey = null;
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
      const hk = state.settings.hotkeys;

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

    document.getElementById('miniPlayer').addEventListener('wheel', (e) => {
  e.preventDefault();
  changeVolume(e.deltaY < 0 ? 0.05 : -0.05);
  const hud = document.getElementById('miniVolHud');
  if (hud) {
    hud.textContent = `${Math.round(audio.volume * 100)}%`;
    hud.classList.add('show');
    clearTimeout(state.miniVolTimer);
    state.miniVolTimer = setTimeout(() => hud.classList.remove('show'), 900);
  }
}, { passive: false });

}
