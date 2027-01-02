//! 파일 열기와 저장. 화면은 사용자가 창에서 고른 파일(과 최근 문서)만 읽고 쓸 수 있다.

use std::{
    fs::{self, File},
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
    sync::Mutex,
    time::UNIX_EPOCH,
};

use percent_encoding::percent_decode_str;
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Manager,
};
use tauri_plugin_dialog::DialogExt;

/// 다시 열 수 있게 기억하는 파일의 수. 메뉴에는 앞의 것만 보여준다.
const MAX_KNOWN: usize = 50;
const DOCUMENTS: &[&str] = &["html", "htm", "docx", "md", "markdown"];

/// 사용자가 고른 파일. 최근 것이 앞에 온다.
#[derive(Default)]
pub struct Known {
    /// 다음에 켤 때도 남는 최근 문서
    recent: Mutex<Vec<String>>,
    /// 이번에만 쓰는 파일 (내보내기)
    once: Mutex<Vec<String>>,
    /// 탐색기에서 열라고 했지만 화면이 아직 가져가지 않은 파일
    waiting: Mutex<Vec<String>>,
}

fn same(a: &str, b: &str) -> bool {
    a.to_lowercase() == b.to_lowercase()
}

impl Known {
    pub fn load(app: &AppHandle) -> Self {
        let recent = list_file(app)
            .and_then(|file| fs::read(file).ok())
            .and_then(|data| serde_json::from_slice(&data).ok())
            .unwrap_or_default();
        Self { recent: Mutex::new(recent), once: Mutex::default(), waiting: Mutex::default() }
    }

    pub fn recent(&self) -> Vec<String> {
        self.recent.lock().unwrap().clone()
    }

    fn check(&self, path: &str) -> Result<(), String> {
        let has = |list: &Mutex<Vec<String>>| list.lock().unwrap().iter().any(|known| same(known, path));
        if has(&self.recent) || has(&self.once) {
            Ok(())
        } else {
            Err("not-allowed".into())
        }
    }

    /// 탐색기에서 더블클릭했거나 명령줄에 적은 파일. 하나라도 있으면 true
    pub fn receive(&self, arguments: impl IntoIterator<Item = String>, folder: &Path) -> bool {
        let paths = documents_in(arguments, folder);
        self.once.lock().unwrap().extend(paths.iter().cloned());
        let has_any = !paths.is_empty();
        self.waiting.lock().unwrap().extend(paths);
        has_any
    }

    fn update(&self, app: &AppHandle, change: impl FnOnce(&mut Vec<String>)) {
        let list = {
            let mut list = self.recent.lock().unwrap();
            change(&mut list);
            list.truncate(MAX_KNOWN);
            list.clone()
        };
        // 최근 문서를 남기지 못해도 지금 하는 일은 계속한다.
        if let Some(file) = list_file(app) {
            let saved = file.parent().map_or(Ok(()), fs::create_dir_all).and_then(|_| fs::write(&file, serde_json::to_vec(&list).unwrap_or_default()));
            if let Err(error) = saved {
                eprintln!("최근 문서를 남기지 못했습니다: {error}");
            }
        }
        crate::menu::show_recent(app, &list);
    }

    fn remember(&self, app: &AppHandle, path: &str) {
        self.update(app, |list| {
            list.retain(|known| !same(known, path));
            list.insert(0, path.into());
        });
    }
}

fn list_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|dir| dir.join("recent.json"))
}

fn documents_in(arguments: impl IntoIterator<Item = String>, folder: &Path) -> Vec<String> {
    arguments
        .into_iter()
        .map(|argument| folder.join(argument))
        .filter(|path| path.extension().is_some_and(|found| DOCUMENTS.iter().any(|extension| found.eq_ignore_ascii_case(extension))) && path.is_file())
        .map(|path| path.to_string_lossy().into_owned())
        .collect()
}

