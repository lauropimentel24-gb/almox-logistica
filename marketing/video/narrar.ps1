# Gera a narração com a voz da Microsoft (Windows) e junta ao vídeo.
# Uso (PowerShell, dentro da pasta video-venda):  .\narrar.ps1
# Ajuste as falas e os tempos em narracao.json.
param(
  [string]$Video = 'almox-venda-1080x1920.mp4',
  [string]$Saida = 'almox-venda-narrado-1080x1920.mp4'
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$cfg = Get-Content -Raw -Encoding UTF8 'narracao.json' | ConvertFrom-Json
New-Item -ItemType Directory -Force 'audio' | Out-Null

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.SelectVoice($cfg.voz)
$synth.Rate = 0

$i = 0
$inputs = @()
$filters = @()
foreach ($f in $cfg.falas) {
  $wav = "audio/fala$i.wav"
  $janela = [double]$f.fim - [double]$f.inicio
  # fala um pouco mais rápido só se não couber (máximo 1, para continuar claro)
  foreach ($rate in 0, 1) {
    $synth.Rate = $rate
    $synth.SetOutputToWaveFile((Resolve-Path -LiteralPath '.').Path + "\$wav")
    $synth.Speak($f.texto)
    $synth.SetOutputToNull()
    $dur = [double](& ffprobe -v error -show_entries format=duration -of csv=p=0 $wav)
    if ($dur -le $janela + 0.4) { break }
  }
  if ($dur -gt $janela + 0.4) { Write-Warning "fala $i passou da cena: encurte o texto em narracao.json" }
  Write-Host ("fala {0}: {1:N2}s (janela {2:N2}s, velocidade {3})" -f $i, $dur, $janela, $rate)
  $ms = [int]([double]$f.inicio * 1000)
  $inputs += @('-i', $wav)
  $filters += "[$($i + 1):a]adelay=${ms}|${ms},volume=1.6[a$i]"
  $i++
}
$synth.Dispose()

$mix = ($filters -join ';') + ';' + ((0..($i - 1) | ForEach-Object { "[a$_]" }) -join '') + "amix=inputs=${i}:normalize=0,apad[aout]"
& ffmpeg -y -loglevel error -i $Video @inputs -filter_complex $mix -map 0:v -map '[aout]' -c:v copy -c:a aac -b:a 192k -shortest $Saida
Write-Host "ok $Saida"
