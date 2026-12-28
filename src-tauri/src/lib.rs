use std::{fs::File, io::BufReader, path::{Path, PathBuf}, sync::Mutex};
use rodio::{Decoder, OutputStream, Sink};
use rusqlite::{params, Connection};
use serde::Serialize;
use tauri::{Manager, State};
use walkdir::WalkDir;

struct AudioEngine {
    _stream: OutputStream,
    sink: Sink,
}

struct AppState {
    db_path: PathBuf,
    audio: Mutex<Option<AudioEngine>>,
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
    let file = File::open(&path).map_err(|e| format!("Не удалось открыть файл: {e}"))?;
    let source = Decoder::new(BufReader::new(file)).map_err(|e| format!("Формат аудио не поддерживается: {e}"))?;
    let mut slot = state.audio.lock().map_err(|_| "audio lock poisoned".to_string())?;
    if let Some(engine) = slot.as_mut() { engine.sink.stop(); }
    let (stream, handle) = OutputStream::try_default().map_err(|e| format!("Аудиоустройство недоступно: {e}"))?;
    let sink = Sink::try_new(&handle).map_err(|e| e.to_string())?;
    sink.append(source);
    *slot = Some(AudioEngine { _stream: stream, sink });
    Ok(())
}

#[tauri::command]
fn player_action(action: String, state: State<'_, AppState>) -> Result<(), String> {
    let mut slot = state.audio.lock().map_err(|_| "audio lock poisoned".to_string())?;
    let engine = slot.as_mut().ok_or_else(|| "Сначала выберите локальный трек".to_string())?;
    match action.as_str() {
        "pause" => engine.sink.pause(),
        "resume" => engine.sink.play(),
        "stop" => engine.sink.stop(),
        _ => return Err("Неизвестное действие плеера".into()),
    }
    Ok(())
}

#[tauri::command]
fn set_volume(volume: f32, state: State<'_, AppState>) -> Result<(), String> {
    if !volume.is_finite() { return Err("Некорректная громкость".into()); }
    let slot = state.audio.lock().map_err(|_| "audio lock poisoned".to_string())?;
    if let Some(engine) = slot.as_ref() { engine.sink.set_volume(volume.clamp(0.0, 1.0)); }
    Ok(())
}

#[tauri::command]
fn get_app_status() -> &'static str { "local-library-ready" }

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let db_path = data_dir.join("shmoneycloud.sqlite3");
            db_connect(&db_path).map_err(std::io::Error::other)?;
            app.manage(AppState { db_path, audio: Mutex::new(None) });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![get_library, scan_music_folder, play_track, player_action, set_volume, get_app_status])
        .run(tauri::generate_context!())
        .expect("error while running ShmoneyCloud");
}
