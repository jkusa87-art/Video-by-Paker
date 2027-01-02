; Instalator „Całe Twoje Wideo i Muzyka by Paker” – NSIS 3, kodowanie UTF-8
Unicode true
ManifestDPIAware true
!define APPNAME "All Your Video and Music by Paker"
!define EXE "Video by Paker.exe"
!define PLAYER "player\PakerPlayer.exe"
!ifndef VERSION
  !define VERSION "3.0.2"
!endif
!ifndef SRCDIR
  !define SRCDIR "dist\win-unpacked"
!endif
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PakerVideo"

OutFile "Video-Setup-${VERSION}.exe"
InstallDir "$PROGRAMFILES64\Video by Paker"
InstallDirRegKey HKLM "${UNINSTKEY}" "InstallLocation"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
SetCompressorDictSize 64
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "Instalator ${APPNAME}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Copyright © 2026 PakerSoft (pakersoft.com) – licencja GPL v3"
VIAddVersionKey "CompanyName" "Paker"

!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "nsDialogs.nsh"
!include "skroty.nsh"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "welcome.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "header.bmp"
!define MUI_ABORTWARNING
!define MUI_LANGDLL_REGISTRY_ROOT "HKLM"
!define MUI_LANGDLL_REGISTRY_KEY "Software\Paker\Video"
!define MUI_LANGDLL_REGISTRY_VALUENAME "InstallerLanguage"

!define MUI_WELCOMEPAGE_TITLE "$(T_WELCOME)"
!define MUI_WELCOMEPAGE_TEXT "$(T_WELCOME_TEXT)"

!define MUI_PAGE_CUSTOMFUNCTION_SHOW WelcomeAnimShow
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE WelcomeAnimLeave
!insertmacro MUI_PAGE_WELCOME
Page custom LangPageShow LangPageLeave

; ───── animowany ekran powitalny (4 klatki, kolejność tam i z powrotem) ─────
Var AnimIdx
Var AnimImg
Function WelcomeAnimShow
  InitPluginsDir
  File "/oname=$PLUGINSDIR\wa1.bmp" "welcome-1.bmp"
  File "/oname=$PLUGINSDIR\wa2.bmp" "welcome-2.bmp"
  File "/oname=$PLUGINSDIR\wa3.bmp" "welcome-3.bmp"
  File "/oname=$PLUGINSDIR\wa4.bmp" "welcome-4.bmp"
  StrCpy $AnimIdx 0
  StrCpy $AnimImg ""
  ${NSD_CreateTimer} WelcomeAnimTick 200
FunctionEnd
Function WelcomeAnimTick
  Push $0
  IntOp $AnimIdx $AnimIdx + 1
  ${If} $AnimIdx >= 6
    StrCpy $AnimIdx 0
  ${EndIf}
  ${If} $AnimIdx > 3
    IntOp $0 7 - $AnimIdx
  ${Else}
    IntOp $0 $AnimIdx + 1
  ${EndIf}
  ${If} $AnimImg != ""
    ${NSD_FreeImage} $AnimImg
  ${EndIf}
  ${NSD_SetStretchedImage} $mui.WelcomePage.Image "$PLUGINSDIR\wa$0.bmp" $AnimImg
  Pop $0
FunctionEnd
Function WelcomeAnimLeave
  ${NSD_KillTimer} WelcomeAnimTick
FunctionEnd

!insertmacro MUI_PAGE_LICENSE "license.txt"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES

!define MUI_FINISHPAGE_TITLE "$(T_FINISH)"
!define MUI_FINISHPAGE_TEXT "$(T_FINISH_TEXT)"
!define MUI_FINISHPAGE_RUN ""
!define MUI_FINISHPAGE_RUN_TEXT "$(T_RUN)"
!define MUI_FINISHPAGE_RUN_FUNCTION RunAsUser
!define MUI_PAGE_CUSTOMFUNCTION_SHOW FinishImgShow
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!define LP_FULL
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Polish"
!insertmacro MUI_LANGUAGE "German"
!insertmacro MUI_LANGUAGE "French"
!insertmacro MUI_LANGUAGE "Spanish"
!insertmacro MUI_LANGUAGE "Italian"
!insertmacro MUI_LANGUAGE "PortugueseBR"
!insertmacro MUI_LANGUAGE "Dutch"
!insertmacro MUI_LANGUAGE "Czech"
!insertmacro MUI_LANGUAGE "Slovak"
!insertmacro MUI_LANGUAGE "Ukrainian"
!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "Turkish"
!insertmacro MUI_LANGUAGE "SimpChinese"
!include "langpage.nsh"
!insertmacro MUI_RESERVEFILE_LANGDLL

