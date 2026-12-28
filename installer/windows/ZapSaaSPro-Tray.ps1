#Requires -Version 5.1
param(
  [switch]$OpenBrowserOnReady
)
$ErrorActionPreference = "SilentlyContinue"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class ZspNativeIcon {
  [DllImport("user32.dll", CharSet = CharSet.Auto)]
  public static extern bool DestroyIcon(IntPtr handle);
}
"@ -ErrorAction SilentlyContinue

$WinDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent (Split-Path -Parent $WinDir)
if (-not (Test-Path (Join-Path $RootDir "dist\index.js"))) {
  $RootDir = Split-Path -Parent $WinDir
}
$DataDir = Join-Path $RootDir ".data"
$IconFile = Join-Path $WinDir "zapsaaspro.ico"
if (-not (Test-Path $IconFile)) {
  $IconFile = Join-Path $RootDir "zapsaaspro.ico"
}
$LauncherVbs = Join-Path $WinDir "ZapSaaSPro-Launcher.vbs"
$UpdateGuiPs1 = Join-Path $WinDir "ZapSaaSPro-Update-GUI.ps1"
$SetupGuiPs1 = Join-Path $WinDir "ZapSaaSPro-Setup-GUI.ps1"
$RunKeyPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
$RunValueName = "ZapSaaSPro-Desktop"
$DefaultPort = 3000
if ($env:PORT -and ($env:PORT -match '^\d+$')) {
  $pEnv = [int]$env:PORT
  if ($pEnv -ge 1024 -and $pEnv -le 65535) { $DefaultPort = $pEnv }
}
$PanelUrl = "http://127.0.0.1:$DefaultPort"

# Single-instance guard: if already running in tray, simply open the panel
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Global\ZapSaaSProUniversalTray", [ref]$createdNew)
if (-not $createdNew) {
  Start-Process $PanelUrl
  exit 0
}

