// Localization (RU / EN)
import { state } from './state.js';
import { saveStorage } from './settings.js';
import { showToast } from './ui.js';


    const I18N_MAP = {

      'Перезапустите Dusk, чтобы применить язык': 'Restart Dusk to apply the language',
      'Перезапустить': 'Restart',
      // Навигация и поиск
      'Главная': 'Home', 'Библиотека': 'Library', 'История': 'History', 'Статистика': 'Stats',
      'Плейлисты': 'Playlists', 'Настройки': 'Settings', 'Любимые треки': 'Liked Tracks',
      'Локальные треки': 'Local Tracks', 'Локальный файл': 'Local file', 'Локальный': 'Local',
      'Поиск треков и исполнителей...': 'Search tracks and artists...',
      'Поиск по настройкам...': 'Search settings...', 'Поиск настроек...': 'Search settings...',
      'По этому запросу в настройках ничего не найдено': 'No matching settings found',
      'На главную и сбросить поиск': 'Go home and clear search',
      'Свернуть / развернуть меню': 'Collapse / expand sidebar',
      'Вид списка': 'List view', 'Показать / скрыть боковую панель плеера': 'Show / hide player sidebar',

      // Главная, библиотека, история, статистика, артист
      'Недавно слушали': 'Recently Played', 'Похоже на ваши треки': 'Similar to Your Tracks',
      'Популярные треки': 'Popular Tracks', 'Результаты поиска': 'Search Results',
      'Сбросить': 'Reset', 'Моя библиотека': 'My Library', 'Импорт плейлиста': 'Import Playlist',
      'Локальные файлы': 'Local Files', 'Создать плейлист': 'Create Playlist', 'Назад': 'Back',
      'Плейлист': 'Playlist', 'Фильтр в плейлисте...': 'Filter playlist...',
      'По порядку': 'Default', 'Название': 'Title', 'Артист': 'Artist',
      'Скачать офлайн': 'Download Offline', 'Включить': 'Play',
      'История прослушивания': 'Listening History', 'Фильтр в истории...': 'Filter history...',
      'Очистить историю': 'Clear History', 'Моя статистика': 'My Stats',
      'Сбросить статистику': 'Reset Stats', 'Топ треков': 'Top Tracks', 'Топ артистов': 'Top Artists',
      'Время прослушивания': 'Listening Time', 'Запусков треков': 'Track Plays',
      'Уникальных треков': 'Unique Tracks', 'Исполнителей': 'Artists',
      'Пока нет данных': 'No data yet', 'Список пуст': 'List is empty', 'Загрузка...': 'Loading...',
      'Поиск по площадкам...': 'Searching sources...', 'Исполнитель': 'Artist',
      'Включить топ': 'Play Top', 'Искать на всех площадках': 'Search All Sources',
      'Похожие исполнители': 'Related Artists', 'Загрузка профиля...': 'Loading profile...',
      'Загрузка треков...': 'Loading tracks...', 'Не удалось загрузить страницу артиста': 'Failed to load artist page',

      // Сайдбар настроек и заголовки
      'Интерфейс': 'Interface', 'Оформление': 'Appearance', 'Мини-плеер': 'Mini-Player',
      'Воспроизведение': 'Playback', 'Плеер и звук': 'Player & Audio', 'Клавиши': 'Hotkeys',
      'Приложение': 'Application', 'Площадки': 'Sources', 'Система': 'System',
      'Закрыть настройки (Esc)': 'Close settings (Esc)',

      // 1. Оформление
      'Тема, акцентный цвет и расположение панелей': 'Theme, accent color, and panel layout',
      'Тема и цвет': 'Theme & Color', 'Полночь': 'Midnight', 'Графит': 'Graphite',
      'Цвет из обложки': 'Cover Accent Color', 'Подстраивает акцент под текущий трек': 'Adapts accent color to the current track',
      'Фиксированный акцент': 'Fixed Accent', 'Фоновое свечение': 'Ambient Glow',
      'Мягкий цветной градиент и тень обложки': 'Soft color gradient and cover shadow',
      'Скрыть бейджи источников': 'Hide Source Badges', 'Убрать метки YT Music / SoundCloud в списках': 'Hide YT Music / SoundCloud tags in lists',
      'Макет окна': 'Window Layout', 'Основной режим': 'Main Mode',
      'Боковая панель': 'Sidebar', 'На весь экран': 'Fullscreen',
      'Полноэкранный плеер (Zen)': 'Fullscreen Player (Zen)', 'С вкладками': 'With Tabs', 'Только обложка': 'Cover Only',
      'Боковая панель плеера': 'Player Side Panel', 'Очередь, текст и похожие треки сбоку': 'Queue, lyrics, and related tracks on the side',
      'Поменять панели местами': 'Swap Panels', 'Перенести боковой плеер налево, а меню направо': 'Move player panel left and menu right',

      // 2. Плеер и звук
      'Вывод аудио, визуализация и поведение воспроизведения': 'Audio output, visualizer, and playback behavior',
      'Эквалайзер': 'Equalizer', 'Звук и вывод': 'Audio & Output',
      'Устройство вывода': 'Output Device', 'Колонки или наушники для воспроизведения Dusk': 'Speakers or headphones for Dusk playback',
      'По умолчанию (система)': 'System Default', 'Не поддерживается': 'Not supported', 'Обновить': 'Refresh',
      'Нормализация громкости': 'Volume Normalization', 'Выравнивает тихие и громкие треки': 'Levels out quiet and loud tracks',
      'Кроссфейд': 'Crossfade', 'Плавный переход при смене трека': 'Smooth transition between tracks',
      'Полоса перемотки': 'Seek Bar', 'Живая волна': 'Live Wave', 'Жидкая кривая': 'Liquid Curve', 'Неоновая линия': 'Neon Line',
      'Живой визуализатор': 'Live Visualizer', 'Полоса реагирует на частоты в реальном времени': 'Bar reacts to audio frequencies in real time',
      'Воспроизведение и текст': 'Playback & Lyrics', 'Авто-радио': 'Auto-Radio',
      'Подгружать похожие треки в конце очереди': 'Queue similar tracks when the queue ends',
      'Сохранять скорость': 'Keep Speed', 'Не сбрасывать 0.75x–1.5x при смене трека': 'Keep 0.75x–1.5x speed across tracks',
      'Фокус текста': 'Lyrics Focus', 'Размытие неактивных строк караоке': 'Blur inactive synced lyric lines',
      'Автопрокрутка текста': 'Lyrics Auto-Scroll', 'Возврат к текущей строке после ручного скролла': 'Return to active line after manual scroll',
      'Кнопка таймера сна': 'Sleep Timer Button', 'Выбор через меню или быстрый перебор кликом': 'Choose via menu or cycle on click',
      'Меню': 'Menu', 'Клик': 'Cycle',
      'Сворачивать в трей': 'Minimize to Tray', 'Музыка продолжает играть после закрытия окна': 'Keep playing in background when closed',

      // 3. Мини-плеер
      'Компактное окно поверх браузера и игр': 'Compact window on top of browser and games',
      'Сбросить позицию': 'Reset Position', 'Открыть': 'Open',
      'Внешний вид и поведение': 'Appearance & Behavior', 'Полоса прогресса': 'Progress Bar',
      'Линия': 'Line', 'Заливка': 'Fill', 'Волна': 'Wave', 'Скрыть': 'Hide',
      'Анимация рамки': 'Border Animation', 'Выкл': 'Off', 'Неон': 'Neon',
      'Пульс': 'Pulse', 'Перелив': 'Aurora', 'Края': 'Edges',
      'Закреплять поверх всех окон': 'Always on Top', 'Можно также переключать булавкой в самом мини-плеере': 'Can also be toggled with the pin button',

      // 4. Клавиши
      'Горячие клавиши': 'Hotkeys', 'Нажми на кнопку справа, чтобы назначить новую комбинацию': 'Click a button on the right to bind a new key',
      'Внутри приложения': 'In-App', 'Глобальные (в играх и трее)': 'Global (In Games & Tray)',
      'Пауза / Продолжить': 'Play / Pause', 'Следующий трек': 'Next Track', 'Предыдущий трек': 'Previous Track',
      'Перемотка вперёд (+5 сек)': 'Seek Forward (+5s)', 'Перемотка назад (-5 сек)': 'Seek Backward (-5s)',
      'Выключить / включить звук': 'Mute / Unmute', 'Быстрый фокус на поиск': 'Focus Search',
      'Открыть / закрыть полноэкранный плеер': 'Toggle Fullscreen Player',
      'Показать / скрыть боковой плеер': 'Toggle Side Player', 'Приглушить звук (Ducking)': 'Duck Volume (18%)',
      'Громче (+10%)': 'Volume Up (+10%)', 'Тише (-10%)': 'Volume Down (-10%)',
      'Нажмите клавишу...': 'Press a key...', 'Нажмите комбинацию...': 'Press combo...',
      'Не задано': 'Unbound', 'Пробел': 'Space',

      // 5. Площадки
      'Площадки и интеграции': 'Sources & Integrations', 'Источники поиска и подключение внешних сервисов': 'Search sources and external services',
      'Источники поиска': 'Search Sources', 'Основной каталог без ключей': 'Main catalog, no keys required',
      'Ремиксы, андеграунд и редкие треки': 'Remixes, underground, and rare tracks',
      'Поиск по базе Spotify (требуются ключи API)': 'Search Spotify catalog (API keys required)',
      'Подключения': 'Connections', 'Не настроен': 'Not configured', 'ID подключён': 'ID connected',
      'Не подключён': 'Not connected', 'Подключён': 'Connected', 'Без аккаунта': 'No account',
      'Работает без аккаунта': 'Works without account', 'Токен подключён': 'Token active',
      'Показывать текущий трек в статусе Discord': 'Show current track in Discord status',
      'Сохранить': 'Save', 'Отключить': 'Disconnect', 'Подключить': 'Connect', 'Удалить': 'Remove',
      'Как получить Application ID?': 'How to get an Application ID?',
      'Как получить ключи Spotify?': 'How to get Spotify keys?',
      'Где взять oauth_token?': 'Where to find oauth_token?',

      // 6. Система
      'Обновления, автозапуск, резервные копии и кэш': 'Updates, autostart, backups, and cache',
      'Автообновление через GitHub Releases': 'Auto-updates via GitHub Releases',
      'История версий': 'Changelog', 'Проверить': 'Check', 'Установить': 'Install',
      'Проверка обновлений...': 'Checking for updates...', 'Скачивание и установка обновления...': 'Downloading and installing update...',
      'Запуск и окно': 'Startup & Window', 'Язык интерфейса': 'Interface Language',
      'Переключение языка меню, настроек и уведомлений': 'Switch language for menus, settings, and notifications',
      'Стартовая вкладка': 'Startup Tab', 'Экран, который открывается при запуске Dusk': 'Screen opened when Dusk starts',
      'Запускать вместе с Windows': 'Launch with Windows', 'Автоматически открывать Dusk при входе в систему': 'Automatically open Dusk at login',
      'Данные и хранилище': 'Data & Storage', 'Резервная копия и импорт': 'Backup & Import',
      'Перенос плейлистов по ссылке или через JSON / CSV': 'Transfer playlists via URL or JSON / CSV',
      'Импорт': 'Import', 'Экспорт': 'Export', 'Файл': 'File',
      'Офлайн-кэш': 'Offline Cache', 'Сохранённые треки и данные приложения в AppData': 'Saved tracks and app data in AppData',
      'Открыть папку': 'Open Folder', 'Очистить кэш': 'Clear Cache',
      'Сброс настроек': 'Reset Settings', 'Вернуть оформление и параметры плеера по умолчанию': 'Restore default appearance and player settings',
      'Скрытые артисты': 'Hidden Artists',

      // Плеер, правая панель, Zen, модалки, контекстные меню
      'Трек не выбран': 'No track selected', 'Выберите трек': 'Select a track', 'Ошибка загрузки': 'Load error',
      'Любимое': 'Like', 'Радио': 'Radio', 'Таймер': 'Timer', 'Конец': 'End',
      'Тон: обычный': 'Pitch: Normal', 'Тон: Slowed / Nightcore': 'Pitch: Slowed / Nightcore',
      'Очередь (': 'Queue (', 'Текст': 'Lyrics', 'Похожие': 'Related',
      'СЕЙЧАС ИГРАЕТ': 'NOW PLAYING', 'Свернуть': 'Collapse',
      'Очередь пуста • перетащите трек сюда': 'Queue is empty • drag tracks here',
      'Включите трек, чтобы увидеть текст': 'Play a track to see lyrics', 'Включите трек': 'Play a track',
      'Поиск текста...': 'Searching lyrics...', 'Текст для этого трека не найден': 'No lyrics found for this track',
      'Похожие появятся после запуска песни': 'Related tracks will appear once playing',
      'Радио по треку': 'Track Radio', 'Добавить в плейлист': 'Add to Playlist',
      'Копировать название': 'Copy Title', 'Копировать артиста': 'Copy Artist',
      'Копировать «Артист — Трек»': 'Copy "Artist — Title"', 'Полноэкранный плеер': 'Fullscreen Player',
      'Добавить в очередь': 'Add to Queue', 'Убрать из любимого': 'Remove from Liked', 'В любимое': 'Add to Liked',
      'Сохранить офлайн': 'Save Offline', 'Удалить из офлайн-кэша': 'Remove from Cache',
      'Удалить из плейлиста': 'Remove from Playlist', 'Скрыть артиста': 'Hide Artist',
      'Включить сейчас': 'Play Now', 'Удалить из очереди': 'Remove from Queue',
      'Включить плейлист': 'Play Playlist', 'Изменить обложку': 'Change Cover',
      'Сбросить обложку': 'Reset Cover', 'Переименовать': 'Rename', 'Удалить плейлист': 'Delete Playlist',
      'Найти треки артиста': 'Find Artist Tracks', 'Свернуть панель': 'Collapse Panel', 'Развернуть панель': 'Expand Panel',
      'Обновить популярное': 'Refresh Popular', 'Вид: Список': 'View: List', 'Вид: Плитка': 'View: Grid',
      'Вид: Компактный': 'View: Compact', 'Свернуть все отделы': 'Collapse All Sections', 'Развернуть все отделы': 'Expand All Sections',
      'Продолжить': 'Resume', 'Пауза': 'Pause', 'Скрыть панель плеера': 'Hide Player Panel',
      'Показать панель плеера': 'Show Player Panel', 'Очистить очередь': 'Clear Queue',
      '15 минут': '15 minutes', '30 минут': '30 minutes', '60 минут': '60 minutes',
      'До конца трека': 'End of track', 'Своё время...': 'Custom time...', 'Выключить таймер': 'Turn off timer',
      'Новый плейлист': 'New Playlist', 'Плейлистов пока нет': 'No playlists yet',
      'Отмена': 'Cancel', 'ОК': 'OK', 'Готово': 'Done', 'Вкл': 'On',
      'Импорт плейлиста в Dusk': 'Import Playlist to Dusk', 'Перенести по ссылке': 'Import by URL',
      'Загрузить файл (JSON / CSV)': 'Upload File (JSON / CSV)',
      'Вставь ссылку на плейлист (Spotify, YT Music или SoundCloud)...': 'Paste playlist URL (Spotify, YT Music, or SoundCloud)...',
      'История версий Dusk': 'Dusk Changelog', 'Загрузка списка версий...': 'Loading releases...',
      'Загрузка релизов с GitHub...': 'Loading GitHub releases...', 'Текущая': 'Current', 'Новая': 'New',
      'Описание изменений не указано.': 'No release notes provided.',
      'Перетащите, чтобы переместить окно': 'Drag to move window', 'Закрепить поверх всех окон': 'Pin always on top',
      'Развернуть Dusk': 'Expand Dusk', 'Громкость': 'Volume', 'Выключить звук': 'Mute',
      'Перемешать очередь': 'Shuffle', 'Вперёд': 'Next', 'Повтор': 'Repeat', 'Ещё': 'More',

      // Тосты
      'Таймер сна выключен': 'Sleep timer off', 'Пауза в конце текущего трека': 'Will pause after current track',
      'Воспроизведение остановлено по таймеру': 'Playback stopped by sleep timer',
      'Локальные клавиши сброшены': 'In-app hotkeys reset', 'Глобальные клавиши сброшены': 'Global hotkeys reset',
      'Эквалайзер включён': 'Equalizer enabled', 'Эквалайзер выключен': 'Equalizer disabled',
      'Настройки сброшены': 'Settings reset', 'Бэкап сохранён': 'Backup exported',
      'Бэкап Dusk восстановлен': 'Dusk backup restored', 'Очередь очищена': 'Queue cleared',
      'История очищена': 'History cleared', 'Статистика сброшена': 'Stats reset',
      'Офлайн-кэш очищен': 'Offline cache cleared', 'Позиция мини-плеера сброшена': 'Mini-player position reset',
      'Автозапуск с Windows включён': 'Windows autostart enabled', 'Автозапуск с Windows выключен': 'Windows autostart disabled',
      'Устройство вывода изменено': 'Output device changed', 'Звук приглушён (18%)': 'Volume ducked (18%)',
      'Сохранение тона включено': 'Pitch preservation enabled', 'Режим Slowed / Nightcore (тон меняется со скоростью)': 'Slowed / Nightcore mode (pitch follows speed)',
      'Скачивание обновления...': 'Downloading update...', 'Обновление скачано, Dusk перезапускается...': 'Update downloaded, restarting Dusk...',
      'Плейлист пуст': 'Playlist is empty', 'Плейлист переименован': 'Playlist renamed',
      'Трек удалён из плейлиста': 'Track removed from playlist', 'Обложка обновлена': 'Cover updated', 'Обложка сброшена': 'Cover reset',
      'Не удалось скопировать': 'Failed to copy', 'Не удалось открыть папку данных': 'Failed to open data folder',
      'Трек не найден': 'Track not found',
      'Не удалось найти источник для скачивания': 'Could not find a source to download',
      'Разрешены загрузки только с github.com': 'Downloads are only allowed from github.com',
      'Скачанный архив обновления повреждён': 'Downloaded update archive is corrupted',
      'Тихое автообновление работает только в установленном Dusk.exe (не из python desktop.py)': 'Silent auto-update only works in installed Dusk.exe',
      'Повторить': 'Retry',
      'Не удалось загрузить треки. Проверьте подключение к сети.': 'Failed to load tracks. Check your network connection.',
      'Ошибка поиска. Проверьте подключение к сети.': 'Search failed. Check your network connection.',
      'Играть следующим': 'Play Next',
      'Сохранить очередь в плейлист': 'Save Queue as Playlist',
      'Удалить файл с диска': 'Delete File from Disk',
      'Только офлайн': 'Offline Only',
      'Доступно офлайн': 'Available offline',
      'Подтверждение': 'Confirmation',
      'Подтвердить': 'Confirm',
      'Очистить': 'Clear',
      'Лимит офлайн-кэша': 'Offline Cache Limit',
      'Автоматически удалять самые старые файлы при превышении': 'Automatically remove oldest files when exceeded',
      'Без лимита': 'Unlimited',
      'Уровень приглушения (Ducking)': 'Ducking Volume Level',
      'Громкость при быстром приглушении кнопкой или клавишей': 'Volume when ducking via button or hotkey',
      'Повтор одного трека': 'Repeat one track',
      'Повтор очереди': 'Repeat queue',
      'Повтор выключен': 'Repeat off',
      'Повтор: один трек': 'Repeat: one track',
      'Повтор: вся очередь': 'Repeat: queue',
      'Повтор: выкл': 'Repeat: off',
      'Локальный файл удалён': 'Local file deleted',
      'Очередь пуста': 'Queue is empty',
      'Треки': 'Tracks',
      'Альбомы': 'Albums',
      'Исполнители': 'Artists',
      'Альбом': 'Album',
      'Включить альбом': 'Play Album',
      'Треки альбома': 'Album Tracks',
      'Альбомы не найдены': 'No albums found',
      'Исполнители не найдены': 'No artists found',
      'Не удалось загрузить альбом': 'Failed to load album',
      'Прокси (HTTP / SOCKS5)': 'Proxy (HTTP / SOCKS5)',
      'Не задан': 'Not set',
      'Активен': 'Active',
      'Прокси сохранён': 'Proxy saved',
      'Прокси отключён': 'Proxy disabled',
      'Микс из библиотеки': 'Library Mix',
      'Папка с музыкой': 'Music Folder',
      'Перемешать': 'Shuffle',
      'Вперёд': 'Forward',
      'Активность за 7 дней': 'Last 7 Days Activity',
      'Источники': 'Sources',
      'Стрик прослушиваний': 'Listening Streak',
      'Отменить': 'Undo',
      'Сканирование папки...': 'Scanning folder...',
      'В папке не найдено аудиофайлов': 'No audio files found in folder',
      'Текст скопирован': 'Lyrics copied',
      'Коп.': 'Copy',
      'Обратная связь': 'Feedback',
      'Напиши, что починить, добавить, улучшить или убрать в Dusk — сообщение уйдёт напрямую разработчику.': 'Tell us what to fix, add, improve, or remove in Dusk — your message goes straight to the developer.',
      'Баг': 'Bug',
      'Идея': 'Feature',
      'Улучшить': 'Improve',
      'Убрать': 'Remove',
      'Опишите проблему или предложение...': 'Describe the issue or suggestion...',
      'Контакт для ответа (Telegram / Email, необязательно)': 'Contact for reply (Telegram / Email, optional)',
      'Прикрепить версию Dusk и лог ошибок (если есть)': 'Attach Dusk version and error log (if any)',
      'Отправить': 'Send',
      'Отправка...': 'Sending...',
      'Спасибо! Сообщение отправлено': 'Thanks! Your feedback was sent',
      'Напишите хотя бы пару слов (минимум 5 символов).': 'Please write at least a few words (min 5 characters).',
      'Ошибка отправки. Попробуйте позже.': 'Failed to send. Please try again later.',
      'Сервер обратной связи ещё не настроен': 'Feedback server is not configured yet',
      'Подождите немного перед повторной отправкой': 'Please wait a moment before sending again',
      'Сообщение слишком короткое (минимум 5 символов)': 'Message is too short (min 5 characters)',
      '250 МБ': '250 MB', '500 МБ': '500 MB', '1 ГБ': '1 GB', '2 ГБ': '2 GB',
      'Удалить плейлист?': 'Delete playlist?',
      'Сбросить настройки?': 'Reset settings?',
      'Все настройки оформления, плеера и клавиш вернутся к значениям по умолчанию. Плейлисты и любимые треки сохранятся.': 'All appearance, player, and hotkey settings will be reset to defaults. Your playlists and liked tracks will be kept.',
      'Очистить историю?': 'Clear history?',
      'Вся история прослушиваний будет удалена.': 'Your entire listening history will be deleted.',
      'Очистить офлайн-кэш?': 'Clear offline cache?',
      'Все сохранённые офлайн треки будут удалены с диска.': 'All offline cached tracks will be removed from disk.',
      'Сбросить статистику?': 'Reset stats?',
      'Вся статистика прослушиваний (время, топ треков и артистов) будет обнулена.': 'All listening stats (time, top tracks, and artists) will be reset.',
      'Удалить локальный файл?': 'Delete local file?',
      'Добавь треки в любимое или плейлисты': 'Add tracks to Liked or playlists first',
      'Выбор папки доступен в окне приложения Dusk': 'Folder selection is available in the Dusk desktop app',
      'Случайный микс из любимых треков и плейлистов': 'Random mix from liked tracks and playlists',
      'Подключить папку с музыкой с диска без копирования': 'Add a music folder from disk without copying files',
      'Показать только треки, доступные офлайн': 'Show only tracks available offline',
      'Перемешать и включить': 'Shuffle and play',
      'Размер шрифта текста': 'Lyrics font size',
      'Копировать весь текст': 'Copy full lyrics',
      'Предыдущий вариант': 'Previous variant',
      'Другой вариант текста': 'Next lyrics variant',
      'Вс': 'Sun', 'Пн': 'Mon', 'Вт': 'Tue', 'Ср': 'Wed', 'Чт': 'Thu', 'Пт': 'Fri', 'Сб': 'Sat'
    };

    const I18N_PATTERNS = [
      [/^Треков: (\d+)$/, 'Tracks: $1'],
      [/^Результаты поиска: (.+)$/, 'Search Results: $1'],
      [/^Похоже на (.+)$/, 'Similar to $1'],
      [/^Подписчиков: (.+)$/, 'Subscribers: $1'],
      [/^Сдвиг: ([+-]?[\d.]+)с$/, 'Offset: $1s'],
      [/^• ([\d.]+) МБ \((\d+) шт\.\)$/, '• $1 MB ($2 files)'],
      [/^• пусто$/, '• empty'],
      [/^Доступна новая версия v([^\s]+) \(установлена v([^\s]+)\)\.$/, 'New version v$1 available (installed v$2).'],
      [/^У тебя актуальная версия \(v([^\s]+)\)\.$/, 'You are up to date (v$1).'],
      [/^Доступно обновление Dusk v(.+)$/, 'Dusk v$1 update available'],
      [/^Dusk обновлён до v(.+)$/, 'Dusk updated to v$1'],
      [/^Установить v(.+)$/, 'Install v$1'],
      [/^Обновить до v(.+)$/, 'Update to v$1'],
      [/^Таймер сна: (\d+) мин$/, 'Sleep timer: $1 min'],
      [/^Назначено: (.+)$/, 'Bound: $1'],
      [/^Глобально: (.+)$/, 'Global: $1'],
      [/^В очереди: (.+)$/, 'Queued: $1'],
      [/^Добавлено в «(.+)»$/, 'Added to "$1"'],
      [/^Уже есть в «(.+)»$/, 'Already in "$1"'],
      [/^Создан плейлист «(.+)»$/, 'Created playlist "$1"'],
      [/^Удалён плейлист «(.+)»$/, 'Deleted playlist "$1"'],
      [/^Артист скрыт: (.+)$/, 'Hidden artist: $1'],
      [/^Артист возвращён: (.+)$/, 'Restored artist: $1'],
      [/^Скопировано: (.+)$/, 'Copied: $1'],
      [/^Название: (.+)$/, 'Title: $1'],
      [/^Артист: (.+)$/, 'Artist: $1'],
      [/^Звук приглушён \((\d+)%\)$/, 'Volume ducked ($1%)'],
      [/^Следующим: (.+)$/, 'Playing next: $1'],
      [/^Автоочистка кэша: удалено (\d+)$/, 'Cache pruned: removed $1'],
      [/^Убрано из очереди: (.+)$/, 'Removed from queue: $1'],
      [/^Микс из библиотеки: (\d+) треков$/, 'Library Mix: $1 tracks'],
      [/^Добавлено из папки: (\d+) треков$/, 'Added from folder: $1 tracks'],
      [/^Плейлист «(.+)» будет удалён без возможности восстановления\.$/, 'Playlist "$1" will be permanently deleted.'],
      [/^Файл «(.+)» будет удалён с диска и убран из всех плейлистов\.$/, 'File "$1" will be deleted from disk and removed from all playlists.'],
      [/^(\d+) дн\.$/, '$1 d'],
      [/^Громкость восстановлена \((\d+)%\)$/, 'Volume restored ($1%)'],
      [/^Найдено устройств: (\d+)$/, 'Devices found: $1'],
      [/^Устройство вывода (\d+)$/, 'Output device $1'],
      [/^(\d+) ч (\d+) м$/, '$1h $2m'],
      [/^(\d+) мин$/, '$1 min'],
      [/^(\d+)м$/, '$1m'],
      [/^([+-]?\d+) дБ$/, '$1 dB'],
      [/^([+-]?[\d.]+)с$/, '$1s'],
      [/^(\d+)с$/, '$1s']
    ];