/// 탐색기에서 열라고 한 파일을 한 번만 돌려준다.
#[tauri::command]
pub async fn take_waiting(app: AppHandle) -> Vec<String> {
    std::mem::take(&mut *app.state::<Known>().waiting.lock().unwrap())
}

/// 다른 프로그램이 파일을 고쳤는지 비교할 값. 파일이 없으면 None
fn stamp_of(path: &Path) -> Result<Option<String>, String> {
    match fs::metadata(path) {
        Ok(meta) => {
            let time = meta.modified().ok().and_then(|time| time.duration_since(UNIX_EPOCH).ok()).map_or(0, |time| time.as_nanos());
            Ok(Some(format!("{time}-{}", meta.len())))
        }
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

/// 중간에 꺼져도 원래 파일이 깨지지 않도록 옆에 다 쓴 뒤 바꾼다.
fn replace_file(path: &Path, data: &[u8]) -> std::io::Result<()> {
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    let temp = path.with_file_name(format!("~{name}.{}.tmp", std::process::id()));
    let result = File::create(&temp)
        .and_then(|mut file| file.write_all(data).and_then(|_| file.sync_all()))
        .and_then(|_| fs::rename(&temp, path));
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result
}

/// 열 문서나 넣을 이미지를 고른다. 취소하면 빈 목록
#[tauri::command]
pub async fn pick_open(app: AppHandle, kind: String) -> Vec<String> {
    let (title, label, extensions): (_, _, &[&str]) = match kind.as_str() {
        "image" => ("이미지 넣기", "이미지", &["png", "jpg", "jpeg", "gif", "webp"]),
        _ => ("열기", "문서", DOCUMENTS),
    };
    let mut dialog = app.dialog().file().set_title(title).add_filter(label, extensions);
    if let Some(window) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&window);
    }
    let picked = dialog.blocking_pick_files().unwrap_or_default();
    let paths: Vec<String> = picked.into_iter().filter_map(|file| file.into_path().ok()).map(|path| path.to_string_lossy().into_owned()).collect();
    app.state::<Known>().once.lock().unwrap().extend(paths.iter().cloned());
    paths
}

/// 저장할 곳을 고른다. 이미 있는 파일을 고르면 Windows가 덮어쓸지 묻는다. 취소하면 None
#[tauri::command]
pub async fn pick_save(app: AppHandle, name: String, kind: String) -> Result<Option<String>, String> {
    let (title, label, extensions): (_, _, &[&str]) = match kind.as_str() {
        "docx" => ("Word 파일로 내보내기", "Word 문서", &["docx"]),
        "pdf" => ("PDF로 저장", "PDF 문서", &["pdf"]),
        _ => ("다른 이름으로 저장", "Neo Editor 문서 (HTML)", &["html", "htm"]),
    };
    let mut dialog = app.dialog().file().set_title(title).add_filter(label, extensions).set_file_name(format!("{name}.{}", extensions[0]));
    if let Some(window) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&window);
    }
    let Some(mut path) = dialog.blocking_save_file().and_then(|file| file.into_path().ok()) else {
        return Ok(None);
    };
    let has_extension = path.extension().is_some_and(|found| extensions.iter().any(|extension| found.eq_ignore_ascii_case(extension)));
    if !has_extension {
        let mut full = path.into_os_string();
        full.push(format!(".{}", extensions[0]));
        path = full.into();
        // 덮어쓸지 물은 이름과 달라졌다.
        if path.exists() {
            return Err("exists".into());
        }
    }
    let path = path.to_string_lossy().into_owned();
    app.state::<Known>().once.lock().unwrap().push(path.clone());
    Ok(Some(path))
}

#[tauri::command]
pub async fn read_file(app: AppHandle, path: String) -> Result<Response, String> {
    app.state::<Known>().check(&path)?;
    fs::read(&path).map(Response::new).map_err(|error| if error.kind() == ErrorKind::NotFound { "not-found".into() } else { error.to_string() })
}

