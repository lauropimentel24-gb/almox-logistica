"""Trilha original + efeitos sonoros do anúncio Cakto, sincronizados com a narração.

Uso:  python cakto_audio.py            (lê cakto-tempos-thalita.json)
Gera audio/cakto-trilha.wav e audio/cakto-sfx.wav. Tudo composto em código: sem direitos de terceiros.
Trilha: eletrônica escura, 96 BPM, Lá menor (Am–F–C–G), kick marcado, chimbal, sub grave e pad.
"""
import json
import math
import os
import wave

import numpy as np

SR = 44100
T = json.load(open('cakto-tempos-thalita.json', encoding='utf8'))
F = T['falas']
P = lambda f, i: F[f]['palavras'][i]['t']
END = lambda f: F[f]['fim']
DUR = math.ceil((END(5) + 3.2) * 10) / 10
N = int(SR * DUR)
rng = np.random.default_rng(11)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def lowpass(x, fc):
    a = math.exp(-2 * math.pi * fc / SR)
    y = np.empty_like(x)
    acc = 0.0
    for k in range(len(x)):
        acc = (1 - a) * x[k] + a * acc
        y[k] = acc
    return y


def put(buf, sig, t0, gain=1.0):
    i = int(t0 * SR)
    if i >= len(buf) or i + len(sig) <= 0:
        return
    if i < 0:
        sig, i = sig[-i:], 0
    sig = sig[: len(buf) - i]
    buf[i:i + len(sig)] += sig * gain


def env(n, a, r):
    e = np.ones(n)
    a, r = max(1, int(a * SR)), max(1, int(r * SR))
    e[:a] = np.linspace(0, 1, a)
    e[-r:] *= np.linspace(1, 0, r)
    return e


# ---------------- trilha ----------------
BPM = 96
B = 60 / BPM
BAR = 4 * B
mus = np.zeros(N)
CH = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]  # Am F C G
RT = [33, 29, 36, 31]
t_ = lambda n: np.arange(n) / SR


def pad(notes, dur):
    n = int(dur * SR)
    t = t_(n)
    s = sum(np.sign(np.sin(2 * np.pi * midi(x) * 2 ** (d / 1200) * t)) * .5 + np.sin(2 * np.pi * midi(x) * t)
            for x in notes for d in (-8, 8))
    return lowpass(s / (len(notes) * 3), 1400) * env(n, .5, .6)


def kick():
    n = int(.4 * SR)
    t = t_(n)
    f = 45 + 110 * np.exp(-t * 28)
    return np.tanh(2.2 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-t * 7)


def hat(open_=False):
    n = int((.18 if open_ else .05) * SR)
    nz = rng.standard_normal(n)
    nz = nz - lowpass(nz, 7000)
    return nz * np.exp(-t_(n) * (14 if open_ else 70))


def snare():
    n = int(.25 * SR)
    t = t_(n)
    nz = rng.standard_normal(n)
    nz = nz - lowpass(nz, 1800)
    return (nz * .7 + .5 * np.sin(2 * np.pi * 190 * t)) * np.exp(-t * 16)


def sub(note, dur):
    n = int(dur * SR)
    t = t_(n)
    return np.tanh(1.6 * np.sin(2 * np.pi * midi(note) * t)) * env(n, .01, .08)


def pluck(note, dur=.35):
    n = int(dur * SR)
    t = t_(n)
    s = np.sign(np.sin(2 * np.pi * midi(note) * t)) * .4 + np.sin(2 * np.pi * midi(note) * t)
    return lowpass(s, 2600) * np.exp(-t * 9)


K, H, SN = kick(), hat(), snare()
HO = hat(True)
solucao = P(3, 1)  # a batida cheia entra na marca
cta = P(5, 0)
nbar = int(DUR / BAR) + 1
for b in range(nbar):
    t0 = b * BAR
    ch, rt = CH[b % 4], RT[b % 4]
    put(mus, pad(ch, BAR + .4), t0, .5)
    cheio = solucao - .1 <= t0 < cta + BAR or (2 <= b and t0 < solucao - BAR)
    if b >= 1:  # padrão trap: kick no 1 e no "e" do 3, caixa no 3, chimbal em colcheias com rolos
        for k in (0, 2.5) if cheio else (0,):
            put(mus, K, t0 + k * B, .85)
        if cheio:
            put(mus, SN, t0 + 2 * B, .45)
        for k in range(8):
            put(mus, H, t0 + k * B / 2, .16 if k % 2 else .10)
        if cheio and b % 2:
            for k in range(6):
                put(mus, H, t0 + 3.5 * B + k * B / 12, .08)
        put(mus, sub(rt, B * 1.6), t0, .55)
        put(mus, sub(rt, B * 1.2), t0 + 2.5 * B, .45)
    if cheio:
        for k, idx in enumerate([0, 2, 1, 2, 0, 2, 1, 2]):
            put(mus, pluck(ch[idx] + 12), t0 + k * B / 2, .16)
