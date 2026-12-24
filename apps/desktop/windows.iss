[Setup]
AppId=merodev-coder.CORTEX
AppName=Pixel
AppVersion={#AppVersion}
AppPublisher=merodev-coder
AppPublisherURL=https://github.com/merodev-coder/PIXEL
VersionInfoVersion={#AppVersion}.0
DefaultDirName={localappdata}\Programs\Pixel
DefaultGroupName=Pixel
DisableProgramGroupPage=yes
AllowNoIcons=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
WizardStyle=modern
SetupIconFile=out\native\friend.ico
UninstallDisplayIcon={app}\Pixel.exe
OutputBaseFilename=Pixel-Setup-{#AppVersion}-x64
Compression=lzma2/fast
SolidCompression=yes
RestartApplications=no
CloseApplicationsFilter=CORTEX.exe,Backsol.exe,Pixel.exe,WindowsInput.exe

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; Flags: unchecked

[Files]
Source: "{#Payload}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
Type: files; Name: "{app}\Backsol.exe"
Type: files; Name: "{userprograms}\Backsol\Backsol.lnk"
Type: files; Name: "{userdesktop}\Backsol.lnk"
Type: files; Name: "{app}\CORTEX.exe"
Type: files; Name: "{userprograms}\CORTEX\CORTEX.lnk"
Type: files; Name: "{userdesktop}\CORTEX.lnk"

[Icons]
Name: "{group}\Pixel"; Filename: "{app}\Pixel.exe"; WorkingDir: "{app}"
Name: "{userdesktop}\Pixel"; Filename: "{app}\Pixel.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\Pixel.exe"; Description: "{cm:LaunchProgram,Pixel}"; WorkingDir: "{app}"; Flags: nowait postinstall skipifsilent
Filename: "{app}\Pixel.exe"; WorkingDir: "{app}"; Flags: nowait skipifnotsilent; Check: IsPixelUpdate

[Code]
function OpenProcess(Access: LongWord; Inherit: Boolean; PID: LongWord): THandle;
  external 'OpenProcess@kernel32.dll stdcall';
function WaitForSingleObject(Handle: THandle; Timeout: LongWord): LongWord;
  external 'WaitForSingleObject@kernel32.dll stdcall';
function CloseHandle(Handle: THandle): Boolean;
  external 'CloseHandle@kernel32.dll stdcall';

function IsPixelUpdate: Boolean;
begin
  Result := StrToIntDef(ExpandConstant('{param:PIXELPID|0}'), 0) > 0;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Parent: THandle;
begin
  Result := '';
  if not IsPixelUpdate then Exit;
  Parent := OpenProcess($00100000, False, StrToInt(ExpandConstant('{param:PIXELPID}')));
  if Parent = 0 then Exit;
  if WaitForSingleObject(Parent, 30000) <> 0 then
    Result := 'Close Pixel before updating.';
  CloseHandle(Parent);
end;