# Refresh PATH with bundled runtime first, then local and system Node.js locations
$BundledRuntimeDir = Join-Path $RootDir "runtime"
$LocalRuntimeDir = Join-Path $env:LOCALAPPDATA "ZapSaaSPro\runtime"
$env:Path = $BundledRuntimeDir + ";" + $LocalRuntimeDir + ";" + [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") + ";C:\Program Files\nodejs"

# Anti-debug hygiene for public desktop builds
if ($env:NODE_OPTIONS -and ($env:NODE_OPTIONS -match '--inspect')) {
  $env:NODE_OPTIONS = ""
}

# Anti-tamper SHA-256 integrity check against official manifest
$ManifestFile = Join-Path $RootDir "integrity-manifest.json"
if (Test-Path $ManifestFile) {
  try {
    $manifest = Get-Content -Path $ManifestFile -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($null -ne $manifest -and $null -ne $manifest.entries) {
      foreach ($entry in $manifest.entries) {
        $rel = ([string]$entry.path) -replace '/', '\'
        $fp = Join-Path $RootDir $rel
        if (-not (Test-Path $fp)) {
          [void][System.Windows.Forms.MessageBox]::Show("Arquivo oficial ausente (" + $entry.path + "). Reinstale usando o instalador oficial do ZapSaaSPro.", "ZapSaaSPro — Integridade", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Warning)
          try { $mutex.ReleaseMutex() } catch {}
          exit 1
        }
        $actual = (Get-FileHash -Path $fp -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($actual -ne ([string]$entry.sha256).ToLowerInvariant()) {
          [void][System.Windows.Forms.MessageBox]::Show("Alteração não autorizada detectada (" + $entry.path + "). Baixe novamente o instalador oficial do ZapSaaSPro.", "ZapSaaSPro — Proteção Anti-Adulteração", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Warning)
          try { $mutex.ReleaseMutex() } catch {}
          exit 1
        }
      }
    }
  } catch {}
}

function Resolve-NodeExe {
  $candidates = @(
    (Join-Path $BundledRuntimeDir "node.exe"),
    (Join-Path $LocalRuntimeDir "node.exe"),
    "C:\Program Files\nodejs\node.exe",
    "C:\Program Files (x86)\nodejs\node.exe"
  )
  foreach ($c in $candidates) {
    if ($c -and (Test-Path $c)) { return $c }
  }
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd -and $cmd.Source) { return $cmd.Source }
  return $null
}

# If dependencies or build are missing, open the friendly GUI Setup instead of failing silently
if (-not (Resolve-NodeExe) -or -not (Test-Path (Join-Path $RootDir "node_modules")) -or -not (Test-Path (Join-Path $RootDir "dist\index.js"))) {
  $SetupVbs = Join-Path $WinDir "ZapSaaSPro-Setup-Launcher.vbs"
  if (Test-Path $SetupVbs) {
    Start-Process -FilePath "wscript.exe" -ArgumentList ('//B //Nologo "' + $SetupVbs + '"') -WorkingDirectory $WinDir
  } elseif (Test-Path $SetupGuiPs1) {
    Start-Process -FilePath "powershell.exe" -ArgumentList ('-STA -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $SetupGuiPs1 + '"') -WorkingDirectory $RootDir
  }
  try { $mutex.ReleaseMutex() } catch {}
  exit 0
}

$script:NodeProc = $null
$script:ServerOnline = $false
$script:LastHIcon = [IntPtr]::Zero
$script:BaseIconBmp = $null
$script:OpenedInitial = $false

if (Test-Path $IconFile) {
  try {
    $icoObj = New-Object System.Drawing.Icon($IconFile, 32, 32)
    $script:BaseIconBmp = $icoObj.ToBitmap()
    $icoObj.Dispose()
  } catch {}
}

function New-StatusTrayIcon([string]$Mode) {
  if ($null -eq $script:BaseIconBmp) {
    return [System.Drawing.SystemIcons]::Application
  }
  $bmp = New-Object System.Drawing.Bitmap(32, 32)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  try {
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($script:BaseIconBmp, 0, 0, 32, 32)
    $dotColor = if ($Mode -eq "online") {
      [System.Drawing.Color]::FromArgb(16, 185, 129)
    } elseif ($Mode -eq "starting") {
      [System.Drawing.Color]::FromArgb(245, 158, 11)
    } else {
      [System.Drawing.Color]::FromArgb(220, 38, 38)
    }
    $ringBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
    $dotBrush = New-Object System.Drawing.SolidBrush($dotColor)
    $g.FillEllipse($ringBrush, 19, 19, 12, 12)
    $g.FillEllipse($dotBrush, 21, 21, 8, 8)
    $ringBrush.Dispose()
    $dotBrush.Dispose()
  } finally {
    $g.Dispose()
  }
  $hIcon = $bmp.GetHicon()
  $newIcon = [System.Drawing.Icon]::FromHandle($hIcon)
  $oldHandle = $script:LastHIcon
  $script:LastHIcon = $hIcon
  $bmp.Dispose()
  if ($oldHandle -ne [IntPtr]::Zero) {
    try { [void][ZspNativeIcon]::DestroyIcon($oldHandle) } catch {}
  }
  return $newIcon
}

function Start-ServerProcess {
  if ($script:NodeProc -and -not $script:NodeProc.HasExited) { return }
  $nodeExe = Resolve-NodeExe
  if (-not $nodeExe) { return }
  $env:NODE_ENV = "production"
  $env:PORT = "$DefaultPort"
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $nodeExe
  $psi.Arguments = "dist/index.js"
  $psi.WorkingDirectory = $RootDir
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
  $script:NodeProc = [System.Diagnostics.Process]::Start($psi)
}

function Stop-ServerProcess {
  if ($script:NodeProc -and -not $script:NodeProc.HasExited) {
    try { $script:NodeProc.Kill() } catch {}
    $script:NodeProc = $null
  }
}

Start-ServerProcess

# Native Windows NotifyIcon
$notify = New-Object System.Windows.Forms.NotifyIcon
$notify.Icon = New-StatusTrayIcon "starting"
$notify.Text = "ZapSaaSPro — Iniciando..."
$notify.Visible = $true

# Styled Context Menu (right-click)
$menu = New-Object System.Windows.Forms.ContextMenuStrip
$itemStatus = $menu.Items.Add("● Iniciando aplicativo...")
$itemStatus.Enabled = $false
[void]$menu.Items.Add("-")
$itemOpen = $menu.Items.Add("Abrir Painel ZapSaaSPro")
$itemOpen.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
$itemLicense = $menu.Items.Add("Minha Licença / Ativar Chave")
$itemRestart = $menu.Items.Add("Reiniciar Servidor Local")
$itemUpdate = $menu.Items.Add("Verificar Atualizações")
$itemData = $menu.Items.Add("Abrir Pasta de Dados")
[void]$menu.Items.Add("-")
$itemAutoStart = New-Object System.Windows.Forms.ToolStripMenuItem("Iniciar junto com o Windows")
$itemAutoStart.CheckOnClick = $true
$existingRun = Get-ItemProperty -Path $RunKeyPath -Name $RunValueName -ErrorAction SilentlyContinue
$itemAutoStart.Checked = [bool]$existingRun
[void]$menu.Items.Add($itemAutoStart)
[void]$menu.Items.Add("-")
$itemExit = $menu.Items.Add("Encerrar ZapSaaSPro")

function Toggle-AutoStart([bool]$enable) {
  if ($enable) {
    Set-ItemProperty -Path $RunKeyPath -Name $RunValueName -Value ('wscript.exe //B //Nologo "' + $LauncherVbs + '"')
  } else {
    Remove-ItemProperty -Path $RunKeyPath -Name $RunValueName -ErrorAction SilentlyContinue
  }
}

function Open-UpdateDialog {
  if (Test-Path $UpdateGuiPs1) {
    Start-Process -FilePath "powershell.exe" -ArgumentList ('-STA -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $UpdateGuiPs1 + '"') -WorkingDirectory $RootDir
  } else {
    [System.Windows.Forms.MessageBox]::Show("Nenhuma atualização pendente foi encontrada.", "ZapSaaSPro", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Information) | Out-Null
  }
}

function Open-DataDirectory {
  if (-not (Test-Path $DataDir)) { New-Item -ItemType Directory -Force -Path $DataDir | Out-Null }
  Start-Process "explorer.exe" $DataDir
}

function Exit-TrayApp {
  $popup.Hide()
  Stop-ServerProcess
  $notify.Visible = $false
  $notify.Dispose()
  if ($script:LastHIcon -ne [IntPtr]::Zero) {
    try { [void][ZspNativeIcon]::DestroyIcon($script:LastHIcon) } catch {}
  }
  if ($null -ne $script:BaseIconBmp) { try { $script:BaseIconBmp.Dispose() } catch {} }
  [System.Windows.Forms.Application]::Exit()
}

# Sleek Borderless Floating Quick-Access Popup (left-click on tray icon)
$popup = New-Object System.Windows.Forms.Form
$popup.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$popup.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
$popup.ClientSize = [System.Drawing.Size]::new(310, 312)
$popup.ShowInTaskbar = $false
$popup.TopMost = $true
$popup.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)
$popup.Font = New-Object System.Drawing.Font("Segoe UI", 9)

$popupBorder = New-Object System.Windows.Forms.Panel
$popupBorder.Location = [System.Drawing.Point]::new(0, 0)
$popupBorder.Size = [System.Drawing.Size]::new(310, 312)
$popupBorder.BackColor = [System.Drawing.Color]::White
$popupBorder.Add_Paint({
  param($s, $e)
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(203, 213, 225), 1)
  $e.Graphics.DrawRectangle($pen, 0, 0, ($s.Width - 1), ($s.Height - 1))
  $pen.Dispose()
})
$popup.Controls.Add($popupBorder)

# Emerald Brand Header inside popup
$pHeader = New-Object System.Windows.Forms.Panel
$pHeader.Location = [System.Drawing.Point]::new(1, 1)
$pHeader.Size = [System.Drawing.Size]::new(308, 66)
$pHeader.Add_Paint({
  param($s, $e)
  $rect = [System.Drawing.Rectangle]::new(0, 0, $s.Width, $s.Height)
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, [System.Drawing.Color]::FromArgb(4, 120, 87), [System.Drawing.Color]::FromArgb(16, 185, 129), 20)
  $e.Graphics.FillRectangle($brush, $rect)
  $brush.Dispose()
})
$popupBorder.Controls.Add($pHeader)

