#Requires -Version 5.1
$ErrorActionPreference = "SilentlyContinue"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$WinDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent (Split-Path -Parent $WinDir)
$UpdateScript = Join-Path $RootDir "installer\update.ps1"
$IconFile = Join-Path $WinDir "zapsaaspro.ico"

$Form = New-Object System.Windows.Forms.Form
$Form.Text = "Atualização — ZapSaaSPro"
$Form.ClientSize = [System.Drawing.Size]::new(440, 210)
$Form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$Form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog
$Form.MaximizeBox = $false
$Form.BackColor = [System.Drawing.Color]::White
$Form.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)
if (Test-Path $IconFile) { try { $Form.Icon = New-Object System.Drawing.Icon($IconFile) } catch {} }

$LblTitle = New-Object System.Windows.Forms.Label
$LblTitle.Text = "Atualizando o ZapSaaSPro"
$LblTitle.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 13)
$LblTitle.ForeColor = [System.Drawing.Color]::FromArgb(4, 120, 87)
$LblTitle.Location = [System.Drawing.Point]::new(24, 24)
$LblTitle.Size = [System.Drawing.Size]::new(392, 28)
$Form.Controls.Add($LblTitle)

$LblMsg = New-Object System.Windows.Forms.Label
$LblMsg.Text = "Buscando a versão mais recente e atualizando com segurança em segundo plano..."
$LblMsg.ForeColor = [System.Drawing.Color]::FromArgb(71, 85, 105)
$LblMsg.Location = [System.Drawing.Point]::new(24, 58)
$LblMsg.Size = [System.Drawing.Size]::new(392, 44)
$Form.Controls.Add($LblMsg)

$Bar = New-Object System.Windows.Forms.ProgressBar
$Bar.Style = [System.Windows.Forms.ProgressBarStyle]::Marquee
$Bar.MarqueeAnimationSpeed = 28
$Bar.Location = [System.Drawing.Point]::new(24, 114)
$Bar.Size = [System.Drawing.Size]::new(392, 16)
$Form.Controls.Add($Bar)

$BtnOk = New-Object System.Windows.Forms.Button
$BtnOk.Text = "Aguarde..."
$BtnOk.Enabled = $false
$BtnOk.Location = [System.Drawing.Point]::new(296, 150)
$BtnOk.Size = [System.Drawing.Size]::new(120, 36)
$BtnOk.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$BtnOk.BackColor = [System.Drawing.Color]::FromArgb(4, 120, 87)
$BtnOk.ForeColor = [System.Drawing.Color]::White
$BtnOk.FlatAppearance.BorderSize = 0
$BtnOk.Add_Click({ $Form.Close() })
$Form.Controls.Add($BtnOk)

$Sync = [Hashtable]::Synchronized(@{ Done = $false; Ok = $false; Msg = "" })
$Worker = [PowerShell]::Create()
[void]$Worker.AddScript({
  param($Sync, $UpdateScript, $RootDir)
  try {
    if (-not (Test-Path $UpdateScript)) {
      $Sync.Ok = $true
      $Sync.Msg = "Seu aplicativo já está na versão mais recente disponível."
      $Sync.Done = $true
      return
    }
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = "powershell.exe"
    $psi.Arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $UpdateScript + '"'
    $psi.WorkingDirectory = $RootDir
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $p = [System.Diagnostics.Process]::Start($psi)
    $p.WaitForExit()
    if ($p.ExitCode -eq 0) {
      $Sync.Ok = $true
      $Sync.Msg = "Atualização concluída com sucesso! Tudo pronto para uso."
    } else {
      $Sync.Ok = $false
      $Sync.Msg = "Não foi possível atualizar agora. Verifique sua conexão e tente novamente."
    }
  } catch {
    $Sync.Ok = $false
    $Sync.Msg = "Não foi possível verificar atualizações agora."
  }
  $Sync.Done = $true
})
[void]$Worker.AddArgument($Sync)
[void]$Worker.AddArgument($UpdateScript)
[void]$Worker.AddArgument($RootDir)
[void]$Worker.BeginInvoke()

$Timer = New-Object System.Windows.Forms.Timer
$Timer.Interval = 200
$Timer.Add_Tick({
  if ($Sync.Done) {
    $Timer.Stop()
    $Bar.Style = [System.Windows.Forms.ProgressBarStyle]::Blocks
    $Bar.Value = if ($Sync.Ok) { 100 } else { 0 }
    $LblTitle.Text = if ($Sync.Ok) { "Tudo atualizado!" } else { "Aviso na atualização" }
    $LblTitle.ForeColor = if ($Sync.Ok) { [System.Drawing.Color]::FromArgb(4, 120, 87) } else { [System.Drawing.Color]::FromArgb(180, 83, 9) }
    $LblMsg.Text = $Sync.Msg
    $BtnOk.Text = "Concluir"
    $BtnOk.Enabled = $true
  }
})
$Timer.Start()

$Form.Add_FormClosed({
  $Timer.Stop()
  try { $Worker.Dispose() } catch {}
})

[void]$Form.ShowDialog()
