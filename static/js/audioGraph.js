// Web Audio API graph: 5-band EQ, loudness normalizer, analyser, and output sink selection
import { state, audio, EQ_FREQS, EQ_LABELS, EQ_PRESETS } from './state.js';
import { saveStorage } from './settings.js';
import { showToast } from './ui.js';

export function initAudioGraph() {
  if (state.audioCtx) {
    if (state.audioCtx.state === 'suspended') state.audioCtx.resume().catch(() => {});
    applyAudioEffects();
    if (state.settings.audioSinkId && typeof state.audioCtx.setSinkId === 'function') {
      state.audioCtx.setSinkId(state.settings.audioSinkId).catch(() => {});
    }
    return true;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    state.audioCtx = new Ctx();
    state.audioSourceNode = state.audioCtx.createMediaElementSource(audio);
    state.eqFilters = EQ_FREQS.map((freq, idx) => {
      const f = state.audioCtx.createBiquadFilter();
      f.type = idx === 0 ? 'lowshelf' : (idx === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking');
      f.frequency.value = freq;
      f.Q.value = 1.0;
      f.gain.value = state.settings.eqEnabled ? (state.settings.eqBands[idx] || 0) : 0;
      return f;
    });

    state.compressorNode = state.audioCtx.createDynamicsCompressor();
    state.analyserNode = state.audioCtx.createAnalyser();
    state.analyserNode.fftSize = 128;
    state.analyserNode.smoothingTimeConstant = 0.78;
    state.vizData = new Uint8Array(state.analyserNode.frequencyBinCount);

    let node = state.audioSourceNode;
    state.eqFilters.forEach(f => { node.connect(f); node = f; });
    node.connect(state.compressorNode);
    state.compressorNode.connect(state.analyserNode);
    state.analyserNode.connect(state.audioCtx.destination);

    applyAudioEffects();
    if (state.settings.audioSinkId && typeof state.audioCtx.setSinkId === 'function') {
      state.audioCtx.setSinkId(state.settings.audioSinkId).catch(() => {});
    }
    return true;
  } catch {
    state.audioCtx = null;
    return false;
  }
}

export function applyAudioEffects() {
  if (!state.compressorNode) return;
  if (state.settings.normalizeVolume) {
    state.compressorNode.threshold.value = -18;
    state.compressorNode.knee.value = 24;
    state.compressorNode.ratio.value = 6;
    state.compressorNode.attack.value = 0.005;
    state.compressorNode.release.value = 0.2;
  } else {
    state.compressorNode.threshold.value = 0;
    state.compressorNode.ratio.value = 1;
  }
}

export function applyEqGains() {
  if (!state.eqFilters.length) return;
  state.eqFilters.forEach((f, idx) => {
    f.gain.value = state.settings.eqEnabled ? (Number(state.settings.eqBands[idx]) || 0) : 0;
  });
}

export function renderEqUI() {
  document.getElementById('sw-eqEnabled')?.classList.toggle('on', !!state.settings.eqEnabled);
  document.getElementById('eqOpenBtn')?.classList.toggle('active', !!state.settings.eqEnabled);
  ['flat', 'bass', 'night', 'vocal'].forEach(p => {
    document.getElementById(`eqp-${p}`)?.classList.toggle('active', state.settings.eqPreset === p);
  });
  const box = document.getElementById('eqBandsBox');
  if (!box) return;
  box.innerHTML = '';
  EQ_LABELS.forEach((lbl, idx) => {
    const val = Number(state.settings.eqBands[idx]) || 0;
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
      state.settings.eqBands[idx] = v;
      state.settings.eqPreset = 'custom';
      if (!state.settings.eqEnabled) {
        state.settings.eqEnabled = true;
        initAudioGraph();
      }
      document.getElementById(`eqVal-${idx}`).innerText = `${v > 0 ? '+' + v : v} дБ`;
      ['flat', 'bass', 'night', 'vocal'].forEach(p => document.getElementById(`eqp-${p}`)?.classList.remove('active'));
      document.getElementById('sw-eqEnabled')?.classList.add('on');
      document.getElementById('eqOpenBtn')?.classList.add('active');
      applyEqGains();
      saveStorage();
    };
    box.appendChild(col);
  });
}

export function openEqModal() {
  renderEqUI();
  document.getElementById('eqModal').classList.add('open');
}

export function closeEqModal() {
  document.getElementById('eqModal').classList.remove('open');
}

export function toggleEqEnabled() {
  state.settings.eqEnabled = !state.settings.eqEnabled;
  if (state.settings.eqEnabled) initAudioGraph();
  applyEqGains();
  saveStorage();
  renderEqUI();
  showToast(state.settings.eqEnabled ? 'Эквалайзер включён' : 'Эквалайзер выключен');
}

export function applyEqPreset(name) {
  if (!EQ_PRESETS[name]) return;
  state.settings.eqPreset = name;
  state.settings.eqBands = [...EQ_PRESETS[name]];
  if (name !== 'flat') {
    state.settings.eqEnabled = true;
    initAudioGraph();
  }
  applyEqGains();
  saveStorage();
  renderEqUI();
}

export async function applyAudioSink(deviceId, silent = false) {
  const id = deviceId || '';
  state.settings.audioSinkId = id;
  saveStorage();
  let applied = false;
  try { if (typeof audio.setSinkId === 'function') { await audio.setSinkId(id); applied = true; } } catch {}
  try { if (state.audioCtx && typeof state.audioCtx.setSinkId === 'function') { await state.audioCtx.setSinkId(id); applied = true; } } catch {}
  if (!silent) showToast(applied ? 'Устройство вывода изменено' : 'Переключение вывода не поддерживается');
}

export async function loadAudioOutputs(requestPerm = false) {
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

    const curId = state.settings.audioSinkId || '';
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

export function getBalancedSpectrum(count) {
  if (!state.analyserNode || !state.vizData || audio.paused || !state.settings.liveVisualizer) return null;
  state.analyserNode.getByteFrequencyData(state.vizData);
  const maxBin = Math.min(state.vizData.length - 1, 44);
  const out = new Array(count);
  for (let i = 0; i < count; i++) {
    const norm = i / (count - 1);
    const bin = Math.min(maxBin, Math.max(1, Math.floor(Math.pow(maxBin, norm))));
    const prev = state.vizData[Math.max(1, bin - 1)] || 0;
    const curr = state.vizData[bin] || 0;
    const next = state.vizData[Math.min(maxBin, bin + 1)] || 0;
    const avg = (prev * 0.25 + curr * 0.5 + next * 0.25) / 255;
    out[i] = Math.min(1, avg * (0.85 + norm * 0.65));
  }
  return out;
}

export function getBassEnergy() {
  if (!state.analyserNode || !state.vizData || audio.paused) return 0;
  try {
    state.analyserNode.getByteFrequencyData(state.vizData);
    const count = Math.min(6, state.vizData.length);
    if (!count) return 0;
    let sum = 0;
    for (let i = 0; i < count; i++) sum += state.vizData[i];
    return Math.min(1, sum / (count * 255));
  } catch {
    return 0;
  }
}
