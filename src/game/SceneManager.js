import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Manages Three.js WebGL2 Renderer, PMREM metallic reflections, UnrealBloomPass,
 * bright cool-steel & warm-copper industrial lighting, deep-space capital ship backdrop,
 * and 2.5D Camera with directional look-ahead & screen shake.
 */
export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c1424');
    this.scene.fog = new THREE.FogExp2('#0e182b', 0.0085);

    // Metallic reflections via PMREM RoomEnvironment so steel panels gleam instead of turning black
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.65;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      44,
      window.innerWidth / window.innerHeight,
      0.2,
      180
    );
    this.camera.position.set(0, 4.9, 14.8);

    // Post-processing with subtle sci-fi UnrealBloomPass
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.4,  // strength (crisp glow without washing out sprites)
      0.42, // radius
      0.78  // threshold
    );
    this.composer.addPass(this.bloomPass);

    // Camera tracking state
    this.camPos = new THREE.Vector3(0, 4.9, 14.8);
    this.lookTarget = new THREE.Vector3(0, 4.8, 0);
    this.lookAheadX = 1.8;
    this.shakeTrauma = 0;

    this._setupLights();

    this._lastW = 0;
    this._lastH = 0;
    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', () => {
      this._onResize();
      setTimeout(this._onResize, 120);
      setTimeout(this._onResize, 350);
    });
    window.visualViewport?.addEventListener('resize', this._onResize);

    // ResizeObserver on #game-root guarantees exact sync after rotation / fullscreen transitions
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this._resizeObserver = new ResizeObserver(this._onResize);
      this._resizeObserver.observe(this.canvas.parentElement);
    }
    this._onResize();
  }

  _setupLights() {
    // Bright cool-steel ambient hemisphere fill so corridor architecture is crisp & readable
    const hemi = new THREE.HemisphereLight('#a8c8e8', '#3c4c63', 1.35);
    this.scene.add(hemi);

    // Main front-overhead directional key light
    this.keyLight = new THREE.DirectionalLight('#e6f2ff', 2.0);
    this.keyLight.position.set(8, 15, 19);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 65;
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Warm industrial copper/amber bounce light from lower pipes & signage
    const warmFill = new THREE.DirectionalLight('#ff9a4a', 0.85);
    warmFill.position.set(-14, -6, 12);
    this.scene.add(warmFill);

    // Cool rim light from deep-space viewport
    const rimLight = new THREE.DirectionalLight('#5fd4ff', 0.7);
    rimLight.position.set(0, 6, -18);
    this.scene.add(rimLight);

    // Dynamic player aura light
    this.playerLight = new THREE.PointLight('#4de8ff', 2.2, 13, 1.4);
    this.playerLight.position.set(0, 2, 2.5);
    this.scene.add(this.playerLight);
  }

  addShake(amount) {
    this.shakeTrauma = Math.min(1.0, this.shakeTrauma + amount);
  }

  update(dt, playerPos, playerFacing, levelBounds, elapsedTime) {
    // Directional look-ahead
    const targetLookAhead = playerFacing * 2.4;
    this.lookAheadX += (targetLookAhead - this.lookAheadX) * Math.min(1, dt * 4.5);

    const minX = levelBounds.minX + 8.5;
    const maxX = levelBounds.maxX - 8.5;
    const desiredX = Math.max(minX, Math.min(maxX, playerPos.x + this.lookAheadX));
    const desiredY = 4.9 + (playerPos.y - 4.9) * 0.22;

    this.camPos.x += (desiredX - this.camPos.x) * Math.min(1, dt * 6.5);
    this.camPos.y += (desiredY - this.camPos.y) * Math.min(1, dt * 5.0);

    // Decay screen shake
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);
    const shake = this.shakeTrauma * this.shakeTrauma;
    const shakeX = (Math.random() - 0.5) * 0.6 * shake;
    const shakeY = (Math.random() - 0.5) * 0.6 * shake;

    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.lookTarget.set(this.camPos.x + shakeX * 0.4, this.camPos.y - 0.1 + shakeY * 0.4, 0);
    this.camera.lookAt(this.lookTarget);

    // Track key light & player aura
    this.keyLight.position.set(this.camPos.x + 8, 15, 19);
    this.keyLight.target.position.set(this.camPos.x, 4.5, 0);
    this.playerLight.position.set(playerPos.x, playerPos.y, 2.8);
  }

  render() {
    // Fail-safe per-frame check: if mobile rotation/fullscreen changed container size, resize immediately
    const parent = this.canvas.parentElement;
    if (parent) {
      const cw = parent.clientWidth;
      const ch = parent.clientHeight;
      if (cw > 0 && ch > 0 && (cw !== this._lastW || ch !== this._lastH)) {
        this._onResize();
      }
    }
    this.composer.render();
  }

  _onResize() {
    const parent = this.canvas.parentElement;
    const w = Math.round(parent ? parent.clientWidth : window.innerWidth);
    const h = Math.round(parent ? parent.clientHeight : window.innerHeight);
    if (w <= 0 || h <= 0) return;

    this._lastW = w;
    this._lastH = h;
    this.camera.aspect = w / h;

    // Adapt camera distance so wide short mobile landscape AND taller screens frame the full corridor
    const aspect = w / h;
    let targetZ = 14.8;
    if (aspect < 1.55) {
      targetZ = 14.8 + (1.55 - aspect) * 4.5;
    } else if (aspect > 2.15) {
      targetZ = 13.8;
    }
    this.camPos.z = targetZ;
    this.camera.updateProjectionMatrix();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    window.visualViewport?.removeEventListener('resize', this._onResize);
    this._resizeObserver?.disconnect();
    this.envTex?.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
