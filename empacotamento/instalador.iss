; Instalador do Zay Health — Inno Setup 6 (o padrão dos irmãos).
;
; POR USUÁRIO, sem administrador: programa em %LOCALAPPDATA%\Programs\Zay Health; dados em
; %LOCALAPPDATA%\ZayHealth (o app cria; instalar, atualizar e desinstalar NUNCA tocam neles).
; O AppMutex é o mesmo nome que o launcher registra: atualizar com o app aberto pede para
; fechá-lo primeiro.
;
; Compilar: empacotamento\build.ps1 (gera o exe e passa /DPastaApp).

#define AppNome "Zay Health"
#define AppVersao "1.5.0"
#define AppExe "Zay Health.exe"
#define AppEditor "AZAY"
#define AppURL "https://github.com/theazay/zay-health-app"

[Setup]
AppId={{C2712395-2618-419A-9252-BF7CDFD01595}
AppName={#AppNome}
AppVersion={#AppVersao}
AppPublisher={#AppEditor}
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}
DefaultDirName={localappdata}\Programs\{#AppNome}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=dist\instalador
OutputBaseFilename=Zay-Health-Setup-{#AppVersao}
SetupIconFile=icone.ico
UninstallDisplayIcon={app}\{#AppExe}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
AppMutex=ZayHealth
CloseApplications=yes

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

#ifndef PastaApp
  #define PastaApp "dist\Zay Health"
#endif

[Files]
Source: "{#PastaApp}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\{#AppNome}"; Filename: "{app}\{#AppExe}"
Name: "{userdesktop}\{#AppNome}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,{#AppNome}}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; SÓ o programa. A pasta de dados (%LOCALAPPDATA%\ZayHealth) fica.
Type: filesandordirs; Name: "{app}"

[Code]
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
    MsgBox('O programa foi removido.' + #13#10 + #13#10 +
      'Os seus DADOS de saúde (o que veio do relógio, o diário, as marcas e a configuração) ' +
      'foram preservados em:' + #13#10 + ExpandConstant('{localappdata}\ZayHealth') + #13#10 + #13#10 +
      'Apague essa pasta manualmente se não quiser guardá-los.' + #13#10 +
      'Se você ligou "Iniciar com o Windows", desligue antes de desinstalar (ou apague ' +
      '"Zay Health.vbs" da pasta Inicializar).',
      mbInformation, MB_OK);
end;
