// Writes locales/*.json. Keys: the English strings in the code and the Chinese
// ones in plugin.json. Run: node tools/locales.mjs
import { readFileSync, writeFileSync } from "node:fs";

const K = {
  desc: "播放 WebDAV 服务器上的音乐（NAS、Nextcloud、OpenList 等）",
  server: "WebDAV 地址",
  serverHelp: "可以直接写到音乐所在的文件夹，例如 http://192.168.1.2:5005/music。OpenList / AList 填 http://服务器:5244/dav。使用已保存的地址、用户名和密码点击「测试连接」，也会在后台重新扫描曲库。",
  user: "用户名",
  pass: "密码",
};
const E = [
  "Album not found", "Albums", "Artist not found", "Artists", "Can't reach the server",
  "Fill in the WebDAV address in the plugin's settings", "Folder not found", "Folders", "Last scanned {0}",
  "Looking through folders… {0} songs so far", "New songs show up when you open this page again.",
  "No music found in this folder yet", "Reading tags: {0} / {1}", "Recently added", "Scan again", "Songs",
  "That address doesn't answer as a WebDAV server. For OpenList or AList, add /dav after the address",
  "The WebDAV address isn't a valid address", "The file is no longer on the server", "The last scan failed",
  "The server sends these files to another site, so their tags can't be read. In OpenList, set the storage's WebDAV policy to \"Native proxy\", then press Test Connection again.",
  "This account isn't allowed to read that folder over WebDAV", "Wrong user name or password",
  "{0} songs are named after their files", "{0} songs",
];

