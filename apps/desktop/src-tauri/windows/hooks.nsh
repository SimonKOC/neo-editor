; 탐색기의 '연결 프로그램'에 Neo Editor를 넣는다. 지금의 기본 프로그램(.html은 브라우저)은 바꾸지 않는다.
; 그래서 기본 프로그램까지 바꾸는 Tauri의 fileAssociations는 쓰지 않는다.

!define NEO_PROGID "NeoEditor.Document"
!define NEO_CAPABILITIES "Software\NeoEditor\Capabilities"

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "Software\Classes\${NEO_PROGID}" "" "Neo Editor 문서"
  WriteRegStr HKCU "Software\Classes\${NEO_PROGID}\DefaultIcon" "" "$INSTDIR\NeoEditor.exe,0"
  WriteRegStr HKCU "Software\Classes\${NEO_PROGID}\Application" "ApplicationName" "Neo Editor"
  WriteRegStr HKCU "Software\Classes\${NEO_PROGID}\shell\open\command" "" '"$INSTDIR\NeoEditor.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\Applications\NeoEditor.exe" "FriendlyAppName" "Neo Editor"
  WriteRegStr HKCU "Software\Classes\Applications\NeoEditor.exe\shell\open\command" "" '"$INSTDIR\NeoEditor.exe" "%1"'
  ; Windows 설정의 '기본 앱'에서 고를 수 있게 한다.
  WriteRegStr HKCU "${NEO_CAPABILITIES}" "ApplicationName" "Neo Editor"
  WriteRegStr HKCU "${NEO_CAPABILITIES}" "ApplicationDescription" "Neo Editor 문서 편집기"
  WriteRegStr HKCU "Software\RegisteredApplications" "Neo Editor" "${NEO_CAPABILITIES}"
  WriteRegStr HKCU "Software\Classes\.html\OpenWithProgids" "${NEO_PROGID}" ""
  WriteRegStr HKCU "Software\Classes\Applications\NeoEditor.exe\SupportedTypes" ".html" ""
  WriteRegStr HKCU "${NEO_CAPABILITIES}\FileAssociations" ".html" "${NEO_PROGID}"
  WriteRegStr HKCU "Software\Classes\.htm\OpenWithProgids" "${NEO_PROGID}" ""
  WriteRegStr HKCU "Software\Classes\Applications\NeoEditor.exe\SupportedTypes" ".htm" ""
  WriteRegStr HKCU "${NEO_CAPABILITIES}\FileAssociations" ".htm" "${NEO_PROGID}"
  WriteRegStr HKCU "Software\Classes\.docx\OpenWithProgids" "${NEO_PROGID}" ""
  WriteRegStr HKCU "Software\Classes\Applications\NeoEditor.exe\SupportedTypes" ".docx" ""
  WriteRegStr HKCU "${NEO_CAPABILITIES}\FileAssociations" ".docx" "${NEO_PROGID}"
  WriteRegStr HKCU "Software\Classes\.md\OpenWithProgids" "${NEO_PROGID}" ""
  WriteRegStr HKCU "Software\Classes\Applications\NeoEditor.exe\SupportedTypes" ".md" ""
  WriteRegStr HKCU "${NEO_CAPABILITIES}\FileAssociations" ".md" "${NEO_PROGID}"
  WriteRegStr HKCU "Software\Classes\.markdown\OpenWithProgids" "${NEO_PROGID}" ""
  WriteRegStr HKCU "Software\Classes\Applications\NeoEditor.exe\SupportedTypes" ".markdown" ""
  WriteRegStr HKCU "${NEO_CAPABILITIES}\FileAssociations" ".markdown" "${NEO_PROGID}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; 업데이트할 때도 이전 버전을 제거하지만 바로 다시 적는다.
  DeleteRegValue HKCU "Software\Classes\.html\OpenWithProgids" "${NEO_PROGID}"
  DeleteRegValue HKCU "Software\Classes\.htm\OpenWithProgids" "${NEO_PROGID}"
  DeleteRegValue HKCU "Software\Classes\.docx\OpenWithProgids" "${NEO_PROGID}"
  DeleteRegValue HKCU "Software\Classes\.md\OpenWithProgids" "${NEO_PROGID}"
  DeleteRegValue HKCU "Software\Classes\.markdown\OpenWithProgids" "${NEO_PROGID}"
  DeleteRegKey HKCU "Software\Classes\${NEO_PROGID}"
  DeleteRegKey HKCU "Software\Classes\Applications\NeoEditor.exe"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Neo Editor"
  DeleteRegKey HKCU "Software\NeoEditor"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
