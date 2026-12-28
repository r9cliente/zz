#Requires -Version 5.1
param(
  [string]$LicenseServerUrl = ''
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$WinDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent (Split-Path -Parent $WinDir)
if (-not (Test-Path (Join-Path $RootDir "package.json"))) {
  $RootDir = Split-Path -Parent $WinDir
}
$IconFile = Join-Path $WinDir "zapsaaspro.ico"
$LauncherVbs = Join-Path $WinDir "ZapSaaSPro-Launcher.vbs"
$InstallScript = Join-Path $RootDir "installer\install.ps1"
$DefaultPort = 3000

# Resolve icon safely
$WindowIcon = $null
if (Test-Path $IconFile) {
  try { $WindowIcon = New-Object System.Drawing.Icon($IconFile) } catch {}
}

$Sync = [Hashtable]::Synchronized(@{
  Started = $false
  Done = $false
  Failed = $false
  TargetPercent = 0
  Step = 0
  Headline = "Tudo pronto para configurar seu ZapSaaSPro"
  Subline = "Instalação amigável e silenciosa — nenhuma tela preta será aberta."
  Logs = [System.Collections.ArrayList]::Synchronized((New-Object System.Collections.ArrayList))
  AutoStart = $true
  CompanyName = ""
  ContactName = ""
  Email = ""
  Phone = ""
  CityState = ""
  Segment = ""
  LicenseServerUrl = $LicenseServerUrl
})

$Form = New-Object System.Windows.Forms.Form
$Form.Text = "Assistente de Instalação — ZapSaaSPro"
$Form.ClientSize = [System.Drawing.Size]::new(620, 492)
$Form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$Form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog
$Form.MaximizeBox = $false
$Form.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)
$Form.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)
if ($null -ne $WindowIcon) { $Form.Icon = $WindowIcon }

# Gradient Emerald Header
$Header = New-Object System.Windows.Forms.Panel
$Header.Location = [System.Drawing.Point]::new(0, 0)
$Header.Size = [System.Drawing.Size]::new(620, 84)
$Header.Add_Paint({
  param($s, $e)
  $rect = [System.Drawing.Rectangle]::new(0, 0, $s.Width, $s.Height)
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, [System.Drawing.Color]::FromArgb(4, 120, 87), [System.Drawing.Color]::FromArgb(16, 185, 129), 15)
  $e.Graphics.FillRectangle($brush, $rect)
  $brush.Dispose()
})
$Form.Controls.Add($Header)

if ($null -ne $WindowIcon) {
  $Pic = New-Object System.Windows.Forms.PictureBox
  $Pic.Location = [System.Drawing.Point]::new(22, 18)
  $Pic.Size = [System.Drawing.Size]::new(48, 48)
  $Pic.SizeMode = [System.Windows.Forms.PictureBoxSizeMode]::Zoom
  $Pic.BackColor = [System.Drawing.Color]::Transparent
  $Pic.Image = $WindowIcon.ToBitmap()
  $Header.Controls.Add($Pic)
}

$LblBrand = New-Object System.Windows.Forms.Label
$LblBrand.Text = "Bem-vindo ao ZapSaaSPro"
$LblBrand.ForeColor = [System.Drawing.Color]::White
$LblBrand.BackColor = [System.Drawing.Color]::Transparent
$LblBrand.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 14.5)
$LblBrand.Location = [System.Drawing.Point]::new(82, 18)
$LblBrand.Size = [System.Drawing.Size]::new(510, 28)
$Header.Controls.Add($LblBrand)

$LblBrandSub = New-Object System.Windows.Forms.Label
$LblBrandSub.Text = "Assistente visual • Sem tela preta • Fica ativo ao lado do relógio"
$LblBrandSub.ForeColor = [System.Drawing.Color]::FromArgb(209, 250, 229)
$LblBrandSub.BackColor = [System.Drawing.Color]::Transparent
$LblBrandSub.Font = New-Object System.Drawing.Font("Segoe UI", 9.2)
$LblBrandSub.Location = [System.Drawing.Point]::new(84, 48)
$LblBrandSub.Size = [System.Drawing.Size]::new(510, 20)
$Header.Controls.Add($LblBrandSub)

