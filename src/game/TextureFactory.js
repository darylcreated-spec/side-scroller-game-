import * as THREE from 'three';

/**
 * Generates high-detail procedural PBR texture sets (Color + Tangent Normal + Roughness)
 * and crisp transparent 2D VFX Sprites (Muzzle Starburst, Shockwave Ring, Explosion Glow, Spark Streak)
 * at zero external network cost.
 */
export class TextureFactory {
  /**
   * Converts a grayscale heightmap canvas into a Three.js tangent-space Normal Map texture.
   */
  static heightCanvasToNormalTexture(heightCanvas, strength = 2.4) {
    const w = heightCanvas.width;
    const h = heightCanvas.height;
    const srcCtx = heightCanvas.getContext('2d');
    const src = srcCtx.getImageData(0, 0, w, h).data;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const outCtx = outCanvas.getContext('2d');
    const outImg = outCtx.createImageData(w, h);
    const dst = outImg.data;

    const sample = (x, y) => {
      const cx = (x + w) % w;
      const cy = (y + h) % h;
      return src[(cy * w + cx) * 4] / 255;
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const l = sample(x - 1, y);
        const r = sample(x + 1, y);
        const u = sample(x, y - 1);
        const d = sample(x, y + 1);

        let nx = (l - r) * strength;
        let ny = (u - d) * strength;
        let nz = 1.0;
        const invLen = 1 / Math.hypot(nx, ny, nz);
        nx *= invLen;
        ny *= invLen;
        nz *= invLen;

        const idx = (y * w + x) * 4;
        dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        dst[idx + 3] = 255;
      }
    }

