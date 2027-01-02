//! 자동 업데이트. GitHub에 올린 새 버전을 찾아 서명을 확인하고 설치한다. 설치할지는 화면이 묻는다.

use std::{sync::Mutex, time::Duration};

use tauri::{AppHandle, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Default)]
pub struct Found(Mutex<Option<Update>>);

/// 새 버전의 번호. 없으면 None
#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<String>, String> {
    let text = |error: tauri_plugin_updater::Error| error.to_string();
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(15))
        // 다시 켤 때 처음에 받은 파일 이름까지 넘기면 그 파일이 또 열리므로 켜기만 한다. 탭은 임시 저장에서 돌아온다.
        .restart_after_install(false)
        .installer_arg("/R")
        .build()
        .map_err(text)?;
    let update = updater.check().await.map_err(text)?;
    let version = update.as_ref().map(|update| update.version.clone());
    *app.state::<Found>().0.lock().unwrap() = update;
    Ok(version)
}

/// 성공하면 설치 프로그램이 이어받고 앱은 바로 꺼진다. 서명이 맞지 않으면 설치하지 않는다.
#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    let update = app.state::<Found>().0.lock().unwrap().clone();
    let Some(mut update) = update else { return Err("새 버전이 없습니다".into()) };
    update.timeout = Some(Duration::from_secs(600));
    update.download_and_install(|_, _| {}, || {}).await.map_err(|error| error.to_string())
}
