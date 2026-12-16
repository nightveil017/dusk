// Dusk Frontend Entry Point (Native ES Modules)
import { installFetchInterceptor, reportClientError } from './api.js';

// Must be installed before any module issues /api/* fetch calls
installFetchInterceptor();

import { state } from './state.js';
import { initI18n, setLanguage, restartDuskApp } from './i18n.js';
import {
  initAudioGraph, applyAudioSink, loadAudioOutputs,
  openEqModal, closeEqModal, toggleEqEnabled, applyEqPreset, getBassEnergy,
} from './audioGraph.js';
import {
  initWaveSeek, resetMiniPosition, setWindowHidden, bindVisualizerEvents,
} from './visualizer.js';
import {
  shiftLyricOffset, switchLyricsCandidate, toggleLyricsFont, copyAllLyrics, bindLyricsEvents,
} from './lyrics.js';
import {
  saveStorage, hydrateStorageFromDisk, restoreSession,
  switchSettingsCat, filterSettings, setOpt, toggleSetting,
  togglePitchPreserve, applySettings, exportBackup, handleImportFile, resetAllSettings,
  syncGlobalHotkeys, resetHotkeys, resetGlobalHotkeys,
  loadIntegrationsStatus, saveProxyUrl, clearProxyUrl,
  saveSpotifyCreds, clearSpotifyCreds, saveSoundCloudToken, clearSoundCloudToken,
  saveGithubRepo, saveDiscordClientId, clearDiscordClientId,
  checkForUpdates, installLatestUpdate, openChangelogModal, closeChangelogModal,
  setFeedbackCat, openFeedbackModal, closeFeedbackModal, sendFeedback,
  loadAutostartStatus, toggleAutostart,
} from './settings.js';
import {
  winMinimize, winToggleMax, winClose,
  openInputModal, closeInputModal, submitInputModal,
  openConfirmModal, closeConfirmModal,
  copyCurrentFull, openAddModal, closeModal, createPlaylistFromModal,
  toggleSidebarCollapse, toggleRightPanel, setupSplitter,
  applyCollapsedStates, toggleSection, toggleMoreMenu, closeMoreMenu,
  setViewMode, switchTab, closeSettings, handleTopSearchInput,
  goHomeResetSearch, toggleZenMode, switchPanelTab, renderPanels,
  openSearchHistory, closeSearchHistory,
  navBack, navForward, pushNavState, bindUiEvents,
} from './ui.js';
import {
  openImportModal, closeImportModal, switchImportGuide, runUrlImport,
  deduplicateAllPlaylists, pickPlaylistCover, handleCoverFile, migrateLegacyPlaylistCovers,
  renderSidebarPlaylists, renamePlaylist, deletePlaylist, setPlaylistSort,
  toggleCurrentLike, renderHistoryList, clearHistory,
  renderLibrary, togglePlaylistOfflineFilter, openPlaylistDetail,
  playDetailList, playDetailShuffled, playLibraryMix,
  createPlaylistPrompt,
  handleLocalAudioFiles, resetStats, pickMusicFolder,
  loadOfflineCache, setCacheLimit, downloadPlaylistOffline, clearOfflineCache,
  loadHome, setSearchKind, searchTracks, openAlbumPage, playAlbumTracks,
  openArtistPage, playArtistTracks, searchArtistFallback, searchCurrentArtist,
  loadCacheStats, openAppDataDir,
} from './library.js';
import {
  initVolMeter, setVolume, toggleMute, changeVolume, toggleDuck,
  togglePlay, nextTrack, prevTrack, applyRepeatUI, toggleRepeat,
  toggleShuffle, setSpeed, startTrackRadio,
  toggleMiniMode, toggleMiniPin, saveMiniPos, startMiniDrag,
  handleSleepClick, setSleepTimer, closeSleepMenu,
  pushTrayWidgetState, bindPlayerEvents,
} from './player.js';

// Global error reporting
window.addEventListener('error', (e) => {
  reportClientError('window', `${e.message || 'Error'} (${e.filename || ''}:${e.lineno || 0})`);
});
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  reportClientError('promise', r?.stack || r?.message || String(r || 'Unhandled rejection'));
});