# respiro antes da marca e final sustentado no Lá menor
i0, i1 = int((solucao - 1.2) * SR), int((solucao - .05) * SR)
mus[i0:i1] *= np.linspace(1, .25, i1 - i0)
mus[int((DUR - 2.4) * SR):] *= np.linspace(1, 0, N - int((DUR - 2.4) * SR))
mus[: int(.6 * SR)] *= np.linspace(0, 1, int(.6 * SR))
mus /= np.max(np.abs(mus)) / .9

# ---------------- efeitos sonoros ----------------
sfx = np.zeros(N)


def whoosh(dur=.45, up=True):
    n = int(dur * SR)
    nz = rng.standard_normal(n)
    fc = np.linspace(400, 5000, n) if up else np.linspace(5000, 400, n)
    y = np.empty(n)
    acc = 0.0
    for k in range(n):
        a = math.exp(-2 * math.pi * fc[k] / SR)
        acc = (1 - a) * nz[k] + a * acc
        y[k] = acc
    return y * np.sin(np.linspace(0, np.pi, n)) ** 1.5 * 3


def impact():
    n = int(1.1 * SR)
    t = t_(n)
    f = 38 + 70 * np.exp(-t * 9)
    boom = np.tanh(3 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-t * 3.2)
    nz = lowpass(rng.standard_normal(n), 2500) * np.exp(-t * 14)
    return boom + nz * 1.5


def pop():
    n = int(.16 * SR)
    t = t_(n)
    return (np.sin(2 * np.pi * (900 * np.exp(-t * 25) + 180) * t) + .4 * lowpass(rng.standard_normal(n), 3000)) * np.exp(-t * 30)


def click():
    n = int(.06 * SR)
    t = t_(n)
    return (np.sin(2 * np.pi * 2200 * t) + .6 * rng.standard_normal(n)) * np.exp(-t * 120)


def glitch():
    n = int(.4 * SR)
    sq = np.sign(np.sin(2 * np.pi * 120 * t_(n))) * (rng.random(n // 400 + 1).repeat(400)[:n] > .45)
    return sq * np.exp(-t_(n) * 5) * .7


def riser(dur=1.2):
    n = int(dur * SR)
    t = t_(n)
    s = np.sin(2 * np.pi * np.cumsum(np.linspace(200, 1400, n)) / SR) * .35 + whoosh(dur)[:n] * .5
    return s * np.linspace(0, 1, n) ** 2


def chime():
    n = int(1.2 * SR)
    t = t_(n)
    return sum(np.sin(2 * np.pi * midi(m) * t) * g for m, g in ((81, .6), (88, .4), (93, .3))) * np.exp(-t * 3.5)


cues = [
    (whoosh(.35), P(0, 0) - .15, .5), (whoosh(.4), P(0, 6) - .2, .55), (impact(), P(0, 15), .9),
    (whoosh(.45, False), END(0) + .15, .6), (pop(), P(1, 5), .5), (whoosh(.35), P(1, 8) - .15, .45),
    (glitch(), P(1, 15), .6), (impact(), P(1, 13), .55), (whoosh(.45, False), END(1) + .15, .6),
    (pop(), P(2, 0), .8), (pop(), P(2, 2), .8), (pop(), P(2, 5), .8), (impact(), P(2, 11), .5),
    (riser(1.0), P(3, 1) - 1.0, .55), (impact(), P(3, 1), .9),
    (whoosh(.4), P(3, 11) - .4, .55), (click(), P(3, 11), .5), (whoosh(.3), P(3, 14) - .15, .4), (click(), P(3, 14), .5),
    (whoosh(.3), P(3, 16) - .15, .4), (click(), P(3, 16), .5), (whoosh(.3), P(3, 23) - .15, .4), (click(), P(3, 23), .5),
    (whoosh(.45, False), END(3) + .2, .55), (pop(), P(4, 3) + .3, .5), (impact(), P(4, 8), .7),
    (whoosh(.45), P(5, 0) - .2, .6), (click(), P(5, 3), .9), (chime(), P(5, 8), .55), (impact(), P(5, 8), .5),
]
for sig, t0, g in cues:
    put(sfx, sig, t0, g)
sfx /= np.max(np.abs(sfx)) / .9

os.makedirs('audio', exist_ok=True)
for nome, x in (('cakto-trilha', mus), ('cakto-sfx', sfx)):
    with wave.open(f'audio/{nome}.wav', 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())
print(f'ok trilha e efeitos ({DUR}s)')
