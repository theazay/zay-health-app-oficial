; Instalador do aplicativo (Inno Setup 6): por usuário, sem administrador. O app não guarda dado de saúde:
; em %LOCALAPPDATA%\ZayHealthCloud ficam o endereço do servidor e a sessão, e desinstalar apaga os dois.

#define AppNome "Zay Health Cloud"
#define AppVersao "0.6.0"
#define AppExe "Zay Health Cloud.exe"
#define AppEditor "AZAY"
#define AppURL "https://github.com/theazay/zay-health-app-oficial"

[Setup]
AppId={{6E0B7C54-3C0E-4E6F-9D53-5A0D3C1B7E21}
AppName={#AppNome}
AppVersion={#AppVersao}
AppPublisher={#AppEditor}
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}
DefaultDirName={localappdata}\Programs\{#AppNome}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=dist\instalador
OutputBaseFilename=Zay-Health-Cloud-Setup-{#AppVersao}
SetupIconFile=icone.ico
UninstallDisplayIcon={app}\{#AppExe}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
AppMutex=ZayHealthCloud
CloseApplications=yes

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

#ifndef PastaApp
  #define PastaApp "dist\Zay Health Cloud"
#endif

[Files]
Source: "{#PastaApp}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\{#AppNome}"; Filename: "{app}\{#AppExe}"
Name: "{userdesktop}\{#AppNome}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,{#AppNome}}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
Type: filesandordirs; Name: "{localappdata}\ZayHealthCloud"
