// Lyrics fetching, LRC parsing, timing offset, and synced auto-scroll
import { state, audio } from './state.js';
import { saveStorage } from './settings.js';
import { escapeHtml, parseDurationSec, copyText, renderPanels } from './ui.js';

export function parseLRC(lrcText) {
  const lines = [];
  const regex = /\[(\d{2}):(\d{2})(?:\.(\d{2,3}))?\](.*)/;
  lrcText.split('\n').forEach(line => {
    const m = line.match(regex);
    if (!m) return;
    const t = parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + (m[3] ? parseInt(m[3].padEnd(3, '0'), 10) / 1000 : 0);
    const text = m[4].trim();
    if (text) lines.push({ time: t, text });
  });
  return lines;
}

export function getCurrentLyricOffset() {
  return state.lyricsTrackKey ? (Number(state.lyricOffsets[state.lyricsTrackKey]) || 0) : 0;
}

export function shiftLyricOffset(delta) {
  if (!state.lyricsTrackKey) return;
  const next = delta === 0 ? 0 : Math.round((getCurrentLyricOffset() + delta) * 10) / 10;
  if (next === 0) delete state.lyricOffsets[state.lyricsTrackKey];
  else state.lyricOffsets[state.lyricsTrackKey] = next;
  saveStorage();
  document.querySelectorAll('.lyric-offset-val').forEach(el => {
    el.innerText = `Сдвиг: ${next > 0 ? '+' : ''}${next.toFixed(1)}с`;
  });
  state.activeLyricIdx = -1;
  syncLyricsHighlight();
}

export async function ensureLyricsLoaded() {
  if (!state.currentTrack) return;
  const key = `${state.currentTrack.title}__${state.currentTrack.artist}`;
  if (state.lyricsTrackKey === key) return;
  const params = new URLSearchParams({ title: state.currentTrack.title || '', artist: state.currentTrack.artist || '' });
  if (state.currentTrack.id) params.set('video_id', state.currentTrack.id);
  const dur = audio.duration || parseDurationSec(state.currentTrack.duration);
  if (dur > 0) params.set('duration', String(Math.round(dur)));

  const res = await fetch(`/api/lyrics?${params.toString()}`);
  const data = await res.json();
  state.lyricsTrackKey = key;
  state.lyricsCandidates = Array.isArray(data.candidates) ? data.candidates : [];
  state.lyricsCandidateIdx = 0;
  state.syncedLines = data.synced ? parseLRC(data.synced) : [];
  state.plainLyrics = data.plain || null;
  state.activeLyricIdx = -1;
  state.lyricsManualScroll = false;
  clearTimeout(state.lyricsResumeTimer);
}

export function switchLyricsCandidate(delta) {
  if (state.lyricsCandidates.length <= 1) return;
  state.lyricsCandidateIdx = (state.lyricsCandidateIdx + delta + state.lyricsCandidates.length) % state.lyricsCandidates.length;
  const cand = state.lyricsCandidates[state.lyricsCandidateIdx];
  state.syncedLines = cand?.synced ? parseLRC(cand.synced) : [];
  state.plainLyrics = cand?.plain || state.plainLyrics;
  state.activeLyricIdx = -1;
  state.lyricsManualScroll = false;
  renderPanels();
}

