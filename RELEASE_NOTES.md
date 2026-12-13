### Русский

- **Новые функции плеера и навигации**:
  - Вкладки в поиске (**Треки / Альбомы / Исполнители**) и полноценная **страница альбома** с треклистом.
  - Навигация **Назад / Вперёд** в шапке окна и поддержка боковых кнопок мыши.
  - **Микс из библиотеки** на Главной, кнопка **Перемешать** и общая длительность треков в шапке плейлиста.
  - **3 режима повтора**: Выкл / Вся очередь / Один трек (с сохранением выбора).
  - **Играть следующим (Play Next)** в контекстном меню трека и **сохранение очереди как плейлиста**.
  - **Кнопка приглушения (Ducking)** на панели плеера (10% / 18% / 30%) и настройка длительности кроссфейда (2с / 3с / 5с).
  - **Кнопка «Любимое»** прямо в мини-плеере и **Undo («Отменить»)** в уведомлении при удалении трека из плейлиста или очереди.
- **Тексты песен и статистика**:
  - Переключатель вариантов синхронизированного текста (LRCLIB), копирование всего текста и изменение размера шрифта (`Aa`).
  - Расширенная статистика: график активности за последние 7 дней, распределение по источникам и **стрик прослушиваний** (дни подряд).
- **Библиотека, локальные папки и офлайн-кэш**:
  - Подключение **папки с музыкой с диска** без копирования файлов в AppData, чтение тегов и обложек (`mutagen`), уникальные имена при загрузке и удаление локальных файлов с диска.
  - **Лимит офлайн-кэша** (автоочистка старых файлов), значок «Доступно офлайн» на треках и фильтр **«Только офлайн»** в плейлистах.
  - Модальные окна подтверждения для удаления плейлистов, очистки кэша/истории и сброса настроек/статистики.
- **Система, трей, потоки и безопасность**:
  - Поддержка **HTTP / SOCKS5 прокси**, мультимедийных клавиш клавиатуры в глобальных хоткеях, прогресс-бар в виджете трея в реальном времени и синхронизация прогресса для Windows SMTC.
  - Встроенная форма **Обратной связи** (отправка багов и предложений напрямую разработчику с опциональным прикреплением версии и лога ошибок).
  - Улучшенное извлечение потоков YouTube (отсев `.m3u8`, проброс заголовков в `audio_proxy`, перебор клиентов `yt-dlp`, автопоиск замены при сбое и повторная попытка в плеере).
  - Неблокирующее скачивание обновлений, проверка `.zip` архива, безопасное экранирование путей PowerShell и защита прокси от локальных/приватных адресов (SSRF).

### English

- **Player, Search & Navigation**:
  - Search tabs (**Tracks / Albums / Artists**) and a dedicated **Album page** with full tracklist.
  - **Back / Forward** history navigation in the top bar and mouse side-button support.
  - **Library Mix** on Home, **Shuffle** button and total playlist duration in playlist header.
  - **3 repeat modes**: Off / Repeat Queue / Repeat One (persisted across sessions).
  - **Play Next** in track context menu and **Save Queue as Playlist**.
  - **Ducking button** in the player bar (10% / 18% / 30%) and crossfade duration setting (2s / 3s / 5s).
  - **Like button** in the mini-player and **Undo** toast action when removing tracks from playlists or queue.
- **Lyrics & Stats**:
  - Synced lyrics variant switcher (LRCLIB), copy full lyrics, and font size toggle (`Aa`).
  - Extended stats: 7-day activity chart, sources breakdown, and **listening streak**.
- **Library, Local Folders & Offline Cache**:
  - Add a **local music folder** directly from disk without copying files, automatic metadata & cover extraction (`mutagen`), collision-free uploads, and local file deletion.
  - **Offline cache size limit** (auto-pruning oldest files), offline badge on tracks, and **Offline Only** filter.
  - Confirmation dialogs for destructive actions.
- **System, Tray, Streaming & Security**:
  - **HTTP / SOCKS5 proxy** support, hardware media keys in global hotkeys, real-time tray widget progress bar, and Windows SMTC progress sync.
  - Built-in **Feedback** form to report bugs or suggest features directly from Dusk (with optional version and error log attachment).
  - Improved YouTube stream extraction (skipping `.m3u8`, forwarding `yt-dlp` headers in `audio_proxy`, client fallback, search fallback, and automatic retry).
  - Non-blocking update download, `.zip` archive validation, safe PowerShell path escaping, and SSRF protection for internal proxies.