LangString APPTITLE ${LANG_POLISH} "Całe Twoje Wideo i Muzyka by Paker"
LangString T_WELCOME ${LANG_POLISH} "Całe Twoje Wideo i Muzyka by Paker"
LangString T_WELCOME_TEXT ${LANG_POLISH} "YouTube, Netflix, Spotify oraz filmy i muzyka z dysku w jednym programie.$\r$\n$\r$\nFilmy odtwarza oficjalny odtwarzacz YouTube. Wyszukiwanie, na czasie, a po zalogowaniu na konto Google także subskrypcje, playlisty i polubione filmy.$\r$\n$\r$\nKliknij Dalej, aby kontynuować."
LangString T_FINISH ${LANG_POLISH} "Gotowe"
LangString T_FINISH_TEXT ${LANG_POLISH} "Program Całe Twoje Wideo i Muzyka by Paker jest zainstalowany.$\r$\n$\r$\nFilmy odtwarza oficjalny odtwarzacz YouTube. Logowanie na konto Google odbywa się w Twojej przeglądarce."
LangString T_RUN ${LANG_POLISH} "Uruchom Całe Twoje Wideo i Muzyka by Paker"
LangString M_X64 ${LANG_POLISH} "Ten program wymaga 64-bitowego Windows 10 lub 11."
LangString M_SHORTCUT ${LANG_POLISH} "YouTube, Netflix, Spotify oraz filmy i muzyka z dysku w jednym programie"
LangString APPTITLE ${LANG_ENGLISH} "All Your Video and Music by Paker"
LangString T_WELCOME ${LANG_ENGLISH} "All Your Video and Music by Paker"
LangString T_WELCOME_TEXT ${LANG_ENGLISH} "YouTube, Netflix, Spotify and your own videos and music in one app.$\r$\n$\r$\nVideos play in the official YouTube player. Search and trending, and after signing in with your Google account also your subscriptions, playlists and liked videos.$\r$\n$\r$\nClick Next to continue."
LangString T_FINISH ${LANG_ENGLISH} "Done"
LangString T_FINISH_TEXT ${LANG_ENGLISH} "All Your Video and Music by Paker is installed.$\r$\n$\r$\nVideos play in the official YouTube player. Signing in to your Google account happens in your browser."
LangString T_RUN ${LANG_ENGLISH} "Run All Your Video and Music by Paker"
LangString M_X64 ${LANG_ENGLISH} "This program requires 64-bit Windows 10 or 11."
LangString M_SHORTCUT ${LANG_ENGLISH} "YouTube, Netflix, Spotify and your own videos and music in one app"
LangString APPTITLE ${LANG_GERMAN} "Ihre ganzen Videos und Musik by Paker"
LangString T_WELCOME ${LANG_GERMAN} "Ihre ganzen Videos und Musik by Paker"
LangString T_WELCOME_TEXT ${LANG_GERMAN} "YouTube, Netflix, Spotify und eigene Videos und Musik in einem Programm.$\r$\n$\r$\nVideos laufen im offiziellen YouTube-Player. Suche und Trends, nach der Anmeldung mit dem Google-Konto auch Abos, Playlists und Videos, die Ihnen gefallen.$\r$\n$\r$\nKlicken Sie auf Weiter."
LangString T_FINISH ${LANG_GERMAN} "Fertig"
LangString T_FINISH_TEXT ${LANG_GERMAN} "Ihre ganzen Videos und Musik by Paker wurde installiert.$\r$\n$\r$\nVideos laufen im offiziellen YouTube-Player. Die Anmeldung beim Google-Konto erfolgt in Ihrem Browser."
LangString T_RUN ${LANG_GERMAN} "Ihre ganzen Videos und Musik by Paker starten"
LangString M_X64 ${LANG_GERMAN} "Dieses Programm benötigt Windows 10 oder 11 (64 Bit)."
LangString M_SHORTCUT ${LANG_GERMAN} "YouTube, Netflix, Spotify und eigene Videos und Musik in einem Programm"
LangString APPTITLE ${LANG_FRENCH} "Toutes vos vidéos et votre musique by Paker"
LangString T_WELCOME ${LANG_FRENCH} "Toutes vos vidéos et votre musique by Paker"
LangString T_WELCOME_TEXT ${LANG_FRENCH} "YouTube, Netflix, Spotify et vos vidéos et votre musique dans un seul programme.$\r$\n$\r$\nLes vidéos sont lues par le lecteur YouTube officiel. Recherche et tendances, et après connexion à votre compte Google, vos abonnements, playlists et vidéos aimées.$\r$\n$\r$\nCliquez sur Suivant pour continuer."
LangString T_FINISH ${LANG_FRENCH} "Terminé"
LangString T_FINISH_TEXT ${LANG_FRENCH} "Toutes vos vidéos et votre musique by Paker est installé.$\r$\n$\r$\nLes vidéos sont lues par le lecteur YouTube officiel. La connexion au compte Google se fait dans votre navigateur."
LangString T_RUN ${LANG_FRENCH} "Lancer Toutes vos vidéos et votre musique by Paker"
LangString M_X64 ${LANG_FRENCH} "Ce programme nécessite Windows 10 ou 11 en 64 bits."
LangString M_SHORTCUT ${LANG_FRENCH} "YouTube, Netflix, Spotify et vos vidéos et votre musique dans un seul programme"
LangString APPTITLE ${LANG_SPANISH} "Todos tus vídeos y música by Paker"
LangString T_WELCOME ${LANG_SPANISH} "Todos tus vídeos y música by Paker"
LangString T_WELCOME_TEXT ${LANG_SPANISH} "YouTube, Netflix, Spotify y tus vídeos y tu música en un solo programa.$\r$\n$\r$\nLos vídeos se reproducen en el reproductor oficial de YouTube. Búsqueda y tendencias y, al iniciar sesión con tu cuenta de Google, tus suscripciones, listas y vídeos que te gustan.$\r$\n$\r$\nHaz clic en Siguiente para continuar."
LangString T_FINISH ${LANG_SPANISH} "Listo"
LangString T_FINISH_TEXT ${LANG_SPANISH} "Todos tus vídeos y música by Paker está instalado.$\r$\n$\r$\nLos vídeos se reproducen en el reproductor oficial de YouTube. El inicio de sesión en Google se hace en tu navegador."
LangString T_RUN ${LANG_SPANISH} "Ejecutar Todos tus vídeos y música by Paker"
LangString M_X64 ${LANG_SPANISH} "Este programa requiere Windows 10 u 11 de 64 bits."
LangString M_SHORTCUT ${LANG_SPANISH} "YouTube, Netflix, Spotify y tus vídeos y tu música en un solo programa"
LangString APPTITLE ${LANG_ITALIAN} "Tutti i tuoi video e musica by Paker"
LangString T_WELCOME ${LANG_ITALIAN} "Tutti i tuoi video e musica by Paker"
LangString T_WELCOME_TEXT ${LANG_ITALIAN} "YouTube, Netflix, Spotify e i tuoi video e la tua musica in un solo programma.$\r$\n$\r$\nI video sono riprodotti dal player ufficiale di YouTube. Ricerca e tendenze e, dopo l’accesso con l’account Google, iscrizioni, playlist e video piaciuti.$\r$\n$\r$\nFai clic su Avanti per continuare."
LangString T_FINISH ${LANG_ITALIAN} "Fine"
LangString T_FINISH_TEXT ${LANG_ITALIAN} "Tutti i tuoi video e musica by Paker è installato.$\r$\n$\r$\nI video sono riprodotti dal player ufficiale di YouTube. L’accesso all’account Google avviene nel browser."
LangString T_RUN ${LANG_ITALIAN} "Avvia Tutti i tuoi video e musica by Paker"
LangString M_X64 ${LANG_ITALIAN} "Questo programma richiede Windows 10 o 11 a 64 bit."
LangString M_SHORTCUT ${LANG_ITALIAN} "YouTube, Netflix, Spotify e i tuoi video e la tua musica in un solo programma"
LangString APPTITLE ${LANG_PORTUGUESEBR} "Todos os seus vídeos e música by Paker"
LangString T_WELCOME ${LANG_PORTUGUESEBR} "Todos os seus vídeos e música by Paker"
LangString T_WELCOME_TEXT ${LANG_PORTUGUESEBR} "YouTube, Netflix, Spotify e os seus vídeos e músicas num só programa.$\r$\n$\r$\nOs vídeos são reproduzidos no leitor oficial do YouTube. Pesquisa e tendências e, depois de entrar na conta Google, as suas inscrições, playlists e vídeos de que gostou.$\r$\n$\r$\nClique em Seguinte para continuar."
LangString T_FINISH ${LANG_PORTUGUESEBR} "Concluído"
LangString T_FINISH_TEXT ${LANG_PORTUGUESEBR} "Todos os seus vídeos e música by Paker está instalado.$\r$\n$\r$\nOs vídeos são reproduzidos no leitor oficial do YouTube. O início de sessão na conta Google é feito no navegador."
LangString T_RUN ${LANG_PORTUGUESEBR} "Executar Todos os seus vídeos e música by Paker"
LangString M_X64 ${LANG_PORTUGUESEBR} "Este programa requer Windows 10 ou 11 de 64 bits."
LangString M_SHORTCUT ${LANG_PORTUGUESEBR} "YouTube, Netflix, Spotify e os seus vídeos e músicas num só programa"
LangString APPTITLE ${LANG_DUTCH} "Al uw video’s en muziek by Paker"
LangString T_WELCOME ${LANG_DUTCH} "Al uw video’s en muziek by Paker"
LangString T_WELCOME_TEXT ${LANG_DUTCH} "YouTube, Netflix, Spotify en uw eigen video’s en muziek in één programma.$\r$\n$\r$\nVideo’s spelen af in de officiële YouTube-speler. Zoeken en trending, en na inloggen met je Google-account ook je abonnementen, afspeellijsten en leuk gevonden video’s.$\r$\n$\r$\nKlik op Volgende om verder te gaan."
LangString T_FINISH ${LANG_DUTCH} "Klaar"
LangString T_FINISH_TEXT ${LANG_DUTCH} "Al uw video’s en muziek by Paker is geïnstalleerd.$\r$\n$\r$\nVideo’s spelen af in de officiële YouTube-speler. Inloggen bij je Google-account gebeurt in je browser."
LangString T_RUN ${LANG_DUTCH} "Al uw video’s en muziek by Paker starten"
LangString M_X64 ${LANG_DUTCH} "Dit programma vereist 64-bits Windows 10 of 11."
LangString M_SHORTCUT ${LANG_DUTCH} "YouTube, Netflix, Spotify en uw eigen video’s en muziek in één programma"
LangString APPTITLE ${LANG_CZECH} "Všechna vaše videa a hudba by Paker"
LangString T_WELCOME ${LANG_CZECH} "Všechna vaše videa a hudba by Paker"
LangString T_WELCOME_TEXT ${LANG_CZECH} "YouTube, Netflix, Spotify a vaše videa a hudba v jednom programu.$\r$\n$\r$\nVidea přehrává oficiální přehrávač YouTube. Vyhledávání a trendy, po přihlášení účtem Google také odběry, playlisty a videa, která se vám líbí.$\r$\n$\r$\nPokračujte kliknutím na Další."
LangString T_FINISH ${LANG_CZECH} "Hotovo"
LangString T_FINISH_TEXT ${LANG_CZECH} "Všechna vaše videa a hudba by Paker je nainstalován.$\r$\n$\r$\nVidea přehrává oficiální přehrávač YouTube. Přihlášení k účtu Google probíhá ve vašem prohlížeči."
LangString T_RUN ${LANG_CZECH} "Spustit Všechna vaše videa a hudba by Paker"
LangString M_X64 ${LANG_CZECH} "Tento program vyžaduje 64bitový Windows 10 nebo 11."
LangString M_SHORTCUT ${LANG_CZECH} "YouTube, Netflix, Spotify a vaše videa a hudba v jednom programu"
LangString APPTITLE ${LANG_SLOVAK} "Všetky vaše videá a hudba by Paker"
LangString T_WELCOME ${LANG_SLOVAK} "Všetky vaše videá a hudba by Paker"
LangString T_WELCOME_TEXT ${LANG_SLOVAK} "YouTube, Netflix, Spotify a vaše videá a hudba v jednom programe.$\r$\n$\r$\nVideá prehráva oficiálny prehrávač YouTube. Vyhľadávanie a trendy, po prihlásení účtom Google aj odbery, playlisty a videá, ktoré sa vám páčia.$\r$\n$\r$\nPokračujte kliknutím na Ďalej."
LangString T_FINISH ${LANG_SLOVAK} "Hotovo"
LangString T_FINISH_TEXT ${LANG_SLOVAK} "Všetky vaše videá a hudba by Paker je nainštalovaný.$\r$\n$\r$\nVideá prehráva oficiálny prehrávač YouTube. Prihlásenie do účtu Google prebieha vo vašom prehliadači."
LangString T_RUN ${LANG_SLOVAK} "Spustiť Všetky vaše videá a hudba by Paker"
LangString M_X64 ${LANG_SLOVAK} "Tento program vyžaduje 64-bitový Windows 10 alebo 11."
LangString M_SHORTCUT ${LANG_SLOVAK} "YouTube, Netflix, Spotify a vaše videá a hudba v jednom programe"
LangString APPTITLE ${LANG_UKRAINIAN} "Усі ваші відео та музика by Paker"
LangString T_WELCOME ${LANG_UKRAINIAN} "Усі ваші відео та музика by Paker"
LangString T_WELCOME_TEXT ${LANG_UKRAINIAN} "YouTube, Netflix, Spotify та ваші відео й музика в одній програмі.$\r$\n$\r$\nВідео відтворює офіційний програвач YouTube. Пошук і тренди, а після входу в обліковий запис Google – підписки, плейлисти й відео, що сподобалися.$\r$\n$\r$\nНатисніть «Далі», щоб продовжити."
LangString T_FINISH ${LANG_UKRAINIAN} "Готово"
LangString T_FINISH_TEXT ${LANG_UKRAINIAN} "Усі ваші відео та музика by Paker встановлено.$\r$\n$\r$\nВідео відтворює офіційний програвач YouTube. Вхід в обліковий запис Google відбувається у вашому браузері."
LangString T_RUN ${LANG_UKRAINIAN} "Запустити Усі ваші відео та музика by Paker"
LangString M_X64 ${LANG_UKRAINIAN} "Для програми потрібна 64-бітна Windows 10 або 11."
LangString M_SHORTCUT ${LANG_UKRAINIAN} "YouTube, Netflix, Spotify та ваші відео й музика в одній програмі"
LangString APPTITLE ${LANG_RUSSIAN} "Все ваши видео и музыка by Paker"
LangString T_WELCOME ${LANG_RUSSIAN} "Все ваши видео и музыка by Paker"
LangString T_WELCOME_TEXT ${LANG_RUSSIAN} "YouTube, Netflix, Spotify и ваши видео и музыка в одной программе.$\r$\n$\r$\nВидео воспроизводит официальный плеер YouTube. Поиск и тренды, а после входа в аккаунт Google – подписки, плейлисты и понравившиеся видео.$\r$\n$\r$\nНажмите «Далее», чтобы продолжить."
LangString T_FINISH ${LANG_RUSSIAN} "Готово"
LangString T_FINISH_TEXT ${LANG_RUSSIAN} "Все ваши видео и музыка by Paker установлено.$\r$\n$\r$\nВидео воспроизводит официальный плеер YouTube. Вход в аккаунт Google выполняется в вашем браузере."
LangString T_RUN ${LANG_RUSSIAN} "Запустить Все ваши видео и музыка by Paker"
LangString M_X64 ${LANG_RUSSIAN} "Для программы нужна 64-разрядная Windows 10 или 11."
LangString M_SHORTCUT ${LANG_RUSSIAN} "YouTube, Netflix, Spotify и ваши видео и музыка в одной программе"
LangString APPTITLE ${LANG_TURKISH} "Tüm Videolarınız ve Müziğiniz by Paker"
LangString T_WELCOME ${LANG_TURKISH} "Tüm Videolarınız ve Müziğiniz by Paker"
LangString T_WELCOME_TEXT ${LANG_TURKISH} "YouTube, Netflix, Spotify ve kendi video ve müzikleriniz tek programda.$\r$\n$\r$\nVideolar resmi YouTube oynatıcısında oynatılır. Arama ve gündem; Google hesabınızla giriş yaptıktan sonra abonelikler, oynatma listeleri ve beğenilen videolar.$\r$\n$\r$\nDevam etmek için İleri’ye tıklayın."
LangString T_FINISH ${LANG_TURKISH} "Bitti"
LangString T_FINISH_TEXT ${LANG_TURKISH} "Tüm Videolarınız ve Müziğiniz by Paker yüklendi.$\r$\n$\r$\nVideolar resmi YouTube oynatıcısında oynatılır. Google hesabına giriş tarayıcınızda yapılır."
LangString T_RUN ${LANG_TURKISH} "Tüm Videolarınız ve Müziğiniz by Paker uygulamasını çalıştır"
LangString M_X64 ${LANG_TURKISH} "Bu program 64 bit Windows 10 veya 11 gerektirir."
LangString M_SHORTCUT ${LANG_TURKISH} "YouTube, Netflix, Spotify ve kendi video ve müzikleriniz tek programda"
LangString APPTITLE ${LANG_SIMPCHINESE} "您的全部视频和音乐 by Paker"
LangString T_WELCOME ${LANG_SIMPCHINESE} "您的全部视频和音乐 by Paker"
LangString T_WELCOME_TEXT ${LANG_SIMPCHINESE} "YouTube、Netflix、Spotify 和您自己的视频与音乐，尽在一个程序。$\r$\n$\r$\n视频由官方 YouTube 播放器播放。支持搜索和时下流行；登录 Google 账号后还能查看订阅、播放列表和赞过的视频。$\r$\n$\r$\n点击“下一步”继续。"
LangString T_FINISH ${LANG_SIMPCHINESE} "完成"
LangString T_FINISH_TEXT ${LANG_SIMPCHINESE} "您的全部视频和音乐 by Paker 已安装。$\r$\n$\r$\n视频由官方 YouTube 播放器播放。Google 账号登录在您的浏览器中完成。"
LangString T_RUN ${LANG_SIMPCHINESE} "运行 您的全部视频和音乐 by Paker"
LangString M_X64 ${LANG_SIMPCHINESE} "本程序需要 64 位 Windows 10 或 11。"
LangString M_SHORTCUT ${LANG_SIMPCHINESE} "YouTube、Netflix、Spotify 和您自己的视频与音乐，尽在一个程序"
Name "$(APPTITLE)"
BrandingText "$(APPTITLE) ${VERSION}"