export function mountLyricsInto(container) {
  container.innerHTML = '';
  if (!state.currentTrack) {
    container.innerHTML = '<div class="empty-msg">Включите трек, чтобы увидеть текст</div>';
    return;
  }
  if (state.syncedLines.length) {
    const off = getCurrentLyricOffset();
    const bar = document.createElement('div');
    bar.className = 'lyric-sync-bar';
    const candControls = state.lyricsCandidates.length > 1
      ? `<div class="lyric-sync-btns" title="${escapeHtml(state.lyricsCandidates[state.lyricsCandidateIdx]?.label || '')}">
           <button class="sync-btn" onclick="switchLyricsCandidate(-1)" title="Предыдущий вариант">‹</button>
           <span style="font-size:11px;color:var(--muted);padding:0 3px;">${state.lyricsCandidateIdx + 1}/${state.lyricsCandidates.length}</span>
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

    const wrap = document.createElement('div');
    wrap.className = 'synced-lyrics';
    state.syncedLines.forEach(line => {
      const p = document.createElement('div');
      p.className = 'lyric-line';
      p.innerText = line.text;
      p.onclick = () => {
        state.lyricsManualScroll = false;
        clearTimeout(state.lyricsResumeTimer);
        audio.currentTime = Math.max(0, line.time - getCurrentLyricOffset());
      };
      wrap.appendChild(p);
    });
    container.appendChild(wrap);
    state.activeLyricIdx = -1;
    syncLyricsHighlight();
  } else if (state.plainLyrics) {
    container.innerHTML = `
      <div class="lyric-sync-bar" style="justify-content:flex-end;">
        <div class="lyric-sync-btns">
          <button class="sync-btn" onclick="toggleLyricsFont()" title="Размер шрифта текста">Aa</button>
          <button class="sync-btn" onclick="copyAllLyrics()" title="Копировать весь текст">Коп.</button>
        </div>
      </div>
      <div class="plain-lyrics"></div>`;
    container.querySelector('.plain-lyrics').innerText = state.plainLyrics;
  } else {
    container.innerHTML = '<div class="empty-msg">Текст для этого трека не найден</div>';
  }
}

export function toggleLyricsFont() {
  const lg = document.body.classList.toggle('lyrics-font-lg');
  localStorage.setItem('mh_lyrics_lg', lg ? '1' : '0');
}

export function copyAllLyrics() {
  const text = state.syncedLines.length ? state.syncedLines.map(l => l.text).join('\n') : (state.plainLyrics || '');
  if (!text) return;
  copyText(text, 'Текст скопирован');
}

export function scrollLyricsContainer(container, force = false) {
  if (state.lyricsManualScroll && !force) return;
  const nodes = container.querySelectorAll('.lyric-line');
  if (state.activeLyricIdx >= 0 && nodes[state.activeLyricIdx]) {
    state.isAutoScrollingLyrics = true;
    nodes[state.activeLyricIdx].scrollIntoView({ behavior: 'smooth', block: 'center' });
    clearTimeout(scrollLyricsContainer._t);
    scrollLyricsContainer._t = setTimeout(() => { state.isAutoScrollingLyrics = false; }, 650);
  }
}

export function pauseLyricsAutoScroll() {
  if (!state.syncedLines.length || state.activePanelTab !== 'lyrics') return;
  state.lyricsManualScroll = true;
  clearTimeout(state.lyricsResumeTimer);
  state.lyricsResumeTimer = setTimeout(() => {
    state.lyricsManualScroll = false;
    [document.getElementById('panelBody'), document.getElementById('zenPanelBody')].forEach(c => scrollLyricsContainer(c, true));
  }, (state.settings.lyricDelay || 10) * 1000);
}

export function syncLyricsHighlight() {
  if (!state.syncedLines.length || state.activePanelTab !== 'lyrics') return;
  const t = audio.currentTime + 0.2 + getCurrentLyricOffset();
  let idx = -1;
  for (let i = 0; i < state.syncedLines.length; i++) {
    if (state.syncedLines[i].time <= t) idx = i;
    else break;
  }
  if (idx === state.activeLyricIdx) return;
  state.activeLyricIdx = idx;
  [document.getElementById('panelBody'), document.getElementById('zenPanelBody')].forEach(cont => {
    const nodes = cont.querySelectorAll('.lyric-line');
    if (!nodes.length) return;
    nodes.forEach((el, i) => {
      el.classList.toggle('active', i === idx);
      el.classList.toggle('past', i < idx);
    });
    scrollLyricsContainer(cont, false);
  });
}

export function bindLyricsEvents() {
  if (localStorage.getItem('mh_lyrics_lg') === '1') document.body.classList.add('lyrics-font-lg');
  ['panelBody', 'zenPanelBody'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('wheel', pauseLyricsAutoScroll, { passive: true });
    el.addEventListener('touchmove', pauseLyricsAutoScroll, { passive: true });
    el.addEventListener('scroll', () => { if (!state.isAutoScrollingLyrics) pauseLyricsAutoScroll(); }, { passive: true });
  });
}
