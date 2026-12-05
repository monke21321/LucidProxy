// Procedurally generated textures: no external image assets are used anywhere.
import * as THREE from 'three';
import { Noise2D } from '../world/noise';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Tileable snow micro-relief normal map. */
export function snowNormalMap(size = 256): THREE.Texture {
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size);
  const n = new Noise2D(42);
  const H = new Float32Array(size * size);
  const per = size / 32;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // periodic noise via torus mapping
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const nx = Math.cos(u) * per;
      const ny = Math.sin(u) * per;
      const nz = Math.cos(v) * per;
      const nw = Math.sin(v) * per;
      H[y * size + x] = n.fbm(nx + nz * 0.7, ny + nw * 0.7, 4) + 0.35 * n.noise(nx * 4 + nw * 3, ny * 4 + nz * 3);
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = H[y * size + ((x - 1 + size) % size)];
      const r = H[y * size + ((x + 1) % size)];
      const d = H[((y - 1 + size) % size) * size + x];
      const u = H[((y + 1) % size) * size + x];
      const dx = (r - l) * 2.2;
      const dy = (u - d) * 2.2;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Ski topsheet graphic. */
export function skiTopsheet(base: string, accent: string, pattern: string): THREE.Texture {
  const [c, g] = canvas(64, 512);
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 512);
  g.fillStyle = accent;
  switch (pattern) {
    case 'stripes':
      for (let y = 0; y < 512; y += 48) g.fillRect(0, y, 64, 14);
      break;
    case 'chevron':
      for (let y = 40; y < 512; y += 60) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(32, y - 24);
        g.lineTo(64, y);
        g.lineTo(64, y + 12);
        g.lineTo(32, y - 12);
        g.lineTo(0, y + 12);
        g.fill();
      }
      break;
    case 'split':
      g.fillRect(0, 0, 32, 512);
      break;
    case 'dots':
      for (let y = 16; y < 512; y += 28) for (let x = 12; x < 64; x += 20) g.fillRect(x - 5, y - 5, 10, 10);
      break;
    case 'flame':
      for (let x = 0; x < 64; x += 2) {
        const h = 120 + Math.sin(x * 0.5) * 30 + Math.sin(x * 1.3) * 18;
        g.fillRect(x, 512 - h, 2, h);
      }
      break;
    default:
      g.fillRect(26, 0, 12, 512);
  }
  g.save();
  g.translate(32, 256);
  g.rotate(-Math.PI / 2);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.font = 'bold 30px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('HUCK', 0, 0);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function bannerTexture(text: string, bg: string, fg: string, w = 1024, h = 160): THREE.Texture {
  const [c, g] = canvas(w, h);
  const grad = g.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, shade(bg, -30));
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.font = `900 ${Math.round(h * 0.62)}px system-ui, "Segoe UI", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function signTexture(label: string, color: string): THREE.Texture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = color;
  g.fillRect(10, 10, 236, 236);
  g.fillStyle = '#ffffff';
  g.font = '900 120px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, 128, 138);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function nameTagTexture(name: string, color = '#ffffff'): { tex: THREE.Texture; aspect: number } {
  const [c, g] = canvas(512, 96);
  g.font = '800 54px system-ui, sans-serif';
  const w = Math.min(500, g.measureText(name).width + 48);
  g.fillStyle = 'rgba(10,20,40,0.62)';
  roundRect(g, (512 - w) / 2, 8, w, 80, 40);
  g.fill();
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name, 256, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return { tex: t, aspect: 512 / 96 };
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const gg = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${gg},${b})`;
}

/** Soft round sprite for particles. */
export function softDot(): THREE.Texture {
  const [c, g] = canvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}
