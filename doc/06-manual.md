# Neo Editor 사용 매뉴얼

그림으로 된 글쓰기 안내는 [사용 설명서](07-user-guide.md)에 있습니다. 기능별 세부 동작은 [화면 사용법](#화면-사용법)을, 페이지에 에디터를 넣는 개발자는 [페이지에 넣기](#페이지에-넣기)부터 보면 됩니다.

- **글쓰기:** [화면 사용법](#화면-사용법) · [단축키](#단축키)
- **적용:** [페이지에 넣기](#페이지에-넣기) · [본문 저장하고 불러오기](#본문-저장하고-불러오기) · [이미지 업로드](#이미지-업로드) · [파일 첨부](#파일-첨부) · [글자 읽기 연결](#글자-읽기-연결) · [Vue](#vue) · [React](#react)
- **설정:** [옵션](#옵션) · [메서드](#메서드) · [임시 저장](#임시-저장) · [이전 버전 저장](#이전-버전-저장) · [탭 만들기](#탭-만들기)
- **연동:** [Word 파일](#word-파일) · [공동 편집](#공동-편집) · [메일 보내기](#메일-보내기) · [메일 서버](#메일-서버)
- [자주 겪는 문제](#자주-겪는-문제)

## 화면 사용법

### 화면 구성

- **위쪽 툴바:** 서식과 삽입 도구입니다. 아이콘에 마우스를 올리면 이름이 나옵니다. 아랫줄은 표 도구이며 커서가 표 안에 있을 때 켜집니다.
- **글 탭:** 툴바의 `탭 추가`로 다른 글을 함께 열면 툴바 위에 나타납니다. [여러 글을 탭으로 열기](#여러-글을-탭으로-열기)
- **본문:** 글을 쓰는 흰색 영역입니다. 회색인 위쪽 툴바와 아래쪽 막대에는 글을 쓸 수 없습니다.
- **아래쪽 막대:** `편집`, `HTML`, `미리보기` 탭이 있습니다. 설정에 따라 글자 수와 임시 저장 시각도 나옵니다.

### 전체 화면

툴바 맨 오른쪽 위, 접기 버튼 옆의 `전체 화면`을 누르면 에디터가 창 전체로 커집니다. 다시 누르거나 `Esc`를 누르면 돌아옵니다. 툴바를 접거나 창 너비가 바뀌어도 같은 자리에 있습니다.

### 툴바 접기

툴바 오른쪽 위의 `∧`를 누르면 맨 윗줄만 남고, 둘째 줄부터와 표 도구는 접힙니다. 같은 자리의 `∨`를 누르면 다시 펼쳐집니다. 접은 줄의 마지막 도구 뒤에 있는 `더보기`(⋯)를 누르면 나머지 도구가 본문을 밀지 않고 그 위에 뜹니다. 본문을 누르거나 글을 쓰거나 `Esc`를 누르면 닫힙니다. 창 너비에 따라 맨 윗줄에 들어가는 도구가 달라집니다. 접은 동안에도 단축키는 그대로 쓸 수 있습니다.

### 크기 조절

- **높이:** 아래쪽 막대 가운데의 가로 손잡이를 위아래로 끕니다.
- **너비:** 아래쪽 막대 양쪽 끝의 세로 손잡이를 좌우로 끕니다. 왼쪽 손잡이는 왼쪽 끝만, 오른쪽 손잡이는 오른쪽 끝만 움직입니다. 페이지에서 에디터가 놓인 자리보다 넓어지지는 않습니다.

손잡이를 선택하고 화살표 키를 눌러도 되고, 두 번 누르면 처음 크기로 돌아갑니다.

### 글자와 문단

- **서식:** 글자를 선택하고 글꼴, 크기, 굵게, 글자색 등을 누릅니다. `서식 지우기`로 되돌립니다.
- **선택 메뉴:** 글자를 선택하면 바로 위나 아래에 작은 메뉴가 뜹니다. 글꼴, 크기, 굵게, 색, 링크 등을 툴바까지 가지 않고 바꿀 수 있습니다. 툴바를 접어도 모두 쓸 수 있고, `Esc`를 누르면 사라집니다.
- **글자 크기:** Word, 한글과 같은 pt 단위입니다. 다른 크기로 쓰인 글자에 커서를 두면 그 크기가 목록에 나옵니다. 크기나 글꼴, 문단 종류가 섞인 곳을 선택하면 목록이 비어 있고, 하나를 고르면 모두 그 값으로 바뀝니다.
- **글자색:** 색을 고르면 바로 바뀝니다. 색상 코드를 직접 입력했을 때는 `Enter`나 `적용`을 누릅니다. 글자 배경색과 셀 배경은 색을 고른 뒤 `적용`을 눌러야 바뀝니다.
- **문단 간격:** `문단 간격`에서 문단 위아래의 간격을 pt로 적고 `적용`이나 `Enter`를 누릅니다. 여러 문단을 선택하면 함께 바뀌고, 간격이 서로 다르면 칸이 비어 있습니다. `기본 간격`을 누르면 처음으로 돌아갑니다.
- **다단계 번호:** `다단계 번호`를 누르면 `1.`, `1.1.`, `1.1.1.`처럼 번호를 매깁니다. `Tab`으로 단계를 내리고 `Shift+Tab`으로 올립니다. 이미 있는 번호 목록에서 누르면 안쪽까지 함께 바뀌고, `번호 목록`을 누르면 보통 번호로 돌아갑니다. 메일에서는 번호를 글자로 적은 문단이 됩니다.
- **서식 복사:** 원하는 서식의 글자에 커서를 두고 `서식 복사`를 누른 뒤, 서식을 입힐 글자를 드래그하거나 누릅니다. 두 번 누르면 계속 쓸 수 있습니다.
- **내 PC 글꼴:** 글꼴 목록의 `내 PC 글꼴 불러오기…`를 고르고 권한을 허용합니다. PC용 Chrome과 Edge에서만 보입니다. 받는 사람에게 같은 글꼴이 없으면 다른 글꼴로 보입니다.

### 템플릿, 레이아웃, 목차, 서명

- **템플릿:** `템플릿`에서 견본을 보고 회의록, 주간 보고, 공지, 기안서, 업무 메일 중 하나를 고릅니다. 커서 자리에 들어가고 `Ctrl+Z`로 되돌릴 수 있습니다.
- **내 템플릿:** 글을 쓰고 `템플릿`에서 이름을 적은 뒤 `템플릿 추가`나 `Enter`를 누르면 글 전체가 `내 템플릿`에 들어갑니다. 댓글은 빼고 변경 기록은 적용한 내용으로 저장합니다. 이미 있는 이름은 쓸 수 없습니다. 견본의 휴지통 버튼을 누르고 `삭제`를 누르면 지워지며 되돌릴 수 없습니다. 기본 템플릿은 지울 수 없습니다. 기본으로 이 브라우저에만 저장되어 다른 PC에서는 보이지 않습니다. 서버를 연결하면 어디서나 보입니다.
- **레이아웃:** `레이아웃`에서 견본을 보고 2단, 3단, 제목과 2단, 왼쪽 메뉴, 오른쪽 메뉴, 머리글과 바닥글, 카드 3개, 카드 4개, 이미지와 글, 4단, 양쪽 메뉴, 이미지 카드, 비교, 숫자 강조, 큰 이미지와 3단, 일정, 프로필, 요금제, 질문과 답, 강조 상자, 단계 안내 중 하나를 고릅니다. 커서가 있는 문단이나 표 아래에(빈 문단이면 그 자리에) 본문 너비에 맞춰 들어갑니다. 테두리 없는 표이므로 표 도구로 열 너비와 배경을 바꾸고, 메일과 Word에서도 나란히 보입니다. 테두리 없는 칸은 표에 마우스를 올리면 점선으로 보이며, 점선은 저장되지 않습니다.
- **목차:** `목차`를 누르면 제목(제목 1~4)을 모은 목차가 커서 자리에 들어갑니다. 제목을 고치면 목차도 바뀌고, 누르면 그 제목으로 갑니다. Word로 저장하면 제목으로 가는 링크가 되고, 메일에서는 링크 없이 글자만 남습니다. Word 파일을 열 때 Word가 만든 목차는 쪽 번호 없는 이 목차로 바뀝니다.
- **서명:** 본문에 서명을 만들고 드래그해 선택한 뒤 `서명`에서 `선택한 내용을 서명으로 저장`을 누릅니다. 다음부터는 `서명 넣기`로 넣습니다. 따로 연결하지 않으면 이 브라우저에만 저장됩니다.
- **받는 사람 정보:** 사이트에서 설정했을 때만 보입니다. 이름을 고르면 `{이름}`이 들어가고, 메일을 보낼 때 받는 사람마다 다른 값으로 바뀝니다. 직접 `{이름}`이라고 적어도 됩니다.

### 표

- **넣기:** `표 넣기`를 누르고 크기를 고릅니다.
- **병합:** 셀을 드래그해 선택하고 `셀 병합`을 누릅니다.
- **분할:** 셀에 커서를 두고 `셀 분할`을 누른 뒤 열 수와 행 수를 적고 `적용`이나 `Enter`를 누릅니다. 20칸까지 나눌 수 있고, 내용은 첫 칸에 남습니다. 여러 셀을 선택하면 셀마다 나눕니다. 병합된 셀에는 병합하기 전의 칸 수가 들어 있어 그대로 적용하면 되돌아갑니다. 나눈 셀의 위아래나 양옆 셀은 크기가 바뀌지 않으며, HTML에서는 `colspan`이나 `rowspan`이 늘어납니다.
- **열 너비:** 열 경계를 끕니다.
- **옮기기:** `행·열 옮기기`에서 `행 위로`, `행 아래로`, `열 왼쪽으로`, `열 오른쪽으로`를 누릅니다. 창이 열려 있어 여러 번 누를 수 있습니다. 단축키는 `Alt+Shift+화살표`입니다. 셀을 드래그해 선택하면 여러 줄을 함께 옮깁니다. 병합된 셀은 나누지 않고 걸친 줄을 모두 옮깁니다. 배경과 크기는 따라가고, 병합이 없는 표의 테두리는 제자리에 남습니다.
- **크기 맞추기:** `행·열 크기 맞추기`의 `열 너비 같게`는 전체 너비를 유지하면서 열 너비를 같게 합니다. `행 높이 같게`는 행 높이를 평균으로 맞추되, 내용이 가장 많은 행보다 낮추지 않습니다. 셀을 드래그해 선택하면 그 열이나 행만 바뀝니다.
- **표 위치:** `표 위치`에서 왼쪽, 가운데, 오른쪽을 고릅니다. 메일과 Word 파일에도 반영됩니다.
- **정렬:** 기준이 될 열에 커서를 두고 `행 정렬`에서 `오름차순`이나 `내림차순`을 누릅니다. 수는 크기로, 글자는 가나다순으로 정렬하고 빈 칸은 늘 끝에 둡니다. 제목 행과, 첫 칸이 합계나 평균인 맨 아래 행은 움직이지 않습니다. 여러 행을 선택하면 그 행만 정렬합니다. 여러 행을 병합한 셀이 걸쳐 있으면 정렬할 수 없습니다.
- **합계와 평균:** 더할 칸을 드래그해 선택하고 `합계와 평균`을 누르면 값이 보이고, 누르면 들어갑니다.
  - 여러 행을 선택하면 열마다 계산해 바로 아래 빈 행에 넣습니다. 빈 행이 없으면 새로 만듭니다. 한 행만 선택하면 오른쪽 빈 칸에 넣습니다.
  - 선택한 곳의 마지막 행이나 마지막 열이 비어 있으면 그 자리에 넣습니다.
  - 빈 칸에 커서만 두면 위에 이어진 수를, 위에 없으면 왼쪽에 이어진 수를 계산합니다.
  - 쉼표, 통화 기호, `%`나 `원`, `개` 같은 단위가 있어도 계산하고, `△`와 괄호는 음수로 봅니다.
  - 값은 글자로 들어가므로 표를 고치면 다시 넣어야 합니다.
- **행 높이:** 행 아래의 선을 끌거나, 표 도구의 `행 높이`에 px를 적고 `Enter`를 누릅니다. 셀을 드래그해 여러 행을 선택하고 적으면 모두 바뀝니다. 선을 두 번 누르거나 칸을 비우면 내용에 맞춰집니다. 내용이 더 크면 적은 값보다 높아집니다.
- **제목 행:** 표 안에 커서를 두고 `제목 행`을 누르면 첫 줄이 항목 이름을 적는 줄이 되고 글자가 굵어집니다. 다시 누르면 보통 행으로 돌아갑니다. Word로 저장하면 표가 여러 쪽으로 넘어갈 때 쪽마다 첫 줄이 반복됩니다. 배경색은 `표 스타일`이나 `셀 배경`으로 따로 넣습니다.
- **꾸미기:** `셀 배경`, `테두리`, `세로 정렬`, `표 스타일`을 씁니다.
- **표 스타일:** 표 안에 커서를 두고 `표 스타일`에서 견본 25개 중 하나를 누르면 표 전체에 적용됩니다. 선만 있는 것, 옅은 제목, 진한 제목, 줄무늬, 첫 열이나 합계 행을 강조한 것이 있습니다. 제목이 진한 스타일은 첫 행의 글자가 흰색으로 보이며, 글자에 직접 준 색은 바뀌지 않습니다. 줄무늬나 합계 행은 행을 추가하거나 지운 뒤 다시 골라야 맞습니다. `기본`을 고르면 처음 모양으로 돌아갑니다.
- **테두리:** 셀을 드래그해 선택하고 `테두리`를 누릅니다. 먼저 선 색, 모양(실선, 파선, 점선, 이중선), 두께를 고르고, 그을 위치를 누릅니다. 이중선은 두께를 고를 수 없습니다.
  - `모든 테두리`, `바깥쪽`, `안쪽`, `테두리 없음`은 누르면 바로 바뀌고 창이 닫힙니다.
  - `위쪽`, `아래쪽`, `왼쪽`, `오른쪽`, `안쪽 가로`, `안쪽 세로`는 창이 열려 있어 이어서 고를 수 있습니다. 지금 고른 선이 이미 있으면 눌린 모양으로 보이고, 다시 누르면 지워집니다.
  - `선 그리기`를 누르고 셀 안을 가로나 세로로 끌면 그 자리에 새 선이 생기며 셀이 나뉩니다. 여러 셀을 지나게 끌면 지나간 셀이 모두 나뉩니다. 셀 길이의 3분의 1보다 적게 지난 셀은 나뉘지 않으며, 끄는 동안 그어질 선이 보입니다. 내용은 왼쪽이나 위쪽 칸에 남습니다.
  - 이미 있는 선을 누르거나 따라 끌면 그 선의 색과 모양이 바뀝니다. `선 지우기`도 같은 방법이며, 선만 지우고 셀은 합치지 않습니다. `Esc`를 누르거나 도구를 다시 누를 때까지 계속 쓸 수 있습니다.

### 이미지

- **넣기:** `이미지 넣기`로 고르거나, 붙여넣거나, 본문에 끌어다 놓습니다. PNG, JPG, GIF, WebP, BMP를 쓸 수 있습니다. 처음에는 너비 240px로 작게 들어갑니다.
- **나란히 넣기:** 이미지를 누르고 `이미지 나란히 넣기`로 사진을 고르면 오른쪽 옆에 같은 높이로 들어갑니다. 여러 장을 한 번에 고를 수 있고, 다시 누르면 같은 줄에 이어서 들어갑니다. 테두리 없는 표에 담기므로, 사진 사이의 경계를 끌면 칸 너비가 바뀌고 표 도구의 `열 삭제`로 사진을 칸째 뺄 수 있습니다.
- **크기와 위치:** 이미지를 누르면 뜨는 메뉴에 너비(px)를 적고 `적용`이나 `Enter`를 누르거나, `본문 너비`, `원래 크기`를 누르거나, 모서리를 끌어 크기를 바꾸고, 정렬 버튼으로 위치를 정합니다.
- **자르기:** 이미지를 누르면 뜨는 메뉴에서 `자르기`를 누르고, 남길 영역의 점을 끌거나 영역을 끌어 옮긴 뒤 `적용`을 누릅니다. 키보드로는 화살표로 옮기고 `Shift+화살표`로 크기를 바꾸고 `Enter`로 적용합니다. `Esc`를 누르면 그만둡니다.
- **돌리기:** 같은 메뉴의 `왼쪽으로 돌리기`나 `오른쪽으로 돌리기`를 누르면 90도씩 돌아갑니다. 자르거나 돌리면 새 이미지가 만들어지고, `Ctrl+Z`로 원래 이미지로 돌아갑니다. 움직이는 GIF는 첫 장면만 남습니다.
- **옆으로 글 흘리기:** 이미지를 누르면 뜨는 메뉴에서 `왼쪽에 두고 글 흘리기`나 `오른쪽에 두고 글 흘리기`를 누르면 다음 글이 이미지 옆으로 올라옵니다. `한 줄 전체 차지`를 누르면 풀려서 글이 이미지 위아래에만 놓입니다. 이미지를 본문만큼 크게 하려면 `본문 너비`를 누릅니다. 여기까지만 흘리고 싶으면 `구분선`을 넣습니다. 휴대폰처럼 좁은 화면에서는 이미지가 한 줄을 차지합니다. 캡션이 있거나 나란히 넣은 이미지에는 쓸 수 없습니다.
- **캡션:** 이미지를 선택하고 `이미지 캡션`을 누릅니다.

### 동영상

`동영상 넣기`를 누르고 유튜브, Vimeo, 네이버 TV의 주소나 공유 코드를 붙여넣습니다. `.mp4`, `.webm`처럼 동영상 파일의 주소도 됩니다. 컴퓨터에 있는 동영상 파일을 올리는 기능은 없습니다.

편집하는 동안에는 대표 그림만 보이고, 저장한 글에서 재생됩니다. 누르면 이미지처럼 너비와 정렬, 캡션을 바꿀 수 있습니다. 재생할 수 없는 미리보기, 인쇄, 메일, Word에서는 동영상을 여는 링크로 바뀝니다.

### 파일 첨부하기

`파일 첨부`로 고르거나 본문에 끌어다 놓으면 이름과 크기가 적힌 링크가 들어갑니다. 글을 보는 사람이 누르면 파일을 내려받습니다. 지울 때는 글자처럼 `Backspace`를 누릅니다. 페이지에 파일을 저장할 서버가 연결되어 있을 때만 버튼이 보입니다. 메일에는 파일이 아니라 내려받는 링크가 들어갑니다.

### 글자 읽기 (OCR)

이미지나 PDF 속의 글자를 고칠 수 있는 글로 바꿉니다. 사이트에서 연결했을 때만 버튼이 보입니다.

1. `글자 읽기 (OCR)`를 누르고 `파일 선택`에서 PNG, JPG, GIF, WebP, BMP, PDF 파일을 고릅니다. 여러 개를 고르면 이어서 읽고, 읽지 못한 파일은 이름을 알려 줍니다.
2. 왼쪽의 `원본`과 오른쪽의 `읽은 글`을 비교하며 틀린 글자를 고칩니다. 원본 이미지를 누르면 실제 크기로 커지고, 다시 누르면 돌아옵니다.
3. `본문에 넣기`를 누르면 커서 자리에 한 줄이 한 문단으로 들어갑니다.

창은 편집기 너비에 맞춰 최대 1100px까지 커집니다. 편집기가 좁거나 휴대폰이면 원본이 위, 읽은 글이 아래에 놓입니다.

읽는 동안 창을 닫고 글을 써도 되고, 끝나면 알려 줍니다. `취소`를 누르면 그만둡니다. 글씨체, 크기, 표 모양은 옮기지 않고 글자만 가져옵니다.

### Word, Excel, 한글에서 붙여넣기

복사해서 그대로 붙여넣으면 서식, 목록, 표가 유지됩니다. 한글 문서 속 그림은 옮겨지지 않으므로, 그림만 따로 복사하거나 `이미지 넣기`로 넣습니다.

글만 붙여넣을 때는 빈 줄도 그대로 들어갑니다. 탭은 저장할 때 넓은 공백 한 칸으로 바뀝니다.

### Word로 복사하기

글이나 표를 드래그해 복사한 뒤 Word에 붙여넣으면 이미지도 함께 들어갑니다. Word가 이미지를 서버에서 직접 받으므로, 로그인해야 볼 수 있는 이미지는 나오지 않습니다. 이때는 `Word 저장`을 씁니다.

### HTML과 미리보기

`HTML` 탭에서 소스를 직접 고칠 수 있고, 다른 탭으로 옮기거나 소스 칸을 벗어나면 반영됩니다. 스크립트처럼 위험하거나 지원하지 않는 내용은 지워집니다. 변경 추적 중에는 소스를 고칠 수 없습니다.

### 찾기와 바꾸기

`Ctrl+F`를 누릅니다. `Enter`는 다음, `Shift+Enter`는 이전 결과로 갑니다. 바꿀 내용 칸에서 `Enter`를 누르면 하나씩 바뀝니다. 변경 추적 중에 지운 글자는 찾지 않습니다.

### 변경 추적

`변경 추적`에서 `변경 내용 추적하기`를 켜면 추가하고 지운 내용이 표시됩니다. 같은 목록에서 하나씩 또는 한꺼번에 적용하거나 취소합니다. 목록이나 인용으로 바꾸거나 셀을 병합하면, 바뀐 문단이나 표가 통째로 지운 것과 새로 넣은 것으로 나란히 보입니다.

### 댓글

- **달기:** 글자를 선택하고, 옆에 뜨는 메뉴나 툴바의 `댓글`을 누른 뒤 내용을 적고 `Enter`를 누릅니다. `Shift+Enter`는 줄을 바꿉니다.
- **보기:** 댓글을 단 글자는 노란 바탕으로 보입니다. 그 글자를 누르면 댓글이 뜨고, 툴바의 `댓글`에서는 모든 댓글을 봅니다. 목록에서 노란 줄이 붙은 글자를 누르면 그 자리로 갑니다.
- **답글과 해결:** 댓글 아래에 답글을 적습니다. `해결`을 누르면 본문의 표시가 사라지고 목록 아래쪽에 남으며, `다시 열기`로 되돌립니다. `삭제`는 답글까지 모두 지웁니다. 잘못 지웠으면 `Ctrl+Z`를 누릅니다.

댓글을 단 글자를 지우면 댓글도 사라집니다. 글을 잘라내 옮기면 댓글도 따라가고, 복사해 붙이면 붙인 글에는 댓글이 달리지 않습니다. 이미지와 동영상에는 달 수 없습니다. 미리보기, 인쇄, 메일, Word에는 나타나지 않습니다.

### 이전 버전

사이트가 이 기능을 켰으면 툴바에 `이전 버전`이 보입니다.

- **남기기:** 글을 저장할 때마다 사이트가 버전을 남깁니다. `지금 글 남기기`로 직접 남길 수도 있고, 이름을 붙이면 목록에서 찾기 쉽습니다. 마지막 버전과 같으면 남기지 않습니다.
- **비교:** 왼쪽에서 버전을 고르면 지금 글과 비교해 보여줍니다. 그 뒤에 추가한 곳은 초록색, 지운 곳은 빨간 취소선, 서식을 바꾼 곳은 노란색입니다. `지금 글과 비교`를 끄면 그때의 글만 보입니다.
- **복원:** `이 버전으로 복원`을 누르면 글 전체가 그때의 글로 바뀝니다. 바꾸기 전의 글도 버전으로 남고, `Ctrl+Z`로 되돌릴 수도 있습니다.

추적 중인 변경은 적용한 모습으로 비교하고 댓글은 비교하지 않습니다. 복원하면 그때의 변경 기록과 댓글도 돌아옵니다. 셀을 병합하거나 열 수를 바꾼 표는 지운 표와 추가한 표로 나란히 보입니다.

### 여러 글을 탭으로 열기

사이트가 이 기능을 켰으면 툴바의 `탭 추가`로 다른 글을 함께 열 수 있습니다. 누르면 툴바 위에 탭이 나타나고, 추가한 탭을 모두 닫으면 사라집니다. 사이트에 따라 처음부터 탭이 보이기도 합니다. 탭마다 글이 하나씩이고 실행 취소도 따로입니다.

- **추가와 이동:** `+`로 빈 글을 열고, 탭을 눌러 옮겨 다닙니다. 마우스로 끌면 순서가 바뀝니다.
- **이름:** 탭을 두 번 누르고 고친 뒤 `Enter`를 누릅니다. `Esc`는 취소입니다.
- **닫기:** `×`나 마우스 가운데 버튼으로 닫습니다. 점이 있는 탭은 저장하지 않은 글이라 한 번 묻습니다. `×`가 없는 첫 탭은 닫거나 옮길 수 없습니다. 탭이 모두 닫을 수 있는 것이면 마지막 탭을 닫을 때 빈 글이 열립니다.
- **키보드:** 탭에서 좌우 화살표, `Home`, `End`로 옮기고 `F2`로 이름을, `Alt+Shift+좌우 화살표`로 순서를 바꾸며 `Delete`로 닫습니다.

크기, 툴바 접기, 전체 화면은 모든 탭이 함께 씁니다. 인쇄와 Word 저장은 보고 있는 탭만 합니다.

### 휴대폰에서 쓰기

손가락으로 쓰는 좁은 화면에서는 버튼이 커지고 툴바가 여러 줄로 나옵니다. 오른쪽 위의 접기 버튼을 누르면 한 줄만 남고, 그 줄을 옆으로 밀면 나머지 도구가 나옵니다. 처음부터 한 줄로 두려면 `toolbarCollapsed: true`를 줍니다. 한 줄일 때는 페이지를 내려도 툴바가 화면 위에 남습니다. 표 도구는 커서가 표 안에 있을 때만 보입니다.

- 표의 세로선을 옆으로 끌면 열 너비가 바뀝니다. 행 높이는 표 도구의 `행 높이`에 적습니다.
- `선 그리기`를 켜고 셀 안을 손가락으로 끌면 PC처럼 셀이 나뉩니다. 켜 둔 동안에는 표 위를 밀어도 페이지가 내려가지 않습니다. 다 그렸으면 `테두리`에서 `선 그리기`를 다시 눌러 끕니다.
- 이미지를 누르고 모서리의 점을 끌면 크기가 바뀝니다.
- 셀 여러 개를 끌어서 선택할 수는 없습니다. 셀 병합은 PC에서 하세요.

페이지의 `<head>`에 `<meta name="viewport" content="width=device-width, initial-scale=1">`이 있어야 합니다.

### 인쇄와 PDF

`인쇄 / PDF로 저장`을 누르고, 인쇄 창에서 `PDF로 저장`을 고르면 PDF가 됩니다.

### 단축키

| 키 | 동작 |
|---|---|
| `Ctrl+Z`, `Ctrl+Y` | 실행 취소, 다시 실행 |
| `Ctrl+B`, `Ctrl+I`, `Ctrl+U` | 굵게, 기울임, 밑줄 |
| `Ctrl+]`, `Ctrl+[` | 들여쓰기, 내어쓰기 |
| `Ctrl+F` | 찾기/바꾸기 |
| `Alt+Shift+화살표` | 표의 행이나 열 옮기기 |
| `F2`, `Delete` | 글 탭에서 이름 바꾸기, 닫기 |
| `Alt+Shift+좌우 화살표` | 글 탭에서 순서 바꾸기 |
| `Alt+F10` | 본문에서 툴바로 이동. 툴바 안에서는 좌우 화살표로 옮김 |
| `Esc` | 표의 선 그리기·지우기 끝내기, 열린 패널, 선택 메뉴, 찾기 막대 닫기, 툴바에서 본문으로 돌아가기. 닫을 것이 없으면 전체 화면 끝내기 |

## 페이지에 넣기

아직 npm에 배포하지 않았습니다. `corepack pnpm build`를 실행하고 `packages/ui/dist/`의 파일을 복사해서 씁니다.

| 파일 | 용도 |
|---|---|
| `neo-editor.js` | CSS까지 들어 있는 에디터 |
| `content.css` | 저장한 글을 보여주는 페이지용 스타일 |
| `THIRD-PARTY-LICENSES.txt` | 포함된 오픈소스의 라이선스. 배포할 때 함께 넣음 |

```html
<script src="neo-editor.js"></script>

<div id="editor"></div>

<script>
  const editor = NeoEditor.create('#editor', { height: 400 });
</script>
```

폼에서는 `textarea`를 지정합니다. 그 자리를 에디터가 대신하고, 폼을 보낼 때 HTML이 `body` 값으로 들어갑니다.

```html
<form method="post">
  <textarea id="body" name="body"></textarea>
  <button>저장</button>
</form>

<script>
  const editor = NeoEditor.create('#body', { height: 400 });
</script>
```

실행되는 예제는 `examples/script-tag.html`에 있습니다.

## 본문 저장하고 불러오기

저장 버튼은 에디터 밖에 두고, 누를 때 본문을 변수에 담습니다.

```html
<button type="button" id="save">저장</button>

<script>
  document.querySelector('#save').addEventListener('click', async () => {
    if (editor.isUploading() || !(await editor.uploadEmbeddedImages())) {
      return alert('아직 올리지 못한 이미지가 있습니다. 잠시 뒤에 저장해 주세요.');
    }

    const contents = editor.getHTML(); // 편집한 본문(HTML 문자열)
    await fetch('/api/save', { method: 'POST', body: contents }); // 주소는 예시
  });
</script>
```

저장한 글을 다시 열 때는 이렇게 넣습니다.

```js
editor.setHTML(contents);
```

- 본문이 비어 있으면 `getHTML()`은 `''`입니다.
- `documentTabs`를 켰으면 `editor.getHTML()`은 처음 글만 돌려줍니다. 추가한 탭까지 저장하는 방법은 [탭 추가 아이콘 넣기](#탭-추가-아이콘-넣기)에 있습니다.
- 변경 추적 기록은 HTML에 함께 저장됩니다. 기록 없이 최종본만 필요하면 `getHTML({ changes: 'accept' })`를 씁니다. 표의 행과 셀은 태그로 감쌀 수 없어 `data-changes` 속성에 기록되므로, 서버의 필터에서 이 속성을 지우지 마세요.
- 동영상은 `<iframe>`으로 저장됩니다. 서버의 필터에서는 `https://www.youtube-nocookie.com/embed/`, `https://player.vimeo.com/video/`, `https://tv.naver.com/embed/`로 시작하는 주소만 허용하세요. CSP를 쓰는 페이지라면 `frame-src`에 이 사이트들을, 유튜브의 대표 그림을 보려면 `img-src`에 `https://i.ytimg.com`을 넣습니다.
- 댓글도 `<span data-comment="…">`로 HTML에 함께 저장됩니다. 화면에는 보이지 않지만 페이지 소스에는 남으므로, 글을 공개할 때는 댓글과 변경 기록을 뺀 `getHTML({ changes: 'accept', comments: 'remove' })`를 쓰세요. 작성자 이름은 `author` 옵션으로 정하며, 브라우저에서 바꿀 수 있는 값이므로 증거로 쓸 수는 없습니다.
- 브라우저의 XSS 필터는 우회할 수 있으므로, HTML을 저장하는 서버에서도 반드시 검증하세요.

### 디자인 고르기

`design` 옵션으로 열 가지 중 하나를 고릅니다. 생략하면 `modern`입니다.

```js
NeoEditor.create('#editor', { design: 'classic' });
```

HTML 태그에 적어도 됩니다.

```html
<div id="editor" data-design="minimal"></div>
```

| 값 | 모양 | 어울리는 곳 |
|---|---|---|
| `modern` | 옅은 회색 툴바, 둥근 모서리, 파란 강조색 | 일반 웹 서비스 |
| `classic` | 각진 모서리, 뚜렷한 선, 진한 회색 툴바 | 사내 시스템, 게시판, 관리자 화면 |
| `minimal` | 흰 바탕에 흑백, 구분선 없음 | 블로그, 글쓰기 화면 |
| `raised` | 도구 묶음과 버튼이 도드라진 입체 | 설치형 프로그램 느낌의 업무 화면 |
| `simple` | 바깥 상자 없이 선만, 단색 아이콘. 켜진 도구만 강조색 | 다른 입력 칸과 함께 놓는 폼, 댓글 |
| `soft` | 툴바에 옅은 보라색, 많이 둥근 모서리. `--oe-accent`를 정하면 그 색을 입힘 | 교육, 커뮤니티 |
| `navy` | 툴바와 거기서 여는 창만 진한 남색 | 금융, 기업용 서비스 |
| `aurora` | 툴바에 파랑에서 분홍으로 번지는 색, 반투명한 도구 묶음 | 새로 시작하는 서비스, 디자인·AI 도구 |
| `paper` | 크림색 종이와 갈색. 편집하는 본문의 바탕도 옅은 크림색이지만 저장한 글의 바탕은 정하지 않음 | 글쓰기, 출판, 일기 |
| `bold` | 노란 툴바, 굵은 검은 선, 또렷한 그림자 | 이벤트, 개성 있는 브랜드 |

**modern**

![modern 디자인](images/design/modern.png)

**classic**

![classic 디자인](images/design/classic.png)

**minimal**

![minimal 디자인](images/design/minimal.png)

**raised**

![raised 디자인](images/design/raised.png)

**simple**

![simple 디자인](images/design/simple.png)

**soft**

![soft 디자인](images/design/soft.png)

**navy**

![navy 디자인](images/design/navy.png)

**aurora**

![aurora 디자인](images/design/aurora.png)

**paper**

![paper 디자인](images/design/paper.png)

**bold**

![bold 디자인](images/design/bold.png)

버튼의 크기와 자리, 기능은 모두 같습니다. 실행 중에는 `setDesign('minimal')`로 바꿉니다. 아래의 어두운 화면과 강조색은 어느 디자인에서나 함께 쓸 수 있고, 저장한 HTML은 바뀌지 않습니다.

### 사이트에 맞는 색과 모서리

디자인을 고른 뒤 사이트의 색에 맞게 고칠 수 있습니다. 바꿀 것만 적으면 나머지는 디자인을 따릅니다.

```js
NeoEditor.create('#editor', {
  design: 'modern',
  colors: {
    accent: '#0f766e',  // 아이콘의 강조, 선택 표시, 적용 버튼
    toolbar: '#0f4c47', // 툴바의 바탕
    border: '#0f4c47',  // 바깥 테두리와 구분선
  },
  radius: 4, // 모서리(px). 0이면 각짐
});
```

![툴바 색과 모서리를 바꾼 화면](images/design/colors.png)

| `colors`의 이름 | 바뀌는 곳 | HTML 태그 |
|---|---|---|
| `accent` | 아이콘의 강조, 선택 표시, `적용` 버튼 | `data-accent-color` |
| `toolbar` | 툴바의 바탕 | `data-toolbar-color` |
| `footer` | 아래 막대의 바탕 | `data-footer-color` |
| `border` | 바깥 테두리와 구분선 | `data-border-color` |

```html
<div id="editor" data-toolbar-color="#0f4c47" data-accent-color="#0f766e" data-radius="4"></div>
```

- 툴바와 아래 막대의 글자, 아이콘, 구분선 색은 따로 정하지 않습니다. 바탕색에 맞춰 읽을 수 있는 색으로 자동으로 바뀝니다. 진한 바탕이면 글자가 흰색이 되고, 강조색도 필요한 만큼 밝아집니다.
- 툴바에서 여는 창은 `toolbar` 색을 따르지 않고 디자인의 색으로 보입니다.
- 색은 `#0f766e`, `teal`, `rgb(…)` 같은 CSS 색이면 됩니다. `var(--brand)`처럼 사이트에서 정한 변수도 쓸 수 있습니다. 변수의 값이 나중에 바뀌면 `setColors`를 다시 부르세요.
- 정한 색은 어두운 화면에서도 같습니다. 어두운 화면에서 다른 색을 쓰려면 `setTheme`과 함께 `setColors`를 부르세요.
- `radius`는 `modern`의 기본이 12입니다. `simple`은 바깥 상자가 없어 버튼과 창의 모서리만 바뀝니다.

실행 중에는 `setColors`와 `setRadius`로 바꿉니다. `setColors`는 앞서 정한 색에 더하지 않고 새로 정하므로, 유지할 색도 함께 적으세요.

```js
editor.setColors({ toolbar: '#1e2f4d', footer: '#1e2f4d' });
editor.setRadius(0);

editor.setColors(); // 디자인의 색으로 되돌리기
editor.setRadius(null);
```

데모 페이지 오른쪽 위에서 색과 모서리를 바꿔 볼 수 있습니다.

### 어두운 화면과 강조색

`theme` 옵션에 `'dark'`를 주면 어두운 화면으로 보이고, `'auto'`를 주면 사용자의 기기 설정을 따릅니다. 기본은 밝은 화면입니다. 실행 중에는 `setTheme('dark')`로 바꿉니다.

어두운 화면은 편집할 때만 적용됩니다. 저장한 HTML과 메일은 같고, `미리보기` 탭은 늘 실제 결과대로 흰 바탕에 보여줍니다. 어두운 글자색은 읽을 수 있게 밝혀 보여주지만, 바탕색을 정한 셀과 형광펜은 원래 색 그대로 보입니다. 검은색으로 정한 표 테두리는 어두운 화면에서 잘 보이지 않습니다.

강조색만 바꾼다면 `colors` 대신 CSS로도 됩니다. 사용하는 페이지의 CSS에서 `--oe-accent`를 정하면 아이콘, 선택 표시, `적용` 버튼이 그 색으로 바뀝니다. 이 방법에서는 버튼의 글자가 늘 흰색이므로 진한 색을 고르세요. 둘 다 정하면 `colors`가 우선합니다.

```css
:root { --oe-accent: #0f766e; }
```

`customTools`의 아이콘에서도 선에 `class="oe-i-accent"`를 주면 같은 색을 따라갑니다.

### 저장한 글 보여주기

에디터 없이 글만 보여주는 페이지에서는 `content.css`를 넣고 `oe-content` 클래스로 감쌉니다.

```html
<link rel="stylesheet" href="content.css" />
<div class="oe-content">저장한 HTML</div>
```

## 이미지 업로드

이미지를 서버의 정해진 폴더에 저장하고, 본문에는 주소만 넣습니다. 이미지를 받을 서버 주소를 `uploadImage`에 적습니다.

```js
NeoEditor.create('#editor', { uploadImage: '/api/images' }); // 주소는 예시
```

`uploadImage`를 주지 않으면 이미지가 base64로 HTML 안에 들어가 본문이 매우 커집니다.

### 서버가 할 일

| | 내용 |
|---|---|
| 요청 | `POST`, `multipart/form-data`. 이미지 파일은 `file` 칸에 하나씩 |
| 성공 응답 | `{ "url": "/uploads/2026/12/이름.png" }` |
| 실패 응답 | 400 이상의 상태와 `{ "message": "이유" }`. 이유가 에디터 위쪽에 표시됨 |

Node 예제는 `examples/image-server/images.mjs`에 있고, 데모가 이 파일을 씁니다. 저장할 폴더는 `dir`, 보여줄 주소는 `publicPath`로 정합니다.

```js
const images = createImageHandler({
  dir: 'D:/files/images',
  publicPath: '/uploads',
  authorize: (req) => isLoggedIn(req), // 로그인 확인. 직접 구현
});
```

데모의 저장 폴더는 `examples/image-server/out`이고, `UPLOAD_DIR` 환경 변수로 바꿀 수 있습니다.

- **검증:** 로그인, 파일 크기, 실제 파일 내용이 이미지인지 서버에서 확인하세요. SVG는 스크립트를 담을 수 있으므로 받지 않는 것이 안전합니다.
- **파일 이름:** 사용자가 준 이름을 그대로 쓰지 말고 새로 만드세요.
- **메일:** `/uploads/...`처럼 도메인 없는 주소를 돌려주면 메일을 보낼 때 이미지가 첨부됩니다. `https://`로 시작하는 주소는 링크로 나가므로, 받는 사람이 로그인 없이 열 수 있어야 합니다.
- **정리:** 본문에서 지운 이미지의 파일은 서버에 남습니다.

### 직접 올리기

인증 헤더를 붙이거나 응답 형식이 다르면 주소 대신 함수를 줍니다. 오류를 던지면 메시지가 에디터 위쪽에 표시됩니다.

```js
NeoEditor.create('#editor', {
  uploadImage: async (file) => {
    const form = new FormData();
    form.append('file', file);
    const response = await fetch('/api/images', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
    if (!response.ok) throw new Error('이미지를 올리지 못했습니다.');
    return { url: (await response.json()).url };
  },
});
```

### 이미 base64로 들어 있는 이미지

Word에서 붙여넣은 그림은 자동으로 올립니다. Word 파일을 열거나 예전에 base64로 저장한 글을 불러왔을 때는 직접 부릅니다.

```js
editor.setHTML(html);
await editor.uploadEmbeddedImages(); // 모두 바꿨으면 true
```

## 파일 첨부

파일을 받을 서버 주소를 `uploadFile`에 적습니다. 요청과 응답은 [이미지 업로드](#이미지-업로드)와 같고, 주소 대신 함수를 줄 수도 있습니다.

```js
NeoEditor.create('#editor', { uploadImage: '/api/images', uploadFile: '/api/files' }); // 주소는 예시
```

본문에는 파일이 아니라 링크만 저장됩니다. `<a href="…" download="보고서.pdf" data-attachment="크기(바이트)">` 모양이며, 서버의 필터에서 `download`와 `data-attachment` 속성을 지우지 마세요.

- **내려받게 하기:** 저장한 파일은 `Content-Disposition: attachment`로 응답하세요. HTML 같은 파일이 같은 사이트의 페이지로 열리면 로그인 정보를 빼앗길 수 있습니다. `examples/image-server/images.mjs`가 이렇게 합니다.
- **권한:** 글을 볼 수 있는 사람만 받아야 하는 파일이라면 내려받는 주소에서도 로그인을 확인하세요.
- **메일:** 용량 때문에 메일에 넣지 않고 링크로 보냅니다. 받는 사람이 열 수 있는 주소여야 합니다.

## 글자 읽기 연결

`ocr` 옵션을 주면 이미지와 PDF에서 글자를 읽는 버튼이 보입니다. 브라우저 안에서 읽거나 서버에 맡길 수 있습니다.

### 브라우저에서 읽기

`@neo-editor/ocr`는 한국어와 영어를 읽습니다. 파일을 밖으로 보내지 않고, 인터넷이 없는 사내망에서도 됩니다.

먼저 엔진과 언어 데이터를 사이트의 공개 폴더에 복사합니다. 모두 약 20MB이며, 그중 브라우저가 쓰는 것만 처음 한 번 내려받습니다.

```powershell
npx neo-editor-ocr public/ocr
```

```js
import { createOcr } from '@neo-editor/ocr';

NeoEditor.create('#editor', { ocr: createOcr({ files: '/ocr' }) }); // 복사한 폴더의 주소
```

- **파일 형식:** 서버가 `.js`와 `.mjs`를 `text/javascript`로 보내야 합니다. 폴더는 에디터가 있는 페이지와 같은 도메인에 두세요.
- **PDF:** 글이 들어 있는 쪽은 그 글을 그대로 꺼내고, 스캔한 쪽만 글자를 읽습니다. 스캔한 쪽에 문서번호처럼 짧은 글이 찍혀 있으면 그림에서도 읽어 더 많은 쪽을 씁니다. 암호가 걸린 PDF는 읽을 수 없습니다.
- **정확도:** 화면이나 문서를 또렷하게 찍은 이미지에 맞습니다. 비슷한 글자나 숫자를 틀릴 수 있으므로 금액과 번호는 꼭 확인해야 합니다. 손글씨는 거의 읽지 못하고, 몇 줄뿐인 2단 글은 좌우가 섞일 수 있습니다.
- **다른 언어:** `languages: ['kor', 'eng', 'jpn']`처럼 주고, 그 언어의 `jpn.traineddata.gz`를 같은 폴더에 넣습니다.
- **CSP:** `script-src`에 `'self' 'wasm-unsafe-eval'`, `worker-src`에 `'self'`, 원본을 보여주는 `img-src`와 `frame-src`에 `blob:`이 필요합니다.
- **에디터 없이 쓰기:** `const { text } = await createOcr({ files: '/ocr' })(file);`

### 서버에서 읽기

사내 OCR이나 클라우드 OCR을 쓰거나, `<script>`로만 에디터를 넣은 페이지라면 서버 주소를 적습니다.

```js
NeoEditor.create('#editor', { ocr: '/api/ocr' }); // 주소는 예시
```

| | 내용 |
|---|---|
| 요청 | `POST`, `multipart/form-data`. 파일은 `file` 칸에 하나씩 |
| 성공 응답 | `{ "text": "읽은 글" }`. 줄은 `\n`으로 나눔 |
| 실패 응답 | 400 이상의 상태와 `{ "message": "이유" }`. 이유가 창에 표시됨 |

로그인과 파일 크기는 서버에서 확인하세요. 클라우드의 비밀 키는 페이지에 적지 말고 서버에 두세요. 요청 형식이 다르면 주소 대신 `async (file, { onProgress, signal }) => ({ text })` 함수를 줍니다. `onProgress(0.5)`로 진행 정도를 알리고, 사용자가 취소하면 `signal`이 중단됩니다.

## 템플릿 저장

사용자가 추가한 템플릿은 기본으로 이 브라우저에 저장됩니다. 서버나 DB에 저장하려면 `userTemplates`에 서버 주소를 적습니다.

```js
NeoEditor.create('#editor', { userTemplates: '/api/templates' }); // 주소는 예시
```

### 서버가 할 일

| 요청 | 하는 일 | 성공 응답 |
|---|---|---|
| `GET` | 로그인한 사용자의 목록. 새것이 앞에 오게 함 | `{ "templates": [{ "name": "견적서", "html": "<h1>…" }] }` |
| `POST`, JSON `{ name, html }` | 추가 | `{}` |
| `DELETE ?name=견적서` | 삭제 | `{}` |

실패하면 400 이상의 상태와 `{ "message": "이유" }`를 돌려줍니다. 이유가 템플릿 창에 표시됩니다.

- **사용자마다 나누기:** 같은 사이트의 주소면 로그인 쿠키가 함께 갑니다. 사용자는 요청에 적힌 값이 아니라 로그인 정보로 구분하세요.
- **DB:** `templates(user_id, name, html, created_at)` 표에 `(user_id, name)`을 고유 키로 두면 됩니다. 팀이 함께 쓰는 템플릿은 `user_id` 대신 팀 번호로 나눕니다.
- **검증:** 이름과 내용의 길이를 제한하세요. 에디터는 템플릿을 넣을 때 스크립트를 걸러내지만, 다른 화면에서 HTML을 보여준다면 서버에서도 걸러야 합니다.

### 직접 저장하기

인증 헤더를 붙이거나 요청 형식이 다르면 주소 대신 함수를 줍니다. 오류를 던지면 메시지가 템플릿 창에 표시됩니다.

```js
const call = async (path, init) => {
  const response = await fetch(path, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  if (!response.ok) throw new Error('다시 로그인해 주세요.');
  return response.json();
};
NeoEditor.create('#editor', {
  userTemplates: {
    load: () => call('/my/templates'), // [{ name, html }]
    add: (template) => call('/my/templates', { method: 'POST', body: JSON.stringify(template) }),
    remove: (name) => call(`/my/templates/${encodeURIComponent(name)}`, { method: 'DELETE' }),
  },
});
```

## Vue

### HTML 본문에 바로 쓰기

빌드 도구 없이 자바스크립트만으로 씁니다. 실행되는 예제는 `examples/vue.html`에 있습니다.

```html
<script src="vue.global.prod.js"></script>
<script src="neo-editor.js"></script>

<div id="app">
  <button type="button" @click="save">저장</button>
  <div ref="host"></div>
</div>

<script>
  const { createApp, ref, onMounted, onBeforeUnmount } = Vue;

  createApp({
    setup() {
      const host = ref(null);
      const contents = ref('');
      let editor = null; // 에디터는 ref()에 넣지 않는다

      onMounted(() => { editor = NeoEditor.create(host.value, { height: 400 }); });
      onBeforeUnmount(() => editor.destroy());
      const save = () => { contents.value = editor.getHTML(); };

      return { host, contents, save };
    },
  }).mount('#app');
</script>
```

### 컴포넌트로 쓰기

```vue
<script setup>
import { ref } from 'vue';
import { NeoEditor } from '@neo-editor/vue';

const editorRef = ref(null);
const contents = ref('');
const save = () => { contents.value = editorRef.value.editor.getHTML(); };
</script>

<template>
  <button @click="save">저장</button>
  <NeoEditor ref="editorRef" :options="{ height: 400 }" />
</template>
```

- 저장 버튼 없이 값을 계속 받으려면 `v-model="contents"`를 씁니다. 입력이 잠깐 멈추거나 에디터를 벗어날 때 바뀝니다.
- `:read-only`로 읽기 전용을 바꾸고, `@ready`로 만들어진 에디터를 받습니다.
- `options`는 처음 만들 때만 쓰입니다. 바꾸려면 `key`를 바꿔 새로 만듭니다.

## React

```jsx
import { useRef, useState } from 'react';
import { NeoEditor } from '@neo-editor/react';

function Page() {
  const editorRef = useRef(null);
  const [contents, setContents] = useState('');

  return (
    <>
      <button onClick={() => setContents(editorRef.current.getHTML())}>저장</button>
      <NeoEditor ref={editorRef} height={400} />
    </>
  );
}
```

- 값을 계속 받으려면 `value`와 `onChange`를 씁니다. 옵션은 속성으로 바로 줍니다.
- `value`와 `readOnly` 외의 옵션을 바꾸려면 `key`를 바꿔 새로 만듭니다.

## 옵션

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `content` | `''` | 처음에 보여줄 HTML |
| `language` | `'ko'` | `'ko'` 또는 `'en'` |
| `toolbar` | 전체 | 보여줄 도구 이름의 배열. `'\|'`는 구분선, `false`는 툴바 없음 |
| `selectionToolbar` | 글꼴, 크기, 서식, 색, 링크 | 글자를 선택하면 뜨는 메뉴의 도구 이름 배열. `false`면 뜨지 않음. 생략하면 `NeoEditor.defaultSelectionToolbar` 중 `toolbar`에 있는 도구만 보임 |
| `imageToolbar` | `true` | 이미지를 누르면 너비를 적거나 고르는 메뉴 표시. `toolbar`가 `false`면 기본이 `false` |
| `imageWidth` | `240` | 새로 넣는 이미지의 최대 너비(px). `'full'`이면 본문 너비까지. 이보다 작은 이미지는 키우지 않음 |
| `toolbarCollapsible` | `true` | 툴바 오른쪽에 접기 버튼 표시. `false`면 버튼이 없고 `setToolbarCollapsed()`로만 접을 수 있으며, 접으면 툴바가 완전히 사라짐 |
| `toolbarCollapsed` | `false` | `true`면 처음부터 툴바를 맨 윗줄만 남기고 접어 둠 |
| `height` | 내용에 맞춤 | 본문 높이. 숫자(px) 또는 `'60vh'` 같은 CSS 값 |
| `minHeight`, `maxHeight` | 없음 | 최소, 최대 높이. `height` 없이 `{ minHeight: 300, maxHeight: 800 }`으로 주면 300px에서 시작해 내용에 맞춰 800px까지 늘어나고, 그다음은 안에서 스크롤됨 |
| `heightIncludesToolbar` | `false` | `true`면 위의 높이를 툴바와 아래쪽 막대까지 포함한 전체 높이로 봄 |
| `width` | 놓인 자리를 채움 | 에디터 전체의 너비. 숫자(px) 또는 `'80%'` 같은 CSS 값. 놓인 자리(부모 요소)보다 넓어지지는 않음 |
| `minWidth`, `maxWidth` | 없음 | 최소, 최대 너비 |
| `resizable` | `true` | 아래쪽 막대의 손잡이로 높이와 너비 조절. `'height'`나 `'width'`를 주면 그쪽만, `false`면 둘 다 끔 |
| `placeholder` | 없음 | 비어 있을 때 보여줄 안내 문구 |
| `readOnly` | `false` | 읽기 전용 |
| `uploadImage` | 없음 | 이미지를 받을 서버 주소(`'/api/images'`) 또는 `async (file) => ({ url })`. 없으면 base64로 문서에 넣음. [이미지 업로드](#이미지-업로드) 참고 |
| `uploadFile` | 없음 | 첨부 파일을 받을 서버 주소(`'/api/files'`) 또는 `async (file) => ({ url })`. 없으면 `파일 첨부` 버튼이 보이지 않음. [파일 첨부](#파일-첨부) 참고 |
| `ocr` | 없음 | 이미지와 PDF에서 글자를 읽을 방법. `createOcr({ files })`, 서버 주소(`'/api/ocr'`), 또는 `async (file, { onProgress, signal }) => ({ text })`. 없으면 `글자 읽기` 버튼이 보이지 않음. [글자 읽기 연결](#글자-읽기-연결) 참고 |
| `tabs` | `true` | 아래쪽의 편집/HTML/미리보기 탭 |
| `autosave` | 없음 | `{ key }`. 작성 중인 글을 브라우저에 임시 저장. 아래 [임시 저장](#임시-저장) 참고 |
| `characterCount` | `false` | 아래쪽에 글자 수 표시 |
| `templates` | `NeoEditor.defaultTemplates[language]` | `템플릿` 버튼으로 고를 양식. `[{ name: '견적서', html: '<h1>견적서</h1>' }]`. 기본 양식에 더하려면 `[...NeoEditor.defaultTemplates.ko, 내양식]`, 빈 배열이면 `userTemplates`를 주지 않는 한 버튼이 보이지 않음 |
| `documentTabs` | `false` | 툴바의 `탭 추가`로 다른 글을 탭으로 함께 열기. `true`나 `{ title, key, max, editor }`. 없으면 버튼이 보이지 않음. [탭 추가 아이콘 넣기](#탭-추가-아이콘-넣기) |
| `versions` | 없음 | 저장한 시점별로 글을 남겨 비교하고 되돌릴 곳. 이 브라우저면 `{ key, max }`, 서버면 주소(`'/api/versions?post=15'`), 직접 저장하면 `{ list, read, add }`. 없으면 `이전 버전` 버튼이 보이지 않음. [이전 버전 저장](#이전-버전-저장) 참고 |
| `userTemplates` | 이 브라우저에 저장 | 사용자가 추가하는 템플릿을 둘 곳. 서버 주소(`'/api/templates'`), 직접 저장하는 `{ load, add, remove }`, 브라우저 안에서 사용자마다 나누는 `{ key: userId }`. `false`면 추가할 수 없음. [템플릿 저장](#템플릿-저장) 참고 |
| `layouts` | `NeoEditor.defaultLayouts[language]` | `레이아웃` 버튼으로 고를 단 나누기. `templates`와 같은 `[{ name, html }]`. 표로 만들고 모든 셀에 `colwidth`를 적으면 그 비율로 본문 너비에 맞춤. 빈 배열이면 버튼이 보이지 않음 |
| `signature` | 이 브라우저에 저장 | `{ html, onSave: (html) => {} }`를 주면 서버 등에 저장한 서명을 씀. 서명을 지우면 `onSave('')`. 한 브라우저를 여러 사용자가 쓰면 `{ key: userId }`로 나눔 |
| `variables` | 없음 | 메일을 보낼 때 바꿀 자리의 이름. `['이름', '회사']`를 주면 `받는 사람 정보` 버튼이 보이고 본문의 `{이름}`을 눈에 띄게 표시. [메일 보내기](#메일-보내기) 참고 |
| `design` | `'modern'` | 화면의 모양. `'modern'`, `'classic'`, `'minimal'`, `'raised'`, `'simple'`, `'soft'`, `'navy'`, `'aurora'`, `'paper'`, `'bold'`. [디자인 고르기](#디자인-고르기) 참고 |
| `colors` | 디자인의 색 | 사이트에 맞춘 색. `{ accent, toolbar, footer, border }` 중 바꿀 것만 적음. [사이트에 맞는 색과 모서리](#사이트에-맞는-색과-모서리) 참고 |
| `radius` | 디자인의 모서리 | 에디터 모서리의 둥근 정도(px, 0~30). 버튼과 창의 모서리도 같은 비율로 바뀜 |
| `theme` | `'light'` | `'dark'`면 어두운 화면, `'auto'`면 기기 설정을 따름 |
| `author` | 없음 | 댓글과 변경 기록에 남길 이름 |
| `trackChanges` | 없음 | `{ enabled: true }`면 처음부터 변경을 추적함. `author`도 주면 변경 기록에는 이 이름을 씀 |
| `fonts` | `NeoEditor.defaultFonts` | 글꼴 목록. `'Pretendard'`처럼 이름만 주거나 `{ label: '나눔고딕', family: "'Nanum Gothic', sans-serif" }`로 줌. 웹 글꼴은 페이지에서 직접 불러와야 하고, 미리보기와 인쇄에는 PC에 설치된 글꼴만 적용됨 |
| `localFonts` | `true` | 글꼴 목록에 "내 PC 글꼴 불러오기" 표시. PC용 Chrome과 Edge의 HTTPS(또는 localhost) 페이지에서만 보이고, 처음 한 번 권한을 물음 |
| `customTools` | 없음 | 직접 만든 버튼. `{ save: { label, icon, run: (editor) => {} } }`로 정의하고 `toolbar`에 `'custom:save'`로 넣음. `icon`은 `<svg>` 문자열이며(`viewBox="0 0 20 20"` 권장, 1px 선으로 표시) 생략하면 `label`을 글자로 표시 |
| `collaboration` | 없음 | 공동 편집 연결. 아래 [공동 편집](#공동-편집) 참고 |
| `nonce` | 없음 | CSP를 쓰는 페이지의 스타일 nonce |

도구 이름: `undo` `redo` `block` `font` `size` `bold` `italic` `underline` `strike` `superscript` `subscript` `color` `background` `copyFormat` `clear` `alignLeft` `alignCenter` `alignRight` `alignJustify` `lineHeight` `spacing` `letterSpacing` `bulletList` `orderedList` `multilevelList` `outdent` `indent` `quote` `hr` `link` `image` `imageBeside` `caption` `video` `file` `table` `symbol` `template` `layout` `toc` `signature` `variable` `ocr` `find` `track` `comment` `versions` `newTab` `print` `fullscreen` `source`. `source`는 탭을 껐을 때만 기본으로 들어갑니다. `fullscreen`은 배열의 순서와 상관없이 툴바 오른쪽 위에 놓입니다. 기본 배열은 `NeoEditor.defaultToolbar`에 있습니다.

툴바의 줄 수는 너비에 따라 달라집니다. 모든 도구를 켠 상태에서 너비가 960px 이상이면 기본 도구 2줄과 표 도구 1줄, 모두 3줄입니다. 글꼴이나 화면 언어에 따라 조금 달라질 수 있습니다. 더 좁은 자리에서는 `toolbar`로 도구를 줄이거나 `toolbarCollapsed`로 접어 두세요.

크기와 툴바 접기는 HTML 태그에도 적을 수 있습니다. `data-height`, `data-min-height`, `data-max-height`, `data-width`, `data-min-width`, `data-max-width`, `data-toolbar-collapsible`, `data-toolbar-collapsed`, `data-design`, `data-theme`, `data-accent-color`, `data-toolbar-color`, `data-footer-color`, `data-border-color`, `data-radius`를 쓰고, 코드에서 같은 옵션을 주면 코드가 우선합니다.

```html
<div id="editor" data-height="500" data-width="800"></div>
<textarea id="body" data-min-height="300" data-max-height="60vh"></textarea>
<div id="memo" data-toolbar-collapsed="true"></div>
```

에디터는 놓인 자리(부모 요소)의 왼쪽 끝에서 시작합니다. 왼쪽으로도 넓힐 수 있게 하려면 자리를 넓게 주고, `--oe-left`로 처음 위치를 정합니다. 다음은 1200px 자리의 가운데에 800px로 놓는 예입니다.

```html
<div id="editor" data-width="800" style="width: 1200px; --oe-left: 200px"></div>
```

## 메서드

| 메서드 | 설명 |
|---|---|
| `getHTML()` | 저장용 HTML. 빈 문서는 `''`. 변경을 적용하고 댓글을 뺀 최종본은 `getHTML({ changes: 'accept', comments: 'remove' })` |
| `setHTML(html)` | 문서 불러오기. 실행 취소 기록은 새로 시작. 정리된 항목을 `{ removed }`로 반환 |
| `setHeight(height)`, `getHeight()` | 높이 바꾸기(숫자는 px, `null`이면 내용에 맞춤), 지금 높이(px) 얻기 |
| `setDesign(design)` | 화면의 모양 바꾸기. 이름 목록은 `NeoEditor.designs` |
| `setColors(colors)` | 색 바꾸기. 적지 않은 색은 디자인의 색으로 돌아가며, `setColors()`는 모두 되돌림 |
| `setRadius(radius)` | 모서리의 둥근 정도(px) 바꾸기. `null`이면 디자인의 모서리로 되돌림 |
| `setTheme(theme)` | 밝은 화면 `'light'`, 어두운 화면 `'dark'`, 기기 설정대로 `'auto'` |
| `setWidth(width)`, `getWidth()` | 너비 바꾸기(숫자는 px, `null`이면 놓인 자리를 채움), 지금 너비(px) 얻기 |
| `setToolbarCollapsed(true)`, `isToolbarCollapsed()` | 툴바를 맨 윗줄만 남기고 접기/펴기, 접혀 있는지 확인 |
| `getText()`, `isEmpty()` | 텍스트만 얻기, 빈 문서인지 확인 |
| `isUploading()` | 이미지나 첨부 파일을 업로드하는 중인지 확인. 끝나지 않은 것은 `getHTML()`에 없으므로 저장 전에 확인 |
| `uploadEmbeddedImages()` | 본문에 base64로 들어 있는 이미지를 `uploadImage`로 올려 주소로 바꿈. 끝나면 남은 base64가 없는지를 `true`/`false`로 반환 |
| `focus()`, `setReadOnly(true)` | 커서 두기, 읽기 전용 전환 |
| `on(event, handler)` | `change`, `selection`, `focus`, `blur`. 반환된 함수를 부르면 해제. `change`는 사용자가 편집했을 때만, `blur`는 본문이나 HTML 소스를 벗어날 때 발생 |
| `setView('edit')`, `getView()` | 화면 전환. `'edit'`, `'source'`, `'preview'` |
| `setFullscreen(true)`, `isFullscreen()` | 전체 화면 전환, 전체 화면인지 확인 |
| `print()` | 인쇄 창 열기 |
| `getPrintHTML()` | 인쇄용 HTML 문서 전체를 문자열로 얻기 |
| `clearDraft(savedHTML)` | 서버에 저장한 뒤 임시 저장한 글 지우기 |
| `getDocumentTabs()` | 함께 연 탭. [탭 만들기](#탭-만들기)의 메서드를 씀. `documentTabs`를 켜지 않았으면 `null` |
| `saveVersion(name)` | 지금 글을 버전으로 남기기. `versions` 옵션이 있어야 함. 이름은 생략할 수 있음. 비었거나 마지막 버전과 같아서 남기지 않았으면 `false` |
| `core.compareWith(html)` | 예전 글과 지금 글을 비교해 `{ html, changes, before }`로 얻기. `html`은 바뀐 곳에 `data-diff`가 붙은 보기용이므로 저장하지 않음 |
| `core.getChanges()`, `core.acceptChange(id)`, `core.rejectChange(id)`, `core.setTracking(true)` | 변경 추적. `id`를 생략하면 모든 변경에 적용 |
| `core.getComments()`, `core.addComment(text)`, `core.replyComment(id, text)`, `core.resolveComment(id)`, `core.deleteComment(id)` | 댓글. `addComment`는 선택한 글자에 달고 `id`를 돌려줌 |
| `core.splitCells(rows, columns)` | 선택한 셀이나 커서가 있는 셀을 나눔. 표 밖이면 `false` |
| `core.moveTableLine(direction)` | 선택한 행(`up`, `down`)이나 열(`left`, `right`) 옮기기. 옮길 수 없으면 `false` |
| `core.distributeColumns()`, `core.distributeRows()` | 열 너비, 행 높이를 같게 맞추기 |
| `core.setTableAlign(align)`, `core.getTableAlign()` | 표 위치. `left`, `center`, `right` |
| `core.sortTable(direction)` | 커서가 있는 열로 행 정렬. `asc`, `desc`. 정렬할 수 없으면 `false` |
| `core.getTableTotal(mode)`, `core.insertTableTotal(mode, label)` | 합계(`sum`)나 평균(`average`)을 얻거나 넣기. `label`은 새 행을 만들 때 첫 칸에 적을 글 |
| `core.insertHTML(html, cursor)`, `core.getSelectionHTML()` | 커서 자리에 HTML 넣기, 선택한 내용의 HTML 얻기. `cursor`는 넣은 뒤 커서를 둘 곳으로 `'end'`(기본) 또는 `'start'` |
| `core.rotateImage(direction)`, `core.cropImage({ x, y, width, height })` | 선택한 이미지를 90도 돌리기(`left`, `right`), 자르기. 영역은 이미지의 너비와 높이를 1로 본 값 |
| `core.insertTableOfContents()` | 목차 넣기 |
| `core.insertLayout(html)` | 단을 나눈 표를 커서가 있는 문단이나 표 아래에 본문 너비에 맞춰 넣기. `html`은 `NeoEditor.defaultLayouts.ko[0].html`이나 `layouts`에 준 것과 같은 모양 |
| `core.insertTable(rows, columns, hasHeader)` | 커서 자리에 표 넣기. `hasHeader`가 `true`면 첫 줄이 제목 행 |
| `core.insertVideo(address)` | 커서 자리에 동영상 넣기. 쓸 수 없는 주소면 `false` |
| `core.insertImages(files)`, `core.insertFiles(files)` | 커서 자리에 이미지나 첨부 파일(`File`의 배열) 넣기. 업로드가 끝나면 완료되는 `Promise`를 돌려줌. `insertFiles`는 `uploadFile`이 있을 때만 동작 |
| `core.getParagraphSpacing()` | 선택한 문단의 간격 `{ before, after }`(pt). 기본 간격이면 `null`, 문단마다 다르면 `undefined` |
| `exportEmail({ variables })` | `Promise<{ html, text, attachments, warnings }>`. `variables`는 `{ 이름: '김하늘' }`처럼 받는 사람의 값 |
| `NeoEditor.fillVariables(html, values)` | `getHTML()`로 얻은 HTML의 `{이름}`을 값으로 바꾼 HTML |
| `NeoEditor.toEml(mail, { subject })` | `exportEmail()` 결과를 `.eml` 문자열로 변환 |
| `destroy()` | 편집기를 없애고 `textarea`를 원래대로 되돌림 |

## 임시 저장

```js
const editor = NeoEditor.create('#editor', { autosave: { key: `${userId}:post-15` } });

const html = editor.getHTML();
await saveToServer(html);
await editor.clearDraft(html); // 저장하는 동안 더 쓴 내용은 계속 보관
```

입력을 멈추고 1.5초 뒤와 페이지를 떠날 때 저장합니다. 같은 `key`로 다시 열면 `복구`와 `삭제`를 고르는 줄이 나타납니다. 문서 내용과 같으면 묻지 않습니다.

- `key`는 사용자와 문서마다 다르게 정하세요. 같으면 다른 글이 복구될 수 있습니다.
- 글은 서버가 아니라 이 브라우저(IndexedDB, localStorage)에만 남습니다. 여러 사람이 쓰는 컴퓨터라면 로그아웃할 때 지우거나 쓰지 마세요.
- `delay`(ms)와 `maxAgeDays`(기본 7일)로 저장 간격과 보관 기간을 바꿉니다. 공동 편집에서는 동작하지 않습니다.

## 이전 버전 저장

```js
const editor = NeoEditor.create('#editor', { versions: { key: `${userId}:post-15` } });

await saveToServer(editor.getHTML());
await editor.saveVersion(); // 저장할 때마다 남긴다. 이름을 붙이려면 saveVersion('검토본')
```

저절로 남기지 않으므로 글을 저장한 뒤 `saveVersion()`을 부릅니다. `{ key }`를 주면 이 브라우저(IndexedDB)에 남고, 문서마다 50개가 넘으면 오래된 것부터 지웁니다. 개수는 `max`로 바꿉니다. 다른 PC에서는 보이지 않으므로, 여러 사람이 고치는 글이면 서버에 저장하세요.

### 버전을 서버에 저장하기

`versions`에 서버 주소를 적습니다. 문서마다 주소가 달라야 합니다.

```js
NeoEditor.create('#editor', { versions: '/api/versions?post=15', author: '김하늘' }); // 주소는 예시
```

| 요청 | 보내는 것 | 돌려줄 것 |
|---|---|---|
| `GET /api/versions?post=15` | 없음 | `{ "versions": [{ "id": "7", "savedAt": 1798600000000, "author": "김하늘", "name": "검토본" }] }`. `savedAt`은 ms 숫자나 ISO 문자열이고, `author`와 `name`은 없어도 됨 |
| `GET /api/versions?post=15&id=7` | 없음 | `{ "html": "<p>…</p>" }` |
| `POST /api/versions?post=15` | `{ "html", "savedAt", "author", "name" }` (JSON) | `{}` |

- 실패하면 400 이상의 상태와 `{ "message": "이유" }`를 돌려주면 화면에 이유가 보입니다.
- 서버는 로그인한 사용자가 그 문서를 볼 수 있는지 요청마다 확인하고, `author`와 `savedAt`은 보낸 값을 믿지 말고 서버에서 정하세요.
- 글을 저장할 때 서버가 스스로 버전을 남긴다면 `saveVersion()`은 부르지 않아도 됩니다.
- 버전에는 이미지의 주소만 들어 있습니다. 서버에서 이미지를 지우면 예전 버전에서도 보이지 않습니다.

요청 방식이 다르면 `{ list, read, add }`를 직접 줍니다. 모두 Promise를 돌려주고, 실패하면 오류를 던집니다.

```js
NeoEditor.create('#editor', {
  versions: {
    list: async () => [{ id: '7', savedAt: 1798600000000 }],
    read: async (id) => '<p>그때의 글</p>',
    add: async ({ html, savedAt, author, name }) => {},
  },
});
```

## 탭 만들기

글 하나를 쓰는 화면에서 다른 글도 열게 하려면 `documentTabs` 옵션을, 처음부터 여러 글을 여는 화면이면 `createTabs()`를 씁니다.

### 탭 추가 아이콘 넣기

```js
const editor = NeoEditor.create('#editor', { content: savedHTML, documentTabs: { key: `${userId}:tabs` } });

// 저장 버튼: 보고 있는 탭을 저장한다
const tabs = editor.getDocumentTabs();
const { id, title, html } = tabs.getActive(); // 처음 글의 id는 'main'
await saveToServer(id, title, html);
tabs.markSaved(id, html);
```

`editor`는 언제나 처음 글입니다. **추가한 탭의 글은 `editor.getHTML()`에 들어 있지 않으므로** 저장 버튼을 위처럼 고치세요. 폼의 `textarea`와 React/Vue의 값에도 처음 글만 들어갑니다.

- `title`은 처음 글의 탭 이름입니다. `key`, `max`, `editor`는 아래 `createTabs()`의 옵션과 같습니다.
- `key`는 추가한 탭만 남깁니다. 처음 글은 사이트나 `autosave`가 맡습니다.
- 추가한 탭은 처음 에디터의 옵션을 그대로 씁니다. 다르게 할 것만 `editor`에 적습니다. `setDesign()`, `setTheme()`, `setColors()`, `setRadius()`는 모든 탭에 적용됩니다.
- `versions`가 `{ key }`면 탭마다 따로 남습니다. 서버 주소나 함수면 추가한 탭에서는 꺼지므로 `editor: (tab) => ({ versions: '/api/versions?post=' + tab.id })`처럼 주세요.
- `customTools`의 `run(editor)`은 보고 있는 탭의 에디터를 받습니다. 바깥의 `editor` 변수 대신 이 값을 쓰세요.
- `toolbar`를 직접 정했으면 `'newTab'`을 넣어야 아이콘이 보입니다.

### 처음부터 여러 글 열기

`NeoEditor.createTabs()`는 Promise를 돌려줍니다.

```js
const tabs = await NeoEditor.createTabs('#editor', {
  key: `${userId}:tabs`, // 새로고침해도 탭과 쓰던 글이 돌아온다
  documents: [{ id: '15', title: '공지문', html: savedHTML }],
  editor: (tab) => ({ height: 400, versions: { key: `${userId}:${tab.id}` } }),
});

const { id, title, html } = tabs.getActive();
await saveToServer(id, title, html);
tabs.markSaved(id, html); // 저장하지 않았다는 점을 없앤다. 저장하는 동안 더 쓴 내용이 있으면 남는다
```

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `documents` | 빈 글 하나 | 처음에 열 글. `{ id, title, html }`의 배열이며 모두 생략할 수 있음. `key`로 돌아온 탭이 있으면 쓰지 않음 |
| `editor` | 없음 | 에디터 [옵션](#옵션). 탭마다 다르게 하려면 `(tab) => 옵션` 함수. `content`, `autosave`, `collaboration`, `documentTabs`, `language`는 쓸 수 없음 |
| `key` | 없음 | 탭과 글을 이 브라우저에 남길 이름. 사용자마다 달라야 함. 없으면 새로고침할 때 사라짐 |
| `max` | `20` | 열 수 있는 탭의 수 |
| `language` | `'ko'` | 탭과 에디터의 언어. `'ko'`, `'en'` |

| 메서드 | 설명 |
|---|---|
| `open({ id, title, html })` | 새 탭으로 열기. 같은 `id`가 열려 있으면 쓰던 글을 두고 그 탭으로 감. 더 열 수 없으면 `null` |
| `getActive()` | 보고 있는 탭. `{ id, title, html, isDirty, editor }`이며 `editor`에서 에디터의 [메서드](#메서드)를 씀 |
| `getTabs()` | 모든 탭을 순서대로. `editor`는 없음 |
| `activate(id)` | 그 탭 보여주기. 없으면 `false` |
| `rename(id, title)` | 이름 바꾸기. 60자까지 |
| `markSaved(id, html)` | 저장한 것으로 표시. `id`를 생략하면 보고 있는 탭, `html`을 생략하면 지금 글 |
| `hasUnsaved()` | 저장하지 않은 탭이 있는지 |
| `close(id)` | 묻지 않고 닫기 |
| `on(event, handler)` | `add`, `activate`, `change`(글, 이름, 순서), `close`. `handler`는 탭을 받음. 반환된 함수를 부르면 해제 |
| `destroy()` | 모두 없애기. 브라우저에 남긴 탭은 지우지 않음 |

- `versions`를 쓰면 예제처럼 탭마다 `key`나 주소를 다르게 하세요. 같으면 다른 글의 버전이 섞입니다.
- 에디터는 탭을 처음 볼 때 만듭니다. 보지 않은 탭의 `html`은 처음에 준 그대로입니다.
- `key`를 쓰면 바뀐 뒤 1초가 지나거나 페이지를 떠날 때 남기고, 30일 동안 쓰지 않으면 돌아오지 않습니다. 서버의 글이 그사이 바뀌었어도 이 브라우저의 글이 열립니다. 여러 사람이 쓰는 컴퓨터라면 `key`를 쓰지 마세요.
- 같은 `key`를 두 창에서 열면 먼저 연 창만 남기고, 나중 창에는 안내가 보입니다.
- `key` 없이 쓰면 페이지를 떠나기 전에 `hasUnsaved()`로 확인해 알려 주세요.
- 공동 편집은 `documentTabs`의 처음 글에서만 됩니다. React와 Vue 컴포넌트에서는 `documentTabs`를 쓰세요. `createTabs()`는 컴포넌트가 없으므로 화면이 만들어진 뒤 직접 부르고, 없어질 때 `destroy()`를 부릅니다.

## Word 파일

```js
import { exportDocx, importDocx } from '@neo-editor/docx';

const { html, lost } = await importDocx(file); // lost: 옮기지 못한 그림, 도형, 각주, 수식의 개수
editor.setHTML(html);

const blob = await exportDocx(editor.getHTML()); // 추적 중인 변경은 적용한 상태로 저장
```

### 툴바에 Word 버튼 넣기

Word 버튼은 기본 툴바에 없습니다. `customTools`로 넣습니다. 아이콘까지 넣은 예는 데모의 `apps/demo/src/main.ts`에 있습니다.

```js
const editor = NeoEditor.create('#editor', {
  toolbar: [...NeoEditor.defaultToolbar, '|', 'custom:openDocx', 'custom:saveDocx'],
  customTools: {
    openDocx: {
      label: 'Word 열기',
      run: () => {
        const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.docx' });
        input.onchange = async () => {
          try {
            editor.setHTML((await importDocx(input.files[0])).html); // 쓰던 글은 불러온 내용으로 바뀐다
            await editor.uploadEmbeddedImages(); // uploadImage를 연결했을 때
          } catch (error) {
            alert(error.message);
          }
        };
        input.click();
      },
    },
    saveDocx: {
      label: 'Word 저장',
      run: async () => {
        const url = URL.createObjectURL(await exportDocx(editor.getHTML()));
        Object.assign(document.createElement('a'), { href: url, download: '문서.docx' }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
    },
  },
});
```

### 옮기지 않는 것

예전 `.doc` 파일, 머리글/바닥글, 각주, 수식, 도형은 옮기지 않습니다. 줄간격은 배수를 그대로 옮기므로 Word에서 조금 더 넓게 보입니다.

## 공동 편집

직접 실행해 보려면 터미널 두 개가 필요합니다.

```powershell
corepack pnpm collab
corepack pnpm dev
```

<http://localhost:5173/collab.html>을 창 두 개로 엽니다. (5173, 5174 포트만 허용합니다.)

```js
import { createCollaboration } from '@neo-editor/collab';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';

const doc = new Y.Doc();
const provider = new WebsocketProvider('wss://example.com/collab', '문서-1', doc);
NeoEditor.create('#editor', {
  collaboration: createCollaboration({ document: doc, awareness: provider.awareness, user: { name: '홍길동' } }),
});
```

서버는 `packages/collab-server`를 씁니다. `authorize`에서 로그인과 문서 권한을 반드시 확인하세요. 예제는 `examples/collab/server.mjs`에 있습니다. 함께 편집할 때 저장의 기준은 HTML이 아니라 서버의 `save`로 넘어오는 상태입니다. `save`가 실패하면 간격을 늘려 가며(최대 1분) 다시 부르고, 서버를 끌 때는 `close()`를 기다립니다.

## 메일 보내기

에디터는 메일을 직접 보내지 않습니다. 메일용으로 바꾼 결과를 서버로 보내 발송합니다.

```js
const { html, text, attachments, warnings } = await editor.exportEmail();
```

본문의 base64 이미지는 첨부 파일로 분리됩니다. 추적 중인 변경은 모두 적용한 상태로 나갑니다.

받는 사람마다 이름 등을 바꿔 보내려면 `variables` 옵션으로 자리의 이름을 정하고, 보낼 때 값을 줍니다.

```js
const editor = NeoEditor.create('#editor', { variables: ['이름', '회사'] });

for (const person of people) {
  const mail = await editor.exportEmail({ variables: { 이름: person.name, 회사: person.company } });
  if (mail.warnings.length) continue; // 바꾸지 않은 자리가 남았는지 확인
  await send(person.email, mail); // 사용하는 서버로 보내는 함수
}
```

값은 글자로만 들어가므로 HTML이 섞여 있어도 실행되지 않습니다. 링크 주소 속의 `{이름}`도 바뀝니다. 값을 주지 않은 자리는 그대로 남고 `warnings`에 나옵니다.

## 메일 서버

`packages/mail-server`는 Node용 발송 모듈입니다. 인증은 반드시 직접 구현해야 합니다.

```js
import { createMailServer } from '@neo-editor/mail-server';

const mail = createMailServer({
  transport: process.env.SMTP_URL,          // smtps://계정:비밀번호@smtp.example.com
  from: '알림 <noreply@example.com>',
  authorize: async (req) => (await session(req))?.userId ?? null, // null이면 거절
  allowRecipient: (address) => address.endsWith('@example.com'),  // 선택
});

// Node http: mail.handler(req, res)
// Express, NestJS 등: await mail.send(userId, req.body)
```

직접 실행해 볼 수 있는 예제입니다. SMTP를 설정하지 않으면 메일을 보내지 않고 `examples/mail-server/out`에 `.eml`로 저장합니다.

```powershell
corepack pnpm build
node examples/mail-server/server.mjs
```

## 자주 겪는 문제

| 증상 | 확인할 것 |
|---|---|
| 저장한 HTML이 너무 큼 | [`uploadImage`](#이미지-업로드)를 연결했는지 확인 |
| 저장한 글에 방금 넣은 이미지가 없음 | 업로드가 끝나기 전일 수 있음. `isUploading()`으로 확인 |
| 넣은 태그나 스타일이 사라짐 | 지원하지 않거나 위험한 내용은 지워짐. `setHTML()`이 돌려주는 `removed`로 확인 |
| 저장한 글의 모양이 에디터와 다름 | [`content.css`와 `oe-content`](#저장한-글-보여주기)를 넣었는지 확인 |
| 툴바가 보이지 않음 | `toolbar: false`, `readOnly`, 또는 `toolbarCollapsible: false`로 접은 상태인지 확인 |
| 추가한 템플릿이나 서명이 다른 PC에서 보이지 않음 | 기본으로 브라우저에 저장됨. [`userTemplates`](#템플릿-저장)와 `signature`를 서버에 연결 |
| 한 PC를 여러 사람이 쓰는데 템플릿이 섞임 | `userTemplates: { key: userId }`로 나눔 |
| `글자 읽기`에서 필요한 파일을 불러오지 못했다고 나옴 | `files`에 적은 폴더에 파일을 복사했는지, `languages`에 적은 언어의 데이터가 있는지, `.mjs`를 `text/javascript`로 보내는지 확인 |
| `파일 첨부`, `받는 사람 정보`, `글자 읽기` 버튼이 없음 | [`uploadFile`](#파일-첨부), [`variables`](#메일-보내기), [`ocr`](#글자-읽기-연결)을 줬는지 확인 |
| `탭 추가` 버튼이 없음 | [`documentTabs`](#탭-추가-아이콘-넣기)를 켰는지, `toolbar`를 직접 정했으면 `'newTab'`을 넣었는지 확인 |
| 추가한 탭의 글이 저장되지 않음 | `editor.getHTML()`은 처음 글만 돌려줌. `editor.getDocumentTabs().getActive()`로 읽어 저장 |
| 저장했는데 탭의 점이 사라지지 않음 | 저장한 뒤 `markSaved(id, html)`을 불렀는지 확인 |
| 새로고침하면 추가한 탭이 사라짐 | `documentTabs: { key }`를 줬는지, 같은 `key`로 다른 창에서 먼저 열어 두지 않았는지 확인 |
| `unknown toolbar item` 오류 | `toolbar`의 도구 이름을 [옵션](#옵션)의 목록과 비교 |
