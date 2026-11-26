// Saving exported files (PDF, PowerPoint) from the desktop app: the computer's own Save dialog
// asks where, then the bytes sent by the window are written there.

use tauri::{
    ipc::{InvokeBody, Request},
    AppHandle,
};
use tauri_plugin_dialog::DialogExt;

/// "%C3%A9" → "é". The file name comes percent-encoded because request headers are ASCII only.
fn percent_decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).ok();
            if let Some(b) = hex.and_then(|h| u8::from_str_radix(h, 16).ok()) {
                out.push(b);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Keeps only a plain file name (no folders), so the dialog starts with a sensible suggestion.
fn safe_name(name: &str) -> String {
    let cleaned: String = name.chars().filter(|c| !matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|') && !c.is_control()).collect();
    let cleaned = cleaned.trim().trim_matches('.').to_string();
    if cleaned.is_empty() {
        "Service".into()
    } else {
        cleaned
    }
}

/// Ask where to save, then write the file. Returns false if the person cancelled.
#[tauri::command]
pub async fn save_export(app: AppHandle, request: Request<'_>) -> Result<bool, String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("No file to save.".into());
    };
    let data = data.clone();
    let name = request
        .headers()
        .get("x-name")
        .and_then(|v| v.to_str().ok())
        .map(percent_decode)
        .map(|n| safe_name(&n))
        .unwrap_or_else(|| "Service".into());
    let extension = name.rsplit_once('.').map(|(_, e)| e.to_lowercase()).unwrap_or_default();
    let label = match extension.as_str() {
        "pdf" => "PDF",
        "pptx" => "PowerPoint",
        "wfpack" => "WorshipFree pack",
        _ => "File",
    };

    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut dialog = app.dialog().file().set_file_name(&name);
        if !extension.is_empty() {
            dialog = dialog.add_filter(label, &[extension.as_str()]);
        }
        dialog.blocking_save_file()
    })
    .await
    .map_err(|e| e.to_string())?;

    let Some(path) = picked else { return Ok(false) };
    let path = path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path, data).map_err(|e| format!("Could not save the file: {e}"))?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_names() {
        assert_eq!(percent_decode("Culto%20de%20domingo.pdf"), "Culto de domingo.pdf");
        assert_eq!(percent_decode("C%C3%A9l%C3%A9bration.pptx"), "Célébration.pptx");
        assert_eq!(percent_decode("100%"), "100%");
        assert_eq!(percent_decode("bad%zz"), "bad%zz");
    }

    #[test]
    fn keeps_a_plain_file_name() {
        assert_eq!(safe_name("../Sunday: 1/12.pdf"), "Sunday 112.pdf");
        assert_eq!(safe_name("   "), "Service");
    }
}
