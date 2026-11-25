// The Rust core is intentionally thin for now. Planned modules (see PRODUCT_PLAN.md §11.2):
//   db     - SQLite access (songs, playlists, themes)
//   packs  - .wfpack export/import
//   media  - content-hashed media store

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running WorshipFree");
}
