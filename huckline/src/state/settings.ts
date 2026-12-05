export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  quality: Quality;
  fov: number;
  cameraDistance: number; // 0.7 .. 1.5
  cameraShake: boolean;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  showFps: boolean;
  snowfall: boolean;
  speedUnits: 'kmh' | 'mph';
  showControlsHint: boolean;
  showSpeedGuide: boolean;
  touchControls: 'auto' | 'on' | 'off';
}

export interface GraphicsProfile {
  pixelRatio: number;
  antialias: boolean;
  shadowMapSize: number; // 0 = off
  terrainDetail: number; // 1 = full, 2 = half resolution
  treeFraction: number;
  treeShadows: boolean;
  particles: number;
  farPlane: number;
  snowflakes: number;
}

export function graphicsProfile(q: Quality): GraphicsProfile {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  switch (q) {
    case 'low':
      return { pixelRatio: Math.min(dpr, 0.85), antialias: false, shadowMapSize: 0, terrainDetail: 2, treeFraction: 0.45, treeShadows: false, particles: 250, farPlane: 1600, snowflakes: 0 };
    case 'medium':
      return { pixelRatio: Math.min(dpr, 1.25), antialias: true, shadowMapSize: 1024, terrainDetail: 1, treeFraction: 0.75, treeShadows: false, particles: 500, farPlane: 2600, snowflakes: 1500 };
    case 'high':
    default:
      return { pixelRatio: Math.min(dpr, 2), antialias: true, shadowMapSize: 2048, terrainDetail: 1, treeFraction: 1, treeShadows: true, particles: 900, farPlane: 3600, snowflakes: 3500 };
  }
}

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0) && window.matchMedia?.('(pointer: coarse)').matches;
}

export function defaultSettings(): Settings {
  const mobile = isTouchDevice();
  return {
    quality: mobile ? 'low' : 'high',
    fov: 64,
    cameraDistance: 1,
    cameraShake: true,
    masterVolume: 0.8,
    sfxVolume: 0.9,
    musicVolume: 0.35,
    showFps: false,
    snowfall: true,
    speedUnits: 'kmh',
    showControlsHint: true,
    showSpeedGuide: true,
    touchControls: 'auto',
  };
}
