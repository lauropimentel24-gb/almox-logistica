"""Trilha original + efeitos dos anúncios sem narração (tudo sintetizado, livre para uso comercial).
Uso: python ads_audio.py 01-ache-o-lote   -> lê <nome>.sfx.json, grava <nome>-audio.wav
"""
import json, math, sys, wave
import numpy as np

SR = 44100
rng = np.random.default_rng(7)
name = sys.argv[1]
meta = json.load(open(f'{name}.sfx.json', encoding='utf8'))
DUR = meta['duration'] + 0.6
N = int(SR * DUR)
music = np.zeros((N, 2)); fx = np.zeros((N, 2))


def midi(n): return 440 * 2 ** ((n - 69) / 12)
def tt(d): return np.arange(int(SR * d)) / SR
def env(n, a, r):
    e = np.ones(n); a = max(1, int(a * SR)); r = max(1, int(r * SR))
    e[:a] = np.linspace(0, 1, a); e[-r:] *= np.linspace(1, 0, r); return e
def lowpass(x, fc):
    a = np.exp(-2 * np.pi * np.broadcast_to(np.asarray(fc, float), x.shape) / SR); y = np.zeros_like(x); s = 0.0
    for i in range(len(x)): s = (1 - a[i]) * x[i] + a[i] * s; y[i] = s
    return y
def put(buf, sig, t0, gain=1.0, pan=0.0):
    i = int(t0 * SR)
    if i >= len(buf): return
    sig = sig[: len(buf) - i]
    if sig.ndim == 1: sig = np.stack([sig * (1 - pan) ** .5, sig * (1 + pan) ** .5], 1) / 2 ** .5
    buf[i:i + len(sig)] += sig * gain

# ——— trilha: 118 BPM, Ré maior (D A Bm G), clara e otimista
BPM = 118; B = 60 / BPM; BAR = 4 * B
CH = [[62, 66, 69], [61, 64, 69], [59, 62, 66], [59, 62, 67]]
RT = [38, 33, 35, 31]
def pad(notes, d):
    t = tt(d); s = sum(np.sin(2 * np.pi * midi(n) * t * (1 + dv)) for n in notes for dv in (-0.003, 0.003))
    return lowpass(s, 2200) * env(len(t), 0.25, 0.4) * 0.05
def kick():
    t = tt(0.32); f = 50 + 110 * np.exp(-t * 30); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) * 0.8
def clap():
    t = tt(0.2); n = rng.standard_normal(len(t)); return (n - lowpass(n, 1200)) * np.exp(-t * 22) * 0.35
def hat():
    t = tt(0.06); n = rng.standard_normal(len(t)); return (n - lowpass(n, 6000)) * np.exp(-t * 70) * 0.18
def bass(n, d):
    t = tt(d); f = midi(n); s = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t); return s * env(len(t), 0.005, 0.08) * 0.32
def pluck(n, d=0.3):
    t = tt(d); f = midi(n); s = np.sign(np.sin(2 * np.pi * f * t)) * 0.4 + np.sin(2 * np.pi * 2 * f * t) * 0.6
    return lowpass(s, 3500) * np.exp(-t * 11) * 0.11
K, CL, HH = kick(), clap(), hat()
bar = 0; t0 = 0.0
while t0 < DUR:
    c = bar % 4
    put(music, pad(CH[c], BAR + 0.3), t0)
    full = t0 > 1.0
    for b in range(4):
        tb = t0 + b * B
        if full: put(music, K, tb, 1.0)
        if full and b in (1, 3): put(music, CL, tb, 0.8, 0.1)
        for h in (0, 0.5): put(music, HH, tb + h * B, 0.7 if h else 0.4, -0.3 if h else 0.3)
        put(music, bass(RT[c], B * 0.45), tb + B * 0.5)
        arp = CH[c] + [CH[c][0] + 12]
        for k in range(2): put(music, pluck(arp[(b * 2 + k) % 4] + 12), tb + k * B / 2, 1.0, 0.4 if k else -0.4)
    bar += 1; t0 += BAR
music *= np.minimum(1, np.arange(N) / (SR * 0.4))[:, None]
fade = int(SR * 1.2); music[-fade:] *= np.linspace(1, 0, fade)[:, None]

# ——— efeitos
def whoosh(d=0.45):
    t = tt(d); n = rng.standard_normal(len(t)); e = np.sin(np.pi * t / d) ** 2
    return (lowpass(n, 900 + 2500 * t / d) * 0.6 + n * 0.05) * e * 0.9
def impact():
    t = tt(0.9); f = 45 + 90 * np.exp(-t * 18); s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4)
    n = lowpass(rng.standard_normal(len(t)), 1500) * np.exp(-t * 14); return (s + n * 0.6) * 0.9
def pop():
    t = tt(0.12); f = 500 + 900 * np.exp(-t * 60); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 35) * 0.5
def click():
    t = tt(0.05); return np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 140) * 0.5
def tick():
    t = tt(0.08); return (np.sin(2 * np.pi * 1700 * t) + 0.5 * np.sin(2 * np.pi * 3400 * t)) * np.exp(-t * 80) * 0.35
def buzz():
    t = tt(0.55); s = np.sign(np.sin(2 * np.pi * 110 * t)) + np.sign(np.sin(2 * np.pi * 116 * t)); return lowpass(s, 1400) * env(len(t), 0.01, 0.15) * 0.22
def ding():
    t = tt(1.1); return sum(np.sin(2 * np.pi * midi(n) * t) * a for n, a in ((86, .5), (93, .3), (98, .2))) * np.exp(-t * 4) * 0.4
def crunch():
    t = tt(0.4); n = rng.standard_normal(len(t)) * (rng.random(len(t)) > 0.6); return lowpass(n, 2500) * np.exp(-t * 9) * 0.9
def typ():
    out = np.zeros(int(SR * 0.5))
    for k in range(7): s = click() * (0.5 + 0.5 * rng.random()); i = int(k * 0.065 * SR); out[i:i + len(s)] += s[: len(out) - i]
    return out * 0.7
def scribble():
    t = tt(1.3); n = rng.standard_normal(len(t)); m = 0.5 + 0.5 * np.sin(2 * np.pi * 7 * t) ** 2
    return (n - lowpass(n, 2500)) * m * env(len(t), 0.05, 0.1) * 0.25
def stamp():
    return impact()[: int(SR * 0.35)] * 0.8 + np.pad(click(), (0, int(SR * 0.3)))[: int(SR * 0.35)]
GEN = dict(whoosh=whoosh, impact=impact, pop=pop, click=click, tick=tick, buzz=buzz, ding=ding, crunch=crunch, type=typ, scribble=scribble, stamp=stamp)
cache = {}
for s in meta['sfx']:
    if s['name'] not in GEN: continue
    sig = cache.setdefault(s['name'], GEN[s['name']]())
    put(fx, sig, max(0, s['t']), s['gain'], (rng.random() - .5) * 0.4)

mix = music * 0.55 + fx * 0.75
mix /= max(1e-9, np.abs(mix).max()) / 0.9
with wave.open(f'{name}-audio.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix * 32767).astype('<i2').tobytes())
print(name, f'{DUR:.1f}s', len(meta['sfx']), 'efeitos')
