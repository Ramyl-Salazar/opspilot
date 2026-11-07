# Deploy OpsPilot to your own Vercel account. Run from the project root:
#   powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1
# Opens a browser to log in on the first run. Secrets are read from the git-ignored
# .env.production.local and sent over stdin, so they stay out of the command line.
# Windows PowerShell treats native CLI stderr (including Vercel's version banner)
# as a PowerShell error when ErrorActionPreference is Stop. Check exit codes below.
$ErrorActionPreference = 'Continue'
$envFile = '.env.production.local'
if (-not (Test-Path $envFile)) { throw "$envFile not found. Run this from the project root." }

$values = @{}
foreach ($line in Get-Content $envFile) {
    $parts = $line -split '=', 2
    if ($parts.Count -eq 2) { $values[$parts[0]] = $parts[1] }
}
foreach ($name in 'DATABASE_URL', 'OPSPILOT_TOKEN_SECRET') {
    if (-not $values[$name]) { throw "$name is missing from $envFile" }
}

& npx --yes vercel@latest whoami 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
    & npx --yes vercel@latest login
    if ($LASTEXITCODE -ne 0) { throw 'Vercel login failed' }
}

& npx --yes vercel@latest link --yes --scope salazarramyl-5992s-projects --project opspilot
if ($LASTEXITCODE -ne 0) { throw 'Could not link the opspilot project' }

foreach ($name in 'DATABASE_URL', 'OPSPILOT_TOKEN_SECRET') {
    $values[$name] | & npx --yes vercel@latest env add $name --environment production --force --sensitive --yes
    if ($LASTEXITCODE -ne 0) { throw "Could not set $name" }
}

& npx --yes vercel@latest deploy --prod --yes --verify
if ($LASTEXITCODE -ne 0) { throw 'Production deployment failed' }

Write-Host ''
Write-Host 'Deployed. Open the Production URL above, then check /api/health on it.'
Write-Host 'It should return {"status":"ok","database":"ok"}.'