; Uruchomienie programu na koncie użytkownika (bez uprawnień administratora) – przez Eksploratora.
Function RunAsUser
  Exec '"$WINDIR\explorer.exe" "$INSTDIR\${PLAYER}"'
FunctionEnd

Var FinImg
Function FinishImgShow
  InitPluginsDir
  File "/oname=$PLUGINSDIR\fin.bmp" "welcome.bmp"
  ${NSD_SetStretchedImage} $mui.FinishPage.Image "$PLUGINSDIR\fin.bmp" $FinImg
FunctionEnd

Section "Program" SecMain
  SectionIn RO
  SetShellVarContext all
  ; zamknij działającą wersję (aktualizacja)
  nsExec::Exec 'taskkill /im "${EXE}" /f'
  nsExec::Exec 'taskkill /im "PakerPlayer.exe" /f'
  Sleep 400
  ; folder instalacji zawsze kończy się na „Video by Paker” – odinstalowanie nie usunie cudzych plików
  ${GetFileName} "$INSTDIR" $0
  ${If} $0 != "Video by Paker"
    StrCpy $INSTDIR "$INSTDIR\Video by Paker"
  ${EndIf}
  SetOutPath "$INSTDIR"
  ; stary interfejs usuwany, by nie zostały nieużywane pliki po aktualizacji
  File /r /x "*.pdb" "${SRCDIR}\*.*"
  File "license.txt"
  ; Remove stale app-owned links from both desktops before creating the new shortcut.
  ExecWait '"$INSTDIR\${PLAYER}" --cleanup-shortcuts'
  WriteUninstaller "$INSTDIR\Odinstaluj.exe"

  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\${EXE}" "" "$INSTDIR\${EXE}"
  Delete "$SMPROGRAMS\Video by Paker.lnk"
  Delete "$SMPROGRAMS\Vidéo by Paker.lnk"
  Delete "$SMPROGRAMS\Vídeo by Paker.lnk"
  Delete "$SMPROGRAMS\Wideo by Paker.lnk"
  Delete "$SMPROGRAMS\Видео by Paker.lnk"
  Delete "$SMPROGRAMS\Відео by Paker.lnk"
  Delete "$SMPROGRAMS\视频 by Paker.lnk"
  Delete "$SMPROGRAMS\Całe Twoje Wideo by Paker.lnk"
  Delete "$SMPROGRAMS\All Your Video by Paker.lnk"
  Delete "$SMPROGRAMS\Alle Ihre Videos by Paker.lnk"
  Delete "$SMPROGRAMS\Toutes vos vidéos by Paker.lnk"
  Delete "$SMPROGRAMS\Todos tus vídeos by Paker.lnk"
  Delete "$SMPROGRAMS\Tutti i tuoi video by Paker.lnk"
  Delete "$SMPROGRAMS\Todos os seus vídeos by Paker.lnk"
  Delete "$SMPROGRAMS\Al uw video’s by Paker.lnk"
  Delete "$SMPROGRAMS\Všechna vaše videa by Paker.lnk"
  Delete "$SMPROGRAMS\Všetky vaše videá by Paker.lnk"
  Delete "$SMPROGRAMS\Усі ваші відео by Paker.lnk"
  Delete "$SMPROGRAMS\Все ваши видео by Paker.lnk"
  Delete "$SMPROGRAMS\Tüm Videolarınız by Paker.lnk"
  Delete "$SMPROGRAMS\您的全部视频 by Paker.lnk"
  Delete "$SMPROGRAMS\Całe Twoje Wideo i Muzyka by Paker.lnk"
  Delete "$SMPROGRAMS\All Your Video and Music by Paker.lnk"
  Delete "$SMPROGRAMS\Ihre ganzen Videos und Musik by Paker.lnk"
  Delete "$SMPROGRAMS\Toutes vos vidéos et votre musique by Paker.lnk"
  Delete "$SMPROGRAMS\Todos tus vídeos y música by Paker.lnk"
  Delete "$SMPROGRAMS\Tutti i tuoi video e musica by Paker.lnk"
  Delete "$SMPROGRAMS\Todos os seus vídeos e música by Paker.lnk"
  Delete "$SMPROGRAMS\Al uw video’s en muziek by Paker.lnk"
  Delete "$SMPROGRAMS\Všechna vaše videa a hudba by Paker.lnk"
  Delete "$SMPROGRAMS\Všetky vaše videá a hudba by Paker.lnk"
  Delete "$SMPROGRAMS\Усі ваші відео та музика by Paker.lnk"
  Delete "$SMPROGRAMS\Все ваши видео и музыка by Paker.lnk"
  Delete "$SMPROGRAMS\Tüm Videolarınız ve Müziğiniz by Paker.lnk"
  Delete "$SMPROGRAMS\您的全部视频和音乐 by Paker.lnk"
  CreateShortCut "$SMPROGRAMS\$(APPTITLE).lnk" "$INSTDIR\${PLAYER}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "$(M_SHORTCUT)"

  ; adres paker-video:// – powrót z logowania Google do programu
  WriteRegStr HKLM "Software\Classes\paker-video" "" "URL:All Your Video and Music by Paker"
  WriteRegStr HKLM "Software\Classes\paker-video" "URL Protocol" ""
  WriteRegStr HKLM "Software\Classes\paker-video\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKLM "Software\Classes\paker-video\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'

  ; Register a candidate, not an automatic default; preserve previous owners.
  WriteRegStr HKLM "Software\Classes\PakerVideo.Media" "" "All Your Video and Music by Paker media"
  WriteRegStr HKLM "Software\Classes\PakerVideo.Media\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKLM "Software\Classes\PakerVideo.Media\shell\open\command" "" '"$INSTDIR\player\PakerPlayer.exe" "%1"'
  WriteRegStr HKLM "Software\Paker\Video\Capabilities" "ApplicationName" "$(APPTITLE)"
  WriteRegStr HKLM "Software\Paker\Video\Capabilities" "ApplicationDescription" "Video and music player"
  WriteRegStr HKLM "Software\RegisteredApplications" "Video by Paker" "Software\Paker\Video\Capabilities"
  WriteRegStr HKLM "Software\Classes\.mp4\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".mp4" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.mkv\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".mkv" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.avi\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".avi" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.mov\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".mov" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.wmv\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".wmv" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.mpg\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".mpg" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.mpeg\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".mpeg" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.mpe\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".mpe" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.vob\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".vob" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.mts\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".mts" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.m2ts\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".m2ts" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.ts\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".ts" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.webm\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".webm" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.3gp\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".3gp" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.flv\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".flv" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.m4v\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".m4v" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.mp3\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".mp3" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.wav\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".wav" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.flac\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".flac" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.aac\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".aac" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.m4a\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".m4a" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.wma\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".wma" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.ogg\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".ogg" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.opus\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".opus" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.aiff\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".aiff" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.ac3\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".ac3" "PakerVideo.Media"
  WriteRegStr HKLM "Software\Classes\.iso\OpenWithProgids" "PakerVideo.Media" ""
  WriteRegStr HKLM "Software\Paker\Video\Capabilities\FileAssociations" ".iso" "PakerVideo.Media"
  ${IfNot} ${FileExists} "$DESKTOP\$(APPTITLE).lnk"
    CreateShortCut "$DESKTOP\$(APPTITLE).lnk" "$INSTDIR\${PLAYER}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "All Your Video and Music by Paker"
  ${EndIf}
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayName" "$(APPTITLE)"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\${PLAYER},0"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNINSTKEY}" "Publisher" "pakersoft.com"
  WriteRegStr HKLM "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Odinstaluj.exe"'
  WriteRegStr HKLM "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Odinstaluj.exe" /S'
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKLM "${UNINSTKEY}" "EstimatedSize" "$0"

  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