if ($null -ne $script:BaseIconBmp) {
  $pIconBox = New-Object System.Windows.Forms.PictureBox
  $pIconBox.Location = [System.Drawing.Point]::new(14, 15)
  $pIconBox.Size = [System.Drawing.Size]::new(36, 36)
  $pIconBox.SizeMode = [System.Windows.Forms.PictureBoxSizeMode]::Zoom
  $pIconBox.BackColor = [System.Drawing.Color]::Transparent
  $pIconBox.Image = $script:BaseIconBmp
  $pHeader.Controls.Add($pIconBox)
}

$pTitle = New-Object System.Windows.Forms.Label
$pTitle.Text = "ZapSaaSPro"
$pTitle.ForeColor = [System.Drawing.Color]::White
$pTitle.BackColor = [System.Drawing.Color]::Transparent
$pTitle.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 12)
$pTitle.Location = [System.Drawing.Point]::new(58, 13)
$pTitle.Size = [System.Drawing.Size]::new(236, 22)
$pHeader.Controls.Add($pTitle)

$pStatus = New-Object System.Windows.Forms.Label
$pStatus.Text = "● Iniciando motor em segundo plano..."
$pStatus.ForeColor = [System.Drawing.Color]::FromArgb(236, 253, 245)
$pStatus.BackColor = [System.Drawing.Color]::Transparent
$pStatus.Font = New-Object System.Drawing.Font("Segoe UI", 8.5)
$pStatus.Location = [System.Drawing.Point]::new(58, 36)
$pStatus.Size = [System.Drawing.Size]::new(238, 18)
$pHeader.Controls.Add($pStatus)