const L = {
  "zh-CN": [
    null, null, null, null, null,
    ["专辑不存在", "专辑", "艺人不存在", "艺人", "连不上服务器", "请在插件设置里填写 WebDAV 地址", "找不到文件夹", "文件夹", "上次扫描：{0}",
     "正在查找文件夹… 已找到 {0} 首", "重新打开这个页面就能看到新找到的歌。", "这个文件夹里还没有找到音乐", "正在读取标签：{0} / {1}", "最近添加", "重新扫描", "歌曲",
     "这个地址不是 WebDAV 服务器。OpenList / AList 请在地址后面加上 /dav", "WebDAV 地址格式不对", "服务器上已经没有这个文件了", "上次扫描失败",
     "服务器把这些文件跳转到了别的网站，读不到标签。在 OpenList 里把对应存储的「WebDAV 策略」改成「本地代理」（Native proxy），再点一次「测试连接」。",
     "这个账号没有通过 WebDAV 读取这个文件夹的权限", "用户名或密码不对", "{0} 首歌只能按文件名显示", "{0} 首"],
  ],
  "zh-TW": [
    "播放 WebDAV 伺服器上的音樂（NAS、Nextcloud、OpenList 等）", "WebDAV 位址",
    "可以直接寫到音樂所在的資料夾，例如 http://192.168.1.2:5005/music。OpenList / AList 請填 http://伺服器:5244/dav。使用已儲存的位址、使用者名稱和密碼按「測試連線」，也會在背景重新掃描曲庫。", "使用者名稱", "密碼",
    ["找不到專輯", "專輯", "找不到藝人", "藝人", "連不上伺服器", "請在外掛設定裡填寫 WebDAV 位址", "找不到資料夾", "資料夾", "上次掃描：{0}",
     "正在搜尋資料夾… 已找到 {0} 首", "重新打開這個頁面就能看到新找到的歌。", "這個資料夾裡還沒有找到音樂", "正在讀取標籤：{0} / {1}", "最近加入", "重新掃描", "歌曲",
     "這個位址不是 WebDAV 伺服器。OpenList / AList 請在位址後面加上 /dav", "WebDAV 位址格式不對", "伺服器上已經沒有這個檔案了", "上次掃描失敗",
     "伺服器把這些檔案轉址到別的網站，讀不到標籤。在 OpenList 裡把對應儲存的「WebDAV 策略」改成「本地代理」（Native proxy），再按一次「測試連線」。",
     "這個帳號沒有透過 WebDAV 讀取這個資料夾的權限", "使用者名稱或密碼不對", "{0} 首歌只能依檔名顯示", "{0} 首"],
  ],
  en: [
    "Play music from a WebDAV server (NAS, Nextcloud, OpenList and more)", "WebDAV address",
    "You can point it straight at your music folder, e.g. http://192.168.1.2:5005/music. For OpenList / AList use http://server:5244/dav. With the saved address, username and password, Test Connection also rescans the library in the background.", "Username", "Password",
    null,
  ],
  ja: [
    "WebDAV サーバー（NAS、Nextcloud、OpenList など）の音楽を再生", "WebDAV アドレス",
    "音楽フォルダーまで直接指定できます。例：http://192.168.1.2:5005/music。OpenList / AList は http://サーバー:5244/dav。保存済みのアドレス、ユーザー名、パスワードで「接続テスト」を押すと、バックグラウンドでライブラリも再スキャンします。", "ユーザー名", "パスワード",
    ["アルバムが見つかりません", "アルバム", "アーティストが見つかりません", "アーティスト", "サーバーに接続できません", "プラグインの設定で WebDAV アドレスを入力してください", "フォルダーが見つかりません", "フォルダー", "最終スキャン：{0}",
     "フォルダーを検索中… {0} 曲見つかりました", "このページを開き直すと新しく見つかった曲が表示されます。", "このフォルダーにはまだ音楽が見つかっていません", "タグを読み込み中：{0} / {1}", "最近追加した項目", "再スキャン", "曲",
     "このアドレスは WebDAV サーバーではありません。OpenList / AList の場合はアドレスの後に /dav を付けてください", "WebDAV アドレスの形式が正しくありません", "このファイルはサーバー上にありません", "前回のスキャンに失敗しました",
     "サーバーがこれらのファイルを別のサイトへリダイレクトするため、タグを読み込めません。OpenList でストレージの「WebDAV ポリシー」を「Native proxy」に変更してから、もう一度「接続テスト」を押してください。",
     "このアカウントには WebDAV でこのフォルダーを読む権限がありません", "ユーザー名またはパスワードが違います", "{0} 曲はファイル名で表示されています", "{0} 曲"],
  ],
  ko: [
    "WebDAV 서버(NAS, Nextcloud, OpenList 등)의 음악 재생", "WebDAV 주소",
    "음악 폴더까지 바로 지정할 수 있습니다. 예: http://192.168.1.2:5005/music. OpenList / AList는 http://서버:5244/dav. 저장된 주소, 사용자 이름, 비밀번호로 «연결 테스트»를 누르면 백그라운드에서 라이브러리도 다시 스캔합니다.", "사용자 이름", "비밀번호",
    ["앨범을 찾을 수 없습니다", "앨범", "아티스트를 찾을 수 없습니다", "아티스트", "서버에 연결할 수 없습니다", "플러그인 설정에서 WebDAV 주소를 입력하세요", "폴더를 찾을 수 없습니다", "폴더", "마지막 스캔: {0}",
     "폴더 찾는 중… 지금까지 {0}곡", "이 페이지를 다시 열면 새로 찾은 곡이 표시됩니다.", "이 폴더에서 아직 음악을 찾지 못했습니다", "태그 읽는 중: {0} / {1}", "최근 추가됨", "다시 스캔", "노래",
     "이 주소는 WebDAV 서버가 아닙니다. OpenList / AList는 주소 뒤에 /dav를 붙이세요", "WebDAV 주소 형식이 올바르지 않습니다", "서버에 더 이상 이 파일이 없습니다", "마지막 스캔에 실패했습니다",
     "서버가 이 파일들을 다른 사이트로 리디렉션해서 태그를 읽을 수 없습니다. OpenList에서 해당 스토리지의 WebDAV 정책을 \"Native proxy\"로 바꾼 뒤 \"연결 테스트\"를 다시 누르세요.",
     "이 계정에는 WebDAV로 이 폴더를 읽을 권한이 없습니다", "사용자 이름 또는 비밀번호가 틀렸습니다", "{0}곡은 파일 이름으로 표시됩니다", "{0}곡"],
  ],
  de: [
    "Musik von einem WebDAV-Server abspielen (NAS, Nextcloud, OpenList u. a.)", "WebDAV-Adresse",
    "Kann direkt auf den Musikordner zeigen, z. B. http://192.168.1.2:5005/music. Für OpenList / AList: http://server:5244/dav. Mit gespeicherter Adresse, Benutzername und Passwort durchsucht „Verbindung testen“ auch die Mediathek im Hintergrund erneut.", "Benutzername", "Passwort",
    ["Album nicht gefunden", "Alben", "Künstler nicht gefunden", "Künstler", "Server nicht erreichbar", "Trage die WebDAV-Adresse in den Plugin-Einstellungen ein", "Ordner nicht gefunden", "Ordner", "Zuletzt durchsucht: {0}",
     "Ordner werden durchsucht … bisher {0} Titel", "Neu gefundene Titel erscheinen, wenn du diese Seite erneut öffnest.", "In diesem Ordner wurde noch keine Musik gefunden", "Tags werden gelesen: {0} / {1}", "Zuletzt hinzugefügt", "Erneut durchsuchen", "Titel",
     "Diese Adresse ist kein WebDAV-Server. Für OpenList oder AList hänge /dav an die Adresse an", "Die WebDAV-Adresse ist ungültig", "Die Datei ist nicht mehr auf dem Server", "Der letzte Scan ist fehlgeschlagen",
     "Der Server leitet diese Dateien auf eine andere Website um, daher können ihre Tags nicht gelesen werden. Stelle in OpenList die WebDAV-Richtlinie des Speichers auf „Native proxy“ und klicke erneut auf „Verbindung testen“.",
     "Dieses Konto darf diesen Ordner nicht über WebDAV lesen", "Falscher Benutzername oder falsches Passwort", "{0} Titel werden nach ihrem Dateinamen benannt", "{0} Titel"],
  ],
  es: [
    "Reproduce música de un servidor WebDAV (NAS, Nextcloud, OpenList y más)", "Dirección WebDAV",
    "Puede apuntar directamente a tu carpeta de música, p. ej. http://192.168.1.2:5005/music. Para OpenList / AList usa http://servidor:5244/dav. Con la dirección, el usuario y la contraseña guardados, «Probar conexión» también vuelve a escanear la biblioteca en segundo plano.", "Usuario", "Contraseña",
    ["Álbum no encontrado", "Álbumes", "Artista no encontrado", "Artistas", "No se puede conectar con el servidor", "Escribe la dirección WebDAV en los ajustes del plugin", "Carpeta no encontrada", "Carpetas", "Último escaneo: {0}",
     "Buscando en las carpetas… {0} canciones hasta ahora", "Las canciones nuevas aparecen al volver a abrir esta página.", "Aún no se ha encontrado música en esta carpeta", "Leyendo etiquetas: {0} / {1}", "Añadidas recientemente", "Volver a escanear", "Canciones",
     "Esta dirección no es un servidor WebDAV. Para OpenList o AList, añade /dav al final de la dirección", "La dirección WebDAV no es válida", "El archivo ya no está en el servidor", "El último escaneo falló",
     "El servidor redirige estos archivos a otro sitio, así que no se pueden leer sus etiquetas. En OpenList, cambia la política WebDAV del almacenamiento a \"Native proxy\" y vuelve a pulsar \"Probar conexión\".",
     "Esta cuenta no tiene permiso para leer esta carpeta por WebDAV", "Usuario o contraseña incorrectos", "{0} canciones se muestran con su nombre de archivo", "{0} canciones"],
  ],
  fr: [
    "Écouter la musique d'un serveur WebDAV (NAS, Nextcloud, OpenList…)", "Adresse WebDAV",
    "Peut pointer directement vers votre dossier de musique, par ex. http://192.168.1.2:5005/music. Pour OpenList / AList : http://serveur:5244/dav. Avec l’adresse, le nom d’utilisateur et le mot de passe enregistrés, « Tester la connexion » relance aussi l’analyse de la bibliothèque en arrière-plan.", "Nom d'utilisateur", "Mot de passe",
    ["Album introuvable", "Albums", "Artiste introuvable", "Artistes", "Impossible de joindre le serveur", "Indiquez l'adresse WebDAV dans les réglages du plugin", "Dossier introuvable", "Dossiers", "Dernière analyse : {0}",
     "Parcours des dossiers… {0} titres pour l'instant", "Les nouveaux titres apparaissent quand vous rouvrez cette page.", "Aucune musique trouvée dans ce dossier pour l'instant", "Lecture des tags : {0} / {1}", "Ajoutés récemment", "Analyser à nouveau", "Titres",
     "Cette adresse n'est pas un serveur WebDAV. Pour OpenList ou AList, ajoutez /dav à la fin de l'adresse", "L'adresse WebDAV n'est pas valide", "Le fichier n'est plus sur le serveur", "La dernière analyse a échoué",
     "Le serveur redirige ces fichiers vers un autre site, leurs tags ne peuvent donc pas être lus. Dans OpenList, réglez la politique WebDAV du stockage sur « Native proxy » puis cliquez à nouveau sur « Tester la connexion ».",
     "Ce compte n'a pas le droit de lire ce dossier via WebDAV", "Nom d'utilisateur ou mot de passe incorrect", "{0} titres sont nommés d'après leur fichier", "{0} titres"],
  ],
  ru: [
    "Музыка с WebDAV-сервера (NAS, Nextcloud, OpenList и др.)", "Адрес WebDAV",
    "Можно указать сразу папку с музыкой, например http://192.168.1.2:5005/music. Для OpenList / AList: http://сервер:5244/dav. С сохранёнными адресом, именем и паролем кнопка «Проверить подключение» также запускает фоновое сканирование медиатеки.", "Имя пользователя", "Пароль",
    ["Альбом не найден", "Альбомы", "Исполнитель не найден", "Исполнители", "Не удаётся подключиться к серверу", "Укажите адрес WebDAV в настройках плагина", "Папка не найдена", "Папки", "Последнее сканирование: {0}",
     "Просмотр папок… найдено {0} треков", "Новые треки появятся, когда вы снова откроете эту страницу.", "В этой папке пока не найдено музыки", "Чтение тегов: {0} / {1}", "Недавно добавленные", "Сканировать заново", "Треки",
     "По этому адресу нет WebDAV-сервера. Для OpenList или AList добавьте /dav в конец адреса", "Неверный адрес WebDAV", "Этого файла больше нет на сервере", "Последнее сканирование не удалось",
     "Сервер перенаправляет эти файлы на другой сайт, поэтому их теги не прочитать. В OpenList установите для хранилища политику WebDAV «Native proxy» и снова нажмите «Проверить подключение».",
     "У этой учётной записи нет права читать эту папку по WebDAV", "Неверное имя пользователя или пароль", "{0} треков названы по имени файла", "Треков: {0}"],
  ],
};

