// The Rust core is intentionally thin for now. Planned modules (see PRODUCT_PLAN.md §11.2):
//   db     - SQLite access (songs, playlists, themes)
//   packs  - .wfpack export/import
//   media  - content-hashed media store

mod remote;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            app.manage(remote::Remote::new(app.handle().clone()));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            remote::remote_pages,
            remote::remote_state,
            remote::remote_info,
            remote::remote_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running WorshipFree");
}