# Primary Button
$btnOpenMain = New-Object System.Windows.Forms.Button
$btnOpenMain.Text = "Abrir Painel ZapSaaSPro"
$btnOpenMain.Location = [System.Drawing.Point]::new(14, 82)
$btnOpenMain.Size = [System.Drawing.Size]::new(282, 38)
$btnOpenMain.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnOpenMain.FlatAppearance.BorderSize = 0
$btnOpenMain.BackColor = [System.Drawing.Color]::FromArgb(4, 120, 87)
$btnOpenMain.ForeColor = [System.Drawing.Color]::White
$btnOpenMain.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 9.5)
$btnOpenMain.Cursor = [System.Windows.Forms.Cursors]::Hand
$btnOpenMain.Add_Click({ $popup.Hide(); Start-Process $PanelUrl })
$popupBorder.Controls.Add($btnOpenMain)

# Quick Action 2x2 Grid
function New-TileBtn([string]$Label, [int]$X, [int]$Y) {
  $b = New-Object System.Windows.Forms.Button
  $b.Text = $Label
  $b.Location = [System.Drawing.Point]::new($X, $Y)
  $b.Size = [System.Drawing.Size]::new(136, 40)
  $b.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
  $b.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(226, 232, 240)
  $b.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)
  $b.ForeColor = [System.Drawing.Color]::FromArgb(30, 41, 59)
  $b.Font = New-Object System.Drawing.Font("Segoe UI", 8.5)
  $b.Cursor = [System.Windows.Forms.Cursors]::Hand
  return $b
}

$tileRestart = New-TileBtn "Reiniciar Motor" 14 132
$tileRestart.Add_Click({
  $popup.Hide()
  Stop-ServerProcess
  Start-ServerProcess
  $notify.ShowBalloonTip(2500, "ZapSaaSPro", "Reiniciando servidor local em segundo plano...", [System.Windows.Forms.ToolTipIcon]::Info)
})
$popupBorder.Controls.Add($tileRestart)

$tileUpdate = New-TileBtn "Atualizações" 160 132
$tileUpdate.Add_Click({ $popup.Hide(); Open-UpdateDialog })
$popupBorder.Controls.Add($tileUpdate)

$tileData = New-TileBtn "Pasta de Dados" 14 180
$tileData.Add_Click({ $popup.Hide(); Open-DataDirectory })
$popupBorder.Controls.Add($tileData)

$tileSetup = New-TileBtn "Minha Licença" 160 180
$tileSetup.Add_Click({
  $popup.Hide()
  Start-Process "$PanelUrl/licenca"
})
$popupBorder.Controls.Add($tileSetup)

# Auto-start Checkbox
$chkPopupAuto = New-Object System.Windows.Forms.CheckBox
$chkPopupAuto.Text = "Iniciar junto com o Windows"
$chkPopupAuto.Checked = $itemAutoStart.Checked
$chkPopupAuto.Location = [System.Drawing.Point]::new(16, 232)
$chkPopupAuto.Size = [System.Drawing.Size]::new(270, 22)
$chkPopupAuto.ForeColor = [System.Drawing.Color]::FromArgb(71, 85, 105)
$chkPopupAuto.Font = New-Object System.Drawing.Font("Segoe UI", 8.5)
$chkPopupAuto.Add_CheckedChanged({
  $itemAutoStart.Checked = $chkPopupAuto.Checked
  Toggle-AutoStart $chkPopupAuto.Checked
})
$popupBorder.Controls.Add($chkPopupAuto)

# Footer line + Exit button
$pDivider = New-Object System.Windows.Forms.Panel
$pDivider.Location = [System.Drawing.Point]::new(14, 264)
$pDivider.Size = [System.Drawing.Size]::new(282, 1)
$pDivider.BackColor = [System.Drawing.Color]::FromArgb(226, 232, 240)
$popupBorder.Controls.Add($pDivider)

$pHint = New-Object System.Windows.Forms.Label
$pHint.Text = "Rodando em silêncio · Sem tela preta"
$pHint.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
$pHint.Font = New-Object System.Drawing.Font("Segoe UI", 8)
$pHint.Location = [System.Drawing.Point]::new(14, 276)
$pHint.Size = [System.Drawing.Size]::new(196, 22)
$pHint.TextAlign = [System.Drawing.ContentAlignment]::MiddleLeft
$popupBorder.Controls.Add($pHint)

