use std::{
    fs::File,
    io::BufReader,
    path::{Path, PathBuf},
    sync::{atomic::{AtomicUsize, Ordering}, mpsc::{self, Sender}},
    thread,
};
use rodio::{Decoder, OutputStream, OutputStreamHandle, Sink};
use rusqlite::{params, Connection};
use serde::Serialize;
use tauri::{Manager, State};
use tauri::utils::config::WebviewUrl;
use tauri::webview::{NewWindowResponse, WebviewWindowBuilder};
use walkdir::WalkDir;

enum AudioCommand {
    Play(String),
    Action(String),
    Volume(f32),
}

struct AppState {
    db_path: PathBuf,
    audio_tx: Sender<AudioCommand>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Track {
    id: String,
    path: String,
    title: String,
    artist: String,
    album: String,
    extension: String,
    source: String,
}

fn start_audio_thread() -> Sender<AudioCommand> {
    let (tx, rx) = mpsc::channel::<AudioCommand>();

    thread::spawn(move || {
        // Keep the output stream alive on the same thread that owns it.
        // rodio's OutputStream is not Send on Windows, so it must not be
        // stored inside Tauri's cross-thread application state.
        let mut output: Option<(OutputStream, OutputStreamHandle)> = None;
        let mut sink: Option<Sink> = None;

        while let Ok(command) = rx.recv() {
            match command {
                AudioCommand::Play(path) => {
                    let file = match File::open(&path) {
                        Ok(file) => file,
                        Err(error) => {
                            eprintln!("ShmoneyCloud audio: cannot open file: {error}");
                            continue;
                        }
                    };
                    let source = match Decoder::new(BufReader::new(file)) {
                        Ok(source) => source,
                        Err(error) => {
                            eprintln!("ShmoneyCloud audio: unsupported audio: {error}");
                            continue;
                        }
                    };

                    if let Some(current) = sink.take() {
                        current.stop();
                    }

                    if output.is_none() {
                        match OutputStream::try_default() {
                            Ok((stream, handle)) => output = Some((stream, handle)),
                            Err(error) => {
                                eprintln!("ShmoneyCloud audio: output device unavailable: {error}");
                                continue;
                            }
                        }
                    }

                    if let Some((_, handle)) = output.as_ref() {
                        match Sink::try_new(handle) {
                            Ok(new_sink) => {
                                new_sink.append(source);
                                sink = Some(new_sink);
                            }
                            Err(error) => eprintln!("ShmoneyCloud audio: cannot create sink: {error}"),
                        }
                    }
                }
                AudioCommand::Action(action) => {
                    if let Some(current) = sink.as_ref() {
                        match action.as_str() {
                            "pause" => current.pause(),
                            "resume" => current.play(),
                            "stop" => current.stop(),
                            _ => eprintln!("ShmoneyCloud audio: unknown player action"),
                        }
                    }
                }
                AudioCommand::Volume(volume) => {
                    if let Some(current) = sink.as_ref() {
                        current.set_volume(volume.clamp(0.0, 1.0));
                    }
                }
            }
        }
    });

    tx
}

fn db_connect(path: &Path) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(|e| format!("database open: {e}"))?;
    conn.execute_batch(
        "PRAGMA journal_mode=WAL;
         PRAGMA synchronous=NORMAL;
         PRAGMA foreign_keys=ON;
         CREATE TABLE IF NOT EXISTS tracks (
           id TEXT PRIMARY KEY, path TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
           artist TEXT NOT NULL DEFAULT '', album TEXT NOT NULL DEFAULT '',
           extension TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'local',
           added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
         );
         CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
         CREATE INDEX IF NOT EXISTS idx_tracks_title ON tracks(title);
         CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS play_history (
           id INTEGER PRIMARY KEY AUTOINCREMENT, track_id TEXT NOT NULL,
           played_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
         );",
    ).map_err(|e| format!("database init: {e}"))?;
    Ok(conn)
}

fn title_from_path(path: &Path) -> String {
    path.file_stem().and_then(|s| s.to_str()).unwrap_or("Unknown track").to_string()
}