; po cichej aktualizacji z programu (/S /RUN) – uruchom nową wersję na koncie użytkownika
Function .onInstSuccess
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/RUN" $R1
  ${IfNot} ${Errors}
    Exec '"$WINDIR\explorer.exe" "$INSTDIR\${PLAYER}"'
  ${EndIf}
FunctionEnd

Function .onInit
  Call LangParse
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "$(M_X64)"
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd

Function un.onInit
  !insertmacro MUI_UNGETLANGUAGE
  SetRegView 64
FunctionEnd

Section "Uninstall"
  SetShellVarContext all
  nsExec::Exec 'taskkill /im "${EXE}" /f'
  nsExec::Exec 'taskkill /im "PakerPlayer.exe" /f'
  Sleep 300
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\${EXE}"
  DeleteRegValue HKLM "Software\RegisteredApplications" "Video by Paker"
  DeleteRegValue HKLM "Software\Classes\.mp4\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.mkv\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.avi\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.mov\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.wmv\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.mpg\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.mpeg\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.mpe\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.vob\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.mts\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.m2ts\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.ts\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.webm\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.3gp\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.flv\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.m4v\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.mp3\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.wav\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.flac\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.aac\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.m4a\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.wma\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.ogg\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.opus\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.aiff\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.ac3\OpenWithProgids" "PakerVideo.Media"
  DeleteRegValue HKLM "Software\Classes\.iso\OpenWithProgids" "PakerVideo.Media"
  DeleteRegKey HKLM "Software\Classes\PakerVideo.Media"
  ExecWait '"$INSTDIR\${PLAYER}" --cleanup-shortcuts'
  DeleteRegKey HKLM "Software\Paker\Video"
  DeleteRegKey HKLM "Software\Classes\paker-video"
  DeleteRegKey HKCU "Software\Classes\paker-video"
  !insertmacro PakerUsunSkroty "$INSTDIR\${EXE}" all
  !insertmacro PakerUsunSkroty "$INSTDIR\${PLAYER}" all
  Delete "$SMPROGRAMS\Video by Paker.lnk"
  Delete "$SMPROGRAMS\Vidéo by Paker.lnk"
  Delete "$SMPROGRAMS\Vídeo by Paker.lnk"
  Delete "$SMPROGRAMS\Wideo by Paker.lnk"
  Delete "$SMPROGRAMS\Видео by Paker.lnk"
  Delete "$SMPROGRAMS\Відео by Paker.lnk"
  Delete "$SMPROGRAMS\视频 by Paker.lnk"
  Delete "$SMPROGRAMS\Całe Twoje Wideo by Paker.lnk"
  Delete "$SMPROGRAMS\All Your Video by Paker.lnk"
  Delete "$SMPROGRAMS\Alle Ihre Videos by Paker.lnk"
  Delete "$SMPROGRAMS\Toutes vos vidéos by Paker.lnk"
  Delete "$SMPROGRAMS\Todos tus vídeos by Paker.lnk"
  Delete "$SMPROGRAMS\Tutti i tuoi video by Paker.lnk"
  Delete "$SMPROGRAMS\Todos os seus vídeos by Paker.lnk"
  Delete "$SMPROGRAMS\Al uw video’s by Paker.lnk"
  Delete "$SMPROGRAMS\Všechna vaše videa by Paker.lnk"
  Delete "$SMPROGRAMS\Všetky vaše videá by Paker.lnk"
  Delete "$SMPROGRAMS\Усі ваші відео by Paker.lnk"
  Delete "$SMPROGRAMS\Все ваши видео by Paker.lnk"
  Delete "$SMPROGRAMS\Tüm Videolarınız by Paker.lnk"
  Delete "$SMPROGRAMS\您的全部视频 by Paker.lnk"
  Delete "$SMPROGRAMS\Całe Twoje Wideo i Muzyka by Paker.lnk"
  Delete "$SMPROGRAMS\All Your Video and Music by Paker.lnk"
  Delete "$SMPROGRAMS\Ihre ganzen Videos und Musik by Paker.lnk"
  Delete "$SMPROGRAMS\Toutes vos vidéos et votre musique by Paker.lnk"
  Delete "$SMPROGRAMS\Todos tus vídeos y música by Paker.lnk"
  Delete "$SMPROGRAMS\Tutti i tuoi video e musica by Paker.lnk"
  Delete "$SMPROGRAMS\Todos os seus vídeos e música by Paker.lnk"
  Delete "$SMPROGRAMS\Al uw video’s en muziek by Paker.lnk"
  Delete "$SMPROGRAMS\Všechna vaše videa a hudba by Paker.lnk"
  Delete "$SMPROGRAMS\Všetky vaše videá a hudba by Paker.lnk"
  Delete "$SMPROGRAMS\Усі ваші відео та музика by Paker.lnk"
  Delete "$SMPROGRAMS\Все ваши видео и музыка by Paker.lnk"
  Delete "$SMPROGRAMS\Tüm Videolarınız ve Müziğiniz by Paker.lnk"
  Delete "$SMPROGRAMS\您的全部视频和音乐 by Paker.lnk"
  !include "uninstall-files.nsh"
  Delete "$INSTDIR\Odinstaluj.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKLM "${UNINSTKEY}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
