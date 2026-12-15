// GPU-friendly Canvas visualizer (waveform, curve, mini-player wave) without shadowBlur
import { state, audio, WAVE_COUNT } from './state.js';
import { getBalancedSpectrum } from './audioGraph.js';
import { setCoverImg, formatTime, showToast } from './ui.js';
import { syncDiscordRpc } from './player.js';

export function ensureMainCanvas() {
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

export function drawMainSeek(ratioOverride = null, liveVals = null) {
  const ref = ensureMainCanvas();
  if (!ref) return;
  const { wrap, canvas } = ref;
  const style = state.settings.seekStyle || 'wave';
  if (style === 'line') {
    wrap.classList.remove('canvas-viz');
    return;
  }

  wrap.classList.add('canvas-viz');
  const dpr = window.devicePixelRatio || 1;
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  if (w <= 0 || h <= 0) return;

  const padX = 6;
  const padY = 8;
  const cw = Math.round((w + padX * 2) * dpr);
  const ch = Math.round((h + padY * 2) * dpr);
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, padX * dpr, padY * dpr);
  ctx.clearRect(-padX, -padY, w + padX * 2, h + padY * 2);

  const accent = state.accentColor || '#fbbf24';
  const ratio = ratioOverride !== null ? ratioOverride : (audio.duration ? audio.currentTime / audio.duration : state.lastSeekRatio);
  const splitX = Math.max(0, Math.min(w, ratio * w));

  const vals = new Array(WAVE_COUNT);
  for (let i = 0; i < WAVE_COUNT; i++) {
    const target = liveVals ? (0.16 + liveVals[i] * 0.84) : state.staticWaveHeights[i];
    state.smoothBins[i] += (target - state.smoothBins[i]) * (liveVals ? 0.35 : 0.6);
    vals[i] = state.smoothBins[i];
  }

  if (style === 'wave') {
    const gap = 3;
    const barW = Math.max(2, (w - gap * (WAVE_COUNT - 1)) / WAVE_COUNT);
    const drawBars = (fill, expand = 0) => {
      ctx.fillStyle = fill;
      for (let i = 0; i < WAVE_COUNT; i++) {
        const bh = Math.max(4, vals[i] * (h - 2)) + expand * 2;
        const bw = barW + expand * 2;
        ctx.beginPath();
        ctx.roundRect(i * (barW + gap) - expand, (h - bh) / 2, bw, bh, bw / 2);
        ctx.fill();
      }
    };

    drawBars('rgba(255,255,255,0.16)');
    if (state.hoverWaveRatio > ratio) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, -padY, (state.hoverWaveRatio * w) - splitX, h + padY * 2);
      ctx.clip();
      drawBars('rgba(255,255,255,0.34)');
      ctx.restore();
    }
    if (splitX > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(-padX, -padY, splitX + padX, h + padY * 2);
      ctx.clip();
      // Lightweight layered glow without expensive ctx.shadowBlur
      ctx.globalAlpha = 0.2;
      drawBars(accent, 1.5);
      ctx.globalAlpha = 1;
      drawBars(accent);
      const hl = ctx.createLinearGradient(splitX - Math.min(54, splitX), 0, splitX, 0);
      hl.addColorStop(0, 'rgba(255,255,255,0)');
      hl.addColorStop(1, 'rgba(255,255,255,0.38)');
      drawBars(hl);
      ctx.restore();
    }
  } else if (style === 'curve') {
    const mid = h / 2;
    const pts = vals.map((v, i) => ({
      x: (i / (WAVE_COUNT - 1)) * w,
      y: mid + (i % 2 === 0 ? -1 : 1) * (v - 0.14) * (h * 0.46),
    }));
    const traceCurve = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 0; i < pts.length - 1; i++) {
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    };

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    traceCurve();
    ctx.stroke();

    if (state.hoverWaveRatio > ratio) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, -padY, (state.hoverWaveRatio * w) - splitX, h + padY * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.42)';
      traceCurve();
      ctx.stroke();
      ctx.restore();
    }
    if (splitX > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(-padX, -padY, splitX + padX, h + padY * 2);
      ctx.clip();
      // Lightweight layered halo stroke instead of ctx.shadowBlur
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 6;
      traceCurve();
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2.5;
      traceCurve();
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function drawMiniWave(ratioOverride = null, liveVals = null) {
  if ((state.settings.miniProgStyle || 'line') !== 'wave') return;
  const canvas = document.getElementById('miniWaveCanvas');
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w <= 0 || h <= 0) return;

  const cw = Math.round(w * dpr);
  const ch = Math.round(h * dpr);
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const accent = state.accentColor || '#fbbf24';
  const ratio = ratioOverride !== null ? ratioOverride : (audio.duration ? audio.currentTime / audio.duration : state.lastSeekRatio);
  const splitX = Math.max(0, Math.min(w, ratio * w));
  const count = 42;
  const gap = 2;
  const barW = Math.max(2, (w - gap * (count - 1)) / count);

  const drawBars = (fill) => {
    ctx.fillStyle = fill;
    for (let i = 0; i < count; i++) {
      const srcIdx = Math.min(WAVE_COUNT - 1, Math.floor((i / count) * WAVE_COUNT));
      const v = liveVals ? (0.2 + liveVals[srcIdx] * 0.8) : state.staticWaveHeights[srcIdx];
      const bh = Math.max(2, v * (h - 2));
      ctx.beginPath();
      ctx.roundRect(i * (barW + gap), h - bh, barW, bh, 1.5);
      ctx.fill();
    }
  };

  drawBars('rgba(255,255,255,0.16)');
  if (splitX > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();
    drawBars(accent);
    ctx.restore();
  }
}

