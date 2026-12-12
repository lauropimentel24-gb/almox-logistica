# Narração com a voz neural Thalita (Microsoft, a mesma do "Ler em voz alta" do Edge).
# Usa o edge-tts (instale uma vez:  python -m pip install --user edge-tts). Gera o áudio no serviço de voz da Microsoft; precisa de internet)
# Uso (PowerShell, dentro de marketing/video):  .\narrar-thalita.ps1
# Central:  .\narrar-thalita.ps1 -Video almox-central-1080x1920.mp4 -Saida almox-central-narrado-1080x1920.mp4 -Config narracao-central.json
# Ajuste falas e tempos em narracao.json; a voz em "voz_neural".
param(
  [string]$Video = 'almox-venda-1080x1920.mp4',
  [string]$Saida = 'almox-venda-narrado-1080x1920.mp4',
  [string]$Config = 'narracao.json'
)
$ErrorActionPreference = 'Stop'
$cfg = Get-Content -Raw -Encoding UTF8 $Config | ConvertFrom-Json
New-Item -ItemType Directory -Force 'audio' | Out-Null

$i = 0
$inputs = @()
$filters = @()
foreach ($f in $cfg.falas) {
  $mp3 = "audio/" + [IO.Path]::GetFileNameWithoutExtension($Config) + "-$i.mp3"
  $janela = [double]$f.fim - [double]$f.inicio
  # velocidade natural; só acelera um pouco se não couber na cena
  foreach ($rate in '+0%', '+8%', '+15%') {
    & python -m edge_tts --voice $cfg.voz_neural "--rate=$rate" --text $f.texto --write-media $mp3 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "edge-tts falhou na fala $i" }
    $dur = [double](& ffprobe -v error -show_entries format=duration -of csv=p=0 $mp3)
    if ($dur -le $janela + 0.3) { break }
  }
  if ($dur -gt $janela + 0.3) { Write-Warning "fala $i passou da cena: encurte o texto em narracao.json" }
  Write-Host ("fala {0}: {1:N2}s (janela {2:N2}s, velocidade {3})" -f $i, $dur, $janela, $rate)
  $ms = [int]([double]$f.inicio * 1000)
  $inputs += @('-i', $mp3)
  $filters += "[$($i + 1):a]adelay=${ms}|${ms},volume=1.4[a$i]"
  $i++
}

$voz = ($filters -join ';') + ';' + ((0..($i - 1) | ForEach-Object { "[a$_]" }) -join '') + "amix=inputs=${i}:normalize=0,apad"
if (Test-Path 'audio/trilha.wav') {
  # trilha original (python trilha.py), mais baixa enquanto a voz fala (ducking)
  $m = $i + 1
  $mix = "$voz,asplit=2[voz][sc];[${m}:a]volume=0.09[mus];[mus][sc]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=400[musd];[voz][musd]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[aout]"
  $inputs += @('-i', 'audio/trilha.wav')
} else {
  $mix = "$voz,loudnorm=I=-16:TP=-1.5:LRA=11[aout]"
}
& ffmpeg -y -loglevel error -i $Video @inputs -filter_complex $mix -map 0:v -map '[aout]' -c:v copy -c:a aac -b:a 192k -ar 48000 -shortest $Saida
Write-Host "ok $Saida"