#[tauri::command]
pub async fn file_stamp(app: AppHandle, path: String) -> Result<Option<String>, String> {
    app.state::<Known>().check(&path)?;
    stamp_of(Path::new(&path))
}

/// 경로는 헤더로, 내용은 그대로 받는다. 큰 글을 JSON으로 바꾸면 느리다.
pub fn path_and_data<'a>(app: &AppHandle, request: &'a Request<'_>) -> Result<(PathBuf, &'a [u8]), String> {
    let header = request.headers().get("path").and_then(|value| value.to_str().ok()).ok_or("no-path")?;
    let path = percent_decode_str(header).decode_utf8().map_err(|error| error.to_string())?.into_owned();
    app.state::<Known>().check(&path)?;
    match request.body() {
        InvokeBody::Raw(data) => Ok((path.into(), data)),
        _ => Err("no-body".into()),
    }
}

/// expected를 주었는데 지금 파일이 그와 다르면 쓰지 않고 'changed'를 돌려준다.
#[tauri::command]
pub async fn write_file(app: AppHandle, request: Request<'_>) -> Result<Option<String>, String> {
    let (path, data) = path_and_data(&app, &request)?;
    let path = path.as_path();
    let expected = request.headers().get("expected").and_then(|value| value.to_str().ok());
    if let (Some(expected), Some(now)) = (expected, stamp_of(path)?) {
        if expected != now {
            return Err("changed".into());
        }
    }
    replace_file(path, data).map_err(|error| error.to_string())?;
    stamp_of(path)
}

#[tauri::command]
pub async fn add_recent(app: AppHandle, path: String) -> Result<(), String> {
    let known = app.state::<Known>();
    known.check(&path)?;
    known.remember(&app, &path);
    Ok(())
}

#[tauri::command]
pub async fn remove_recent(app: AppHandle, path: String) {
    app.state::<Known>().update(&app, |list| list.retain(|known| !same(known, &path)));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("neo-editor-{name}-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn replaces_without_leaving_temp_files() {
        let dir = folder("replace");
        let file = dir.join("보고서.html");
        assert_eq!(stamp_of(&file).unwrap(), None);
        replace_file(&file, "처음".as_bytes()).unwrap();
        let first = stamp_of(&file).unwrap();
        replace_file(&file, "고친 글".as_bytes()).unwrap();
        assert_eq!(fs::read_to_string(&file).unwrap(), "고친 글");
        assert_ne!(stamp_of(&file).unwrap(), first);
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn keeps_the_original_when_writing_fails() {
        let dir = folder("fail");
        let file = dir.join("읽기 전용.html");
        fs::write(&file, "원본").unwrap();
        let mut permissions = fs::metadata(&file).unwrap().permissions();
        permissions.set_readonly(true);
        fs::set_permissions(&file, permissions.clone()).unwrap();
        let result = replace_file(&file, b"new");
        #[allow(clippy::permissions_set_readonly_false)]
        permissions.set_readonly(false);
        fs::set_permissions(&file, permissions).unwrap();
        assert!(result.is_err());
        assert_eq!(fs::read_to_string(&file).unwrap(), "원본");
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn takes_only_existing_documents_from_arguments() {
        let dir = folder("arguments");
        fs::write(dir.join("내 글 1.HTML"), "글").unwrap();
        fs::write(dir.join("program.exe"), "x").unwrap();
        let full = dir.join("내 글 1.HTML").to_string_lossy().into_owned();
        let arguments = ["--flag", "내 글 1.HTML", &full, "없음.html", "program.exe"].map(String::from);
        assert_eq!(documents_in(arguments, &dir), [full.clone(), full]);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn allows_only_chosen_files() {
        let known = Known::default();
        known.once.lock().unwrap().push("C:\\글\\A.html".into());
        assert!(known.check("c:\\글\\a.HTML").is_ok());
        assert!(known.check("C:\\글\\B.html").is_err());
    }
}
