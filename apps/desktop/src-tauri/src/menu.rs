//! 파일 메뉴. 고른 항목의 이름을 화면에 알리고, 할 일은 화면(src/main.ts)이 정한다.

use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem, Submenu},
    AppHandle, Emitter, Manager, Wry,
};

const MAX_RECENT: usize = 10;

struct RecentMenu(Submenu<Wry>);

/// 단축키는 글자로만 보여준다. 누르는 것은 화면이 받아야 편집 중에도 한 번만 실행된다.
fn item(app: &AppHandle, id: &str, label: &str) -> tauri::Result<MenuItem<Wry>> {
    MenuItem::with_id(app, id, label, true, None::<&str>)
}

pub fn create(app: &AppHandle, recent: &[String]) -> tauri::Result<Menu<Wry>> {
    let recent_menu = Submenu::new(app, "최근 문서(&R)", true)?;
    let line = || PredefinedMenuItem::separator(app);
    let file = Submenu::with_items(
        app,
        "파일(&F)",
        true,
        &[
            &item(app, "new", "새 글(&N)\tCtrl+N")?,
            &item(app, "open", "열기(&O)...\tCtrl+O")?,
            &recent_menu,
            &line()?,
            &item(app, "save", "저장(&S)\tCtrl+S")?,
            &item(app, "save-as", "다른 이름으로 저장(&A)...\tF12")?,
            &item(app, "export-docx", "Word 파일로 내보내기(&W)...")?,
            &line()?,
            &item(app, "close-tab", "탭 닫기(&C)\tCtrl+W")?,
            &item(app, "exit", "끝내기(&X)\tAlt+F4")?,
        ],
    )?;
    app.manage(RecentMenu(recent_menu));
    show_recent(app, recent);
    app.on_menu_event(|app, event| {
        let _ = app.emit("menu", event.id().as_ref());
    });
    Menu::with_items(app, &[&file])
}

pub fn show_recent(app: &AppHandle, recent: &[String]) {
    let Some(menu) = app.try_state::<RecentMenu>() else { return };
    let fill = || -> tauri::Result<()> {
        while menu.0.remove_at(0)?.is_some() {}
        for (index, path) in recent.iter().take(MAX_RECENT).enumerate() {
            // &는 메뉴에서 밑줄을 뜻하므로 두 번 적는다.
            let label = format!("&{} {}", (index + 1) % 10, path.replace('&', "&&"));
            menu.0.append(&item(app, &format!("recent:{path}"), &label)?)?;
        }
        if recent.is_empty() {
            menu.0.append(&MenuItem::new(app, "(없음)", false, None::<&str>)?)?;
        }
        Ok(())
    };
    if let Err(error) = fill() {
        eprintln!("최근 문서 메뉴를 바꾸지 못했습니다: {error}");
    }
}
