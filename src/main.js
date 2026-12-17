import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { SceneManager } from './game/SceneManager.js';
import { AssetLoader } from './game/AssetLoader.js';
import { AudioManager } from './game/AudioManager.js';
import { InputManager } from './game/InputManager.js';
import { LevelBuilder } from './game/LevelBuilder.js';
import { Player } from './game/Player.js';
import { Mech } from './game/Mech.js';
import { WeaponSystem } from './game/WeaponSystem.js';
import { EnemyManager } from './game/EnemyManager.js';
import { HUD } from './ui/HUD.js';

// Register PWA Service Worker with auto-update
registerSW({ immediate: true });

class ZeroGVanguardGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.hudLayer = document.getElementById('hud-layer');

    this.state = 'playing'; // 'playing' | 'paused' | 'gameover'
    this.elapsedTime = 0;
    this.lastFrameTime = performance.now();

    this.audio = new AudioManager();
    this.assetLoader = new AssetLoader();
    this.input = new InputManager(this.audio);
    this.sceneManager = new SceneManager(this.canvas);
    this.level = new LevelBuilder(this.sceneManager.scene, this.assetLoader);
    this.player = new Player(this.sceneManager.scene, this.assetLoader, this.audio);
    this.mech = new Mech(this.sceneManager.scene, this.assetLoader, this.audio, this.sceneManager);
    this.weapons = new WeaponSystem(this.sceneManager.scene, this.audio, this.sceneManager);
    this.enemies = new EnemyManager(this.sceneManager.scene, this.assetLoader, this.audio);

    this.hud = new HUD(this.hudLayer, this.input, this.audio, {
      onTogglePause: () => this.togglePause(),
      onRestart: () => this.restart()
    });

    // Preload registered .glb models before starting
    this.assetLoader.preloadAll().finally(() => {
      this.mech.initVisuals();
      this.restart();
      this._loop = this._loop.bind(this);
      requestAnimationFrame(this._loop);
    });
  }

  togglePause() {
    if (this.state === 'gameover') return;
    this.state = this.state === 'playing' ? 'paused' : 'playing';
    this.input.clearQueued();
    this.hud.setPaused(this.state === 'paused');
  }

  restart() {
    this.state = 'playing';
    this.input.clearQueued();
    this.hud.setPaused(false);
    this.hud.setGameOver(false);
    this.weapons.clearAll();
    this.level.resetCanisters();
    this.player.reset();
    this.mech.reset();
    this.enemies.reset(this.level);
    this.hud.update(this.player, this.enemies, this.level, this.mech);
  }

  _loop(now) {
    requestAnimationFrame(this._loop);

    // Clamp dt to avoid physics spikes on tab switch
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (this.input.consumePause()) {
      this.togglePause();
    }

    // Auto-pause simulation while mobile device is held in portrait orientation (behind Rotate overlay)
    const isMobilePortrait = window.innerHeight > window.innerWidth && window.innerWidth <= 720;

    if (this.state === 'playing' && !isMobilePortrait) {
      this.elapsedTime += dt;

      // Board / Eject Combat Mech toggle (V / Enter / HUD button, OR Jump touch button when next to Mech!)
      const touchJumpNearMech = !this.mech.piloted && this.mech.canBoard(this.player) && this.input.consumeTouchJumpPress();
      if (touchJumpNearMech) {
        this.input.consumeJumpPress(); // Don't jump on the same tap that boards the Mech
        this.mech.board(this.player);
      } else {
        this.input.consumeTouchJumpPress(); // Clear unused flag
        if (this.input.consumeMechToggle()) {
          if (this.mech.piloted) {
            this.mech.eject(this.player);
          } else if (this.mech.canBoard(this.player)) {
            this.mech.board(this.player);
          }
        }
      }

      this.level.update(dt, this.elapsedTime);

      if (this.mech.piloted) {
        this.mech.update(dt, this.elapsedTime, this.input, this.level, this.player, this.weapons, this.enemies);
      } else {
        this.player.update(dt, this.input, this.level, this.weapons);
        this.mech.update(dt, this.elapsedTime, this.input, this.level, this.player, this.weapons, this.enemies);
      }

      this.enemies.update(dt, this.elapsedTime, this.level, this.player, this.weapons, this.mech);
      this.weapons.update(dt, this.level, this.player, this.enemies, this.mech);

      this.sceneManager.update(
        dt,
        { x: this.player.x, y: this.player.y },
        this.player.facing,
        this.level.bounds,
        this.elapsedTime
      );

      this.hud.update(this.player, this.enemies, this.level, this.mech);

      if (this.player.health <= 0) {
        this.state = 'gameover';
        this.hud.setGameOver(true, this.enemies.score, this.enemies.wave, this.enemies.kills);
      }
    }

    this.sceneManager.render();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__zeroGVanguard = new ZeroGVanguardGame();
});