$btnPopupExit = New-Object System.Windows.Forms.Button
$btnPopupExit.Text = "Encerrar"
$btnPopupExit.Location = [System.Drawing.Point]::new(216, 273)
$btnPopupExit.Size = [System.Drawing.Size]::new(80, 28)
$btnPopupExit.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnPopupExit.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(254, 202, 202)
$btnPopupExit.BackColor = [System.Drawing.Color]::FromArgb(254, 242, 242)
$btnPopupExit.ForeColor = [System.Drawing.Color]::FromArgb(185, 28, 28)
$btnPopupExit.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 8.2)
$btnPopupExit.Cursor = [System.Windows.Forms.Cursors]::Hand
$btnPopupExit.Add_Click({ Exit-TrayApp })
$popupBorder.Controls.Add($btnPopupExit)

$popup.Add_Deactivate({ $popup.Hide() })

function Show-QuickPopup {
  $wa = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
  $x = $wa.Right - $popup.Width - 12
  $y = $wa.Bottom - $popup.Height - 12
  $popup.Location = [System.Drawing.Point]::new($x, $y)
  $chkPopupAuto.Checked = $itemAutoStart.Checked
  $popup.Show()
  $popup.Activate()
}

# Wire context menu actions
$itemOpen.Add_Click({ Start-Process $PanelUrl })
$itemLicense.Add_Click({ Start-Process "$PanelUrl/licenca" })
$itemRestart.Add_Click({ Stop-ServerProcess; Start-ServerProcess })
$itemUpdate.Add_Click({ Open-UpdateDialog })
$itemData.Add_Click({ Open-DataDirectory })
$itemAutoStart.Add_Click({
  $chkPopupAuto.Checked = $itemAutoStart.Checked
  Toggle-AutoStart $itemAutoStart.Checked
})
$itemExit.Add_Click({ Exit-TrayApp })

$notify.ContextMenuStrip = $menu
$notify.Add_MouseClick({
  param($s, $e)
  if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) {
    if ($popup.Visible) { $popup.Hide() } else { Show-QuickPopup }
  }
})
$notify.Add_DoubleClick({ $popup.Hide(); Start-Process $PanelUrl })
$notify.Add_BalloonTipClicked({ Start-Process $PanelUrl })
$notify.ShowBalloonTip(3500, "ZapSaaSPro ativo na bandeja", "Clique no ícone ao lado do relógio para acesso rápido ao painel.", [System.Windows.Forms.ToolTipIcon]::Info)

# Keep server alive & update tray status dot every 4 seconds
$pollTimer = New-Object System.Windows.Forms.Timer
$pollTimer.Interval = 4000
$pollTimer.Add_Tick({
  Start-ServerProcess
  try {
    $resp = Invoke-WebRequest -Uri "$PanelUrl/api/health" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
    if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 500) {
      if (-not $script:ServerOnline) {
        $script:ServerOnline = $true
        $notify.Icon = New-StatusTrayIcon "online"
      }
      $itemStatus.Text = "● Aplicativo Online e Pronto"
      $pStatus.Text = "● Online · Pronto para atender"
      $notify.Text = "ZapSaaSPro — Online (clique para abrir)"
      if ($OpenBrowserOnReady -and -not $script:OpenedInitial) {
        $script:OpenedInitial = $true
        Start-Process $PanelUrl
      }
      return
    }
  } catch {}
  try {
    $respRoot = Invoke-WebRequest -Uri $PanelUrl -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
    if ($respRoot.StatusCode -ge 200 -and $respRoot.StatusCode -lt 400) {
      if (-not $script:ServerOnline) {
        $script:ServerOnline = $true
        $notify.Icon = New-StatusTrayIcon "online"
      }
      $itemStatus.Text = "● Aplicativo Online e Pronto"
      $pStatus.Text = "● Online · Pronto para atender"
      $notify.Text = "ZapSaaSPro — Online (clique para abrir)"
      if ($OpenBrowserOnReady -and -not $script:OpenedInitial) {
        $script:OpenedInitial = $true
        Start-Process $PanelUrl
      }
      return
    }
  } catch {}
  $script:ServerOnline = $false
  $notify.Icon = New-StatusTrayIcon "starting"
  $itemStatus.Text = "● Preparando motor local..."
  $pStatus.Text = "● Preparando motor local..."
  $notify.Text = "ZapSaaSPro — Iniciando..."
})
$pollTimer.Start()

[System.Windows.Forms.Application]::Run()
try { $mutex.ReleaseMutex() } catch {}
