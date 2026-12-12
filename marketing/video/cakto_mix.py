"""Junta vídeo + narração + trilha (abaixando sob a voz) + efeitos.

Uso:  python cakto_mix.py [thalita|antonio]
Entrada: almox-cakto-1080x1920.mp4, cakto-tempos-<voz>.json, audio/cakto-trilha.wav, audio/cakto-sfx.wav
Saída:   almox-cakto-<voz>-1080x1920.mp4  (áudio normalizado em -14 LUFS, padrão de redes sociais)
"""
import json
import subprocess
import sys

voz = sys.argv[1] if len(sys.argv) > 1 else 'thalita'
falas = json.load(open(f'cakto-tempos-{voz}.json', encoding='utf8'))['falas']
args = ['ffmpeg', '-y', '-loglevel', 'error', '-i', 'almox-cakto-1080x1920.mp4']
fl = []
for i, f in enumerate(falas):
    args += ['-i', f['arquivo']]
    ms = int(f['inicio'] * 1000)
    fl.append(f'[{i + 1}:a]aresample=44100,adelay={ms}|{ms},volume=1.5[v{i}]')
n = len(falas)
args += ['-i', 'audio/cakto-trilha.wav', '-i', 'audio/cakto-sfx.wav']
m, s = n + 1, n + 2
fl.append(''.join(f'[v{i}]' for i in range(n)) + f'amix=inputs={n}:normalize=0,apad,asplit=2[voz][sc]')
fl.append(f'[{m}:a]volume=0.16[mus]')
fl.append('[mus][sc]sidechaincompress=threshold=0.025:ratio=5:attack=30:release=350[musd]')
fl.append(f'[{s}:a]volume=0.22[fx]')
fl.append('[voz][musd][fx]amix=inputs=3:normalize=0,loudnorm=I=-14:TP=-1.2:LRA=9[aout]')
args += ['-filter_complex', ';'.join(fl), '-map', '0:v', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
         '-ar', '48000', '-shortest', f'almox-cakto-{voz}-1080x1920.mp4']
subprocess.run(args, check=True)
print(f'ok almox-cakto-{voz}-1080x1920.mp4')
