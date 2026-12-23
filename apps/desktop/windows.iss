[Setup]
AppId=merodev-coder.CORTEX
AppName=CORTEX
AppVersion={#AppVersion}
AppPublisher=merodev-coder
AppPublisherURL=https://github.com/merodev-coder/CORTEX
VersionInfoVersion={#AppVersion}.0
DefaultDirName={localappdata}\Programs\CORTEX
DefaultGroupName=CORTEX
DisableProgramGroupPage=yes
AllowNoIcons=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
WizardStyle=modern
SetupIconFile=out\native\cortex.ico
UninstallDisplayIcon={app}\CORTEX.exe
OutputBaseFilename=CORTEX-Setup-{#AppVersion}-x64
Compression=lzma2/fast
SolidCompression=yes
RestartApplications=no
CloseApplicationsFilter=CORTEX.exe,WindowsInput.exe

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; Flags: unchecked

[Files]
Source: "{#Payload}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\CORTEX"; Filename: "{app}\CORTEX.exe"; WorkingDir: "{app}"
Name: "{userdesktop}\CORTEX"; Filename: "{app}\CORTEX.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\CORTEX.exe"; Description: "{cm:LaunchProgram,CORTEX}"; WorkingDir: "{app}"; Flags: nowait postinstall skipifsilent
