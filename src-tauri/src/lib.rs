// The Rust core is intentionally thin for now. Planned modules (see PRODUCT_PLAN.md §11.2):
//   db     - SQLite access (songs, playlists, themes)
//   media  - content-hashed media store

mod export;
mod pack;
mod remote;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        // First: a second copy of the app (e.g. from double-clicking a .wfpack while it is open)
        // hands its file to this one and closes.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            pack::receive(app, pack::packs_in_args(args));
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(pack::OpenedPacks::default())
        .setup(|app| {
            app.manage(remote::Remote::new(app.handle().clone()));
            // Started by double-clicking a .wfpack (Windows, Linux).
            pack::receive(app.handle(), pack::packs_in_args(std::env::args()));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            remote::remote_pages,
            remote::remote_state,
            remote::remote_info,
            remote::remote_settings,
            remote::remote_pin,
            export::save_export,
            pack::pick_pack,
            pack::take_opened_pack,
        ])
        .build(tauri::generate_context!())
        .expect("error while starting WorshipFree");

    app.run(|_app, _event| {
        // macOS passes double-clicked files as an event instead of arguments.
        #[cfg(any(target_os = "macos", target_os = "ios"))]
        if let tauri::RunEvent::Opened { urls } = _event {
            let paths = urls.into_iter().filter_map(|u| u.to_file_path().ok()).filter(|p| pack::is_pack(p)).collect();
            pack::receive(_app, paths);
        }
    });
}
