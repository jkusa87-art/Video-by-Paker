#!/usr/bin/env python3
"""Ikona Wideo by Paker: ekran z pomarańczowym przyciskiem odtwarzania, taśma filmowa i pasek postępu.
Klatki animacji: pulsujący przycisk, przesuwający się pasek postępu i błysk na ekranie."""
import math, subprocess, sys, os

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
os.makedirs(OUT, exist_ok=True)


def svg(t: float) -> str:
    # t w [0,1) – faza animacji
    pulse = 1 + 0.06 * math.sin(2 * math.pi * t)
    glow = 0.35 + 0.25 * (0.5 + 0.5 * math.sin(2 * math.pi * t))
    prog = 0.12 + 0.76 * t
    shine = -120 + 520 * t
    cx, cy = 256, 236
    r = 78 * pulse
    tri = r * 0.52
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<defs>
  <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#3a4150"/><stop offset="1" stop-color="#1b1f28"/></linearGradient>
  <linearGradient id="scr" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#1d2a44"/><stop offset="1" stop-color="#0c1220"/></linearGradient>
  <radialGradient id="btn" cx="0.4" cy="0.35" r="0.75">
    <stop offset="0" stop-color="#ffb35c"/><stop offset="0.55" stop-color="#ff7a1a"/><stop offset="1" stop-color="#d9520a"/></radialGradient>
  <radialGradient id="halo" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#ff8a2a" stop-opacity="{glow:.3f}"/><stop offset="1" stop-color="#ff8a2a" stop-opacity="0"/></radialGradient>
  <linearGradient id="sh" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.13"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <clipPath id="sc"><rect x="74" y="98" width="364" height="250" rx="18"/></clipPath>
  <filter id="ds" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#000" flood-opacity="0.45"/></filter>
</defs>
<!-- taśma filmowa za ekranem -->
<g transform="rotate(-14 256 256)" filter="url(#ds)">
  <rect x="86" y="50" width="380" height="58" rx="8" fill="#ff7a1a"/>
  {''.join(f'<rect x="{98 + i * 38}" y="58" width="22" height="14" rx="3" fill="#1b1f28"/><rect x="{98 + i * 38}" y="86" width="22" height="14" rx="3" fill="#1b1f28"/>' for i in range(10))}
</g>
<!-- ekran -->
<g filter="url(#ds)">
  <rect x="56" y="80" width="400" height="300" rx="30" fill="url(#body)"/>
  <rect x="74" y="98" width="364" height="250" rx="18" fill="url(#scr)"/>
  <g clip-path="url(#sc)">
    <rect x="{shine:.1f}" y="60" width="120" height="330" fill="url(#sh)" transform="rotate(18 256 223)"/>
    <circle cx="{cx}" cy="{cy - 8}" r="150" fill="url(#halo)"/>
  </g>
  <circle cx="{cx}" cy="{cy - 8}" r="{r:.1f}" fill="url(#btn)"/>
  <path d="M {cx - tri * 0.62:.1f} {cy - 8 - tri:.1f} L {cx + tri * 1.05:.1f} {cy - 8:.1f} L {cx - tri * 0.62:.1f} {cy - 8 + tri:.1f} Z" fill="#fff" stroke="#fff" stroke-width="10" stroke-linejoin="round"/>
  <!-- pasek postępu -->
  <rect x="98" y="316" width="316" height="10" rx="5" fill="#2e3a55"/>
  <rect x="98" y="316" width="{316 * prog:.1f}" height="10" rx="5" fill="#ff7a1a"/>
  <circle cx="{98 + 316 * prog:.1f}" cy="321" r="11" fill="#ffb35c"/>
  <!-- podstawa -->
  <rect x="226" y="380" width="60" height="44" fill="#2a303c"/>
  <rect x="160" y="420" width="192" height="20" rx="10" fill="#3a4150"/>
</g>
</svg>'''


def render(t, path, size):
    p = subprocess.run(['rsvg-convert', '-w', str(size), '-h', str(size), '-o', path], input=svg(t).encode(), check=True)


render(0.25, f'{OUT}/icon-512.png', 512)
N = 16
for i in range(N):
    render(i / N, f'{OUT}/f{i:02d}.png', 256)
subprocess.run(['convert', '-dispose', 'background', '-delay', '8', '-loop', '0'] + [f'{OUT}/f{i:02d}.png' for i in range(N)]
               + ['-quality', '85', '-define', 'webp:lossless=false', f'{OUT}/anim.webp'], check=True)
print('ok')
