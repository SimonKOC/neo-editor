//! 메뉴. 고른 항목의 이름을 화면에 알리고, 할 일은 화면(src/main.ts)이 정한다.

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
            &item(app, "export-pdf", "PDF로 저장(&D)...")?,
            &line()?,
            &item(app, "print", "인쇄(&P)...\tCtrl+P")?,
            &line()?,
            &item(app, "close-tab", "탭 닫기(&C)\tCtrl+W")?,
            &item(app, "exit", "끝내기(&X)\tAlt+F4")?,
        ],
    )?;
    // 실행 취소부터 모두 선택까지는 지금 커서가 있는 칸에 그 키를 눌러 준다. 키 이름은 저절로 붙는다.
    let edit = Submenu::with_items(
        app,
        "편집(&E)",
        true,
        &[
            &PredefinedMenuItem::undo(app, Some("실행 취소(&U)"))?,
            &PredefinedMenuItem::redo(app, Some("다시 실행(&R)"))?,
            &line()?,
            &PredefinedMenuItem::cut(app, Some("잘라내기(&T)"))?,
            &PredefinedMenuItem::copy(app, Some("복사(&C)"))?,
            &PredefinedMenuItem::paste(app, Some("붙여넣기(&P)"))?,
            &PredefinedMenuItem::select_all(app, Some("모두 선택(&A)"))?,
            &line()?,
            &item(app, "tool:find", "찾기/바꾸기(&F)...\tCtrl+F")?,
        ],
    )?;
    let insert = Submenu::with_items(
        app,
        "삽입(&I)",
        true,
        &[
            &item(app, "image", "이미지(&P)...")?,
            &item(app, "tool:table", "표(&T)...")?,
            &item(app, "tool:link", "링크(&L)...\tCtrl+K")?,
            &item(app, "tool:video", "동영상(&V)...")?,
            &line()?,
            &item(app, "tool:symbol", "특수문자(&S)...")?,
            &item(app, "tool:hr", "가로줄(&H)")?,
            &item(app, "tool:footnote", "각주(&F)...")?,
            &item(app, "tool:toc", "목차(&C)")?,
            &line()?,
            &item(app, "tool:template", "템플릿(&M)...")?,
            &item(app, "tool:signature", "서명(&G)...")?,
            &item(app, "tool:ocr", "글자 읽기(&O)...")?,
        ],
    )?;
    let format = Submenu::with_items(
        app,
        "서식(&O)",
        true,
        &[
            &item(app, "tool:bold", "굵게(&B)\tCtrl+B")?,
            &item(app, "tool:italic", "기울임(&I)\tCtrl+I")?,
            &item(app, "tool:underline", "밑줄(&U)\tCtrl+U")?,
            &item(app, "tool:strike", "취소선(&S)\tCtrl+Shift+S")?,
            &item(app, "tool:clear", "서식 지우기(&C)")?,
            &line()?,
            &item(app, "tool:alignLeft", "왼쪽 맞춤(&L)\tCtrl+L")?,
            &item(app, "tool:alignCenter", "가운데 맞춤(&E)\tCtrl+E")?,
            &item(app, "tool:alignRight", "오른쪽 맞춤(&R)\tCtrl+R")?,
            &item(app, "tool:alignJustify", "양쪽 맞춤(&J)\tCtrl+J")?,
            &line()?,
            &item(app, "tool:bulletList", "글머리 기호(&D)")?,
            &item(app, "tool:orderedList", "번호 매기기(&N)")?,
            &item(app, "tool:indent", "들여쓰기(&T)\tCtrl+]")?,
            &item(app, "tool:outdent", "내어쓰기(&O)\tCtrl+[")?,
        ],
    )?;
    let view = Submenu::with_items(
        app,
        "보기(&V)",
        true,
        &[
            &item(app, "view-edit", "편집(&E)")?,
            &item(app, "view-source", "HTML(&H)")?,
            &item(app, "view-preview", "미리보기(&P)")?,
            &line()?,
            &item(app, "toolbar", "툴바 접기/펴기(&T)")?,
            &line()?,
            &item(app, "zoom-in", "확대(&I)\tCtrl++")?,
            &item(app, "zoom-out", "축소(&O)\tCtrl+-")?,
            &item(app, "zoom-reset", "원래 크기(&0)\tCtrl+0")?,
            &line()?,
            &item(app, "next-tab", "다음 탭(&N)\tCtrl+Tab")?,
            &item(app, "previous-tab", "이전 탭(&B)\tCtrl+Shift+Tab")?,
        ],
    )?;
    let help = Submenu::with_items(
        app,
        "도움말(&H)",
        true,
        &[
            &item(app, "update", "업데이트 확인(&U)...")?,
            &line()?,
            &item(app, "licenses", "오픈소스 라이선스(&L)...")?,
            &item(app, "about", "Neo Editor 정보(&A)...")?,
        ],
    )?;
    app.manage(RecentMenu(recent_menu));
    show_recent(app, recent);
    app.on_menu_event(|app, event| {
        let _ = app.emit("menu", event.id().as_ref());
    });
    Menu::with_items(app, &[&file, &edit, &insert, &format, &view, &help])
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
