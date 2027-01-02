# Neo Editor

나모 크로스에디터와 비슷한 웹 오피스 에디터를 **라이브러리**로 만드는 프로젝트.
표와 이미지를 편집하고, HTML로 저장하며, 메일로 보낼 수 있어야 한다.

## 현재 상태

- 로드맵 0~6단계 구현 완료 (2026-12-26). 원격은 GitHub 공개 저장소 `SimonKOC/neo-editor`. npm에 배포하지 않음
- 사용자와 함께 할 확인: 실제 한글 키보드 입력, Word/Excel/한글에서 실제 복사/붙여넣기, 메일 프로그램과 Gmail/Outlook/네이버 수신 화면
- 사용자가 정할 것: 저작권자 표기, 배포 전 npm `neo-editor` 조직과 상표 확인
- Windows 프로그램(`apps/desktop`, Tauri)은 5단계(자동 업데이트, 라이선스 고지)까지 됨 (2027-01-02). GitHub에 첫 버전 올리기가 남았고 코드 서명은 하지 않음. 단계는 `doc/04-roadmap.md`
- 만들지 않은 기능은 `doc/01-features.md`에 있음

## 명령

pnpm은 전역 설치하지 않고 corepack으로 실행한다. 현재 corepack이 pnpm 12를 실행하지 못해 10으로 고정했다.

- `corepack pnpm install`
- `corepack pnpm dev`: 데모 페이지
- `corepack pnpm build`: `packages/ui/dist/neo-editor.js` 생성. `examples/script-tag.html`에서 사용
- `corepack pnpm check:packages`: 배포 형태로 묶어 임시 프로젝트에 설치해 확인. `dist`를 다시 만드므로 e2e와 동시에 실행하지 않는다
- `corepack pnpm guide:images`: 사용 매뉴얼의 그림을 모두 다시 찍는다
- `corepack pnpm collab`: 공동 편집 예제 서버 (e2e도 5190 포트로 사용)
- `corepack pnpm --filter @neo-editor/desktop dev`: Windows 프로그램을 개발용으로 실행. Rust와 Visual Studio C++ 빌드 도구가 필요
- `corepack pnpm --filter @neo-editor/desktop build`: `apps/desktop/src-tauri/target/release/NeoEditor.exe` 생성. 시험할 때는 `exec tauri build --debug --no-bundle`이 훨씬 빠르다
- `corepack pnpm --filter @neo-editor/desktop run bundle`: 설치 파일을 `apps/desktop/src-tauri/target/release/bundle/nsis/`에 생성
- `corepack pnpm --filter @neo-editor/desktop run release`: 서명한 설치 파일과 `latest.json`을 `apps/desktop/release/`에 생성. 서명 키가 필요. 배포 순서는 `doc/02-architecture.md`
- `apps/desktop/src-tauri`에서 `cargo test`: 파일 저장 코드의 테스트
- `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm e2e` (e2e는 라이브러리와 데모를 빌드한 뒤 설치된 Chrome으로 실행. 서로 독립적이라 동시에 실행 가능)

## 문서

작업 전에 관련 문서를 읽을 것.

- `doc/01-features.md`: 기능 리스트와 우선순위
- `doc/02-architecture.md`: 기술 선택, 패키지 구조, 공개 API, HTML 규칙, 보안
- `doc/03-email.md`: 메일용 HTML 변환과 발송
- `doc/04-roadmap.md`: 단계별 작업과 완료 기준
- `doc/05-decisions.md`: 결정된 것, 가정한 것, 미결 사항
- `doc/06-manual.md`: 개발자 매뉴얼 (적용 방법, 서버 연결, 옵션, 메서드)
- `doc/07-user-guide.md`: 글을 쓰는 사람용 사용 매뉴얼. 화면 사용법은 여기에만 적는다. 그림은 `doc/images/guide/`에 있다

## 지켜야 할 원칙

- 이 폴더가 프로젝트 루트. 별도의 하위 프로젝트 폴더를 만들지 않는다.
- 기존 나모 문서 호환은 범위 밖이다.
- `core`는 UI에 의존하지 않고, `core`와 `ui`는 React/Vue에 의존하지 않는다.
- 저장용 HTML과 메일용 HTML은 분리한다.
- 외부에 배포할 수 있는 라이선스의 패키지만 쓴다. 추가할 때 라이선스를 확인한다.
- 기능을 추가하거나 바꾸면 같은 작업에서 매뉴얼을 고친다. 화면에서 보이는 변화는 `doc/07-user-guide.md`에, 옵션과 메서드, 서버 연결은 `doc/06-manual.md`에 적는다. 두 문서에 같은 설명을 되풀이하지 않는다. 화면 모양이 바뀌면 그림을 다시 찍는다. 빠진 옵션, 메서드, 도구 이름은 `packages/ui/test/manual.test.ts`가 잡는다.
- 설계가 바뀌면 `doc/`의 해당 문서와 `05-decisions.md`를 함께 고친다.