# Trust Strip
$TrustLbl = New-Object System.Windows.Forms.Label
$TrustLbl.Text = "✓ Zero tela preta   •   ✓ Pacotes embarcados   •   ✓ Proteção anti-adulteração"
$TrustLbl.ForeColor = [System.Drawing.Color]::FromArgb(4, 120, 87)
$TrustLbl.BackColor = [System.Drawing.Color]::FromArgb(236, 253, 245)
$TrustLbl.TextAlign = [System.Drawing.ContentAlignment]::MiddleCenter
$TrustLbl.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 8.6)
$TrustLbl.Location = [System.Drawing.Point]::new(24, 98)
$TrustLbl.Size = [System.Drawing.Size]::new(572, 30)
$Form.Controls.Add($TrustLbl)

# Step 1 Card: Optional friendly registration in native GUI form
$IntroCard = New-Object System.Windows.Forms.Panel
$IntroCard.Location = [System.Drawing.Point]::new(24, 140)
$IntroCard.Size = [System.Drawing.Size]::new(572, 266)
$IntroCard.BackColor = [System.Drawing.Color]::White
$IntroCard.Add_Paint({
  param($s, $e)
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(226, 232, 240), 1)
  $e.Graphics.DrawRectangle($pen, 0, 0, ($s.Width - 1), ($s.Height - 1))
  $pen.Dispose()
})
$Form.Controls.Add($IntroCard)

$IntroTitle = New-Object System.Windows.Forms.Label
$IntroTitle.Text = "Seus dados de atendimento (opcional)"
$IntroTitle.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 10.5)
$IntroTitle.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
$IntroTitle.Location = [System.Drawing.Point]::new(18, 14)
$IntroTitle.Size = [System.Drawing.Size]::new(530, 22)
$IntroCard.Controls.Add($IntroTitle)

$IntroSub = New-Object System.Windows.Forms.Label
$IntroSub.Text = "Preencha apenas se quiser agilizar seu suporte. Você pode clicar em Instalar agora mesmo."
$IntroSub.Font = New-Object System.Drawing.Font("Segoe UI", 8.6)
$IntroSub.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
$IntroSub.Location = [System.Drawing.Point]::new(18, 36)
$IntroSub.Size = [System.Drawing.Size]::new(536, 18)
$IntroCard.Controls.Add($IntroSub)

function Add-Field([System.Windows.Forms.Panel]$Parent, [string]$LabelText, [int]$X, [int]$Y, [int]$W) {
  $lbl = New-Object System.Windows.Forms.Label
  $lbl.Text = $LabelText
  $lbl.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 8.2)
  $lbl.ForeColor = [System.Drawing.Color]::FromArgb(71, 85, 105)
  $lbl.Location = [System.Drawing.Point]::new($X, $Y)
  $lbl.Size = [System.Drawing.Size]::new($W, 18)
  $Parent.Controls.Add($lbl)
  $tb = New-Object System.Windows.Forms.TextBox
  $tb.Location = [System.Drawing.Point]::new($X, ($Y + 19))
  $tb.Size = [System.Drawing.Size]::new($W, 26)
  $tb.Font = New-Object System.Drawing.Font("Segoe UI", 9.2)
  $Parent.Controls.Add($tb)
  return $tb
}

$TxtCompany = Add-Field $IntroCard "Nome da empresa" 18 64 260
$TxtName    = Add-Field $IntroCard "Seu nome" 294 64 260
$TxtEmail   = Add-Field $IntroCard "E-mail comercial" 18 118 260
$TxtPhone   = Add-Field $IntroCard "WhatsApp (DDD + número)" 294 118 260
$TxtCity    = Add-Field $IntroCard "Cidade / Estado" 18 172 260
$TxtSegment = Add-Field $IntroCard "Ramo de atuação" 294 172 260

