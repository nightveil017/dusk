### Русский

- **Оптимизация GPU**:
  - Значительно снижена нагрузка на видеокарту в WebView2 при воспроизведении, прокрутке списков, на паузе и при сворачивании в трей.
  - Убраны тяжёлые `shadowBlur` и постоянные перерисовки `box-shadow` / `backdrop-filter`; цикл визуализатора ограничен ~24 FPS и полностью останавливается на паузе, в режиме линии и в скрытом окне.
  - Добавлены CSS-контейнеризация (`content-visibility: auto`) и ленивая загрузка обложек для плавной прокрутки длинных списков.
- **Безопасность**: локальный API (`127.0.0.1:18765`) защищён случайным сессионным токеном (`X-Dusk-Token`).
- **Автобэкапы библиотеки**: ежедневное резервное копирование `library.json` (хранятся 3 последних копии) с автоматическим восстановлением при сбое или повреждении файла.
- **Обложки плейлистов**: кастомные обложки вынесены из `localStorage` в отдельные файлы на диске с автоматическим переносом существующих обложек при запуске.
- **Внутренний рефакторинг**: фронтенд разбит на нативные ES-модули, удалены дубли функций и улучшена общая стабильность.

### English

- **GPU Optimization**:
  - Significantly reduced WebView2 GPU usage during playback, track list scrolling, pause, and when minimized to tray.
  - Removed expensive `shadowBlur` and per-frame `box-shadow` / `backdrop-filter` repaints; visualizer RAF loop is capped at ~24 FPS and stops completely when paused, in line seek mode, or hidden in tray.
  - Added CSS containment (`content-visibility: auto`) and lazy cover decoding for smoother list scrolling.
- **Security**: protected the local API (`127.0.0.1:18765`) with a per-launch random session token (`X-Dusk-Token`).
- **Automatic Library Backups**: daily rolling backups of `library.json` (keeps the 3 most recent copies) with automatic recovery if the file is missing or corrupted.
- **Playlist Covers**: moved custom playlist covers out of `localStorage` to files on disk, with automatic one-time migration of existing covers on startup.
- **Internal Refactor**: split the frontend into native ES modules, removed duplicate definitions, and improved overall stability.
