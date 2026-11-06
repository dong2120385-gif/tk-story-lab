param([Parameter(Mandatory=$true)][string]$SiteUrl,[Parameter(Mandatory=$true)][string]$PairingCode,[Parameter(Mandatory=$true)][string]$AccessToken,[string]$BridgeSource='')
$ErrorActionPreference='Stop'
$InstallDir=Join-Path $env:LOCALAPPDATA '无限破甲\TKDuckBridge'
$BridgeFile=Join-Path $InstallDir 'bridge.mjs'
$Launcher=Join-Path $InstallDir 'start-bridge.ps1'
if(-not (Get-Command node.exe -ErrorAction SilentlyContinue)){throw '需要先安装 Node.js 22 或更高版本'}
$NodeMajor=[int]((& node.exe --version).TrimStart('v').Split('.')[0]);if($NodeMajor -lt 22){throw 'Node.js 版本过低，需要 22 或更高版本'}
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
if($BridgeSource){Copy-Item -LiteralPath $BridgeSource -Destination $BridgeFile -Force}else{$Embedded='__TK_DUCK_BRIDGE_BASE64__';if($Embedded.StartsWith('__TK_')){throw '安装包不完整，请从 TK 生图桥管理页重新下载'};[IO.File]::WriteAllBytes($BridgeFile,[Convert]::FromBase64String($Embedded))}
& node.exe $BridgeFile self-test
if($LASTEXITCODE -ne 0){throw '本机桥自检失败'}
& node.exe $BridgeFile pair $SiteUrl $PairingCode $AccessToken $env:COMPUTERNAME
if($LASTEXITCODE -ne 0){throw '设备配对失败'}
$NodePath=(Get-Command node.exe).Source
$LauncherBody=@"
`$env:TK_DUCK_BRIDGE_HOME='$($InstallDir.Replace("'","''"))'
& '$($NodePath.Replace("'","''"))' '$($BridgeFile.Replace("'","''"))' run *>> '$($InstallDir.Replace("'","''"))\bridge.log'
"@
[IO.File]::WriteAllText($Launcher,$LauncherBody,(New-Object Text.UTF8Encoding($true)))
$Action=New-ScheduledTaskAction -Execute $NodePath -Argument ('"'+$BridgeFile+'" run') -WorkingDirectory $InstallDir
$Trigger=New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$Principal=New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'TK Duck Image Bridge' -Action $Action -Trigger $Trigger -Principal $Principal -Description 'TK 本机 Chrome 生图桥' -Force | Out-Null
Start-Process $NodePath -ArgumentList @($BridgeFile,'run') -WorkingDirectory $InstallDir -WindowStyle Hidden
Write-Host 'TK 本机 Chrome 生图桥安装并启动成功。' -ForegroundColor Green
