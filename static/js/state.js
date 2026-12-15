// Shared application constants and mutable runtime state

// Master switch for the 3D companion (keep in sync with src/companion/index.js)
export const COMPANION_ENABLED = false;

export const audio = document.getElementById('audio');

export const COVER_PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
  '<rect width="120" height="120" fill="#11131c"/>' +
  '<path d="M74 63.5A24 24 0 1 1 56.5 40 19 19 0 0 0 74 63.5z" fill="#fbbf24" opacity="0.28"/>' +
  '</svg>'
);

export const DEFAULT_HOTKEYS = {
  playPause: 'Space', nextTrack: 'Shift+ArrowRight', prevTrack: 'Shift+ArrowLeft',
  seekFwd: 'ArrowRight', seekBack: 'ArrowLeft', mute: 'KeyM',
  duck: 'KeyD',
  search: 'Ctrl+KeyK', zen: 'KeyZ', toggleRight: 'KeyB',
};

export const HOTKEY_LABELS = [
  { key: 'playPause', name: 'Пауза / Продолжить' },
  { key: 'nextTrack', name: 'Следующий трек' },
  { key: 'prevTrack', name: 'Предыдущий трек' },
  { key: 'seekFwd', name: 'Перемотка вперёд (+5 сек)' },
  { key: 'seekBack', name: 'Перемотка назад (-5 сек)' },
  { key: 'mute', name: 'Выключить / включить звук' },
  { key: 'duck', name: 'Приглушить звук (Ducking)' },
  { key: 'search', name: 'Быстрый фокус на поиск' },
  { key: 'zen', name: 'Открыть / закрыть полноэкранный плеер' },
  { key: 'toggleRight', name: 'Показать / скрыть боковой плеер' },
];

export const DEFAULT_GLOBAL_HOTKEYS = {
  playPause: 'Ctrl+Alt+Space', nextTrack: 'Ctrl+Alt+ArrowRight', prevTrack: 'Ctrl+Alt+ArrowLeft',
  volUp: 'Ctrl+Alt+ArrowUp', volDown: 'Ctrl+Alt+ArrowDown', mute: 'Ctrl+Alt+KeyM',
  duck: 'Ctrl+Alt+KeyD',
};

export const GLOBAL_HOTKEY_LABELS = [
  { key: 'playPause', name: 'Пауза / Продолжить' },
  { key: 'nextTrack', name: 'Следующий трек' },
  { key: 'prevTrack', name: 'Предыдущий трек' },
  { key: 'volUp', name: 'Громче (+10%)' },
  { key: 'volDown', name: 'Тише (-10%)' },
  { key: 'mute', name: 'Выключить / включить звук' },
  { key: 'duck', name: 'Приглушить звук (Ducking)' },
];

export const EQ_FREQS = [60, 230, 910, 3600, 14000];
export const EQ_LABELS = ['60 Гц', '230 Гц', '910 Гц', '3.6 кГц', '14 кГц'];
export const EQ_PRESETS = {
  flat: [0, 0, 0, 0, 0],
  bass: [6, 4, 0, -1, 1],
  night: [3, 1, -2, -1, 2],
  vocal: [-2, 0, 4, 3, 1],
};

export const DEFAULT_SETTINGS = {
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
  globalHotkeys: { ...DEFAULT_GLOBAL_HOTKEYS },
};

export const PALETTE = ['#7c5cff', '#2563eb', '#db2777', '#059669', '#d97706', '#0891b2', '#ef4444', '#a855f7'];
export const WAVE_COUNT = 46;
export const VOL_STEPS = 12;
export const sleepCycleModes = [0, 15, 30, 60, -1];
export const DUCK_LEVEL = 0.18;

const savedSettings = JSON.parse(localStorage.getItem('mh_settings') || '{}');
const initialSettings = Object.assign({}, DEFAULT_SETTINGS, savedSettings);
initialSettings.hotkeys = Object.assign({}, DEFAULT_HOTKEYS, savedSettings.hotkeys || {});
initialSettings.globalHotkeys = Object.assign({}, DEFAULT_GLOBAL_HOTKEYS, savedSettings.globalHotkeys || {});
if (!Array.isArray(initialSettings.eqBands) || initialSettings.eqBands.length !== 5) {
  initialSettings.eqBands = [0, 0, 0, 0, 0];
}