#[tauri::command]
fn get_library(state: State<'_, AppState>) -> Result<Vec<Track>, String> {
    let conn = db_connect(&state.db_path)?;
    let mut stmt = conn.prepare("SELECT id,path,title,artist,album,extension,source FROM tracks ORDER BY title COLLATE NOCASE")
        .map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |r| Ok(Track {
        id: r.get(0)?, path: r.get(1)?, title: r.get(2)?, artist: r.get(3)?,
        album: r.get(4)?, extension: r.get(5)?, source: r.get(6)?,
    })).map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
fn scan_music_folder(folder: String, state: State<'_, AppState>) -> Result<usize, String> {
    let root = PathBuf::from(&folder);
    if !root.is_dir() { return Err("Указанная папка не существует или недоступна".into()); }
    let supported = ["mp3", "flac", "wav", "ogg"];
    let conn = db_connect(&state.db_path)?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let mut count = 0usize;
    for entry in WalkDir::new(&root).follow_links(false).into_iter().filter_map(Result::ok) {
        if !entry.file_type().is_file() { continue; }
        let path = entry.path();
        let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
        if !supported.contains(&ext.as_str()) { continue; }
        let path_string = path.to_string_lossy().to_string();
        let title = title_from_path(path);
        let id = path_string.clone();
        tx.execute(
            "INSERT INTO tracks(id,path,title,extension,source) VALUES(?1,?2,?3,?4,'local')
             ON CONFLICT(path) DO UPDATE SET title=excluded.title, extension=excluded.extension",
            params![id, path_string, title, ext],
        ).map_err(|e| e.to_string())?;
        count += 1;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(count)
}

#[tauri::command]
fn play_track(path: String, state: State<'_, AppState>) -> Result<(), String> {
    state.audio_tx.send(AudioCommand::Play(path))
        .map_err(|e| format!("Не удалось отправить команду плееру: {e}"))
}

#[tauri::command]
fn player_action(action: String, state: State<'_, AppState>) -> Result<(), String> {
    if !["pause", "resume", "stop"].contains(&action.as_str()) {
        return Err("Неизвестное действие плеера".into());
    }
    state.audio_tx.send(AudioCommand::Action(action))
        .map_err(|e| format!("Плеер недоступен: {e}"))
}

#[tauri::command]
fn set_volume(volume: f32, state: State<'_, AppState>) -> Result<(), String> {
    if !volume.is_finite() { return Err("Некорректная громкость".into()); }
    state.audio_tx.send(AudioCommand::Volume(volume.clamp(0.0, 1.0)))
        .map_err(|e| format!("Плеер недоступен: {e}"))
}

#[tauri::command]
static PROVIDER_WINDOW_ID: AtomicUsize = AtomicUsize::new(0);

#[tauri::command]
fn open_provider_window(app: tauri::AppHandle, provider: String) -> Result<(), String> {
    let (url, title) = match provider.as_str() {
        "vk" => ("https://vk.com/music", "VK Music — ShmoneyCloud"),
        "soundcloud" => ("https://soundcloud.com", "SoundCloud — ShmoneyCloud"),
        _ => return Err("Неизвестный музыкальный сервис".into()),
    };
    let parsed_url = url.parse().map_err(|e| format!("Некорректный адрес сервиса: {e}"))?;
    let label = format!("provider-{}", PROVIDER_WINDOW_ID.fetch_add(1, Ordering::Relaxed));
    WebviewWindowBuilder::new(&app, label, WebviewUrl::External(parsed_url))
        .title(title).inner_size(1180.0, 820.0).min_inner_size(800.0, 600.0)
        .center().resizable(true)
        .on_new_window(|url, _features| {
            if url.scheme() == "https" { NewWindowResponse::Allow } else { NewWindowResponse::Deny }
        })
        .build().map(|_| ())
        .map_err(|e| format!("Не удалось создать окно сервиса: {e}"))
}

#[tauri::command]
fn get_app_status() -> &'static str { "local-library-ready" }

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let db_path = data_dir.join("shmoneycloud.sqlite3");
            db_connect(&db_path).map_err(std::io::Error::other)?;
            app.manage(AppState { db_path, audio_tx: start_audio_thread() });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![get_library, scan_music_folder, play_track, player_action, set_volume, open_provider_window, get_app_status])
        .run(tauri::generate_context!())
        .expect("error while running ShmoneyCloud");
}
