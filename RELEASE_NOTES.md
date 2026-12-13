### Русский

- **Исправлено зависание воспроизведения («Загрузка...»)**:
  - Устранена гонка запросов при быстром переключении треков (`_playToken` + отмена предыдущего запроса `/api/stream`).
  - Добавлены жёсткие таймауты на получение потока (16 сек) и запуск аудио (15 сек), а также сокращено время перебора запасных клиентов YouTube в `app.py`, чтобы плеер никогда не зависал в состоянии бесконечной загрузки.
  - Безопасная обёртка `playTrack` гарантирует разблокировку интерфейса при любых ошибках.

### English

- **Fixed playback hanging on "Loading..."**:
  - Fixed race conditions when switching tracks rapidly (`_playToken` + aborting previous `/api/stream` requests).
  - Added strict timeouts for stream resolution (16s) and audio playback start (15s), and reduced YouTube fallback client overhead in `app.py` so the player never gets stuck loading.
  - Wrapped `playTrack` setup in error handling so UI state always recovers cleanly.
