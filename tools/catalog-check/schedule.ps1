# Sets up (or removes) the weekly Lucro catalog check on this Windows computer.
#   powershell -ExecutionPolicy Bypass -File tools\catalog-check\schedule.ps1           set it up (Mondays 9:00)
#   powershell -ExecutionPolicy Bypass -File tools\catalog-check\schedule.ps1 -Remove   remove it
# It runs as you, only while you're signed in, and catches up after the computer was off.
# It checks from this computer on purpose: bank sites treat cloud servers as bots far more often than a home connection.
param([switch]$Remove, [string]$Day = 'Monday', [string]$At = '9:00')
$name = 'Lucro catalog check'
if ($Remove) { Unregister-ScheduledTask -TaskName $name -Confirm:$false; "Removed '$name'."; return }
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$node = (Get-Command node).Source
$action = New-ScheduledTaskAction -Execute $node -Argument "`"$dir\check.js`" --notify" -WorkingDirectory $dir
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Day -At $At
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Description 'Checks that Lucro catalog rates still match issuer pages. Report: tools\catalog-check\reports\latest.md' -Force | Out-Null
"Scheduled '$name' every $Day at $At. Run it now from Task Scheduler, or: node `"$dir\check.js`""