export const ACTIVE_LANG = state.settings.lang === 'en' ? 'en' : 'ru';

export function translateStr(str, lang = state.settings.lang) {
  if (!str || lang !== 'en') return str;
  const m = str.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!m || !m[2]) return str;
  const core = m[2];
  if (I18N_MAP[core]) return m[1] + I18N_MAP[core] + m[3];
  for (const [rx, rep] of I18N_PATTERNS) {
    if (rx.test(core)) return m[1] + core.replace(rx, rep) + m[3];
  }
  if (core.includes('Пробел')) return m[1] + core.replace(/Пробел/g, 'Space') + m[3];
  return str;
}

const _i18nTextOrig = new WeakMap();
const _i18nAttrOrig = new WeakMap();
const _I18N_SKIP = 'script, style, code, #curTime, #totTime, #waveTip, #miniProgTip, #miniVolHud, .t-title, .t-artist, .upnext-t, .upnext-a, .stat-name, .stat-sub, .rel-body, .lyric-line, .plain-lyrics, #artistDesc';
let _i18nBusy = false;

export function applyI18nToTree(root, lang = state.settings.lang) {
  if (!root) return;
  _i18nBusy = true;
  try {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest(_I18N_SKIP)) continue;
      const val = node.nodeValue;
      if (!val || !val.trim()) continue;
      if (!_i18nTextOrig.has(node)) _i18nTextOrig.set(node, val);
      const orig = _i18nTextOrig.get(node);
      const next = lang === 'en' ? translateStr(orig, 'en') : orig;
      if (node.nodeValue !== next) node.nodeValue = next;
    }

    const els = root.nodeType === 1 ? [root, ...root.querySelectorAll('[placeholder],[title]')] : [];
    els.forEach(el => {
      if (el.closest(_I18N_SKIP)) return;
      ['placeholder', 'title'].forEach(attr => {
        if (!el.hasAttribute(attr)) return;
        let map = _i18nAttrOrig.get(el);
        if (!map) { map = {}; _i18nAttrOrig.set(el, map); }
        if (!(attr in map)) map[attr] = el.getAttribute(attr);
        const orig = map[attr];
        const next = lang === 'en' ? translateStr(orig, 'en') : orig;
        if (el.getAttribute(attr) !== next) el.setAttribute(attr, next);
      });
    });
  } finally {
    _i18nBusy = false;
  }
}

