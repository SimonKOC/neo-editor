//! 인쇄용 글을 보이지 않는 창에 띄워 PDF로 저장한다.

use std::{
    fs,
    sync::{mpsc, Mutex},
    time::Duration,
};

use tauri::{http, ipc::Request, webview::PageLoadEvent, AppHandle, Manager, UriSchemeContext, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Wry};
use webview2_com::{
    Microsoft::Web::WebView2::Win32::{ICoreWebView2Environment6, ICoreWebView2_7},
    PrintToPdfCompletedHandler,
};
use windows::core::{Interface, HSTRING};

pub const SCHEME: &str = "print";
const LABEL: &str = "pdf";
/// A4와 여백 15mm. 단위는 인치
const WIDTH: f64 = 8.27;
const HEIGHT: f64 = 11.69;
const MARGIN: f64 = 0.59;

/// 지금 PDF로 만드는 글
#[derive(Default)]
pub struct Page(Mutex<Vec<u8>>);

/// 글은 길이 제한이 없는 전용 주소로 보여준다. 스크립트는 실행하지 않는다.
pub fn serve(context: UriSchemeContext<'_, Wry>, _: http::Request<Vec<u8>>) -> http::Response<Vec<u8>> {
    // 다른 창에서는 읽을 수 없다.
    let body = if context.webview_label() == LABEL { context.app_handle().state::<Page>().0.lock().unwrap().clone() } else { Vec::new() };
    http::Response::builder()
        .header("Content-Type", "text/html; charset=utf-8")
        .header("Content-Security-Policy", "default-src 'none'; img-src data: http: https:; style-src 'unsafe-inline'; font-src data:")
        .body(body)
        .unwrap()
}

fn print(window: &WebviewWindow, file: HSTRING, done: mpsc::Sender<Result<(), String>>) -> tauri::Result<()> {
    window.with_webview(move |webview| {
        let sender = done.clone();
        let start = || -> windows::core::Result<()> {
            unsafe {
                let core: ICoreWebView2_7 = webview.controller().CoreWebView2()?.cast()?;
                let settings = webview.environment().cast::<ICoreWebView2Environment6>()?.CreatePrintSettings()?;
                settings.SetPageWidth(WIDTH)?;
                settings.SetPageHeight(HEIGHT)?;
                settings.SetMarginTop(MARGIN)?;
                settings.SetMarginBottom(MARGIN)?;
                settings.SetMarginLeft(MARGIN)?;
                settings.SetMarginRight(MARGIN)?;
                settings.SetShouldPrintBackgrounds(true)?;
                settings.SetShouldPrintHeaderAndFooter(false)?;
                let handler = PrintToPdfCompletedHandler::create(Box::new(move |result, is_done| {
                    let _ = sender.send(match result {
                        Ok(()) if is_done => Ok(()),
                        Ok(()) => Err("PDF를 만들지 못했습니다.".into()),
                        Err(error) => Err(error.to_string()),
                    });
                    Ok(())
                }));
                core.PrintToPdf(&file, &settings, &handler)
            }
        };
        if let Err(error) = start() {
            let _ = done.send(Err(error.to_string()));
        }
    })
}

#[tauri::command]
pub async fn save_pdf(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let (path, html) = crate::files::path_and_data(&app, &request)?;
    *app.state::<Page>().0.lock().unwrap() = html.to_vec();
    // 다 만든 뒤에 옮겨, 실패해도 원래 있던 파일이 남는다.
    let temp = path.with_file_name(format!("~neo-editor-{}.pdf", std::process::id()));
    let (done, result) = mpsc::channel();
    let file = HSTRING::from(temp.as_os_str());
    let address = format!("{SCHEME}://localhost/").parse().map_err(|_| "address")?;
    let window = WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::CustomProtocol(address))
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .disable_javascript()
        .on_navigation(|url| url.host_str() == Some("print.localhost"))
        .on_page_load(move |window, payload| {
            if payload.event() == PageLoadEvent::Finished {
                if let Err(error) = print(&window, file.clone(), done.clone()) {
                    let _ = done.send(Err(error.to_string()));
                }
            }
        })
        .build()
        .map_err(|error| error.to_string())?;
    // 인터넷의 이미지를 받지 못하면 오래 걸릴 수 있다.
    let result = tauri::async_runtime::spawn_blocking(move || result.recv_timeout(Duration::from_secs(90)))
        .await
        .map_err(|error| error.to_string())
        .and_then(|result| result.unwrap_or_else(|_| Err("시간이 너무 오래 걸려 그만두었습니다.".into())));
    let _ = window.destroy();
    app.state::<Page>().0.lock().unwrap().clear();
    let result = result.and_then(|_| fs::rename(&temp, &path).map_err(|error| error.to_string()));
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result
}
