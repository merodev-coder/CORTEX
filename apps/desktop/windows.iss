[Setup]
AppId=merodev-coder.CORTEX
AppName=Backsol
AppVersion={#AppVersion}
AppPublisher=merodev-coder
AppPublisherURL=https://github.com/merodev-coder/PIXEL
VersionInfoVersion={#AppVersion}.0
DefaultDirName={localappdata}\Programs\Backsol
DefaultGroupName=Backsol
DisableProgramGroupPage=yes
AllowNoIcons=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
WizardStyle=modern
SetupIconFile=out\native\friend.ico
UninstallDisplayIcon={app}\Backsol.exe
OutputBaseFilename=Backsol-Setup-{#AppVersion}-x64
Compression=lzma2/fast
SolidCompression=yes
RestartApplications=no
CloseApplicationsFilter=CORTEX.exe,Backsol.exe,WindowsInput.exe

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; Flags: unchecked

[Files]
Source: "{#Payload}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
Type: files; Name: "{app}\CORTEX.exe"
Type: files; Name: "{userprograms}\CORTEX\CORTEX.lnk"
Type: files; Name: "{userdesktop}\CORTEX.lnk"

[Icons]
Name: "{group}\Backsol"; Filename: "{app}\Backsol.exe"; WorkingDir: "{app}"
Name: "{userdesktop}\Backsol"; Filename: "{app}\Backsol.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\Backsol.exe"; Description: "{cm:LaunchProgram,Backsol}"; WorkingDir: "{app}"; Flags: nowait postinstall skipifsilent
