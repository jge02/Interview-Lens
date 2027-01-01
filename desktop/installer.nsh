!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "欢迎安装 Interview Lens"
  !define MUI_WELCOMEPAGE_TEXT "接下来可以选择安装位置和桌面快捷方式。$\r$\n$\r$\n点击「安装」前，随时可以取消。"
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customPageAfterChangeDir
  ; Only suppress automatic creation in the installer. Keep normal uninstall cleanup.
  !define DO_NOT_CREATE_DESKTOP_SHORTCUT
  Var LensDesktopBox
  Var LensDesktopChoice
  Page custom LensReview LensSaveChoice

  Function LensReview
    ${StrContains} $0 "${APP_FILENAME}" $INSTDIR
    ${If} $0 == ""
      StrCpy $INSTDIR "$INSTDIR\${APP_FILENAME}"
    ${EndIf}
    !insertmacro MUI_HEADER_TEXT "确认安装" "请核对安装位置，并选择是否创建快捷方式。"
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      MessageBox MB_ICONSTOP "无法显示安装选项，安装已取消。"
      Quit
    ${EndIf}
    ${NSD_CreateLabel} 0 3u 100% 12u "安装位置"
    Pop $0
    ${NSD_CreateLabel} 0 20u 100% 40u "$INSTDIR"
    Pop $0
    ${NSD_CreateCheckbox} 0 68u 100% 14u "在桌面创建「Interview Lens 正式版」快捷方式"
    Pop $LensDesktopBox
    ${If} $LensDesktopChoice == ${BST_CHECKED}
      ${NSD_Check} $LensDesktopBox
    ${EndIf}
    ${NSD_CreateLabel} 0 95u 100% 26u "安装后可从开始菜单打开 Interview Lens 正式版。"
    Pop $0
    nsDialogs::Show
  FunctionEnd

  Function LensSaveChoice
    ${NSD_GetState} $LensDesktopBox $LensDesktopChoice
  FunctionEnd
!macroend

!macro customInstall
  ${If} $LensDesktopChoice == ${BST_CHECKED}
    CreateShortCut "$newDesktopLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
    WinShell::SetLnkAUMI "$newDesktopLink" "${APP_ID}"
  ${EndIf}
!macroend
