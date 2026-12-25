#Requires -Version 5.1
param([switch]$Silent)
$ErrorActionPreference = "SilentlyContinue"
Add-Type -AssemblyName System.Windows.Forms

$WinDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent (Split-Path -Parent $WinDir)
$StopScript = Join-Path $RootDir "installer\stop.ps1"

if (Test-Path $StopScript) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = "powershell.exe"
  $psi.Arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $StopScript + '"'
  $psi.WorkingDirectory = $RootDir
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $p = [System.Diagnostics.Process]::Start($psi)
  $p.WaitForExit()
}

try {
  $procs = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine -like "*ZapSaaSPro-Tray.ps1*" }
  foreach ($pr in $procs) {
    if ($pr.ProcessId -ne $PID) { Stop-Process -Id $pr.ProcessId -Force -ErrorAction SilentlyContinue }
  }
} catch {}

if (-not $Silent) {
  [System.Windows.Forms.MessageBox]::Show("O ZapSaaSPro foi encerrado com segurança.", "ZapSaaSPro", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Information) | Out-Null
}
