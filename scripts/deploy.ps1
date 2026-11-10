# Odklik – deploy to the cloud (Supabase Cloud + Vercel).
#
# One-time prerequisites (your own accounts):
#   npx supabase login            (Supabase account; create a project in region EU, e.g. Frankfurt)
#   npx vercel@65.12.1 login      (Vercel account)
#
# Usage:
#   .\scripts\deploy.ps1 -ProjectRef abcdefghijklmnop
#   .\scripts\deploy.ps1 -ProjectRef abcdefghijklmnop -SkipFrontend
#
# The database password of the Supabase project is read from $env:SUPABASE_DB_PASSWORD
# (or asked interactively by the Supabase CLI). AI secrets are taken from
# supabase/functions/.env.production if that file exists (see supabase/functions/.env.example).
param(
  [Parameter(Mandatory = $true)][ValidatePattern('^[a-z0-9]{20}$')][string]$ProjectRef,
  [switch]$SkipFrontend
)

$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Vercel = 'npx --yes vercel@65.12.1'

function Say($t) { Write-Host "  > $t" -ForegroundColor Cyan }
function Fail($t) { Write-Host "  CHYBA: $t" -ForegroundColor Red; exit 1 }
function Run([string]$cmdline) { cmd /c "$cmdline 2>&1" | Out-Host; return $LASTEXITCODE }
# Runs attached to the console (no pipe) so the CLI can ask for the DB password / confirmations.
function RunTty([string]$cmdline) {
  $p = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', $cmdline) -NoNewWindow -Wait -PassThru
  return $p.ExitCode
}
$Remote = "--remote=$ProjectRef"

Say "Kontrolujem lokalne testy a typy..."
if ((Run 'npm run typecheck') -ne 0) { Fail 'TypeScript chyby - nasadenie zastavene.' }
if ((Run 'npm test') -ne 0) { Fail 'Unit testy zlyhali - nasadenie zastavene.' }

Say "Prepajam Supabase projekt $ProjectRef..."
if ((RunTty "npx --yes supabase link --project-ref $ProjectRef") -ne 0) { Fail 'supabase link zlyhal (ste prihlaseny? npx supabase login).' }

Say 'Aplikujem migracie do cloudovej databazy (CLI moze poziadat o heslo databazy)...'
if ((RunTty "npx --yes supabase db push $Remote --yes") -ne 0) { Fail 'Migracie zlyhali.' }

Say 'Nasadzujem Edge Function ai-setup...'
if ((RunTty "npx --yes supabase functions deploy ai-setup $Remote --yes") -ne 0) { Fail 'Nasadenie funkcie zlyhalo.' }

$secrets = Join-Path $Root 'supabase\functions\.env.production'
if (Test-Path $secrets) {
  Say 'Nastavujem AI tajomstva (kluc ostava len na serveri)...'
  if ((RunTty "npx --yes supabase secrets set --env-file `"$secrets`" $Remote --yes") -ne 0) { Fail 'Nastavenie tajomstiev zlyhalo.' }
} else {
  Write-Host '  (supabase/functions/.env.production neexistuje - AI ostane vypnuta, funguju sablony)' -ForegroundColor DarkGray
}

if ($SkipFrontend) { Say 'Frontend preskoceny.'; exit 0 }

Say 'Nacitavam verejny (anon) kluc projektu...'
$json = cmd /c "npx --yes supabase projects api-keys $Remote -o json 2>nul" | Out-String
try { $keys = $json | ConvertFrom-Json } catch { Fail 'Nepodarilo sa nacitat API kluce.' }
$anon = ($keys | Where-Object { $_.name -eq 'anon' } | Select-Object -First 1).api_key
if (-not $anon) { Fail 'Anon kluc sa nenasiel.' }
$url = "https://$ProjectRef.supabase.co"

Say 'Nasadzujem frontend na Vercel (produkcia)...'
# public values (URL + anon key are visible in every browser anyway); stored on the Vercel project
# so every later deployment, also from Git, is built with them
if (-not (Test-Path (Join-Path $Root '.vercel\project.json'))) {
  if ((RunTty "$Vercel link --yes") -ne 0) { Fail 'Prepojenie s Vercel projektom zlyhalo (ste prihlaseny? npx vercel login).' }
}
foreach ($envName in 'production', 'preview') {
  foreach ($pair in @(@('VITE_SUPABASE_URL', $url), @('VITE_SUPABASE_ANON_KEY', $anon))) {
    if ((Run "$Vercel env add $($pair[0]) $envName --value $($pair[1]) --no-sensitive --force --yes") -ne 0) { Fail "Nastavenie premennej $($pair[0]) zlyhalo." }
  }
}
if ((RunTty "$Vercel deploy --prod --yes") -ne 0) { Fail 'Vercel deploy zlyhal (ste prihlaseny? npx vercel login).' }

Write-Host ''
Write-Host '  Hotovo. Este jednorazovo v Supabase Dashboard:' -ForegroundColor Green
Write-Host '   1. Authentication > URL Configuration: Site URL = adresa z Vercelu, Redirect URLs = https://<domena>/**'
Write-Host '   2. Authentication > Providers > Email: zapnut "Confirm email"; Authentication > SMTP: vlastny SMTP'
Write-Host '   3. Database > Extensions: skontrolovat, ze pg_cron je zapnuty (job odklik-generate-tasks)'
Write-Host ''
