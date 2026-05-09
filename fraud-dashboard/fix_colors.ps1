$files = Get-ChildItem "src\components\*.jsx"
foreach ($file in $files) {
    $c = [System.IO.File]::ReadAllText($file.FullName)
    $c = $c.Replace("var(--sky-bright)", "var(--ink)")
    $c = $c.Replace("var(--text-muted)", "var(--ink-soft)")
    $c = $c.Replace("var(--text-on-comp)", "var(--ink)")
    $c = $c.Replace("var(--text-dim)", "var(--ink-faint)")
    $c = $c.Replace("var(--text-on-bg)", "var(--ink)")
    $c = $c.Replace("var(--accent2)", "var(--ink)")
    $c = $c.Replace("var(--night-darker)", "#fff")
    $c = $c.Replace("var(--border-comp)", "rgba(64,65,93,0.12)")
    $c = $c.Replace("var(--comp-dark)", "var(--off-white)")
    $c = $c.Replace("var(--border-bright)", "rgba(64,65,93,0.18)")
    [System.IO.File]::WriteAllText($file.FullName, $c)
    Write-Host "Fixed: $($file.Name)"
}
Write-Host "Done."
