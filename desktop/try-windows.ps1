# try-windows.ps1 install <file> | remove — installs the app the way a player would, only without a window, and takes it away again. For the test machines.
param([string]$what, [string]$file)
$ErrorActionPreference = 'Stop'; $script:bad = 0
$dir = "$env:LOCALAPPDATA\Programs\the-last-ranger"; $app = "$dir\The Last Ranger.exe"; $pages = "$env:APPDATA\The Last Ranger"
function Need($good, $text) { if ($good) { Write-Output "  ok   $text" } else { Write-Output " FAIL  $text"; $script:bad = 1 } }
if ($what -eq 'install') {
  $t = Get-Date; Start-Process -Wait -FilePath $file -ArgumentList '/S'; $s = [int]((Get-Date) - $t).TotalSeconds
  Need (Test-Path $app) "it installs for one player, without an administrator, in $s s"
  Need (Test-Path "$([Environment]::GetFolderPath('Desktop'))\The Last Ranger.lnk") 'it leaves an icon on the desktop'
  Need (Test-Path "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\The Last Ranger.lnk") 'and one in the start menu'
  $v = (Get-Item $app).VersionInfo; Write-Output "        $($v.ProductName) $($v.ProductVersion), $([int]((Get-ChildItem $dir -Recurse | Measure-Object Length -Sum).Sum / 1MB)) MB, signature: $((Get-AuthenticodeSignature $app).Status)"
  New-Item -ItemType Directory -Force $pages | Out-Null; Set-Content "$pages\kept.txt" 'a page'
} else {
  $u = Get-ChildItem $dir -Filter 'Uninstall*.exe' | Select-Object -First 1; Start-Process -Wait -FilePath $u.FullName -ArgumentList '/S'
  for ($i = 0; $i -lt 60 -and (Test-Path $app); $i++) { Start-Sleep -Milliseconds 500 } # it goes on by itself for a moment
  Need (-not (Test-Path $app)) 'it can be removed'
  Need (Test-Path "$pages\kept.txt") 'and what the player wrote stays'
}
exit $script:bad