$ChkAuto = New-Object System.Windows.Forms.CheckBox
$ChkAuto.Text = "Iniciar junto com o Windows e ficar pronto na bandeja (recomendado)"
$ChkAuto.Checked = $true
$ChkAuto.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)
$ChkAuto.Font = New-Object System.Drawing.Font("Segoe UI", 9)
$ChkAuto.Location = [System.Drawing.Point]::new(18, 228)
$ChkAuto.Size = [System.Drawing.Size]::new(530, 24)
$ChkAuto.Add_CheckedChanged({ $Sync.AutoStart = $ChkAuto.Checked })
$IntroCard.Controls.Add($ChkAuto)

# Step 2 Card: Animated Progress (hidden until user clicks Instalar)
$ProgCard = New-Object System.Windows.Forms.Panel
$ProgCard.Location = [System.Drawing.Point]::new(24, 140)
$ProgCard.Size = [System.Drawing.Size]::new(572, 266)
$ProgCard.BackColor = [System.Drawing.Color]::White
$ProgCard.Visible = $false
$ProgCard.Add_Paint({
  param($s, $e)
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(226, 232, 240), 1)
  $e.Graphics.DrawRectangle($pen, 0, 0, ($s.Width - 1), ($s.Height - 1))
  $pen.Dispose()
})
$Form.Controls.Add($ProgCard)

# 3-Step Visual Pills
$StepLabels = @()
$StepNames = @("1. Preparando", "2. Configurando motor", "3. Ativando bandeja")
for ($si = 0; $si -lt 3; $si++) {
  $sl = New-Object System.Windows.Forms.Label
  $sl.Text = $StepNames[$si]
  $sl.TextAlign = [System.Drawing.ContentAlignment]::MiddleCenter
  $sl.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 8.5)
  $sl.Location = [System.Drawing.Point]::new((18 + ($si * 182)), 20)
  $sl.Size = [System.Drawing.Size]::new(172, 30)
  $sl.BackColor = [System.Drawing.Color]::FromArgb(241, 245, 249)
  $sl.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
  $ProgCard.Controls.Add($sl)
  $StepLabels += $sl
}

$LblHeadline = New-Object System.Windows.Forms.Label
$LblHeadline.Text = $Sync.Headline
$LblHeadline.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 12)
$LblHeadline.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
$LblHeadline.Location = [System.Drawing.Point]::new(18, 72)
$LblHeadline.Size = [System.Drawing.Size]::new(536, 28)
$ProgCard.Controls.Add($LblHeadline)

$LblSubline = New-Object System.Windows.Forms.Label
$LblSubline.Text = $Sync.Subline
$LblSubline.Font = New-Object System.Drawing.Font("Segoe UI", 9.2)
$LblSubline.ForeColor = [System.Drawing.Color]::FromArgb(71, 85, 105)
$LblSubline.Location = [System.Drawing.Point]::new(18, 102)
$LblSubline.Size = [System.Drawing.Size]::new(455, 42)
$ProgCard.Controls.Add($LblSubline)

$LblPct = New-Object System.Windows.Forms.Label
$LblPct.Text = "0%"
$LblPct.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 15)
$LblPct.ForeColor = [System.Drawing.Color]::FromArgb(4, 120, 87)
$LblPct.TextAlign = [System.Drawing.ContentAlignment]::TopRight
$LblPct.Location = [System.Drawing.Point]::new(480, 96)
$LblPct.Size = [System.Drawing.Size]::new(74, 30)
$ProgCard.Controls.Add($LblPct)

$BarPanel = New-Object System.Windows.Forms.Panel
$BarPanel.Location = [System.Drawing.Point]::new(18, 152)
$BarPanel.Size = [System.Drawing.Size]::new(536, 18)
$BarPanel.BackColor = [System.Drawing.Color]::FromArgb(226, 232, 240)
$BarPanel.GetType().GetProperty("DoubleBuffered", [Reflection.BindingFlags]"Instance,NonPublic").SetValue($BarPanel, $true, $null)
$ProgCard.Controls.Add($BarPanel)

