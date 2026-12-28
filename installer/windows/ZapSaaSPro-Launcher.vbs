Dim fso, dir, ps1, shell
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
ps1 = dir & "\ZapSaaSPro-Tray.ps1"
If Not fso.FileExists(ps1) Then
  MsgBox "Arquivo do aplicativo n" & ChrW(227) & "o encontrado. Execute novamente o instalador do ZapSaaSPro.", 48, "ZapSaaSPro"
  WScript.Quit 1
End If
Set shell = CreateObject("WScript.Shell")
shell.Run "powershell.exe -STA -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & ps1 & """", 0, False
