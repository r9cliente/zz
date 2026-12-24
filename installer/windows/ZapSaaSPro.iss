; ZapSaaSPro - Instalador Oficial Windows (Inno Setup)
; Compilado automaticamente pelo GitHub Actions (.github/workflows/build-installer.yml)

#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif

#define AppName "ZapSaaSPro"
#define AppPublisher "ZapSaaSPro"
#define AppURL "https://zapsaaspro.com.br"
#define AppExeName "INICIAR.bat"
#define SourceDir "..\..\release\stage"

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
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayName={#AppName}

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExeName}"; WorkingDir: "{app}"
Name: "{group}\Instalar Dependencias ({#AppName})"; Filename: "{app}\INSTALAR.bat"; WorkingDir: "{app}"
Name: "{group}\Atualizar ({#AppName})"; Filename: "{app}\ATUALIZAR.bat"; WorkingDir: "{app}"
Name: "{group}\Parar ({#AppName})"; Filename: "{app}\PARAR.bat"; WorkingDir: "{app}"
Name: "{group}\Desinstalar {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExeName}"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\INSTALAR.bat"; Description: "Instalar todas as dependências e ativar licença"; Flags: postinstall shellexec waituntilterminated
Filename: "{app}\INICIAR.bat"; Description: "Iniciar o {#AppName} agora"; Flags: postinstall shellexec skipifsilent nowait

[Messages]
FinishedLabelNoIcons=A instalação do [name] {#AppVersion} foi concluída com sucesso.%n%nAo concluir, o assistente instalará automaticamente todas as dependências (Node.js, Git, FFmpeg e pacotes) e ativará sua licença de teste.
