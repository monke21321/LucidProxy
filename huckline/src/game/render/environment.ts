// Sky dome, sun + sky lighting, fog and a shadow camera that follows the action.
import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(-0.52, 0.62, -0.58).normalize();
export const HORIZON_COLOR = new THREE.Color('#d6e6f5');

export class Environment {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  sky: THREE.Mesh;
  private shadowSize = 0;
  private shadowHalf = 42;

  constructor(private scene: THREE.Scene) {
    scene.background = HORIZON_COLOR.clone();
    scene.fog = new THREE.Fog(HORIZON_COLOR.clone(), 220, 3200);

    this.hemi = new THREE.HemisphereLight(0xc4dcff, 0xf4f0ea, 1.45);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff3e0, 2.7);
    this.sun.position.copy(SUN_DIR).multiplyScalar(200);
    this.sun.target.position.set(0, 0, 0);
    scene.add(this.sun);
    scene.add(this.sun.target);

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        sunDir: { value: SUN_DIR.clone() },
        zenith: { value: new THREE.Color('#3f74c9') },
        horizon: { value: HORIZON_COLOR.clone() },
        ground: { value: new THREE.Color('#e8eef6') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 sunDir; uniform vec3 zenith; uniform vec3 horizon; uniform vec3 ground;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.55));
          col = mix(col, ground, smoothstep(0.0, -0.08, h));
          float s = max(dot(d, sunDir), 0.0);
          col += vec3(1.0, 0.93, 0.78) * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.22 + pow(s, 3.0) * 0.06);
          // thin high cirrus bands
          float band = sin(d.x * 9.0 + d.z * 4.0) * sin(d.z * 13.0 - d.x * 2.0);
          col = mix(col, vec3(1.0), smoothstep(0.55, 1.0, band) * smoothstep(0.08, 0.35, h) * 0.18);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    scene.add(this.sky);
  }

  setShadows(renderer: THREE.WebGLRenderer, size: number) {
    this.shadowSize = size;
    renderer.shadowMap.enabled = size > 0;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sun.castShadow = size > 0;
    if (size > 0) {
      const sh = this.sun.shadow;
      sh.mapSize.set(size, size);
      sh.map?.dispose();
      sh.map = null as unknown as THREE.WebGLRenderTarget;
      const cam = sh.camera as THREE.OrthographicCamera;
      cam.left = -this.shadowHalf;
      cam.right = this.shadowHalf;
      cam.top = this.shadowHalf;
      cam.bottom = -this.shadowHalf;
      cam.near = 10;
      cam.far = 420;
      cam.updateProjectionMatrix();
      sh.bias = -0.0004;
      sh.normalBias = 0.04;
    }
  }

  setFogFar(far: number) {
    const fog = this.scene.fog as THREE.Fog;
    fog.far = far;
    fog.near = Math.min(260, far * 0.08);
  }

  /** Keep the sun's shadow frustum centred on the focus point, snapped to texels to avoid shimmer. */
  follow(focus: THREE.Vector3, camera: THREE.Camera) {
    this.sky.position.copy(camera.position);
    if (!this.shadowSize) return;
    const texel = (this.shadowHalf * 2) / this.shadowSize;
    const f = focus.clone();
    // snap in light space
    const lightRot = new THREE.Matrix4().lookAt(SUN_DIR, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0));
    const inv = lightRot.clone().invert();
    f.applyMatrix4(inv);
    f.x = Math.round(f.x / texel) * texel;
    f.y = Math.round(f.y / texel) * texel;
    f.applyMatrix4(lightRot);
    this.sun.target.position.copy(f);
    this.sun.position.copy(f).addScaledVector(SUN_DIR, 220);
    this.sun.target.updateMatrixWorld();
  }
}