$NoteLbl = New-Object System.Windows.Forms.Label
$NoteLbl.Text = "Você pode continuar usando seu computador normalmente enquanto preparamos tudo."
$NoteLbl.Font = New-Object System.Drawing.Font("Segoe UI", 8.6)
$NoteLbl.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
$NoteLbl.Location = [System.Drawing.Point]::new(18, 186)
$NoteLbl.Size = [System.Drawing.Size]::new(536, 22)
$ProgCard.Controls.Add($NoteLbl)

$LinkLog = New-Object System.Windows.Forms.LinkLabel
$LinkLog.Text = "Ver detalhes da instalação"
$LinkLog.LinkColor = [System.Drawing.Color]::FromArgb(4, 120, 87)
$LinkLog.Location = [System.Drawing.Point]::new(18, 228)
$LinkLog.Size = [System.Drawing.Size]::new(190, 22)
$ProgCard.Controls.Add($LinkLog)

$BtnCopyLog = New-Object System.Windows.Forms.Button
$BtnCopyLog.Text = "Copiar resumo"
$BtnCopyLog.Font = New-Object System.Drawing.Font("Segoe UI", 8.2)
$BtnCopyLog.Location = [System.Drawing.Point]::new(436, 224)
$BtnCopyLog.Size = [System.Drawing.Size]::new(118, 26)
$BtnCopyLog.BackColor = [System.Drawing.Color]::FromArgb(241, 245, 249)
$BtnCopyLog.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)
$BtnCopyLog.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$BtnCopyLog.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(203, 213, 225)
$BtnCopyLog.Cursor = [System.Windows.Forms.Cursors]::Hand
$BtnCopyLog.Add_Click({
  if ($TxtLog.Text) {
    try { [System.Windows.Forms.Clipboard]::SetText($TxtLog.Text) } catch {}
    $BtnCopyLog.Text = "Copiado!"
  }
})
$ProgCard.Controls.Add($BtnCopyLog)

# Collapsible clean light-mode summary (no scary black terminal box)
$TxtLog = New-Object System.Windows.Forms.TextBox
$TxtLog.Multiline = $true
$TxtLog.ReadOnly = $true
$TxtLog.ScrollBars = "Vertical"
$TxtLog.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)
$TxtLog.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)
$TxtLog.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$TxtLog.Font = New-Object System.Drawing.Font("Segoe UI", 8.5)
$TxtLog.Location = [System.Drawing.Point]::new(24, 482)
$TxtLog.Size = [System.Drawing.Size]::new(572, 110)
$TxtLog.Visible = $false
$Form.Controls.Add($TxtLog)

$LinkLog.Add_LinkClicked({
  if ($TxtLog.Visible) {
    $TxtLog.Visible = $false
    $Form.ClientSize = [System.Drawing.Size]::new(620, 492)
    $LinkLog.Text = "Ver detalhes da instalação"
  } else {
    $TxtLog.Visible = $true
    $Form.ClientSize = [System.Drawing.Size]::new(620, 610)
    $LinkLog.Text = "Ocultar detalhes"
  }
})

# Footer Buttons
$BtnPrimary = New-Object System.Windows.Forms.Button
$BtnPrimary.Text = "Instalar e Ativar Agora"
$BtnPrimary.Location = [System.Drawing.Point]::new(24, 424)
$BtnPrimary.Size = [System.Drawing.Size]::new(300, 42)
$BtnPrimary.BackColor = [System.Drawing.Color]::FromArgb(4, 120, 87)
$BtnPrimary.ForeColor = [System.Drawing.Color]::White
$BtnPrimary.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$BtnPrimary.FlatAppearance.BorderSize = 0
$BtnPrimary.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 10)
$BtnPrimary.Cursor = [System.Windows.Forms.Cursors]::Hand
$Form.Controls.Add($BtnPrimary)

