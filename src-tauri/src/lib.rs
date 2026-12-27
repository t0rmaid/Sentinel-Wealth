use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::Manager;

const VAULT_FOLDER: &str = "SentinelWealth";
const MAX_FILENAME_LENGTH: usize = 120;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SaveResult {
    display_name: String,
    relative_path: String,
    size: u64,
    path: String,
    uri: String,
}

#[derive(Serialize)]
struct ListedFile {
    name: String,
    size: u64,
    mtime: u64,
}

fn documents_vault_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let docs = app
        .path()
        .document_dir()
        .map_err(|_| "Cartella Documenti non disponibile.".to_string())?;
    Ok(docs.join(VAULT_FOLDER))
}

fn ensure_vault_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = documents_vault_dir(app)?;
    if !dir.exists() {
        fs::create_dir_all(&dir)
            .map_err(|_| format!("Impossibile creare la cartella Documenti/{VAULT_FOLDER}."))?;
    }
    Ok(dir)
}

/// Stesse regole del bridge Android: niente separatori/percorsi, fallback sicuro, max 120 caratteri.
fn sanitize_filename(filename: &str) -> String {
    let mut cleaned: String = filename
        .chars()
        .map(|c| {
            if c.is_control() || matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') {
                '_'
            } else {
                c
            }
        })
        .collect();
    cleaned = cleaned.trim().to_string();
    if cleaned.is_empty() || cleaned == "." || cleaned == ".." {
        return "sentinel-wealth-export.vault".to_string();
    }
    if cleaned.chars().count() > MAX_FILENAME_LENGTH {
        let ext = match cleaned.rfind('.') {
            Some(idx) if idx > 0 && cleaned.len() - idx <= 12 => cleaned[idx..].to_string(),
            _ => String::new(),
        };
        let max_base = MAX_FILENAME_LENGTH.saturating_sub(ext.chars().count());
        let base: String = cleaned.chars().take(max_base).collect();
        cleaned = format!("{base}{ext}");
    }
    cleaned
}

/// Evita sovrascritture: `nome.ext` → `nome (2).ext`, `nome (3).ext`, …
fn unique_target_path(dir: &Path, filename: &str) -> PathBuf {
    let direct = dir.join(filename);
    if !direct.exists() {
        return direct;
    }
    let (stem, ext) = match filename.rfind('.') {
        Some(idx) if idx > 0 => (&filename[..idx], &filename[idx..]),
        _ => (filename, ""),
    };
    for n in 2..=9999 {
        let candidate = dir.join(format!("{stem} ({n}){ext}"));
        if !candidate.exists() {
            return candidate;
        }
    }
    dir.join(format!("{stem} (9999){ext}"))
}

fn is_digits(bytes: &[u8]) -> bool {
    !bytes.is_empty() && bytes.iter().all(|b| b.is_ascii_digit())
}

fn parse_number(bytes: &[u8]) -> Option<u32> {
    if !is_digits(bytes) {
        return None;
    }
    std::str::from_utf8(bytes).ok()?.parse::<u32>().ok()
}

fn is_valid_stamp(stamp: &str) -> bool {
    let b = stamp.as_bytes();
    if b.len() != 17 || b[4] != b'-' || b[7] != b'-' || b[10] != b'_' {
        return false;
    }
    let Some(year) = parse_number(&b[0..4]) else { return false };
    let Some(month) = parse_number(&b[5..7]) else { return false };
    let Some(day) = parse_number(&b[8..10]) else { return false };
    let Some(hour) = parse_number(&b[11..13]) else { return false };
    let Some(minute) = parse_number(&b[13..15]) else { return false };
    let Some(second) = parse_number(&b[15..17]) else { return false };
    if year < 1970 || !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return false;
    }
    hour <= 23 && minute <= 59 && second <= 59
}

fn is_valid_duplicate_suffix(suffix: &str) -> bool {
    if suffix.is_empty() {
        return true;
    }
    let Some(inner) = suffix.strip_prefix(" (").and_then(|s| s.strip_suffix(')')) else {
        return false;
    };
    is_digits(inner.as_bytes())
}

/// ADR-060: si eliminano solo i backup automatici (stessi prefissi/estensioni del client).
fn is_auto_backup_filename(name: &str) -> bool {
    let rest = if let Some(r) = name
        .strip_prefix("sentinel-wealth-auto-")
        .and_then(|s| s.strip_suffix(".vault"))
    {
        r
    } else if let Some(r) = name
        .strip_prefix("sentinel-investimenti-auto-")
        .and_then(|s| s.strip_suffix(".json"))
    {
        r
    } else {
        return false;
    };
    if rest.len() < 17 || !rest.is_char_boundary(17) {
        return false;
    }
    let (stamp, suffix) = rest.split_at(17);
    is_valid_stamp(stamp) && is_valid_duplicate_suffix(suffix)
}

