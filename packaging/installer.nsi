; SPDX-License-Identifier: GPL-3.0-only
; SLOOP Station's Windows installer. Built on Linux by tools/build-win-installer.mjs with NSIS' own makensis, which
; writes the uninstaller itself: electron-builder's NSIS target needs Wine to run the installer for that.
; For the current user (no administrator): %LOCALAPPDATA%\Programs\SLOOP Station, its Start menu entry, an optional
; desktop shortcut and an entry in "Apps & features". In English, or in Spanish on a Spanish Windows.
;
; makensis -DVERSION=0.4.0 -DSRC=<dist/win-unpacked> -DOUT=<the setup .exe> -DROOT=<the repository> installer.nsi

Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma
RequestExecutionLevel user

!define NAME "SLOOP Station"
!define PUBLISHER "lofisons"
!define URL "https://github.com/lofisons/sloop-station"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${NAME}"
!define PROGID "mjolnir.project"   ; 0.3's .mr projects: their association is taken away
!define UNINST_EXE "Uninstall ${NAME}.exe"

Name "${NAME}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${NAME}"
InstallDirRegKey HKCU "Software\${NAME}" "InstallDir"
BrandingText "${NAME} ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1033 "ProductName" "${NAME}"
VIAddVersionKey /LANG=1033 "CompanyName" "${PUBLISHER}"
VIAddVersionKey /LANG=1033 "FileDescription" "${NAME} setup"
VIAddVersionKey /LANG=1033 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1033 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1033 "LegalCopyright" "GPL-3.0-only"

!include "MUI2.nsh"
!include "FileFunc.nsh"

!define MUI_ICON "${ROOT}\packaging\icon.ico"
!define MUI_UNICON "${ROOT}\packaging\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${NAME}.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(RunText)"
!define MUI_LANGDLL_ALLLANGUAGES

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "${ROOT}\LICENSE"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Spanish"

LangString RunText ${LANG_ENGLISH} "Open ${NAME}"
LangString RunText ${LANG_SPANISH} "Abrir ${NAME}"
LangString AppOpen ${LANG_ENGLISH} "${NAME} is open. Close it and press Retry."
LangString AppOpen ${LANG_SPANISH} "${NAME} está abierto. Ciérralo y pulsa Reintentar."
LangString DescApp ${LANG_ENGLISH} "The app and its Start menu entry."
LangString DescApp ${LANG_SPANISH} "La app y su entrada en el menú Inicio."
LangString DescDesktop ${LANG_ENGLISH} "A shortcut to ${NAME} on the desktop."
LangString DescDesktop ${LANG_SPANISH} "Un acceso directo a ${NAME} en el escritorio."

; the system's language picks the installer's (English unless Windows is in Spanish)
Function .onInit
  StrCmp $LANGUAGE ${LANG_SPANISH} +2 0
    StrCpy $LANGUAGE ${LANG_ENGLISH}
FunctionEnd

; a running SLOOP Station holds its files: ask to close it first (opening its .exe for writing fails while it runs)
!macro CLOSE_APP
  !define _L ${__LINE__}
  IfFileExists "$INSTDIR\${NAME}.exe" 0 closed_${_L}
  retry_${_L}:
  ClearErrors
  FileOpen $0 "$INSTDIR\${NAME}.exe" a
  IfErrors 0 open_${_L}
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(AppOpen)" IDRETRY retry_${_L}
  Abort
  open_${_L}:
  FileClose $0
  closed_${_L}:
  !undef _L
!macroend

Section "${NAME}" SecApp
  SectionIn RO
  !insertmacro CLOSE_APP
  SetOutPath "$INSTDIR"
  ; an update replaces the app's files whole: what the old version had and this one lacks must not stay
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  File /r "${SRC}\*.*"
  Delete "$INSTDIR\Desinstalar ${NAME}.exe"      ; 0.3's uninstaller, in Spanish
  WriteUninstaller "$INSTDIR\${UNINST_EXE}"

  CreateShortCut "$SMPROGRAMS\${NAME}.lnk" "$INSTDIR\${NAME}.exe"

  ; 0.3 opened .mr projects; 0.4 has none
  Call RemoveProjectAssociation

  WriteRegStr HKCU "Software\${NAME}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${NAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${PUBLISHER}"
  WriteRegStr HKCU "${UNINST_KEY}" "URLInfoAbout" "${URL}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${NAME}.exe,0"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\${UNINST_EXE}"'
  WriteRegStr HKCU "${UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\${UNINST_EXE}" /S'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" "$0"
SectionEnd

Section "Desktop shortcut" SecDesktop
  CreateShortCut "$DESKTOP\${NAME}.lnk" "$INSTDIR\${NAME}.exe"
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecApp} "$(DescApp)"
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} "$(DescDesktop)"
!insertmacro MUI_FUNCTION_DESCRIPTION_END

!macro REMOVE_ASSOCIATION un
Function ${un}RemoveProjectAssociation
  ReadRegStr $0 HKCU "Software\Classes\.mr" ""
  StrCmp $0 "${PROGID}" 0 +2
    DeleteRegKey HKCU "Software\Classes\.mr"
  DeleteRegKey HKCU "Software\Classes\${PROGID}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
FunctionEnd
!macroend
!insertmacro REMOVE_ASSOCIATION ""
!insertmacro REMOVE_ASSOCIATION "un."

Section "Uninstall"
  !insertmacro CLOSE_APP
  Delete "$SMPROGRAMS\${NAME}.lnk"
  Delete "$DESKTOP\${NAME}.lnk"
  Call un.RemoveProjectAssociation
  DeleteRegKey HKCU "${UNINST_KEY}"
  DeleteRegKey HKCU "Software\${NAME}"
  ; the app's settings live in its data (%APPDATA%\SLOOP Station), not here: they stay
  RMDir /r "$INSTDIR"
SectionEnd