$BtnSecondary = New-Object System.Windows.Forms.Button
$BtnSecondary.Text = "Cancelar"
$BtnSecondary.Location = [System.Drawing.Point]::new(336, 424)
$BtnSecondary.Size = [System.Drawing.Size]::new(260, 42)
$BtnSecondary.BackColor = [System.Drawing.Color]::White
$BtnSecondary.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)
$BtnSecondary.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$BtnSecondary.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(203, 213, 225)
$BtnSecondary.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)
$BtnSecondary.Cursor = [System.Windows.Forms.Cursors]::Hand
$BtnSecondary.Add_Click({ $Form.Close() })
$Form.Controls.Add($BtnSecondary)

$script:DisplayPct = 0.0
$BarPanel.Add_Paint({
  param($s, $e)
  $g = $e.Graphics
  $g.Clear([System.Drawing.Color]::FromArgb(226, 232, 240))
  $w = [int](($s.Width * [Math]::Min(100, [Math]::Max(0, $script:DisplayPct))) / 100.0)
  if ($w -gt 0) {
    $c = if ($Sync.Failed) { [System.Drawing.Color]::FromArgb(220, 38, 38) } else { [System.Drawing.Color]::FromArgb(16, 185, 129) }
    $b = New-Object System.Drawing.SolidBrush($c)
    $g.FillRectangle($b, 0, 0, $w, $s.Height)
    $b.Dispose()
  }
})