// Strings added later, by language.
const X = {
  "缺词时在线检索并自动保存到 WebDAV": {
    en: "Look up missing lyrics and save them to WebDAV",
    "zh-TW": "自動在線上搜尋缺少的歌詞並儲存至 WebDAV",
    ja: "不足している歌詞をオンラインで検索して WebDAV に自動保存",
    ko: "없는 가사를 온라인에서 검색해 WebDAV에 자동 저장",
    de: "Fehlende Liedtexte online suchen und auf WebDAV speichern",
    es: "Buscar letras que falten y guardarlas en WebDAV",
    fr: "Rechercher les paroles manquantes et les enregistrer sur WebDAV",
    ru: "Искать недостающие тексты песен и сохранять их на WebDAV",
  },
  "默认关闭。预取也会向 LRCLIB 发送歌名、歌手、专辑和时长。仅在实际播放后在歌曲目录新建 .lrc，需要写权限，不覆盖已有文件。": {
    en: "Off by default. Title, artist, album and duration are sent to LRCLIB even during prefetch. Only playback creates a new .lrc beside the song. Requires write access. No existing file is replaced.",
    "zh-TW": "預設關閉。預先載入時也會將歌名、歌手、專輯和長度傳送至 LRCLIB。僅在實際播放後於歌曲所在資料夾新增 .lrc，需有寫入權限，不會覆寫現有檔案。",
    ja: "初期設定ではオフです。先読み時にも曲名、アーティスト、アルバム、再生時間を LRCLIB に送信します。実際に再生した曲と同じフォルダーにのみ .lrc を新規作成します。書き込み権限が必要です。既存のファイルは上書きしません。",
    ko: "기본적으로 꺼져 있습니다. 미리 불러올 때도 제목, 아티스트, 앨범, 재생 시간을 LRCLIB에 보냅니다. 실제 재생을 시작한 곡의 폴더에만 새 .lrc 파일을 만듭니다. 쓰기 권한이 필요하며 기존 파일은 덮어쓰지 않습니다.",
    de: "Standardmäßig aus. Auch beim Vorladen gehen Titel, Interpret, Album und Dauer an LRCLIB. Erst bei der Wiedergabe wird im selben Ordner eine neue .lrc-Datei erstellt. Schreibzugriff erforderlich. Bestehende Dateien werden nicht überschrieben.",
    es: "Desactivado por defecto. El título, artista, álbum y duración se envían a LRCLIB incluso durante la precarga. Solo al reproducir se crea un .lrc en la carpeta de la canción. Requiere permiso de escritura y no sobrescribe archivos.",
    fr: "Désactivé par défaut. Le titre, l’artiste, l’album et la durée sont transmis à LRCLIB même lors du préchargement. Seule la lecture crée un fichier .lrc dans le dossier du morceau. Nécessite un accès en écriture, sans écraser de fichier.",
    ru: "По умолчанию выключено. Название, исполнитель, альбом и длительность передаются в LRCLIB даже при предзагрузке. Новый файл .lrc создаётся рядом с песней только при воспроизведении. Нужны права на запись. Существующие файлы не перезаписываются.",
  },
  "No synchronized lyrics found": {
    "zh-CN": "未找到同步歌词", "zh-TW": "找不到同步歌詞", ja: "同期歌詞が見つかりません", ko: "동기화된 가사를 찾을 수 없습니다",
    de: "Kein synchronisierter Liedtext gefunden", es: "No se encontró la letra sincronizada", fr: "Aucune parole synchronisée trouvée", ru: "Синхронизированный текст не найден",
  },
  "Rescan library": {
    "zh-CN": "重新扫描曲库", "zh-TW": "重新掃描曲庫", ja: "ライブラリを再スキャン", ko: "라이브러리 다시 스캔",
    de: "Mediathek erneut durchsuchen", es: "Volver a escanear la biblioteca", fr: "Analyser à nouveau la bibliothèque", ru: "Сканировать медиатеку заново",
  },
  "A scan is already in progress.": {
    "zh-CN": "正在扫描曲库。", "zh-TW": "正在掃描曲庫。", ja: "すでにスキャン中です。", ko: "이미 스캔 중입니다.",
    de: "Die Suche läuft bereits.", es: "Ya hay un escaneo en curso.", fr: "Une analyse est déjà en cours.", ru: "Сканирование уже идёт.",
  },
  "Playlist not found": {
    "zh-CN": "歌单不存在", "zh-TW": "歌單不存在", ja: "プレイリストが見つかりません", ko: "재생목록을 찾을 수 없습니다",
    de: "Wiedergabeliste nicht gefunden", es: "Lista no encontrada", fr: "Playlist introuvable", ru: "Плейлист не найден",
  },
  "Playlist already exists": {
    "zh-CN": "已存在同名歌单", "zh-TW": "已有同名歌單", ja: "同名のプレイリストがあります", ko: "같은 이름의 재생목록이 이미 있습니다",
    de: "Wiedergabeliste existiert bereits", es: "La lista ya existe", fr: "Cette playlist existe déjà", ru: "Плейлист уже существует",
  },
  "Invalid playlist name": {
    "zh-CN": "歌单名称无效", "zh-TW": "歌單名稱無效", ja: "プレイリスト名が無効です", ko: "잘못된 재생목록 이름입니다",
    de: "Ungültiger Name für die Wiedergabeliste", es: "Nombre de lista no válido", fr: "Nom de playlist incorrect", ru: "Недопустимое имя плейлиста",
  },
  "Can't safely edit this playlist": {
    "zh-CN": "无法无损保存该歌单，仅支持读取", "zh-TW": "無法完整保留歌單內容，僅供讀取", ja: "元の形式を維持できないため読み取り専用です", ko: "원본을 보존할 수 없어 읽기 전용입니다",
    de: "Diese Wiedergabeliste lässt sich nicht verlustfrei bearbeiten", es: "No se puede editar esta lista sin perder datos", fr: "Impossible de modifier cette playlist sans perte de données", ru: "Нельзя изменить этот плейлист без потери данных",
  },
  "歌单保存目录": {
    en: "Playlist folder", "zh-TW": "歌單儲存目錄", ja: "プレイリストの保存先", ko: "재생목록 저장 폴더",
    de: "Ordner für Wiedergabelisten", es: "Carpeta de listas de reproducción", fr: "Dossier des playlists", ru: "Папка плейлистов",
  },
  "相对于 WebDAV 地址，仅用于新建歌单。默认 /Playlists。若根目录不可写，可填 /music/Playlists。父目录必须已存在。": {
    en: "Relative to the WebDAV address, for new playlists only. Default: /Playlists. If the root is read-only, try /music/Playlists. The parent folder must exist.",
    "zh-TW": "相對於 WebDAV 位址，僅用於新建歌單。預設 /Playlists。若根目錄無法寫入，可填 /music/Playlists。上層目錄必須已存在。",
    ja: "WebDAV アドレスからの相対パスです。新規プレイリストのみに使用します。既定は /Playlists。ルートに書き込めない場合は /music/Playlists などを指定してください。親フォルダーは必要です。",
    ko: "WebDAV 주소 기준이며 새 재생목록에만 사용합니다. 기본값은 /Playlists입니다. 루트가 읽기 전용이면 /music/Playlists를 사용해 보세요. 상위 폴더가 있어야 합니다.",
    de: "Relativ zur WebDAV-Adresse, nur für neue Wiedergabelisten. Standard: /Playlists. Bei schreibgeschütztem Stammordner z. B. /music/Playlists verwenden. Der übergeordnete Ordner muss existieren.",
    es: "Ruta relativa a la dirección WebDAV, solo para listas nuevas. Por defecto: /Playlists. Si la raíz es de solo lectura, prueba /music/Playlists. La carpeta superior debe existir.",
    fr: "Chemin relatif à l’adresse WebDAV, uniquement pour les nouvelles playlists. Par défaut : /Playlists. Si la racine est en lecture seule, essayez /music/Playlists. Le dossier parent doit exister.",
    ru: "Путь относительно адреса WebDAV, только для новых плейлистов. По умолчанию /Playlists. Если корень доступен только для чтения, попробуйте /music/Playlists. Родительская папка должна существовать.",
  },
  "Invalid playlist folder": {
    "zh-CN": "歌单保存目录无效", "zh-TW": "歌單儲存目錄無效", ja: "プレイリストの保存先が無効です", ko: "재생목록 저장 폴더가 잘못되었습니다",
    de: "Ungültiger Ordner für Wiedergabelisten", es: "Carpeta de listas no válida", fr: "Dossier de playlists incorrect", ru: "Недопустимая папка плейлистов",
  },
  "Can't create the playlist folder": {
    "zh-CN": "无法创建歌单目录", "zh-TW": "無法建立歌單目錄", ja: "プレイリストのフォルダーを作成できません", ko: "재생목록 폴더를 만들 수 없습니다",
    de: "Ordner für Wiedergabelisten kann nicht erstellt werden", es: "No se puede crear la carpeta de listas", fr: "Impossible de créer le dossier des playlists", ru: "Не удалось создать папку плейлистов",
  },
  "Can't save the playlist": {
    "zh-CN": "无法保存歌单", "zh-TW": "無法儲存歌單", ja: "プレイリストを保存できません", ko: "재생목록을 저장할 수 없습니다",
    de: "Wiedergabeliste kann nicht gespeichert werden", es: "No se puede guardar la lista", fr: "Impossible d’enregistrer la playlist", ru: "Не удалось сохранить плейлист",
  },
  "The playlist changed. Rescan the library and reopen the playlist before editing.": {
    "zh-CN": "歌单已变化，请重新扫描曲库并重新打开歌单后再编辑。", "zh-TW": "歌單已變更，請重新掃描曲庫並重新開啟歌單後再編輯。",
    ja: "プレイリストが変更されました。編集前に再スキャンして開き直してください。", ko: "재생목록이 변경되었습니다. 다시 스캔하고 재생목록을 다시 열어 주세요.",
    de: "Die Wiedergabeliste wurde geändert. Bitte erneut scannen und die Liste vor dem Bearbeiten neu öffnen.", es: "La lista ha cambiado. Vuelve a escanear y ábrela de nuevo antes de editarla.",
    fr: "La playlist a changé. Relancez l’analyse et rouvrez-la avant de la modifier.", ru: "Плейлист изменился. Повторите сканирование и заново откройте плейлист перед правкой.",
  },
  "Remove all {0} occurrences from this playlist?": {
    "zh-CN": "要从此歌单移除全部 {0} 处重复曲目吗？", "zh-TW": "要從此歌單移除全部 {0} 處重複曲目嗎？", ja: "このプレイリストから該当する {0} 件をすべて削除しますか？", ko: "이 재생목록에서 해당 항목 {0}개를 모두 삭제할까요?",
    de: "Alle {0} Vorkommen aus dieser Wiedergabeliste entfernen?", es: "¿Quitar las {0} apariciones de esta lista?", fr: "Retirer les {0} occurrences de cette playlist ?", ru: "Удалить все вхождения из плейлиста ({0})?",
  },
  "Removal cancelled": {
    "zh-CN": "已取消移除", "zh-TW": "已取消移除", ja: "削除をキャンセルしました", ko: "삭제를 취소했습니다",
    de: "Entfernen abgebrochen", es: "Eliminación cancelada", fr: "Suppression annulée", ru: "Удаление отменено",
  },
  "Scanning the library again in the background.": {
    "zh-CN": "已在后台重新扫描曲库。", "zh-TW": "已在背景重新掃描曲庫。", ja: "バックグラウンドでライブラリを再スキャンしています。",
    ko: "백그라운드에서 라이브러리를 다시 스캔하고 있습니다.", de: "Die Bibliothek wird im Hintergrund erneut durchsucht.",
    es: "Volviendo a escanear la biblioteca en segundo plano.", fr: "Nouvelle analyse de la bibliothèque en arrière-plan.",
    ru: "Библиотека заново сканируется в фоне.",
  },
  "Too many failed sign-ins: the server is refusing this computer for a while. Check the user name and password, then try again in 5 minutes": {
    "zh-CN": "登录失败次数太多，服务器暂时拒绝了这台电脑。请检查用户名和密码，5 分钟后再试", "zh-TW": "登入失敗次數太多，伺服器暫時拒絕了這台電腦。請檢查使用者名稱和密碼，5 分鐘後再試",
    ja: "サインインの失敗が多すぎるため、サーバーがこのコンピューターを一時的に拒否しています。ユーザー名とパスワードを確認して、5 分後にもう一度お試しください",
    ko: "로그인 실패가 너무 많아 서버가 잠시 이 컴퓨터를 거부하고 있습니다. 사용자 이름과 비밀번호를 확인하고 5분 뒤에 다시 시도하세요",
    de: "Zu viele fehlgeschlagene Anmeldungen: Der Server weist diesen Computer vorübergehend ab. Prüfe Benutzername und Passwort und versuche es in 5 Minuten erneut",
    es: "Demasiados inicios de sesión fallidos: el servidor rechaza este equipo durante un rato. Revisa el usuario y la contraseña y vuelve a intentarlo en 5 minutos",
    fr: "Trop d'échecs de connexion : le serveur refuse cet ordinateur pendant un moment. Vérifiez le nom d'utilisateur et le mot de passe, puis réessayez dans 5 minutes",
    ru: "Слишком много неудачных входов: сервер временно отклоняет этот компьютер. Проверьте имя пользователя и пароль и повторите через 5 минут",
  },
  "Connected. This folder has {0} folders and {1} songs": {
    "zh-CN": "连接成功，这个文件夹里有 {0} 个文件夹、{1} 首歌", "zh-TW": "連線成功，這個資料夾裡有 {0} 個資料夾、{1} 首歌",
    ja: "接続できました。このフォルダーには {0} 個のフォルダーと {1} 曲があります", ko: "연결되었습니다. 이 폴더에는 폴더 {0}개와 노래 {1}곡이 있습니다",
    de: "Verbunden. Dieser Ordner enthält {0} Ordner und {1} Titel", es: "Conectado. Esta carpeta tiene {0} carpetas y {1} canciones",
    fr: "Connecté. Ce dossier contient {0} dossiers et {1} titres", ru: "Подключено. В этой папке папок: {0}, треков: {1}",
  },
  "The WebDAV address points to a folder that doesn't exist": {
    "zh-CN": "WebDAV 地址指向的文件夹不存在", "zh-TW": "WebDAV 位址指向的資料夾不存在",
    ja: "WebDAV アドレスのフォルダーが存在しません", ko: "WebDAV 주소의 폴더가 없습니다",
    de: "Der Ordner der WebDAV-Adresse existiert nicht", es: "La carpeta de la dirección WebDAV no existe",
    fr: "Le dossier de l'adresse WebDAV n'existe pas", ru: "Папки по адресу WebDAV не существует",
  },
};

// Strings no code uses any more (the old home and Discover pages) aren't shipped.
const src = ["index.js", "dav.js", "playlists.js", "tags.js", "util.js", "plugin.json"].map((f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8")).join("\n");
const used = (k) => src.includes(JSON.stringify(k).slice(1, -1));

for (const [lang, v] of Object.entries(L)) {
  const out = {};
  const keys = Object.values(K);
  for (let i = 0; i < 5; i++) if (v[i]) out[keys[i]] = v[i];
  if (v[5]) E.forEach((k, i) => used(k) && (out[k] = v[5][i]));
  if (v[5] && v[5].length !== E.length) throw new Error(`${lang}: ${v[5].length} != ${E.length}`);
  for (const [k, by] of Object.entries(X)) if (by[lang] && used(k)) out[k] = by[lang];
  writeFileSync(`locales/${lang}.json`, JSON.stringify(out, null, 2) + "\n");
}