export function initWaveSeek(seedText = 'Dusk') {
  let seed = 0;
  for (let i = 0; i < seedText.length; i++) seed = (seed * 31 + seedText.charCodeAt(i)) % 10000;
  for (let i = 0; i < WAVE_COUNT; i++) {
    seed = (seed * 16807) % 2147483647;
    state.staticWaveHeights[i] = Math.min(
      1,
      (22 + (((seed % 100) / 100) * 58 + Math.sin((i / (WAVE_COUNT - 1)) * Math.PI) * 20)) / 100
    );
    state.smoothBins[i] = state.staticWaveHeights[i];
  }
  updateWaveUI(audio.duration ? audio.currentTime / audio.duration : 0);
}

export function updateWaveUI(ratio) {
  const c = Math.max(0, Math.min(1, ratio || 0));
  state.lastSeekRatio = c;
  const needle = document.getElementById('waveNeedle');
  if (needle) needle.style.left = `${c * 100}%`;
  const lineFill = document.getElementById('waveLineFill');
  if (lineFill) lineFill.style.width = `${c * 100}%`;
  const mp = document.getElementById('miniProgFill');
  if (mp) mp.style.width = `${c * 100}%`;
  const mb = document.getElementById('miniBgFill');
  if (mb) mb.style.width = `${c * 100}%`;
  if (audio.paused || !state.settings.liveVisualizer) {
    drawMainSeek(c, null);
    drawMiniWave(c, null);
  }
}

export function getWaveRatio(clientX) {
  const waveEl = document.getElementById('waveSeek');
  const r = waveEl.getBoundingClientRect();
  return Math.max(0, Math.min(1, (clientX - r.left) / r.width));
}

const VIZ_FRAME_INTERVAL_MS = 40; // ~24 FPS cap to minimize WebView2 GPU usage
let _lastVizFrameMs = 0;

export function setWindowHidden(hidden) {
  const next = !!hidden;
  state.isWindowHidden = next;
  document.body.classList.toggle('app-hidden', next);
  if (next) {
    if (state.vizRaf) {
      cancelAnimationFrame(state.vizRaf);
      state.vizRaf = 0;
    }
  } else if (!document.hidden && !audio.paused) {
    startVisualizer();
  }
}

