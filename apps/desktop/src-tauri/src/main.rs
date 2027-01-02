// 배포용에서는 콘솔 창을 띄우지 않는다.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;
mod menu;
mod pdf;
mod update;

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{webview::NewWindowResponse, AppHandle, Emitter, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_opener::OpenerExt;

/// 앱이 가진 화면의 주소인지. 배포용은 tauri.localhost, 개발 중에는 Vite 서버다.
fn is_app_url(url: &Url) -> bool {
    url.scheme() == "http"
        && (url.host_str() == Some("tauri.localhost")
            || (cfg!(debug_assertions) && url.host_str() == Some("127.0.0.1") && url.port() == Some(5180)))
}

/// 글 속의 링크는 앱 창이 아니라 기본 브라우저나 메일 프로그램에서 연다.
fn open_outside(app: &AppHandle, url: &Url) {
    if matches!(url.scheme(), "http" | "https" | "mailto") {
        if let Err(error) = app.opener().open_url(url.as_str(), None::<&str>) {
            eprintln!("링크를 열지 못했습니다: {error}");
        }
    }
}

/// 화면이 닫기 전에 저장할지 물을 준비가 되었는지. 화면을 띄우지 못했을 때는 바로 닫혀야 한다.
#[derive(Default)]
struct AsksBeforeClose(AtomicBool);

#[tauri::command]
fn ask_before_close(app: AppHandle) {
    app.state::<AsksBeforeClose>().0.store(true, Ordering::Relaxed);
}

#[tauri::command]
fn close_window(window: WebviewWindow) -> Result<(), String> {
    window.destroy().map_err(|error| error.to_string())
}

#[tauri::command]
fn set_title(window: WebviewWindow, title: String) -> Result<(), String> {
    window.set_title(&title).map_err(|error| error.to_string())
}

#[tauri::command]
fn set_zoom(window: WebviewWindow, factor: f64) -> Result<(), String> {
    window.set_zoom(factor.clamp(0.5, 3.0)).map_err(|error| error.to_string())
}

/// 새로고침(F5)이나 내려받기 목록(Ctrl+J) 같은 브라우저의 단축키를 끈다. 복사와 붙여넣기는 그대로다.
fn disable_browser_keys(window: &WebviewWindow) -> tauri::Result<()> {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3;
    use windows::core::Interface;
    window.with_webview(|webview| {
        let result = unsafe { webview.controller().CoreWebView2().and_then(|core| core.Settings()).and_then(|settings| settings.cast::<ICoreWebView2Settings3>()).and_then(|settings| settings.SetAreBrowserAcceleratorKeysEnabled(false)) };
        if let Err(error) = result {
            eprintln!("브라우저 단축키를 끄지 못했습니다: {error}");
        }
    })
}

fn main() {
    tauri::Builder::default()
        // 두 번 켜면 같은 임시 저장을 함께 쓰게 되므로 이미 켜진 창을 보여준다. 가장 먼저 등록해야 한다.
        .plugin(tauri_plugin_single_instance::init(|app, arguments, folder| {
            if app.state::<files::Known>().receive(arguments.into_iter().skip(1), folder.as_ref()) {
                let _ = app.emit("menu", "waiting");
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AsksBeforeClose::default())
        .manage(pdf::Page::default())
        .manage(update::Found::default())
        .register_uri_scheme_protocol(pdf::SCHEME, pdf::serve)
        .invoke_handler(tauri::generate_handler![
            ask_before_close,
            close_window,
            set_title,
            files::pick_open,
            files::pick_save,
            files::read_file,
            files::file_stamp,
            files::write_file,
            files::take_waiting,
            files::add_recent,
            files::remove_recent,
            pdf::save_pdf,
            set_zoom,
            update::check_update,
            update::install_update,
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" && window.state::<AsksBeforeClose>().0.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.emit("menu", "exit");
                }
            }
        })
        .setup(|app| {
            let known = files::Known::load(app.handle());
            let menu = menu::create(app.handle(), &known.recent())?;
            let arguments = std::env::args_os().skip(1).map(|argument| argument.to_string_lossy().into_owned());
            known.receive(arguments, &std::env::current_dir().unwrap_or_default());
            app.manage(known);
            let (navigate, popup) = (app.handle().clone(), app.handle().clone());
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("Neo Editor")
                .inner_size(1200.0, 850.0)
                .min_inner_size(480.0, 400.0)
                .center()
                .menu(menu)
                // 켜 두면 Tauri가 끌어 놓기를 가로채 본문에 이미지를 놓을 수 없다.
                .disable_drag_drop_handler()
                .on_navigation(move |url| {
                    let inside = is_app_url(url);
                    if !inside {
                        open_outside(&navigate, url);
                    }
                    inside
                })
                .on_new_window(move |url, _| {
                    open_outside(&popup, &url);
                    NewWindowResponse::Deny
                })
                .build()?;
            disable_browser_keys(&window)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Neo Editor를 시작하지 못했습니다");
}