    outCtx.putImageData(outImg, 0, 0);
    const tex = new THREE.CanvasTexture(outCanvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  /**
   * Brushed-steel riveted sci-fi hull PBR set (map, normalMap, roughnessMap).
   */
  static createSteelPanelPBR(repeatX = 2, repeatY = 2) {
    const size = 256;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d');

    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = size;
    heightCanvas.height = size;
    const hCtx = heightCanvas.getContext('2d');

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d');

    // Base metallic plate
    cCtx.fillStyle = '#7e91a8';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#b0b0b0';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#686868';
    rCtx.fillRect(0, 0, size, size);

    // Brushed metal streaks
    for (let y = 0; y < size; y += 2) {
      const a = (Math.random() * 0.09).toFixed(3);
      cCtx.fillStyle = y % 4 === 0 ? `rgba(255,255,255,${a})` : `rgba(12,20,32,${a})`;
      cCtx.fillRect(0, y, size, 2);
      rCtx.fillStyle = y % 4 === 0 ? `rgba(200,200,200,${a})` : `rgba(40,40,40,${a})`;
      rCtx.fillRect(0, y, size, 2);
    }

    // Deep panel seams (low height, higher roughness)
    const drawSeams = (ctx, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(3, 3, size - 6, size - 6);
      ctx.beginPath();
      ctx.moveTo(0, 128);
      ctx.lineTo(size, 128);
      ctx.moveTo(128, 0);
      ctx.lineTo(128, size);
      ctx.stroke();
    };
    drawSeams(cCtx, '#2a3647', 6);
    drawSeams(hCtx, '#181818', 7);
    drawSeams(rCtx, '#d8d8d8', 7);

    // Recessed ventilation slots in lower-left quadrant
    for (let vy = 152; vy <= 220; vy += 14) {
      cCtx.fillStyle = '#253142';
      cCtx.fillRect(24, vy, 80, 6);
      hCtx.fillStyle = '#242424';
      hCtx.fillRect(24, vy, 80, 6);
    }

    // Raised rivets at panel corners
    const rivets = [
      [16, 16], [112, 16], [16, 112], [112, 112],
      [144, 16], [240, 16], [144, 112], [240, 112],
      [16, 144], [112, 144], [16, 240], [112, 240],
      [144, 144], [240, 144], [144, 240], [240, 240]
    ];
    for (const [rx, ry] of rivets) {
      cCtx.fillStyle = '#405166';
      cCtx.beginPath();
      cCtx.arc(rx, ry, 3.5, 0, Math.PI * 2);
      cCtx.fill();

      hCtx.fillStyle = '#ffffff';
      hCtx.beginPath();
      hCtx.arc(rx, ry, 3.5, 0, Math.PI * 2);
      hCtx.fill();
    }

    const map = new THREE.CanvasTexture(colorCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(repeatX, repeatY);

    const normalMap = this.heightCanvasToNormalTexture(heightCanvas, 2.8);
    normalMap.repeat.set(repeatX, repeatY);

    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(repeatX, repeatY);

    return { map, normalMap, roughnessMap };
  }

  /**
   * Industrial floor metal grate PBR set (map + normalMap).
   */
  static createGratePBR(repeatX = 28, repeatY = 2) {
    const size = 128;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d');

    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = size;
    heightCanvas.height = size;
    const hCtx = heightCanvas.getContext('2d');

    cCtx.fillStyle = '#5a6c82';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#d0d0d0';
    hCtx.fillRect(0, 0, size, size);

    cCtx.strokeStyle = '#97acc4';
    cCtx.lineWidth = 4;
    cCtx.strokeRect(3, 3, 122, 122);
    hCtx.strokeStyle = '#ffffff';
    hCtx.lineWidth = 4;
    hCtx.strokeRect(3, 3, 122, 122);

    for (let x = 14; x < 114; x += 16) {
      for (let y = 14; y < 114; y += 24) {
        cCtx.fillStyle = '#1f2936';
        cCtx.fillRect(x, y, 8, 16);
        hCtx.fillStyle = '#151515';
        hCtx.fillRect(x, y, 8, 16);
      }
    }

    const map = new THREE.CanvasTexture(colorCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(repeatX, repeatY);

    const normalMap = this.heightCanvasToNormalTexture(heightCanvas, 3.2);
    normalMap.repeat.set(repeatX, repeatY);

    return { map, normalMap };
  }

  /**
   * X-braced cargo crate PBR set (map + normalMap).
   */
  static createCratePBR() {
    const size = 128;
    const cCanvas = document.createElement('canvas');
    cCanvas.width = size;
    cCanvas.height = size;
    const cCtx = cCanvas.getContext('2d');

    const hCanvas = document.createElement('canvas');
    hCanvas.width = size;
    hCanvas.height = size;
    const hCtx = hCanvas.getContext('2d');

    cCtx.fillStyle = '#5c7087';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#606060';
    hCtx.fillRect(0, 0, size, size);

    // Outer raised rim
    cCtx.strokeStyle = '#7e95ad';
    cCtx.lineWidth = 12;
    cCtx.strokeRect(6, 6, 116, 116);
    hCtx.strokeStyle = '#ffffff';
    hCtx.lineWidth = 12;
    hCtx.strokeRect(6, 6, 116, 116);

    // Diagonal X-brace
    cCtx.strokeStyle = '#8fa6bf';
    cCtx.lineWidth = 10;
    cCtx.beginPath();
    cCtx.moveTo(16, 16);
    cCtx.lineTo(112, 112);
    cCtx.moveTo(112, 16);
    cCtx.lineTo(16, 112);
    cCtx.stroke();

    hCtx.strokeStyle = '#dcdcdc';
    hCtx.lineWidth = 10;
    hCtx.beginPath();
    hCtx.moveTo(16, 16);
    hCtx.lineTo(112, 112);
    hCtx.moveTo(112, 16);
    hCtx.lineTo(16, 112);
    hCtx.stroke();

    const map = new THREE.CanvasTexture(cCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const normalMap = this.heightCanvasToNormalTexture(hCanvas, 3.0);
    return { map, normalMap };
  }

  /**
   * Crisp transparent starburst flare sprite (for plasma muzzle flash & hit flashes).
   */
  static createStarburstSprite(innerColor = '#ffffff', midColor = '#4df4ff', outerColor = 'rgba(0, 180, 255, 0)') {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size * 0.5;

    // Soft radial halo
    const grad = ctx.createRadialGradient(c, c, 2, c, c, c);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.28, midColor);
    grad.addColorStop(1, outerColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Sharp anisotropic star spikes
    ctx.save();
    ctx.translate(c, c);
    ctx.fillStyle = innerColor;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI * 0.25);
      ctx.beginPath();
      ctx.ellipse(0, 0, i % 2 === 0 ? 54 : 34, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Expanding shockwave energy ring sprite (for explosions & gravity flip pulse).
   */
  static createShockwaveSprite(color = '#ff9838') {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size * 0.5;

    const grad = ctx.createRadialGradient(c, c, 32, c, c, 60);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.55, color);
    grad.addColorStop(0.78, '#ffffff');
    grad.addColorStop(1, 'rgba(255,150,50,0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(c, c, 60, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Soft radial glow/spark sprite texture.
   */
  static createGlowSprite() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size * 0.5;
    const grad = ctx.createRadialGradient(c, c, 1, c, c, c);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * 4-frame animated horizontal plasma/laser bolt sprite sheet (512x128).
   * Each frame pulses with shifting electric arcs, Mach rings, and tapered ion wake.
   */
  static createBoltSpriteSheet(
    coreColor = '#ffffff',
    midColor = '#2eeeff',
    outerRgba = 'rgba(0, 180, 255, 0)',
    frames = 4
  ) {
    const fw = 128;
    const fh = 64;
    const canvas = document.createElement('canvas');
    canvas.width = fw * frames;
    canvas.height = fh;
    const ctx = canvas.getContext('2d');

    for (let f = 0; f < frames; f++) {
      const ox = f * fw;
      const cy = fh * 0.5;
      const phase = (f / frames) * Math.PI * 2;

      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, 0, fw, fh);
      ctx.clip();

      // Outer elongated energy aura
      const aura = ctx.createRadialGradient(ox + 88, cy, 4, ox + 66, cy, 60);
      aura.addColorStop(0, coreColor);
      aura.addColorStop(0.28, midColor);
      aura.addColorStop(1, outerRgba);
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(ox + 66, cy, 58, 22 + Math.sin(phase) * 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tapered ion wake trail
      const wakeGrad = ctx.createLinearGradient(ox + 6, cy, ox + 114, cy);
      wakeGrad.addColorStop(0, outerRgba);
      wakeGrad.addColorStop(0.45, midColor);
      wakeGrad.addColorStop(0.88, coreColor);
      wakeGrad.addColorStop(1, outerRgba);
      ctx.fillStyle = wakeGrad;
      ctx.beginPath();
      ctx.moveTo(ox + 8, cy);
      ctx.quadraticCurveTo(ox + 64, cy - (10 + Math.cos(phase) * 2.5), ox + 116, cy);
      ctx.quadraticCurveTo(ox + 64, cy + (10 + Math.cos(phase) * 2.5), ox + 8, cy);
      ctx.fill();

      // Animated crackling plasma arcs along the bolt
      ctx.strokeStyle = coreColor;
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      for (let i = 0; i <= 7; i++) {
        const px = ox + 22 + i * 12;
        const amp = i === 0 || i === 7 ? 0 : (i % 2 === 0 ? 1 : -1) * (5 + ((i + f) % 3) * 3);
        const py = cy + amp * Math.sin(phase + i * 1.1);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Pulsing spearhead energy ring
      ctx.globalAlpha = 0.72;
      ctx.strokeStyle = midColor;
      ctx.lineWidth = 2.6;
      const ringX = ox + 78 + Math.sin(phase) * 7;
      ctx.beginPath();
      ctx.ellipse(ringX, cy, 5, 13 + Math.cos(phase) * 2.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Hot white spearhead tip
      ctx.globalAlpha = 1;
      ctx.fillStyle = coreColor;
      ctx.beginPath();
      ctx.ellipse(ox + 92, cy, 24, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(1 / frames, 1);
    return tex;
  }

  /**
   * Weathered cracked-concrete & dusty ochre wasteland highway PBR set (map + normalMap)
   * matched directly to the twilight wasteland backdrop palette.
   */
  static createWastelandRoadPBR(repeatX = 12, repeatY = 1) {
    const w = 256;
    const h = 256;
    const cCanvas = document.createElement('canvas');
    cCanvas.width = w;
    cCanvas.height = h;
    const cCtx = cCanvas.getContext('2d');

    const hCanvas = document.createElement('canvas');
    hCanvas.width = w;
    hCanvas.height = h;
    const hCtx = hCanvas.getContext('2d');

    // Base warm twilight wasteland asphalt & dusty sand matching wasteland_bg.jpg dunes
    cCtx.fillStyle = '#47362e';
    cCtx.fillRect(0, 0, w, h);
    hCtx.fillStyle = '#a8a8a8';
    hCtx.fillRect(0, 0, w, h);

    // Subtle dusty ochre sand patches & dark basalt grit
    for (let i = 0; i < 520; i++) {
      const px = Math.random() * w;
      const py = Math.random() * h;
      const r = 1 + Math.random() * 6;
      const isSand = Math.random() < 0.45;
      cCtx.fillStyle = isSand
        ? `rgba(134, 88, 58, ${(0.12 + Math.random() * 0.22).toFixed(2)})`
        : `rgba(32, 22, 19, ${(0.12 + Math.random() * 0.2).toFixed(2)})`;
      cCtx.fillRect(px, py, r * 2.2, r);
      hCtx.fillStyle = isSand ? 'rgba(185,185,185,0.22)' : 'rgba(95,95,95,0.22)';
      hCtx.fillRect(px, py, r * 2, r);
    }

    // Windblown warm desert sand drift along rear & front road edges to fuse with dunes
    const topSand = cCtx.createLinearGradient(0, 0, 0, 74);
    topSand.addColorStop(0, 'rgba(128, 82, 52, 0.92)');
    topSand.addColorStop(1, 'rgba(128, 82, 52, 0)');
    cCtx.fillStyle = topSand;
    cCtx.fillRect(0, 0, w, 74);

    const botSand = cCtx.createLinearGradient(0, h - 48, 0, h);
    botSand.addColorStop(0, 'rgba(72, 46, 34, 0)');
    botSand.addColorStop(1, 'rgba(42, 28, 22, 0.85)');
    cCtx.fillStyle = botSand;
    cCtx.fillRect(0, h - 48, w, 48);

    // Slab expansion seams
    cCtx.strokeStyle = '#241f20';
    cCtx.lineWidth = 4;
    cCtx.beginPath();
    cCtx.moveTo(0, 2); cCtx.lineTo(w, 2);
    cCtx.moveTo(128, 0); cCtx.lineTo(128, h);
    cCtx.stroke();
    hCtx.strokeStyle = '#181818';
    hCtx.lineWidth = 5;
    hCtx.beginPath();
    hCtx.moveTo(0, 2); hCtx.lineTo(w, 2);
    hCtx.moveTo(128, 0); hCtx.lineTo(128, h);
    hCtx.stroke();

    // Jagged fractures & cracks across concrete slabs
    const cracks = [
      [[24, 38], [58, 74], [46, 126], [84, 174], [72, 228]],
      [[154, 18], [182, 68], [218, 98], [198, 162], [234, 212]],
      [[58, 74], [108, 92], [128, 118]]
    ];
    for (const poly of cracks) {
      cCtx.strokeStyle = '#191517';
      cCtx.lineWidth = 3.2;
      hCtx.strokeStyle = '#0c0c0c';
      hCtx.lineWidth = 4;
      cCtx.beginPath();
      hCtx.beginPath();
      poly.forEach(([cx, cy], idx) => {
        if (idx === 0) { cCtx.moveTo(cx, cy); hCtx.moveTo(cx, cy); }
        else { cCtx.lineTo(cx, cy); hCtx.lineTo(cx, cy); }
      });
      cCtx.stroke();
      hCtx.stroke();
    }

    // Faded weathered amber highway lane dash
    cCtx.fillStyle = 'rgba(182, 128, 62, 0.34)';
    cCtx.fillRect(28, 122, 68, 8);
    cCtx.fillRect(156, 122, 68, 8);

    const map = new THREE.CanvasTexture(cCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(repeatX, repeatY);

    const normalMap = this.heightCanvasToNormalTexture(hCanvas, 2.8);
    normalMap.repeat.set(repeatX, repeatY);

    return { map, normalMap };
  }

  /**
   * 8-frame smooth animated plasma thruster plume strip (512x128) pointing downward.
   */
  static createThrusterPlumeSheet(
    coreColor = '#ffffff',
    midColor = '#28e8ff',
    outerRgba = 'rgba(0, 170, 255, 0)',
    frames = 8
  ) {
    const fw = 64;
    const fh = 128;
    const canvas = document.createElement('canvas');
    canvas.width = fw * frames;
    canvas.height = fh;
    const ctx = canvas.getContext('2d');

    for (let f = 0; f < frames; f++) {
      const ox = f * fw;
      const cx = ox + fw * 0.5;
      const t = f / frames;
      const phase = t * Math.PI * 2;
      const len = 102 + Math.sin(phase) * 10;
      const w = 21 + Math.cos(phase * 2) * 2.5;

      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, 0, fw, fh);
      ctx.clip();

      // Soft wide outer ion halo
      const halo = ctx.createRadialGradient(cx, 18, 2, cx, 42, 46);
      halo.addColorStop(0, coreColor);
      halo.addColorStop(0.35, midColor);
      halo.addColorStop(1, outerRgba);
      ctx.fillStyle = halo;
      ctx.fillRect(ox, 0, fw, fh);

      // Smooth tapered plasma exhaust cone anchored right at y = 0
      const grad = ctx.createLinearGradient(cx, 0, cx, len + 14);
      grad.addColorStop(0, coreColor);
      grad.addColorStop(0.24, midColor);
      grad.addColorStop(0.72, midColor);
      grad.addColorStop(1, outerRgba);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx - w, 0);
      ctx.quadraticCurveTo(cx - w * 0.78, len * 0.55, cx, len + 12);
      ctx.quadraticCurveTo(cx + w * 0.78, len * 0.55, cx + w, 0);
      ctx.closePath();
      ctx.fill();

      // Hot white inner core jet
      const coreGrad = ctx.createLinearGradient(cx, 0, cx, len * 0.68);
      coreGrad.addColorStop(0, coreColor);
      coreGrad.addColorStop(0.7, coreColor);
      coreGrad.addColorStop(1, outerRgba);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.44, 0);
      ctx.quadraticCurveTo(cx - w * 0.28, len * 0.36, cx, len * 0.68);
      ctx.quadraticCurveTo(cx + w * 0.28, len * 0.36, cx + w * 0.44, 0);
      ctx.closePath();
      ctx.fill();

      // Smoothly traveling Mach shock-diamond rings moving downward
      ctx.strokeStyle = coreColor;
      ctx.lineWidth = 2.2;
      for (let d = 0; d < 3; d++) {
        const prog = (d / 3 + t) % 1;
        const dy = 10 + prog * (len * 0.8);
        const rw = (1.0 - prog * 0.72) * 14;
        ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.85;
        ctx.beginPath();
        ctx.ellipse(cx, dy, rw, 3.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(1 / frames, 1);
    return tex;
  }
}