export function stopVisualizer() {
  if (state.vizRaf) {
    cancelAnimationFrame(state.vizRaf);
    state.vizRaf = 0;
  }
  _lastVizFrameMs = 0;
  document.getElementById('waveSeek')?.style.setProperty('--beat-glow', '0px');
  document.getElementById('miniPlayer')?.style.setProperty('--mini-bass', '0');
  drawMainSeek(null, null);
  drawMiniWave(null, null);
}

export function startVisualizer() {
  if (state.vizRaf) {
    cancelAnimationFrame(state.vizRaf);
    state.vizRaf = 0;
  }
  const style = state.settings.seekStyle || 'wave';
  const needMiniFx = state.isMiniMode && (state.settings.miniBorderAnim === 'pulse' || state.settings.miniBorderAnim === 'edges');
  const needMainCanvas = !state.isMiniMode && state.settings.liveVisualizer && style !== 'line';
  const needMiniCanvas = state.isMiniMode && state.settings.liveVisualizer && (state.settings.miniProgStyle || 'line') === 'wave';

  if (document.hidden || state.isWindowHidden || audio.paused || (!needMainCanvas && !needMiniCanvas && !needMiniFx)) {
    stopVisualizer();
    return;
  }

  _lastVizFrameMs = 0;
  const tick = (now) => {
    const curStyle = state.settings.seekStyle || 'wave';
    const miniFx = state.isMiniMode && (state.settings.miniBorderAnim === 'pulse' || state.settings.miniBorderAnim === 'edges');
    const mainViz = !state.isMiniMode && !!state.settings.liveVisualizer && curStyle !== 'line';
    const miniViz = state.isMiniMode && !!state.settings.liveVisualizer && (state.settings.miniProgStyle || 'line') === 'wave';

    if (document.hidden || state.isWindowHidden || audio.paused || (!mainViz && !miniViz && !miniFx)) {
      stopVisualizer();
      return;
    }

    state.vizRaf = requestAnimationFrame(tick);
    if (_lastVizFrameMs && (now - _lastVizFrameMs) < VIZ_FRAME_INTERVAL_MS) return;
    _lastVizFrameMs = now;

    const live = state.analyserNode ? getBalancedSpectrum(WAVE_COUNT) : null;
    if (state.isMiniMode) {
      if (miniFx) {
        const bass = live ? (live[0] + live[1] + live[2] + live[3]) / 4 : 0;
        document.getElementById('miniPlayer')?.style.setProperty('--mini-bass', bass.toFixed(3));
      }
      if (miniViz) drawMiniWave(null, live);
    } else if (mainViz) {
      drawMainSeek(null, live);
    }
  };
  state.vizRaf = requestAnimationFrame(tick);
}

export function initMiniPreviewWave() {
  const box = document.getElementById('mpvWaveBars');
  if (!box || box.children.length) return;
  [35,55,80,45,95,70,40,85,60,90,50,75,100,65,45,80,55,70,85,40,60,90,50,75,45,65,80,50,35,60].forEach((h, i, arr) => {
    const bar = document.createElement('i');
    bar.style.height = `${h}%`;
    if (i < Math.round(arr.length * 0.62)) bar.className = 'on';
    box.appendChild(bar);
  });
}

export function syncMiniPreview() {
  initMiniPreviewWave();
  const card = document.getElementById('miniPreviewCard');
  if (card) {
    card.dataset.progStyle = state.settings.miniProgStyle || 'line';
    card.dataset.borderAnim = state.settings.miniBorderAnim || 'none';
  }
  document.getElementById('sw-miniPinned')?.classList.toggle('on', !!state.miniPinned);
  const t = state.currentTrack;
  const titleEl = document.getElementById('mpvTitle');
  const artistEl = document.getElementById('mpvArtist');
  if (titleEl) titleEl.innerText = t ? t.title : 'Midnight Echoes';
  if (artistEl) artistEl.innerText = t ? t.artist : 'Dusk Player';
  setCoverImg(document.getElementById('mpvCover'), t ? t.cover : null);
}

