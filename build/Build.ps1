$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Out = Join-Path $PSScriptRoot 'out'
New-Item -ItemType Directory -Force $Out | Out-Null
$Compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $Compiler)) { throw 'Install .NET Framework 4.x build tools.' }
$Icon = Join-Path $Root 'Sightline.ico'
$Launcher = Join-Path $Out 'Sightline.exe'
$Payload = Join-Path $Out 'payload.zip'
& $Compiler /nologo /target:winexe /optimize+ "/win32icon:$Icon" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "/out:$Launcher" (Join-Path $PSScriptRoot 'Launcher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Launcher build failed.' }
& (Join-Path $Root 'runtime\python.exe') -B -X utf8 (Join-Path $PSScriptRoot 'package.py') $Root $Payload
if ($LASTEXITCODE -ne 0) { throw 'Payload build failed.' }
$Setup = Join-Path $Out 'Sightline-Setup.exe'
& $Compiler /nologo /target:winexe /optimize+ "/win32icon:$Icon" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll /reference:Microsoft.CSharp.dll "/resource:$Payload,Payload" "/resource:$Launcher,Launcher" "/resource:$Icon,AppIcon" "/out:$Setup" (Join-Path $PSScriptRoot 'Setup.cs')
if ($LASTEXITCODE -ne 0) { throw 'Installer build failed.' }
Write-Output "Built $Setup"
