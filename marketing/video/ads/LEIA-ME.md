# Anúncios sem narração do Almox Central

Três anúncios verticais (1080×1920) só com legenda, nas cores do sistema, com cenas 3D (Three.js), trilha e efeitos sintetizados (livres para uso comercial).

| Arquivo final | Ideia |
|---|---|
| `almox-ad-01-ache-o-lote-1080x1920.mp4` | Desafio de 5 s para achar o lote L2612-07 no armazém 3D; resposta A-02-02 |
| `almox-ad-02-conta-da-nota-1080x1920.mp4` | Nota 100, chegaram 98, 3 avariadas: enquete e resposta 95 |
| `almox-ad-03-ficha-epi-1080x1920.mp4` | "Quem pegou a botina 42?" e a ficha de EPI assinada |

Para editar, abra o `.html` no navegador (toca em loop). Para refazer, a partir de `marketing/video`:

```
node render.mjs --in ads/01-ache-o-lote.html --out ads/01-ache-o-lote.mp4
cd ads && python ads_audio.py 01-ache-o-lote && bash juntar.sh 01-ache-o-lote
```

`three.iife.js` é o Three.js empacotado para abrir direto do disco (`esbuild node_modules/three/build/three.module.js --bundle --format=iife --global-name=THREE --minify`).
