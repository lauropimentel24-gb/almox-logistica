/* Motor dos anúncios: linha do tempo determinística (window.seek), legendas, adesivos, 3D.
   Cada anúncio define DURATION, monta os itens com as funções abaixo e chama A.start(). */
(function () {
  const A = (window.A = {});
  A.C = { deep: '#103339', deep2: '#0A2328', teal: '#096655', mint: '#8BEFC4', amber: '#E9A63C', light: '#F2F5F5', ink: '#163338', red: '#E5484D' };
  const clamp = (A.clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)));
  const prog = (A.prog = (t, s, d) => clamp((t - s) / d));
  const eo = (A.eo = (x) => 1 - Math.pow(1 - x, 3));
  const eio = (A.eio = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2));
  const back = (A.back = (x) => { const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); });
  const rnd = (A.rnd = (n) => { const x = Math.sin(n * 127.1 + 11.3) * 43758.5453; return x - Math.floor(x); });
  A.lerp = (a, b, x) => a + (b - a) * x;
  const items = [];
  const frames = [];
  window.SFX = [];
  A.sfx = (name, t, gain = 1) => window.SFX.push({ name, t: +t.toFixed(3), gain });
  A.onFrame = (fn) => frames.push(fn);
  const ui = () => document.getElementById('ui');

  A.el = (html, css = {}, parent) => {
    const d = document.createElement('div');
    d.className = 'it';
    d.innerHTML = html;
    Object.assign(d.style, css);
    (parent || ui()).appendChild(d);
    return d;
  };
  // entra em a, sai em b. kind: pop | up | down | left | right | shake | fade | zoom | slam
  A.at = (el, a, b, kind = 'pop', extra) => { items.push({ el, a, b, kind, extra }); return el; };

  function anim(it, t) {
    const { el, a, b, kind } = it;
    if (t < a - 0.001 || t > b + 0.3) { el.style.opacity = 0; el.style.visibility = 'hidden'; return false; }
    el.style.visibility = 'visible';
    const din = kind === 'fade' ? 0.45 : kind === 'slam' ? 0.18 : 0.34;
    const i = prog(t, a, din), o = 1 - prog(t, b, 0.24);
    let tr = '', blur = 0;
    const k = eo(i);
    switch (kind) {
      case 'pop': tr = `scale(${0.6 + 0.4 * back(i)})`; blur = (1 - k) * 10; break;
      case 'zoom': tr = `scale(${1.5 - 0.5 * k})`; blur = (1 - k) * 16; break;
      case 'slam': { const s = Math.max(0, 1 - (t - a) / 0.4) * 22; tr = `translate(${(rnd(t * 77) - .5) * s}px,${(rnd(t * 91) - .5) * s}px) scale(${1.9 - 0.9 * k})`; blur = (1 - k) * 8; break; }
      case 'shake': { const s = Math.max(0, 1 - (t - a) / 0.5) * 18; tr = `translate(${(rnd(t * 60) - .5) * s}px,${(rnd(t * 61) - .5) * s}px) scale(${1.25 - 0.25 * k})`; break; }
      case 'up': tr = `translateY(${(1 - k) * 90}px)`; blur = (1 - k) * 6; break;
      case 'down': tr = `translateY(${-(1 - k) * 90}px)`; break;
      case 'left': tr = `translateX(${-(1 - k) * 160}px)`; break;
      case 'right': tr = `translateX(${(1 - k) * 160}px)`; break;
      default: break;
    }
    tr += ` scale(${1 - (1 - o) * 0.1})`;
    el.style.opacity = Math.min(kind === 'fade' ? k : clamp(i * 2), o);
    el.style.transform = tr + (el.dataset.rot ? ` rotate(${el.dataset.rot}deg)` : '');
    el.style.filter = blur > 0.4 ? `blur(${blur}px)` : 'none';
    return true;
  }

  /* Legenda: palavras surgem no ritmo de leitura; a palavra da vez ganha destaque menta.
     Marque palavras com *asterisco* (menta), _sublinhado_ (âmbar) ou ~til~ (vermelho). */
  A.cap = (text, a, b, o = {}) => {
    const size = o.size || 92, y = o.y ?? 760;
    const words = text.split(' ');
    const html = words.map((w) => {
      let cls = 'w', s = w;
      if (/^\*.*\*[.,!?:]*$/.test(w)) { cls += ' mint'; s = w.replace(/\*/g, ''); }
      else if (/^_.*_[.,!?:]*$/.test(w)) { cls += ' amber'; s = w.replace(/_/g, ''); }
      else if (/^~.*~[.,!?:]*$/.test(w)) { cls += ' red'; s = w.replace(/~/g, ''); }
      if (w === '/') return '<br>';
      return `<span class="${cls}">${s}</span>`;
    }).join(' ');
    const el = A.el(html, { top: y + 'px', fontSize: size + 'px' });
    el.classList.add('cap', 'center');
    const spans = [...el.querySelectorAll('.w')];
    const per = o.per ?? Math.min(0.2, Math.max(0.08, ((b - a) * 0.55) / spans.length));
    items.push({ el, a, b, kind: o.kind || 'fade', words: spans, per, hold: o.hold });
    return el;
  };

  A.icon = {
    pause: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#103339"/><rect x="8" y="7" width="2.8" height="10" rx="1" fill="#8BEFC4"/><rect x="13.2" y="7" width="2.8" height="10" rx="1" fill="#8BEFC4"/></svg>',
    comment: '<svg viewBox="0 0 24 24" fill="none" stroke="#103339" stroke-width="2.4" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z" fill="#8BEFC4"/></svg>',
    save: '<svg viewBox="0 0 24 24" fill="#E9A63C" stroke="#103339" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
    tag: '<svg viewBox="0 0 24 24" fill="none" stroke="#103339" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/></svg>',
    timer: '<svg viewBox="0 0 24 24" fill="none" stroke="#103339" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/></svg>',
    check: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#8BEFC4"/><path d="M6.5 12.5l3.5 3.5 7.5-8" stroke="#0A2328" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    x: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#E5484D"/><path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="#8BEFC4" stroke-width="2" stroke-linejoin="round"><path d="M3 8l9-5 9 5v9l-9 5-9-5z M3 8l9 5 9-5 M12 13v9"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="#8BEFC4" stroke-width="2.2" stroke-linejoin="round"><path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="#8BEFC4" stroke-width="2.2" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="#8BEFC4" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    split: '<svg viewBox="0 0 24 24" fill="none" stroke="#8BEFC4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h6v6H4zM14 14h6v6h-6zM10 7h4a3 3 0 0 1 3 3v4"/></svg>',
    sign: '<svg viewBox="0 0 24 24" fill="none" stroke="#8BEFC4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c3-6 5-8 6-5s2 4 4 0 3-3 4 0 2 2 4 1M3 21h18"/></svg>',
  };
  A.sticker = (icon, text, a, b, o = {}) => {
    const el = A.el(`<span class="stk ${o.cls || ''}">${A.icon[icon] || ''}${text}</span>`, { left: (o.x ?? 0) + 'px', top: (o.y ?? 1300) + 'px', ...(o.css || {}) });
    if (o.center !== false && o.x === undefined) el.classList.add('center');
    if (o.rot) el.dataset.rot = o.rot;
    A.at(el, a, b, o.kind || 'pop');
    A.sfx('pop', a, 0.7);
    return el;
  };

  /* Contagem regressiva circular */
  A.countdown = (a, secs, o = {}) => {
    const size = o.size || 220;
    const el = A.el(`<svg width="${size}" height="${size}" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="#0A2328" stroke="rgba(139,239,196,.25)" stroke-width="8"/>
      <circle class="arc" cx="50" cy="50" r="44" fill="none" stroke="#8BEFC4" stroke-width="8" stroke-linecap="round" transform="rotate(-90 50 50)" stroke-dasharray="276.5" stroke-dashoffset="0"/>
      <text class="num" x="50" y="64" text-anchor="middle" font-size="44" font-weight="900" fill="#fff" font-family="Segoe UI Black">${secs}</text></svg>`,
      { left: (o.x ?? 800) + 'px', top: (o.y ?? 300) + 'px' });
    A.at(el, a, a + secs + 0.4, 'pop');
    const arc = el.querySelector('.arc'), num = el.querySelector('.num');
    A.onFrame((t) => {
      const p = clamp((t - a) / secs);
      arc.setAttribute('stroke-dashoffset', 276.5 * p);
      arc.setAttribute('stroke', p > 0.7 ? '#E5484D' : '#8BEFC4');
      num.textContent = Math.max(0, Math.ceil(secs - (t - a)));
    });
    for (let s = 0; s < secs; s++) A.sfx('tick', a + s, s === secs - 1 ? 1 : 0.6);
    A.sfx('buzz', a + secs, 0.9);
    return el;
  };

  /* Enquete: a resposta certa (ok) é revelada em reveal; nenhuma porcentagem inventada */
  A.poll = (q, ops, a, b, o = {}) => {
    const el = A.el(`<div class="poll"><h3>${q}</h3>${ops.map((x) => `<div class="op"><i></i><span>${x}</span><span class="mk"></span></div>`).join('')}</div>`,
      { left: '110px', top: (o.y ?? 700) + 'px' });
    A.at(el, a, b, 'pop');
    const rows = [...el.querySelectorAll('.op')];
    A.onFrame((t) => {
      rows.forEach((r, i) => {
        const tap = o.taps && o.taps[i] !== undefined ? o.taps[i] : null;
        const fillT = tap !== null && t > tap ? eo(prog(t, tap, 0.35)) : 0;
        if (o.reveal !== undefined && t >= o.reveal) {
          const ok = i === o.ok;
          r.className = 'op ' + (ok ? 'ok' : 'bad');
          r.querySelector('i').style.width = (ok ? 100 * eo(prog(t, o.reveal, 0.4)) : 0) + '%';
          r.querySelector('.mk').innerHTML = ok ? A.icon.check.replace('<svg', '<svg width="62" height="62"') : A.icon.x.replace('<svg', '<svg width="54" height="54"');
        } else {
          r.className = 'op';
          r.querySelector('i').style.width = fillT * 100 + '%';
          r.querySelector('.mk').innerHTML = '';
        }
      });
    });
    if (o.reveal !== undefined) A.sfx('ding', o.reveal, 0.9);
    return el;
  };

  /* Celular 3D com telas reais. screens: [[src, inicio], ...] */
  A.phone = (screens, a, b, o = {}) => {
    const el = A.el(`<div class="phone3d"><div class="body"><div class="notch"></div>${screens.map(([s]) => `<img src="${s}">`).join('')}</div></div>`,
      { left: (o.x ?? 260) + 'px', top: (o.y ?? 520) + 'px', width: '560px', height: '1160px', transform: 'none' });
    A.at(el, a, b, o.kind || 'up');
    const body = el.querySelector('.body'), imgs = [...el.querySelectorAll('img')];
    const scale = o.scale ?? 1;
    A.onFrame((t) => {
      const p = clamp((t - a) / Math.max(0.1, b - a));
      const ry = A.lerp(o.ry0 ?? -24, o.ry1 ?? 8, eio(p)), rx = A.lerp(o.rx0 ?? 10, o.rx1 ?? 2, eio(p));
      body.style.transform = `scale(${scale}) rotateY(${ry}deg) rotateX(${rx}deg) translateZ(0)`;
      imgs.forEach((im, i) => {
        const s = screens[i][1], n = screens[i + 1] ? screens[i + 1][1] : 1e9;
        im.style.opacity = t >= s && t < n + 0.25 ? (i === 0 ? 1 : eo(prog(t, s, 0.25))) : 0;
        im.style.transform = `translateY(${-(screens[i][2] || 0) * eo(prog(t, s + 0.3, Math.max(0.5, n - s - 0.6)))}px)`;
      });
    });
    return el;
  };

  /* Toque na tela (círculo que expande) */
  A.tap = (x, y, t) => {
    const r = A.el('', {}); r.className = 'ring'; r.style.opacity = 0;
    A.onFrame((tt) => { const k = prog(tt, t, 0.55); const R = 30 + k * 110;
      Object.assign(r.style, { opacity: tt > t && k < 1 ? 1 - k : 0, width: R * 2 + 'px', height: R * 2 + 'px', left: x - R + 'px', top: y - R + 'px' }); });
    A.sfx('click', t, 0.9);
  };

  A.logo = (a, b, y = 640, kind = 'pop') => {
    const el = A.el(`<div class="logo"><svg width="150" height="150" viewBox="0 0 100 100"><rect width="100" height="100" rx="24" fill="#0A2328" stroke="#8BEFC4" stroke-width="3"/><path fill="none" stroke="#8BEFC4" stroke-width="8" stroke-linejoin="round" d="M18 68V37L50 19L82 37V68L50 85Z M18 37L50 54L82 37 M50 54V85 M34 28L66 45"/></svg><b>Almox</b><small>CENTRAL</small></div>`, { top: y + 'px' });
    el.classList.add('center');
    return A.at(el, a, b, kind);
  };

  /* Cartão final comum */
  A.endcard = (a, D, o = {}) => {
    A.logo(a, D + 1, 430, 'zoom');
    A.sfx('impact', a, 0.7);
    A.at(A.el(`<div class="cap small" style="font-size:52px;color:#D8F4E8;line-height:1.3">${o.line || 'Aprenda a usar e adaptar o seu<br>sistema de almoxarifado'}</div>`, { top: '640px' }), a + 0.35, D + 1, 'up').classList.add('center');
    const chips = o.chips || [];
    chips.forEach(([ic, tx], i) => A.at(A.el(`<span class="chip">${A.icon[ic]}${tx}</span>`, { top: 820 + i * 118 + 'px' }), a + 0.6 + i * 0.18, D + 1, 'up').classList.add('center'));
    const yb = 820 + chips.length * 118 + 50;
    const cta = A.at(A.el(`<span class="cta">Saiba mais · R$ 59,90</span>`, { top: yb + 'px' }), a + 1.2, D + 1, 'pop');
    cta.classList.add('center');
    A.sfx('whoosh', a + 1.1, 0.5);
    A.onFrame((t) => { if (t > a + 1.6) cta.style.transform += ` scale(${1 + 0.035 * Math.sin((t - a) * 6)})`; });
    A.tap(540, yb + 70, a + 2.0);
    A.at(A.el(`<div class="small" style="font-size:30px;color:rgba(216,244,232,.7)">Curso com o código do Almox Central · requer Node.js 24</div>`, { top: '1580px' }), a + 1.4, D + 1, 'fade').classList.add('center');
    if (o.sticker) A.sticker(o.sticker[0], o.sticker[1], a + 2.4, D + 1, { y: yb + 230, rot: -3, cls: o.sticker[2] || '' });
  };

  /* Fundo: gradiente petróleo, pontos menta e brilho */
  A.bg = (fn) => (A._bg = fn);
  function drawBg(t) {
    const c = document.getElementById('bg'); if (!c) return;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 1920); gr.addColorStop(0, '#123C42'); gr.addColorStop(1, '#081C20');
    g.fillStyle = gr; g.fillRect(0, 0, 1080, 1920);
    const r = g.createRadialGradient(540, 900, 50, 540, 900, 1000); r.addColorStop(0, 'rgba(139,239,196,.13)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 1080, 1920);
    for (let x = 0; x < 1080; x += 54) for (let y = (t * 20) % 54 - 54; y < 1920; y += 54) {
      g.fillStyle = `rgba(139,239,196,${0.05 + 0.05 * Math.sin(x * 0.01 + y * 0.02 + t)})`; g.fillRect(x, y, 3, 3);
    }
    if (A._bg) A._bg(g, t);
  }

  /* Three.js */
  A.gl = () => {
    const canvas = document.getElementById('gl');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setSize(1080, 1920, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1080 / 1920, 0.1, 200);
    scene.add(new THREE.HemisphereLight(0xd8f4e8, 0x0a2328, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(6, 14, 8); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20 });
    scene.add(sun);
    return { renderer, scene, camera };
  };
  A.texText = (lines, o = {}) => {
    const c = document.createElement('canvas'); c.width = o.w || 512; c.height = o.h || 256;
    const g = c.getContext('2d');
    g.fillStyle = o.bg || '#0A2328'; g.fillRect(0, 0, c.width, c.height);
    if (o.border) { g.strokeStyle = o.border; g.lineWidth = 12; g.strokeRect(6, 6, c.width - 12, c.height - 12); }
    g.fillStyle = o.color || '#8BEFC4'; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => { g.font = `900 ${o.size || 110}px Segoe UI Black`; g.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * (o.size || 110) * 1.05); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  };
  A.boxTex = (seed, o = {}) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
    const base = o.color || `hsl(${30 + rnd(seed) * 8},${38 + rnd(seed + 1) * 12}%,${58 + rnd(seed + 2) * 8}%)`;
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, 118, 256, 20);
    g.fillStyle = '#fff'; g.fillRect(60, 160, 140, 70);
    g.fillStyle = '#163338'; for (let i = 0; i < 22; i++) g.fillRect(68 + i * 6, 170, rnd(seed + i) > 0.5 ? 3 : 2, 36);
    g.font = '700 14px Segoe UI'; g.fillText(o.label || 'L' + (2600 + (seed % 90)), 72, 222);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };

  /* Armazém: ruas A–D, 3 módulos × 3 níveis por rua (como o cadastro da demo) */
  A.warehouse = (scene, o = {}) => {
    const grp = new THREE.Group(); scene.add(grp);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x0c2a2f, roughness: 0.85 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; grp.add(floor);
    const grid = new THREE.GridHelper(80, 80, 0x1f5c58, 0x16454a); grid.position.y = 0.01; grp.add(grid);
    const upr = new THREE.MeshStandardMaterial({ color: 0x096655, metalness: 0.5, roughness: 0.4 });
    const beam = new THREE.MeshStandardMaterial({ color: 0xe9a63c, metalness: 0.3, roughness: 0.45 });
    const bins = {};
    const streets = ['A', 'B', 'C', 'D'];
    const BW = 2.4, BH = 1.5, D = 1.2;
    streets.forEach((s, si) => {
      const z = -si * 5;
      for (let m = 0; m < 3; m++) {
        const x = (m - 1) * BW;
        for (const dx of [-BW / 2, BW / 2]) for (const dz of [-D / 2, D / 2]) {
          const u = new THREE.Mesh(new THREE.BoxGeometry(0.1, BH * 3 + 0.3, 0.1), upr); u.position.set(x + dx, (BH * 3 + 0.3) / 2, z + dz); u.castShadow = true; grp.add(u);
        }
        for (let n = 0; n < 3; n++) {
          const y = n * BH + 0.12;
          const b = new THREE.Mesh(new THREE.BoxGeometry(BW, 0.12, 0.1), beam); b.position.set(x, y, z + D / 2); grp.add(b);
          const b2 = b.clone(); b2.position.z = z - D / 2; grp.add(b2);
          const code = `${s}-0${m + 1}-0${n + 1}`;
          const cell = new THREE.Group(); cell.position.set(x, y + 0.06, z); grp.add(cell);
          const cnt = 2 + Math.floor(rnd(si * 31 + m * 7 + n) * 3);
          for (let k = 0; k < cnt; k++) {
            const w = 0.55 + rnd(k + n + m) * 0.15, h = 0.45 + rnd(k * 3 + si) * 0.35;
            const mat = new THREE.MeshStandardMaterial({ map: A.boxTex(si * 100 + m * 10 + n * 3 + k), roughness: 0.9 });
            const bx = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.8), mat);
            bx.position.set(-BW / 2 + 0.4 + k * 0.62, h / 2, 0); bx.castShadow = true; bx.receiveShadow = true; cell.add(bx);
          }
          const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2), new THREE.MeshBasicMaterial({ map: A.texText([code], { w: 384, h: 128, size: 78, bg: '#F2F5F5', color: '#163338' }) }));
          lab.position.set(x - BW / 2 + 0.42, y + 0.0, z + D / 2 + 0.06); grp.add(lab);
          bins[code] = { cell, pos: new THREE.Vector3(x, y + 0.5, z), label: lab };
        }
      }
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({ map: A.texText(['RUA', s], { w: 256, h: 256, size: 90, bg: '#0A2328', color: '#8BEFC4', border: '#8BEFC4' }) }));
      sign.position.set(-BW * 1.5 - 1.0, 4.6, z + D / 2); grp.add(sign);
    });
    return { grp, bins };
  };
  /* destaca uma posição: caixa âmbar brilhante + coluna de luz */
  A.highlight = (scene, bin, o = {}) => {
    const g = new THREE.Group(); g.position.copy(bin.pos); scene.add(g);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.25, 1.3), new THREE.MeshBasicMaterial({ color: 0xe9a63c, transparent: true, opacity: 0.0, depthWrite: false }));
    g.add(glow);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.5, 1.25, 1.3)), new THREE.LineBasicMaterial({ color: 0xffd378, transparent: true, opacity: 0 }));
    g.add(edges);
    const beamL = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 12, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xe9a63c, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    beamL.position.y = 6; g.add(beamL);
    const light = new THREE.PointLight(0xffb650, 0, 8); g.add(light);
    return (k, t) => { glow.material.opacity = 0.28 * k * (0.8 + 0.2 * Math.sin(t * 6)); edges.material.opacity = k; beamL.material.opacity = 0.12 * k; light.intensity = 14 * k; };
  };

  A.start = (D) => {
    window.DURATION = D;
    const bar = document.createElement('div'); bar.id = 'prog'; bar.innerHTML = '<i></i>'; document.getElementById('stage').appendChild(bar);
    window.seek = (t) => {
      drawBg(t);
      for (const it of items) {
        const vis = anim(it, t);
        if (it.words) {
          const n = it.words.length;
          it.words.forEach((w, i) => {
            const wt = it.a + i * it.per;
            const on = t >= wt;
            w.className = w.className.replace(/ ?\b(on|act)\b/g, '') + (on ? ' on' : '') + (on && (t < wt + it.per * 1.6 || (i === n - 1 && t < wt + 0.5)) ? ' act' : '');
            w.style.transform = on ? `translateY(${(1 - eo(prog(t, wt, 0.18))) * 26}px) scale(${0.8 + 0.2 * back(prog(t, wt, 0.22))})${w.classList.contains('act') ? ' rotate(-1.5deg)' : ''}` : '';
          });
          if (vis) it.el.style.opacity = 1 - prog(t, it.b, 0.2);
        }
      }
      frames.forEach((f) => f(t));
      bar.firstChild.style.width = (100 * t) / D + '%';
    };
    if (!location.search.includes('render')) { const t0 = performance.now(); (function loop() { window.seek(((performance.now() - t0) / 1000) % D); requestAnimationFrame(loop); })(); }
    else window.seek(0);
  };
})();
