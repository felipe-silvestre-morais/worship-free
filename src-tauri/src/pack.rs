// Opening .wfpack files: from the Open dialog, or when one is double-clicked in Explorer or
// Finder (the installer registers the file type). The window reads the bytes and shows what is
// inside before anything is imported; nothing here looks inside the file.

use std::{
    path::{Path, PathBuf},
    sync::Mutex,
};

use tauri::{ipc::Response, AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

/// Largest pack we will open (matches MAX_PACK_BYTES in src/lib/pack.ts).
const MAX_PACK_BYTES: u64 = 1024 * 1024 * 1024;

/// Packs opened from outside the app, waiting for the window to take them.
#[derive(Default)]
pub struct OpenedPacks(Mutex<Vec<PathBuf>>);

pub fn is_pack(path: &Path) -> bool {
    path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("wfpack"))
}

/// The .wfpack paths among command-line arguments (how Windows and Linux pass a double-clicked file).
pub fn packs_in_args<I: IntoIterator<Item = String>>(args: I) -> Vec<PathBuf> {
    args.into_iter().skip(1).map(PathBuf::from).filter(|p| is_pack(p)).collect()
}

/// Remember the packs and tell the window, bringing it to the front.
pub fn receive(app: &AppHandle, paths: Vec<PathBuf>) {
    if paths.is_empty() {
        return;
    }
    if let Ok(mut waiting) = app.state::<OpenedPacks>().0.lock() {
        waiting.extend(paths);
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
    let _ = app.emit("pack-opened", ());
}

fn read_pack(path: &Path) -> Result<Vec<u8>, String> {
    let size = std::fs::metadata(path).map_err(|e| format!("Could not open the file: {e}"))?.len();
    if size > MAX_PACK_BYTES {
        return Err("This file is too big to open (over 1 GB).".into());
    }
    std::fs::read(path).map_err(|e| format!("Could not open the file: {e}"))
}

/// The next pack opened from outside the app (empty when there is none).
#[tauri::command]
pub fn take_opened_pack(waiting: State<'_, OpenedPacks>) -> Result<Response, String> {
    let next = waiting.0.lock().map_err(|e| e.to_string())?.pop();
    match next {
        Some(path) => read_pack(&path).map(Response::new),
        None => Ok(Response::new(Vec::new())),
    }
}

/// Ask for a .wfpack file and return its bytes (empty if the person cancelled).
#[tauri::command]
pub async fn pick_pack(app: AppHandle) -> Result<Response, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog().file().add_filter("WorshipFree pack", &["wfpack"]).blocking_pick_file()
    })
    .await
    .map_err(|e| e.to_string())?;
    let Some(path) = picked else { return Ok(Response::new(Vec::new())) };
    let path = path.into_path().map_err(|e| e.to_string())?;
    read_pack(&path).map(Response::new)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_packs_in_arguments() {
        let args = ["WorshipFree.exe", "C:\\Users\\me\\Sunday.WFPACK", "--flag", "notes.txt", "backup.wfpack"].map(String::from);
        assert_eq!(packs_in_args(args), vec![PathBuf::from("C:\\Users\\me\\Sunday.WFPACK"), PathBuf::from("backup.wfpack")]);
        // The program itself is never taken as a pack.
        assert!(packs_in_args(["odd.wfpack".to_string()]).is_empty());
    }
}