$WorkerScript = {
  param($Sync, $RootDir, $WinDir, $InstallScript, $LauncherVbs, $DefaultPort)
  function Add-Log($msg) {
    [void]$Sync.Logs.Add(("[" + (Get-Date -Format "HH:mm:ss") + "] " + $msg))
  }
  try {
    $Sync.Step = 1
    $Sync.TargetPercent = 18
    $Sync.Headline = "Verificando integridade do instalador..."
    $Sync.Subline = "Confirmando assinatura dos arquivos oficiais e preparando ambiente silencioso."
    Add-Log "Iniciando instalação 100% visual e silenciosa (zero tela preta)."

    # Anti-tamper SHA-256 verification before installing or launching anything
    $manifestPath = Join-Path $RootDir "integrity-manifest.json"
    if (Test-Path $manifestPath) {
      $manifest = Get-Content -Path $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
      if ($null -ne $manifest -and $null -ne $manifest.entries) {
        $tampered = @()
        foreach ($entry in $manifest.entries) {
          $relPath = ([string]$entry.path) -replace '/', '\'
          $targetFile = Join-Path $RootDir $relPath
          if (-not (Test-Path $targetFile)) {
            $tampered += ("ausente: " + $entry.path)
            continue
          }
          $actualHash = (Get-FileHash -Path $targetFile -Algorithm SHA256).Hash.ToLowerInvariant()
          $expectedHash = ([string]$entry.sha256).ToLowerInvariant()
          if ($actualHash -ne $expectedHash) {
            $tampered += ("alterado: " + $entry.path)
          }
        }
        if ($tampered.Count -gt 0) {
          Add-Log ("Alerta de integridade: " + ($tampered -join ", "))
          throw "Alguns arquivos deste instalador foram alterados ou corrompidos. Baixe novamente a versão oficial do ZapSaaSPro."
        }
        Add-Log ("Integridade oficial confirmada (" + $manifest.entries.Count + " arquivos verificados via SHA-256).")
      }
    }

    if ($Sync.CompanyName) { $env:ZAPSAASPRO_COMPANY_NAME = $Sync.CompanyName }
    if ($Sync.ContactName) { $env:ZAPSAASPRO_CONTACT_NAME = $Sync.ContactName }
    if ($Sync.Email)       { $env:ZAPSAASPRO_CONTACT_EMAIL = $Sync.Email }
    if ($Sync.Phone)       { $env:ZAPSAASPRO_CONTACT_PHONE = $Sync.Phone }
    if ($Sync.CityState)   { $env:ZAPSAASPRO_CITY_STATE = $Sync.CityState }
    if ($Sync.Segment)     { $env:ZAPSAASPRO_SEGMENT = $Sync.Segment }
    if ($Sync.LicenseServerUrl) { $env:ZAPSAASPRO_LICENSE_SERVER_URL = $Sync.LicenseServerUrl }

    $Sync.Step = 2
    $Sync.TargetPercent = 42
    $Sync.Headline = "Preparando pacotes embarcados..."
    $Sync.Subline = "Tudo é configurado automaticamente em segundo plano — pode deixar com a gente!"

    $logPath = Join-Path $RootDir "logs\setup-gui.log"
    New-Item -ItemType Directory -Force -Path (Join-Path $RootDir "logs") | Out-Null
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = "powershell.exe"
    $argServer = if ($Sync.LicenseServerUrl) { ' -LicenseServerUrl "' + $Sync.LicenseServerUrl + '"' } else { '' }
    $psi.Arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $InstallScript + '" -Silent -SkipEnvPrompt' + $argServer
    $psi.WorkingDirectory = $RootDir
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true

    $proc = [System.Diagnostics.Process]::Start($psi)
    $outTask = $proc.StandardOutput.ReadToEndAsync()
    $errTask = $proc.StandardError.ReadToEndAsync()
    while (-not $proc.HasExited) {
      if ($Sync.TargetPercent -lt 78) { $Sync.TargetPercent += 1 }
      Start-Sleep -Milliseconds 900
    }
    $stdOut = $outTask.Result
    $stdErr = $errTask.Result
    [System.IO.File]::WriteAllText($logPath, ($stdOut + "`r`n" + $stdErr), (New-Object System.Text.UTF8Encoding($false)))
    foreach ($line in ($stdOut -split "`r?`n")) {
      if ($line.Trim()) { Add-Log $line.Trim() }
    }
    if ($proc.ExitCode -ne 0) {
      if ($stdErr.Trim()) { Add-Log $stdErr.Trim() }
      throw "Não foi possível concluir a configuração automática. Verifique sua conexão com a internet e tente novamente."
    }

    $Sync.Step = 3
    $Sync.TargetPercent = 88
    $Sync.Headline = "Colocando o ícone na bandeja do Windows..."
    $Sync.Subline = "Configurando acesso rápido ao lado do relógio e atalho na área de trabalho."

    if ($Sync.AutoStart) {
      $RunKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
      Set-ItemProperty -Path $RunKey -Name "ZapSaaSPro-Desktop" -Value ('wscript.exe //B //Nologo "' + $LauncherVbs + '"')
      Add-Log "Início automático com o Windows ativado."
    }

    # Start the silent native System Tray app right now
    Start-Process -FilePath "wscript.exe" -ArgumentList ('//B //Nologo "' + $LauncherVbs + '"') -WorkingDirectory $WinDir
    Add-Log "Aplicativo iniciado em segundo plano na bandeja do Windows."

    # Wait briefly for local HTTP server health
    for ($w = 0; $w -lt 20; $w++) {
      Start-Sleep -Milliseconds 500
      try {
        $probe = Invoke-WebRequest -Uri "http://127.0.0.1:$DefaultPort" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
        if ($probe.StatusCode -ge 200 -and $probe.StatusCode -lt 400) { break }
      } catch {}
    }

    $Sync.TargetPercent = 100
    $Sync.Headline = "Tudo pronto! Seu ZapSaaSPro já está rodando."
    $Sync.Subline = "Ele fica discreto ao lado do relógio do Windows com acesso rápido sempre que precisar."
    $Sync.Done = $true
  } catch {
    $Sync.Failed = $true
    $Sync.Done = $true
    $Sync.Headline = "Não conseguimos concluir agora"
    $Sync.Subline = $_.Exception.Message
    Add-Log ("ERRO: " + $_.Exception.Message)
  }
}

