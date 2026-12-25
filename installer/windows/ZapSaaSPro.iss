; ZapSaaSPro - Instalador Oficial Windows (Inno Setup)
; Experiência 100% visual (zero tela preta CMD) com aplicativo nativo na bandeja do Windows.
; Compilado automaticamente pelo GitHub Actions (.github/workflows/build-installer.yml)

#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif

#define AppName "ZapSaaSPro"
#define AppPublisher "ZapSaaSPro"
#define AppURL "https://zapsaaspro.com.br"
#define SourceDir "..\..\release\stage"
#define IconPath "..\..\release\stage\installer\windows\zapsaaspro.ico"

[Setup]
AppId={{863ACFE1-2362-42EA-8946-55D91D21DEC2}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}
AppUpdatesURL={#AppURL}
DefaultDirName={localappdata}\Programs\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\..\release
OutputBaseFilename=ZapSaaSPro-Setup-Windows
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
SetupIconFile={#IconPath}
UninstallDisplayIcon={app}\installer\windows\zapsaaspro.ico
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayName={#AppName}
CloseApplications=yes

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na Área de Trabalho (recomendado)"; GroupDescription: "Atalhos:"
Name: "autostart"; Description: "Iniciar automaticamente com o Windows (na bandeja ao lado do relógio)"; GroupDescription: "Inicialização:"; Flags: checkedonce

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#AppName}"; Filename: "{sys}\wscript.exe"; Parameters: "//B //Nologo ""{app}\installer\windows\ZapSaaSPro-Launcher.vbs"""; WorkingDir: "{app}\installer\windows"; IconFilename: "{app}\installer\windows\zapsaaspro.ico"; Comment: "Abrir ZapSaaSPro (ativo na bandeja do Windows)"
Name: "{group}\Configurar {#AppName}"; Filename: "powershell.exe"; Parameters: "-STA -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""{app}\installer\windows\ZapSaaSPro-Setup-GUI.ps1"""; WorkingDir: "{app}"; IconFilename: "{app}\installer\windows\zapsaaspro.ico"
Name: "{group}\Atualizar {#AppName}"; Filename: "powershell.exe"; Parameters: "-STA -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""{app}\installer\windows\ZapSaaSPro-Update-GUI.ps1"""; WorkingDir: "{app}"; IconFilename: "{app}\installer\windows\zapsaaspro.ico"
Name: "{group}\Encerrar {#AppName}"; Filename: "powershell.exe"; Parameters: "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""{app}\installer\windows\ZapSaaSPro-Stop.ps1"""; WorkingDir: "{app}"; IconFilename: "{app}\installer\windows\zapsaaspro.ico"
Name: "{group}\Desinstalar {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{sys}\wscript.exe"; Parameters: "//B //Nologo ""{app}\installer\windows\ZapSaaSPro-Launcher.vbs"""; WorkingDir: "{app}\installer\windows"; IconFilename: "{app}\installer\windows\zapsaaspro.ico"; Tasks: desktopicon; Comment: "Abrir ZapSaaSPro (ativo na bandeja do Windows)"

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "ZapSaaSPro-Desktop"; ValueData: "wscript.exe //B //Nologo ""{app}\installer\windows\ZapSaaSPro-Launcher.vbs"""; Flags: uninsdeletevalue; Tasks: autostart

[Run]
Filename: "powershell.exe"; Parameters: "-STA -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""{app}\installer\windows\ZapSaaSPro-Setup-GUI.ps1"""; Description: "Abrir o Assistente Visual de Configuração e iniciar na bandeja"; Flags: postinstall nowait skipifsilent

[UninstallRun]
Filename: "powershell.exe"; Parameters: "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File ""{app}\installer\windows\ZapSaaSPro-Stop.ps1"" -Silent"; Flags: runhidden; RunOnceId: "StopZapSaaSPro"

[Messages]
WelcomeLabel2=Este assistente vai instalar o [name/ver] no seu computador.%n%nTudo funciona com interface visual amigável — sem telas pretas de prompt de comando. Ao finalizar, o aplicativo fica ativo ao lado do relógio do Windows com acesso rápido.
FinishedLabelNoIcons=A instalação do [name] {#AppVersion} foi concluída com sucesso!%n%nClique em Concluir para abrir o Assistente Visual e ativar o ícone do [name] na bandeja do Windows.
FinishedLabel=A instalação do [name] {#AppVersion} foi concluída com sucesso!%n%nClique em Concluir para abrir o Assistente Visual e ativar o ícone do [name] na bandeja do Windows.