const initialStats = JSON.parse(
  localStorage.getItem('mh_stats') || '{"totalSec":0,"totalPlays":0,"tracks":{},"artists":{},"dailySec":{},"sources":{}}'
);
if (!initialStats.dailySec) initialStats.dailySec = {};
if (!initialStats.sources) initialStats.sources = {};

export const state = {
  settings: initialSettings,
  viewMode: localStorage.getItem('mh_view') || 'list',
  favorites: JSON.parse(localStorage.getItem('mh_favs') || '[]'),
  playlists: JSON.parse(localStorage.getItem('mh_playlists') || '[]'),
  blockedArtists: JSON.parse(localStorage.getItem('mh_blocked') || '[]'),
  historyTracks: JSON.parse(localStorage.getItem('mh_history') || '[]'),
  searchHistory: JSON.parse(localStorage.getItem('mh_search_hist') || '[]'),
  collapsedSections: JSON.parse(localStorage.getItem('mh_collapsed') || '{}'),
  lyricOffsets: JSON.parse(localStorage.getItem('mh_lyric_offsets') || '{}'),
  statsData: initialStats,
  lastStatTick: 0,
  offlineCache: {},
  isMiniMode: false,
  isMiniTransitioning: false,
  isWindowHidden: false,
  accentColor: '#fbbf24',
  activeMainTab: 'home',
  miniPinned: JSON.parse(localStorage.getItem('mh_mini_pinned') ?? 'true'),
  miniPos: JSON.parse(localStorage.getItem('mh_mini_pos') || 'null'),
  miniVolTimer: null,
  lastSeed: JSON.parse(localStorage.getItem('mh_last_seed') || 'null'),

  cachedHomeTracks: [],
  popularTracks: [],
  recTracks: [],
  searchResults: [],
  isSearchMode: false,
  searchKind: 'all',
  detailTracks: [],
  activePlaylistIndex: null,
  playlistSort: 'default',
  playlistOfflineOnly: false,
  artistPageTracks: [],
  artistPageName: '',
  albumPageTracks: [],
  albumPageArtist: '',

  queue: [],
  originalQueue: [],
  currentIndex: -1,
  currentTrack: null,
  isShuffle: false,
  repeatMode: localStorage.getItem('mh_repeat_mode') || 'all',
  currentSpeed: 1.0,
  targetVolume: 0.8,
  lastVolume: 0.8,
  fadeTimer: null,
  isDucked: false,
  preDuckVolume: 0.8,
  playRequestId: 0,
  currentStreamAbort: null,
  isCrossfadingOut: false,
  loadingTimer: null,

  trackToAdd: null,
  coverTargetPlIdx: null,
  activePanelTab: 'queue',
  dragSrcIndex: null,
  dragPlSrcIdx: null,
  draggedTrack: null,
  pendingResumeTime: 0,
  lastSessionSave: 0,
  lastRpcSync: 0,
  recordingHotkey: null,
  latestUpdateInfo: null,
  inputModalResolve: null,
  confirmModalResolve: null,
  feedbackCategory: 'improve',
  whatsNewChecked: false,

  isDraggingWave: false,
  isDraggingVol: false,
  isDraggingMiniProg: false,
  hoverWaveRatio: -1,
  lastSeekRatio: 0,
  staticWaveHeights: new Array(WAVE_COUNT).fill(0.35),
  smoothBins: new Array(WAVE_COUNT).fill(0.35),

  lyricsTrackKey: null,
  syncedLines: [],
  plainLyrics: null,
  activeLyricIdx: -1,
  lyricsCandidates: [],
  lyricsCandidateIdx: 0,
  lyricsManualScroll: false,
  lyricsResumeTimer: null,
  isAutoScrollingLyrics: false,

  activeSleepMins: 0,
  sleepTimerId: null,

  audioCtx: null,
  audioSourceNode: null,
  eqFilters: [],
  compressorNode: null,
  analyserNode: null,
  vizRaf: 0,
  vizData: null,

  lastNonSettingsTab: 'home',
  navHistory: [],
  navHistoryIdx: -1,
  isNavigatingHistory: false,
};
