Dim fso, dir, ps1, shell
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
ps1 = dir & "\ZapSaaSPro-Stop.ps1"
If Not fso.FileExists(ps1) Then
  MsgBox "Utilit" & ChrW(225) & "rio de encerramento n" & ChrW(227) & "o encontrado.", 48, "ZapSaaSPro"
  WScript.Quit 1
End If
Set shell = CreateObject("WScript.Shell")
shell.Run "powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & ps1 & """", 0, False
