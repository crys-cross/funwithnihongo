# Lets phones on the same network reach the game while it runs in WSL on this PC.
# Windows blocks every incoming connection to WSL unless a rule allows it.
#
# Run in PowerShell as administrator:
#   .\allow-wifi.ps1            add the rule
#   .\allow-wifi.ps1 -Remove    take it away again
param([switch]$Remove)
$ErrorActionPreference = 'Stop'

$name = 'FunWithNihongo-WiFi'
$wsl = '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}'  # The ID Windows uses for WSL.

Get-NetFirewallHyperVRule -Name $name -ErrorAction SilentlyContinue | Remove-NetFirewallHyperVRule
if ($Remove) { 'Rule removed.'; return }

# 5173 is "npm run dev" and 4173 is "npm start". Only devices on the local network may connect.
New-NetFirewallHyperVRule -Name $name -DisplayName 'Fun with Nihongo (local network only)' `
  -Direction Inbound -VMCreatorId $wsl -Protocol TCP -LocalPorts 5173, 4173 `
  -RemoteAddresses LocalSubnet -Action Allow | Out-Null
'Rule added.'