#[tauri::command]
fn save_to_documents(
    app: tauri::AppHandle,
    filename: String,
    base64_data: String,
    mime_type: String,
) -> Result<SaveResult, String> {
    let _ = mime_type;
    let bytes = BASE64
        .decode(base64_data.as_bytes())
        .map_err(|_| "Dati del file non validi.".to_string())?;
    let dir = ensure_vault_dir(&app)?;
    let safe_name = sanitize_filename(&filename);
    let target = unique_target_path(&dir, &safe_name);
    let display_name = target
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(&safe_name)
        .to_string();

    // Scrittura atomica tramite file temporaneo nella stessa cartella.
    let temp_path = dir.join(format!(".sentinel-{}-{}.tmp", std::process::id(), display_name));
    if let Err(err) = fs::write(&temp_path, &bytes) {
        let _ = fs::remove_file(&temp_path);
        return Err(format!(
            "Scrittura del file non riuscita: {}",
            if err.to_string().trim().is_empty() {
                "errore di sistema".to_string()
            } else {
                err.to_string()
            }
        ));
    }
    if let Err(err) = fs::rename(&temp_path, &target) {
        let _ = fs::remove_file(&temp_path);
        return Err(format!("Impossibile finalizzare il file: {err}"));
    }

    let relative_path = format!("Documents/{VAULT_FOLDER}/");
    Ok(SaveResult {
        display_name,
        relative_path,
        size: bytes.len() as u64,
        path: target.to_string_lossy().to_string(),
        uri: String::new(),
    })
}

#[tauri::command]
fn list_documents(app: tauri::AppHandle) -> Result<Vec<ListedFile>, String> {
    let dir = documents_vault_dir(&app)?;
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let entries = fs::read_dir(&dir)
        .map_err(|_| "Impossibile leggere la cartella Documenti.".to_string())?;
    let mut files = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(metadata) = entry.metadata() else { continue };
        if !metadata.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if name.starts_with('.') {
            continue;
        }
        let mtime = metadata
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        files.push(ListedFile {
            name: name.to_string(),
            size: metadata.len(),
            mtime,
        });
    }
    files.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(files)
}

#[tauri::command]
fn delete_document(app: tauri::AppHandle, filename: String) -> Result<(), String> {
    let name = filename.trim();
    if !is_auto_backup_filename(name) {
        return Err("Eliminazione consentita solo per i backup automatici.".to_string());
    }
    let dir = documents_vault_dir(&app)?;
    let target = dir.join(name);
    if !target.is_file() {
        return Err("File non trovato o già eliminato.".to_string());
    }
    fs::remove_file(&target).map_err(|_| "Impossibile eliminare il file.".to_string())
}

#[tauri::command]
fn open_documents_folder(app: tauri::AppHandle) -> Result<(), String> {
    let dir = ensure_vault_dir(&app)?;
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&dir)
            .spawn()
            .map_err(|_| "Impossibile aprire la cartella Documenti.".to_string())?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = dir;
    }
    Ok(())
}

#[tauri::command]
fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            save_to_documents,
            list_documents,
            delete_document,
            open_documents_folder,
            app_version
        ])
        .run(tauri::generate_context!())
        .expect("error while running Sentinel Wealth");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn auto_backup_names_are_validated_strictly() {
        assert!(is_auto_backup_filename(
            "sentinel-wealth-auto-2026-12-27_090507.vault"
        ));
        assert!(is_auto_backup_filename(
            "sentinel-investimenti-auto-2026-12-27_090507 (2).json"
        ));
        assert!(!is_auto_backup_filename(
            "sentinel-wealth-2026-12-27_090507.vault"
        ));
        assert!(!is_auto_backup_filename(
            "sentinel-wealth-auto-2026-12-27_090507.json"
        ));
        assert!(!is_auto_backup_filename(
            "sentinel-wealth-auto-2026-13-27_090507.vault"
        ));
        assert!(!is_auto_backup_filename("../sentinel-wealth-auto-2026-12-27_090507.vault"));
    }

    #[test]
    fn filenames_are_sanitized_without_path_traversal() {
        assert_eq!(sanitize_filename("mio-backup.vault"), "mio-backup.vault");
        assert_eq!(sanitize_filename("../malevolo"), ".._malevolo");
        assert_eq!(sanitize_filename(""), "sentinel-wealth-export.vault");
        assert_eq!(sanitize_filename(".."), "sentinel-wealth-export.vault");
    }
}