$script:Worker = $null
$BtnPrimary.Add_Click({
  if ($Sync.Done -and -not $Sync.Failed) {
    Start-Process "http://127.0.0.1:$DefaultPort"
    $Form.Close()
    return
  }
  if ($Sync.Started) { return }
  $Sync.Started = $true
  $Sync.CompanyName = $TxtCompany.Text.Trim()
  $Sync.ContactName = $TxtName.Text.Trim()
  $Sync.Email = $TxtEmail.Text.Trim()
  $Sync.Phone = $TxtPhone.Text.Trim()
  $Sync.CityState = $TxtCity.Text.Trim()
  $Sync.Segment = $TxtSegment.Text.Trim()

  $IntroCard.Visible = $false
  $ProgCard.Visible = $true
  $BtnPrimary.Enabled = $false
  $BtnPrimary.Text = "Preparando seu aplicativo..."
  $BtnSecondary.Enabled = $false
  $BtnSecondary.Text = "Aguarde..."

  $script:Worker = [PowerShell]::Create()
  [void]$script:Worker.AddScript($WorkerScript)
  [void]$script:Worker.AddArgument($Sync)
  [void]$script:Worker.AddArgument($RootDir)
  [void]$script:Worker.AddArgument($WinDir)
  [void]$script:Worker.AddArgument($InstallScript)
  [void]$script:Worker.AddArgument($LauncherVbs)
  [void]$script:Worker.AddArgument($DefaultPort)
  [void]$script:Worker.BeginInvoke()
})

$Timer = New-Object System.Windows.Forms.Timer
$Timer.Interval = 60
$script:LastLogs = 0
$Timer.Add_Tick({
  if (-not $Sync.Started) { return }
  $t = [double]$Sync.TargetPercent
  if ($script:DisplayPct -lt $t) {
    $script:DisplayPct = [Math]::Min($t, $script:DisplayPct + [Math]::Max(0.4, ($t - $script:DisplayPct) * 0.14))
  }
  $LblHeadline.Text = $Sync.Headline
  $LblSubline.Text = $Sync.Subline
  $LblPct.Text = ([int][Math]::Round($script:DisplayPct)).ToString() + "%"
  for ($i = 0; $i -lt 3; $i++) {
    $active = ($Sync.Step -eq ($i + 1)) -and (-not $Sync.Done)
    $done = ($Sync.Step -gt ($i + 1)) -or ($Sync.Done -and -not $Sync.Failed)
    if ($done) {
      $StepLabels[$i].BackColor = [System.Drawing.Color]::FromArgb(209, 250, 229)
      $StepLabels[$i].ForeColor = [System.Drawing.Color]::FromArgb(6, 95, 70)
    } elseif ($active) {
      $StepLabels[$i].BackColor = [System.Drawing.Color]::FromArgb(4, 120, 87)
      $StepLabels[$i].ForeColor = [System.Drawing.Color]::White
    }
  }
  if ($Sync.Logs.Count -ne $script:LastLogs) {
    $script:LastLogs = $Sync.Logs.Count
    $TxtLog.Text = ($Sync.Logs -join "`r`n")
    $TxtLog.SelectionStart = $TxtLog.Text.Length
    $TxtLog.ScrollToCaret()
  }
  $BarPanel.Invalidate()
  if ($Sync.Done -and -not $BtnSecondary.Enabled) {
    $BtnSecondary.Enabled = $true
    if ($Sync.Failed) {
      $BtnPrimary.Visible = $false
      $BtnSecondary.Text = "Fechar"
      if (-not $TxtLog.Visible) {
        $TxtLog.Visible = $true
        $Form.ClientSize = [System.Drawing.Size]::new(620, 610)
        $LinkLog.Text = "Ocultar detalhes"
      }
    } else {
      $BtnPrimary.Enabled = $true
      $BtnPrimary.Text = "Abrir Painel ZapSaaSPro"
      $BtnSecondary.Text = "Fechar (manter na bandeja)"
    }
  }
})
$Timer.Start()

$Form.Add_FormClosed({
  $Timer.Stop()
  if ($null -ne $script:Worker) { try { $script:Worker.Dispose() } catch {} }
  if ($null -ne $WindowIcon) { try { $WindowIcon.Dispose() } catch {} }
})

[void]$Form.ShowDialog()
