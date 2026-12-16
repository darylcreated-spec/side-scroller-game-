import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * Modular GLB AssetLoader with THREE.AnimationMixer support and zero-dependency procedural fallback.
 * Drop CC0 .glb packs (e.g. Quaternius / Kenney / Mixamo) into /public/assets/models/
 * and register them here to hot-swap models and skeletal animations without changing game logic.
 */
export class AssetLoader {
  constructor() {
    this.loader = new GLTFLoader();
    this.registry = new Map();
    this.cache = new Map();
  }

  /**
   * Register a custom GLB path for a logical entity key.
   * @param {string} key - 'player' | 'drone' | 'trooper' | 'spider' | 'crate' | 'canister'
   * @param {string} url - path to .glb file
   * @param {object} [options] - { scale, rotationY, offsetY }
   */
  register(key, url, options = {}) {
    this.registry.set(key, { url, options });
  }

  /**
   * Preload all registered GLB assets (gracefully falls back to procedural geometry if missing).
   */
  async preloadAll() {
    const tasks = [];
    for (const [key, entry] of this.registry.entries()) {
      tasks.push(
        new Promise((resolve) => {
          this.loader.load(
            entry.url,
            (gltf) => {
              this.cache.set(key, {
                scene: gltf.scene,
                animations: gltf.animations || [],
                options: entry.options
              });
              resolve(true);
            },
            undefined,
            () => resolve(false)
          );
        })
      );
    }
    await Promise.all(tasks);
  }

  /**
   * Returns a cloned GLB scene (properly skinned via SkeletonUtils) if loaded,
   * otherwise invokes proceduralFactory().
   * Attaches `userData.mixer` and `userData.actions` when animations are present.
   */
  getMesh(key, proceduralFactory) {
    const cached = this.cache.get(key);
    if (cached && cached.scene) {
      const clone = SkeletonUtils.clone(cached.scene);
      const { scale = 1, rotationY = 0, offsetY = 0 } = cached.options;
      clone.scale.setScalar(scale);
      clone.rotation.y = rotationY;
      clone.position.y = offsetY;
      clone.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      if (cached.animations.length > 0) {
        const mixer = new THREE.AnimationMixer(clone);
        const actions = {};
        for (const clip of cached.animations) {
          actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
        }
        clone.userData.mixer = mixer;
        clone.userData.actions = actions;
        // Start first idle/default animation automatically
        const first =
          actions.idle || actions['rifle idle'] || Object.values(actions)[0];
        if (first) first.play();
      }
      return clone;
    }
    return proceduralFactory();
  }
}
