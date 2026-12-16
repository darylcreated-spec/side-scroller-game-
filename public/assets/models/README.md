# Drop-In CC0 3D Models (`.glb`)

Place free `.glb` models from **Quaternius**, **Kenney**, **Poly Pizza**, or **Mixamo** in this folder (`public/assets/models/`) and register them in `src/main.js` before `assetLoader.preloadAll()`:

```js
this.assetLoader.register('player', '/assets/models/player.glb', { scale: 0.9, rotationY: Math.PI / 2, offsetY: -0.88 });
this.assetLoader.register('drone', '/assets/models/drone.glb', { scale: 0.8 });
this.assetLoader.register('trooper', '/assets/models/trooper.glb', { scale: 0.85, rotationY: Math.PI / 2, offsetY: -0.85 });
this.assetLoader.register('spider', '/assets/models/spider.glb', { scale: 0.7 });
this.assetLoader.register('crate', '/assets/models/crate.glb', { scale: 1.0 });
this.assetLoader.register('canister', '/assets/models/canister.glb', { scale: 0.9 });
```

If a `.glb` contains skeletal animations (`Idle`, `Run`, `Jump`, `Shoot`), `AssetLoader.js` automatically creates a `THREE.AnimationMixer` and binds the animation clips!
