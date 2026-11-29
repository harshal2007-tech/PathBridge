# PathBridge Convex setup (run from the PATHBRIDGE folder AFTER `npx convex dev` has linked a deployment).
# Generates a random server secret, stores it in the git-ignored .env.local and in the Convex
# deployment environment. The secret is never printed.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

if (-not (Test-Path ".env.local") -or -not (Select-String -Path ".env.local" -Pattern "^CONVEX_URL=" -Quiet)) {
    throw "No Convex deployment linked yet. Run: npx convex dev  (log in and create the project first)."
}

$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secret = -join ($bytes | ForEach-Object { $_.ToString("x2") })

$lines = Get-Content ".env.local" | Where-Object { $_ -notmatch "^PATHBRIDGE_SERVER_SECRET=" }
$lines + "PATHBRIDGE_SERVER_SECRET=$secret" | Set-Content ".env.local" -Encoding utf8

npx convex env set PATHBRIDGE_SERVER_SECRET $secret | Out-Null
Write-Host "PATHBRIDGE_SERVER_SECRET configured in .env.local and the Convex deployment (value hidden)."
