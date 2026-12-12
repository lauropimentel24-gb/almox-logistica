"""Embute os tempos da narração (cakto-tempos-thalita.json) no modelo e gera cakto.html."""
import json

tempos = json.load(open('cakto-tempos-thalita.json', encoding='utf8'))
html = open('cakto-modelo.html', encoding='utf8').read()
open('cakto.html', 'w', encoding='utf8').write(html.replace('/*TEMPOS*/null', json.dumps(tempos, ensure_ascii=False)))
print('ok cakto.html')
