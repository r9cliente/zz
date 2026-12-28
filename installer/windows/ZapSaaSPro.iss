; ZapSaaSPro - Instalador Oficial Windows (Inno Setup)
; Experiência 100% visual (zero tela preta CMD), todos os pacotes embarcados e verificação anti-adulteração SHA-256.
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
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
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
Name: "{group}\{#AppName}"; Filename: "{sys}\wscript.exe"; Parameters: "//B //Nologo ""{app}\installer\windows\ZapSaaSPro-Launcher.vbs"""; WorkingDir: "{app}\installer\windows"; IconFilename: "{app}\installer\windows\zapsaaspro.ico"; Comment: "Abrir ZapSaaSPro (ativo na bandeja do Windows, sem tela preta)"
Name: "{group}\Configurar {#AppName}"; Filename: "{sys}\wscript.exe"; Parameters: "//B //Nologo ""{app}\installer\windows\ZapSaaSPro-Setup-Launcher.vbs"""; WorkingDir: "{app}\installer\windows"; IconFilename: "{app}\installer\windows\zapsaaspro.ico"; Comment: "Abrir Assistente Visual de Configuração"
Name: "{group}\Atualizar {#AppName}"; Filename: "{sys}\wscript.exe"; Parameters: "//B //Nologo ""{app}\installer\windows\ZapSaaSPro-Update-Launcher.vbs"""; WorkingDir: "{app}\installer\windows"; IconFilename: "{app}\installer\windows\zapsaaspro.ico"; Comment: "Verificar atualizações com segurança"
Name: "{group}\Encerrar {#AppName}"; Filename: "{sys}\wscript.exe"; Parameters: "//B //Nologo ""{app}\installer\windows\ZapSaaSPro-Stop-Launcher.vbs"""; WorkingDir: "{app}\installer\windows"; IconFilename: "{app}\installer\windows\zapsaaspro.ico"; Comment: "Encerrar com segurança"
Name: "{group}\Desinstalar {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{sys}\wscript.exe"; Parameters: "//B //Nologo ""{app}\installer\windows\ZapSaaSPro-Launcher.vbs"""; WorkingDir: "{app}\installer\windows"; IconFilename: "{app}\installer\windows\zapsaaspro.ico"; Tasks: desktopicon; Comment: "Abrir ZapSaaSPro (ativo na bandeja do Windows)"

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "ZapSaaSPro-Desktop"; ValueData: "wscript.exe //B //Nologo ""{app}\installer\windows\ZapSaaSPro-Launcher.vbs"""; Flags: uninsdeletevalue; Tasks: autostart

[Run]
Filename: "{sys}\wscript.exe"; Parameters: "//B //Nologo ""{app}\installer\windows\ZapSaaSPro-Setup-Launcher.vbs"""; Description: "Abrir o Assistente Visual de Configuração e ativar na bandeja"; Flags: postinstall nowait skipifsilent

[UninstallRun]
Filename: "{sys}\wscript.exe"; Parameters: "//B //Nologo ""{app}\installer\windows\ZapSaaSPro-Stop-Launcher.vbs"""; Flags: runhidden; RunOnceId: "StopZapSaaSPro"

[Messages]
WelcomeLabel2=Este assistente vai instalar o [name/ver] no seu computador.%n%n• Todos os pacotes necessários já vêm dentro deste instalador.%n• Experiência 100% visual — nenhuma tela preta será aberta.%n• Verificação automática de integridade contra adulterações e cópias não autorizadas.
FinishedLabelNoIcons=A instalação do [name] {#AppVersion} foi concluída com sucesso!%n%nClique em Concluir para abrir o Assistente Visual e ativar o ícone oficial na bandeja do Windows (sem telas pretas).
FinishedLabel=A instalação do [name] {#AppVersion} foi concluída com sucesso!%n%nClique em Concluir para abrir o Assistente Visual e ativar o ícone oficial na bandeja do Windows (sem telas pretas).