export function resetMiniPosition() {
  state.miniPos = null;
  localStorage.removeItem('mh_mini_pos');
  showToast('Позиция мини-плеера сброшена');
}

export function bindVisualizerEvents() {
  const waveEl = document.getElementById('waveSeek');
  const waveTip = document.getElementById('waveTip');

  if (waveEl) {
    waveEl.addEventListener('mousemove', (e) => {
      const r = getWaveRatio(e.clientX);
      state.hoverWaveRatio = r;
      if (waveTip) {
        waveTip.style.left = `${r * 100}%`;
        waveTip.innerText = audio.duration ? formatTime(r * audio.duration) : '0:00';
      }
      if (audio.paused || !state.settings.liveVisualizer) drawMainSeek(null, null);
    });
    waveEl.addEventListener('mouseleave', () => {
      state.hoverWaveRatio = -1;
      if (audio.paused || !state.settings.liveVisualizer) drawMainSeek(null, null);
    });
    waveEl.addEventListener('mousedown', (e) => {
      state.isDraggingWave = true;
      const r = getWaveRatio(e.clientX);
      updateWaveUI(r);
      if (audio.duration) {
        audio.currentTime = r * audio.duration;
        syncDiscordRpc(true);
      }
    });
  }

  const miniProgEl = document.getElementById('miniProg');
  const getMiniRatio = (x) => {
    const r = miniProgEl.getBoundingClientRect();
    return Math.max(0, Math.min(1, (x - r.left) / r.width));
  };
  if (miniProgEl) {
    miniProgEl.addEventListener('mousedown', (e) => {
      e.stopPropagation();
      state.isDraggingMiniProg = true;
      const r = getMiniRatio(e.clientX);
      updateWaveUI(r);
      if (audio.duration) {
        audio.currentTime = r * audio.duration;
        syncDiscordRpc(true);
      }
    });
    miniProgEl.addEventListener('mousemove', (e) => {
      const r = getMiniRatio(e.clientX);
      const tip = document.getElementById('miniProgTip');
      if (tip) {
        tip.style.left = `${Math.max(8, Math.min(92, r * 100))}%`;
        tip.innerText = audio.duration ? formatTime(r * audio.duration) : '0:00';
      }
    });
  }

  window.addEventListener('mousemove', (e) => {
    if (state.isDraggingWave) {
      const r = getWaveRatio(e.clientX);
      updateWaveUI(r);
      if (audio.duration) audio.currentTime = r * audio.duration;
    }
    if (state.isDraggingMiniProg && miniProgEl) {
      const r = getMiniRatio(e.clientX);
      updateWaveUI(r);
      if (audio.duration) audio.currentTime = r * audio.duration;
    }
  });
  window.addEventListener('mouseup', () => {
    if (state.isDraggingWave) {
      state.isDraggingWave = false;
      syncDiscordRpc(true);
    }
    if (state.isDraggingMiniProg) {
      state.isDraggingMiniProg = false;
      syncDiscordRpc(true);
    }
  });
  window.addEventListener('resize', () => {
    drawMainSeek(null, null);
    drawMiniWave(null, null);
  });

  audio.addEventListener('pause', () => stopVisualizer());
  audio.addEventListener('ended', () => stopVisualizer());
  audio.addEventListener('play', () => startVisualizer());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || state.isWindowHidden) {
      if (state.vizRaf) {
        cancelAnimationFrame(state.vizRaf);
        state.vizRaf = 0;
      }
    } else if (!audio.paused) {
      startVisualizer();
    }
  });
}
