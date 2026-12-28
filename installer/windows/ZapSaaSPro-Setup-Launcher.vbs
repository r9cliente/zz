Dim fso, dir, ps1, shell
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
ps1 = dir & "\ZapSaaSPro-Setup-GUI.ps1"
If Not fso.FileExists(ps1) Then
  MsgBox "Assistente de configura" & ChrW(231) & ChrW(227) & "o n" & ChrW(227) & "o encontrado. Reinstale o ZapSaaSPro.", 48, "ZapSaaSPro"
  WScript.Quit 1
End If
Set shell = CreateObject("WScript.Shell")
shell.Run "powershell.exe -STA -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & ps1 & """", 0, False
