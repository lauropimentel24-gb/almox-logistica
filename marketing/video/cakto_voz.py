"""Narração do anúncio Cakto (Almox Central) com tempos por palavra.

Uso:  python cakto_voz.py [voz]
  voz padrão: pt-BR-ThalitaMultilingualNeural  (alternativa: pt-BR-AntonioNeural)
Gera audio/cakto-<voz>.mp3 e cakto-tempos-<voz>.json (início de cada fala e de cada palavra).
O vídeo (cakto.html) usa os tempos da Thalita; outras vozes são encaixadas nas mesmas janelas.
"""
import asyncio
import json
import os
import subprocess
import sys

import edge_tts

VOZ = sys.argv[1] if len(sys.argv) > 1 else 'pt-BR-ThalitaMultilingualNeural'
FALAS = json.load(open('cakto-roteiro.json', encoding='utf8'))['falas']
PAUSA = 0.35  # respiro entre falas (s)
INICIO = 0.25


async def gerar(texto, arq, rate='+0%'):
    com = edge_tts.Communicate(texto, VOZ, rate=rate, boundary='WordBoundary')
    palavras = []
    with open(arq, 'wb') as f:
        async for c in com.stream():
            if c['type'] == 'audio':
                f.write(c['data'])
            elif c['type'] == 'WordBoundary':
                palavras.append({'t': c['offset'] / 1e7, 'd': c['duration'] / 1e7, 'w': c['text']})
    return palavras


def duracao(arq):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', arq],
                         capture_output=True, text=True).stdout
    return float(out)


async def main():
    os.makedirs('audio', exist_ok=True)
    nome = VOZ.split('-')[2].replace('MultilingualNeural', '').replace('Neural', '').lower()
    ref = None
    if nome != 'thalita' and os.path.exists('cakto-tempos-thalita.json'):
        ref = json.load(open('cakto-tempos-thalita.json', encoding='utf8'))
    t = INICIO
    saida = []
    for i, fala in enumerate(FALAS):
        arq = f'audio/cakto-{nome}-{i}.mp3'
        if ref:  # encaixa na janela da referência, acelerando no máximo 15%
            alvo = ref['falas'][i]
            janela = alvo['fim'] - alvo['inicio'] + 0.25
            for rate in ('+0%', '+5%', '+10%', '+15%'):
                pal = await gerar(fala['texto'], arq, rate)
                if duracao(arq) <= janela:
                    break
            t = alvo['inicio']
        else:
            pal = await gerar(fala['texto'], arq)
        d = duracao(arq)
        saida.append({'inicio': round(t, 3), 'fim': round(t + d, 3), 'arquivo': arq, 'texto': fala['texto'],
                      'palavras': [{**p, 't': round(t + p['t'], 3)} for p in pal]})
        print(f'fala {i}: {t:5.2f}s -> {t + d:5.2f}s  ({d:.2f}s)')
        t += d + PAUSA
    json.dump({'voz': VOZ, 'falas': saida, 'total': round(t, 2)}, open(f'cakto-tempos-{nome}.json', 'w', encoding='utf8'),
              ensure_ascii=False, indent=1)


asyncio.run(main())