export function updateLangRestartNotice() {
  const el = document.getElementById('langRestartNotice');
  if (el) el.style.display = state.settings.lang !== ACTIVE_LANG ? 'flex' : 'none';
}

export function setLanguage(lang) {
  const next = lang === 'en' ? 'en' : 'ru';
  state.settings.lang = next;
  saveStorage();
  document.getElementById('lang-ru')?.classList.toggle('active', next === 'ru');
  document.getElementById('lang-en')?.classList.toggle('active', next === 'en');
  updateLangRestartNotice();

  window.pywebview?.api?.set_language?.(next);

  if (next !== ACTIVE_LANG) {
    showToast(ACTIVE_LANG === 'en'
      ? 'Restart Dusk to apply the new language'
      : 'Перезапустите Dusk для смены языка');
  }
}

export function restartDuskApp() {
  if (window.pywebview?.api?.restart_app) {
    window.pywebview.api.restart_app();
  } else {
    showToast(ACTIVE_LANG === 'en'
      ? 'Close Dusk (including tray) and open it again'
      : 'Закройте Dusk (включая трей) и откройте заново');
  }
}

export function initI18n() {
  document.documentElement.lang = ACTIVE_LANG;
  new MutationObserver((mutations) => {
    if (_i18nBusy || ACTIVE_LANG !== 'en') return;
    mutations.forEach(m => {
      if (m.type === 'childList') {
        m.addedNodes.forEach(n => {
          if (n.nodeType === 1) applyI18nToTree(n, 'en');
          else if (n.nodeType === 3 && n.parentElement) applyI18nToTree(n.parentElement, 'en');
        });
      } else if (m.type === 'characterData' && m.target.parentElement) {
        _i18nTextOrig.set(m.target, m.target.nodeValue);
        applyI18nToTree(m.target.parentElement, 'en');
      }
    });
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  if (ACTIVE_LANG === 'en') applyI18nToTree(document.body, 'en');
}
