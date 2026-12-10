"""Trilha de fundo ORIGINAL do vídeo (composta em código, sem direitos de terceiros).

Clima: corporativo leve e otimista, 104 BPM, Dó maior, progressão C–G–Am–F.
Camadas: pad suave, arpejo dedilhado, baixo, bumbo leve e chocalho, com entradas
graduais por cena e final sustentado no acorde de Dó.

Uso:  python trilha.py  ->  audio/trilha.wav  (43 s, estéreo, 44,1 kHz)
"""
import os
import wave

import numpy as np

SR = 44100
DUR = 43.2
BPM = 104
BEAT = 60 / BPM
rng = np.random.default_rng(7)
N = int(SR * DUR)
L = np.zeros(N)
R = np.zeros(N)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def env(n, a, d, s, r, sus_len):
    """Envelope ADSR em amostras."""
    a, d, r = int(a * SR), int(d * SR), int(r * SR)
    sus = max(0, int(sus_len * SR) - a - d)
    e = np.concatenate([
        np.linspace(0, 1, max(a, 1)),
        np.linspace(1, s, max(d, 1)),
        np.full(sus, s),
        np.linspace(s, 0, max(r, 1)),
    ])
    return e[:n] if len(e) >= n else np.pad(e, (0, n - len(e)))


def add(sig, t0, pan=0.0, gain=1.0):
    i = int(t0 * SR)
    if i >= N:
        return
    sig = sig[: N - i] * gain
    L[i:i + len(sig)] += sig * np.sqrt(0.5 * (1 - pan))
    R[i:i + len(sig)] += sig * np.sqrt(0.5 * (1 + pan))


def lowpass(x, cutoff):
    # filtro de 1 polo, simples e suave
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for k in range(len(x)):
        acc = (1 - a) * x[k] + a * acc
        y[k] = acc
    return y


# Acordes (notas MIDI) — C, G, Am, F
CHORDS = [
    [60, 64, 67, 72],  # C
    [55, 59, 62, 67],  # G
    [57, 60, 64, 69],  # Am
    [53, 57, 60, 65],  # F
]
ROOTS = [36, 31, 33, 29]
BAR = 4 * BEAT
n_bars = int(DUR / BAR) + 1


def pad_chord(notes, t0, length, gain):
    n = int((length + 1.2) * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for note in notes:
        f = midi(note)
        for det in (-0.12, 0.0, 0.12):  # leve desafinação = som "largo"
            ff = f * 2 ** (det / 12)
            s += np.sin(2 * np.pi * ff * t) + 0.25 * np.sin(2 * np.pi * 2 * ff * t) + 0.08 * np.sin(2 * np.pi * 3 * ff * t)
    s *= env(n, 0.6, 0.4, 0.85, 1.2, length)
    s *= 1 + 0.08 * np.sin(2 * np.pi * 0.3 * t)  # movimento lento
    return s / (len(notes) * 3) * gain


def pluck(note, length=0.5, gain=1.0):
    f = midi(note)
    n = int(length * SR)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 18) + 0.15 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t * 30)
    return s * np.exp(-t * 6.5) * env(n, 0.003, 0.02, 1, 0.05, length) * gain


def bass(note, length, gain=1.0):
    f = midi(note)
    n = int(length * SR)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2 * f * t)
    return s * env(n, 0.01, 0.15, 0.7, 0.12, length) * gain


def kick(gain=1.0):
    n = int(0.35 * SR)
    t = np.arange(n) / SR
    freq = 50 + 90 * np.exp(-t * 30)
    ph = 2 * np.pi * np.cumsum(freq) / SR
    return np.sin(ph) * np.exp(-t * 11) * gain


def shaker(gain=1.0):
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    nz = rng.standard_normal(n)
    nz = nz - lowpass(nz, 5000)  # passa-altas
    return nz * np.exp(-t * 55) * gain


ARP = [0, 1, 2, 3, 2, 1, 2, 3]  # padrão do arpejo (índices do acorde) em colcheias
END_HOLD = 37.0  # a partir daqui: acorde final sustentado (chamada para ação)

for b in range(n_bars):
    t0 = b * BAR
    if t0 >= DUR:
        break
    ch = CHORDS[b % 4]
    final = t0 >= END_HOLD
    if final:
        ch, root = CHORDS[0], ROOTS[0]
    else:
        root = ROOTS[b % 4]
    # pad sempre
    add(pad_chord(ch, t0, BAR if not final else DUR - t0, 0.9), t0, 0.0, 0.55)
    if final:
        add(pluck(ch[3] + 12, 3.0, 0.5), t0, 0.2)
        add(bass(root, DUR - t0, 0.7), t0)
        break
    # arpejo entra no compasso 2
    if b >= 1:
        for k, idx in enumerate(ARP):
            note = ch[idx] + 12
            add(pluck(note, 0.6, 0.38 if k % 2 == 0 else 0.28), t0 + k * BEAT / 2, pan=0.35 if k % 2 else -0.35)
    # baixo e bumbo a partir do compasso 3
    if b >= 2:
        add(bass(root, BEAT * 1.8, 0.75), t0)
        add(bass(root, BEAT * 1.8, 0.6), t0 + 2 * BEAT)
        for k in (0, 2):
            add(kick(0.55), t0 + k * BEAT)
        add(kick(0.3), t0 + 3.5 * BEAT)
    # chocalho a partir do compasso 5
    if b >= 4:
        for k in range(8):
            add(shaker(0.10 if k % 2 else 0.05), t0 + k * BEAT / 2, pan=0.5)

# "reverb" simples: ecos difusos
mix_l, mix_r = L.copy(), R.copy()
for delay, g in ((0.031, 0.32), (0.047, 0.28), (0.083, 0.22), (0.121, 0.16), (0.173, 0.11)):
    d = int(delay * SR)
    mix_l[d:] += R[:-d] * g
    mix_r[d:] += L[:-d] * g

out = np.stack([mix_l, mix_r], axis=1)
# entrada e saída suaves
fade_in = int(0.8 * SR)
fade_out = int(2.5 * SR)
out[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
out[-fade_out:] *= np.linspace(1, 0, fade_out)[:, None]
out /= np.max(np.abs(out)) / 0.9

os.makedirs('audio', exist_ok=True)
pcm = (out * 32767).astype(np.int16)
with wave.open('audio/trilha.wav', 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('ok audio/trilha.wav', round(len(pcm) / SR, 1), 's')