// Explicit window bindings for index.html inline handlers, desktop.py evaluate_js, and companion hooks
Object.assign(window, {
  state,
  // Window & navigation
  winMinimize, winToggleMax, winClose,
  switchTab, closeSettings, navBack, navForward,
  toggleSidebarCollapse, toggleRightPanel, toggleSection,
  toggleMoreMenu, closeMoreMenu, setViewMode,
  toggleZenMode, switchPanelTab, goHomeResetSearch,
  handleTopSearchInput, openSearchHistory, closeSearchHistory,

  // Modals
  openInputModal, closeInputModal, submitInputModal,
  openConfirmModal, closeConfirmModal,
  openAddModal, closeModal, createPlaylistFromModal,
  openEqModal, closeEqModal, toggleEqEnabled, applyEqPreset,
  openImportModal, closeImportModal, switchImportGuide, runUrlImport,
  openChangelogModal, closeChangelogModal,
  openFeedbackModal, closeFeedbackModal, setFeedbackCat, sendFeedback,

  // Playback, queue, volume, mini-player, sleep timer
  togglePlay, nextTrack, prevTrack, toggleRepeat, toggleShuffle,
  setSpeed, startTrackRadio,
  setVolume, toggleMute, changeVolume, toggleDuck,
  toggleMiniMode, toggleMiniPin, saveMiniPos, startMiniDrag, resetMiniPosition,
  handleSleepClick, setSleepTimer, closeSleepMenu,
  copyCurrentFull, searchCurrentArtist,

  // Lyrics (inline onclick inside mountLyricsInto)
  shiftLyricOffset, switchLyricsCandidate, toggleLyricsFont, copyAllLyrics,

  // Library, playlists, search, artist/album, offline cache, local files
  toggleCurrentLike, renderLibrary, renderHistoryList, clearHistory,
  togglePlaylistOfflineFilter, openPlaylistDetail, setPlaylistSort,
  playDetailList, playDetailShuffled, playLibraryMix,
  createPlaylistPrompt, renamePlaylist, deletePlaylist,
  pickPlaylistCover, handleCoverFile,
  handleLocalAudioFiles, pickMusicFolder, resetStats,
  setCacheLimit, downloadPlaylistOffline, clearOfflineCache,
  loadHome, setSearchKind, searchTracks,
  openAlbumPage, playAlbumTracks,
  openArtistPage, playArtistTracks, searchArtistFallback,
  openAppDataDir,

  // Settings, audio outputs, hotkeys, integrations, updates, i18n
  switchSettingsCat, filterSettings, setOpt, toggleSetting,
  togglePitchPreserve, exportBackup, handleImportFile, resetAllSettings,
  resetHotkeys, resetGlobalHotkeys,
  applyAudioSink, loadAudioOutputs,
  saveProxyUrl, clearProxyUrl,
  saveSpotifyCreds, clearSpotifyCreds,
  saveSoundCloudToken, clearSoundCloudToken,
  saveGithubRepo, saveDiscordClientId, clearDiscordClientId,
  checkForUpdates, installLatestUpdate, toggleAutostart,
  setLanguage, restartDuskApp,

  // Desktop tray & companion hooks
  pushTrayWidgetState,
  setWindowHidden,
  __duskGetBassEnergy: getBassEnergy,
});

// Bootstrap application
deduplicateAllPlaylists();
setupSplitter('leftSplitter', 'left');
setupSplitter('rightSplitter', 'right');
initWaveSeek();
initVolMeter();
applyRepeatUI();
bindUiEvents();
bindLyricsEvents();
bindVisualizerEvents();
bindPlayerEvents();

const settingsViewEl = document.getElementById('settingsView');
if (settingsViewEl) {
  settingsViewEl.addEventListener('click', (e) => {
    const tile = e.target.closest('.set-row.tile');
    if (!tile || e.target.closest('button')) return;
    document.getElementById(tile.dataset.tileSw)?.click();
  });
}

setViewMode(state.viewMode);
renderSidebarPlaylists();
applyCollapsedStates();
restoreSession();
renderPanels();
applySettings();
initI18n();

if (state.settings.audioSinkId) applyAudioSink(state.settings.audioSinkId, true);
loadAudioOutputs(false);
loadHome();
loadOfflineCache();
loadIntegrationsStatus();
loadAutostartStatus();
loadCacheStats();

// Hydrate from disk then run one-time migration of any legacy base64 playlist covers
hydrateStorageFromDisk().then(() => migrateLegacyPlaylistCovers());

setTimeout(() => checkForUpdates(true), 2500);
pushNavState({ type: 'tab', tab: state.settings.startTab || 'home' });
if (state.settings.startTab && state.settings.startTab !== 'home') {
  switchTab(state.settings.startTab);
}
window.addEventListener('pywebviewready', syncGlobalHotkeys);
syncGlobalHotkeys();

// Expose initAudioGraph for any external tooling if needed
export { initAudioGraph, saveStorage };
