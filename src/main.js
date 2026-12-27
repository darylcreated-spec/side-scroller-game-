import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { SceneManager } from './game/SceneManager.js';
import { AssetLoader } from './game/AssetLoader.js';
import { AudioManager } from './game/AudioManager.js';
import { InputManager } from './game/InputManager.js';
import { LevelBuilder } from './game/LevelBuilder.js';
import { Player } from './game/Player.js';
import { Mech } from './game/Mech.js';
import { Tanker } from './game/Tanker.js';
import { WastelandStage } from './game/WastelandStage.js';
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
    this.stageNum = 1; // 1 = Wasteland Tanker Assault, 2 = Orbital Station Zero-G
    this.elapsedTime = 0;
    this.lastFrameTime = performance.now();

    this.audio = new AudioManager();
    this.assetLoader = new AssetLoader();
    this.input = new InputManager(this.audio);
    this.sceneManager = new SceneManager(this.canvas);

    // Stage 1: Desolate Wasteland & New-Age Battle Tanker
    this.wasteland = new WastelandStage(this.sceneManager.scene, this.audio);
    this.tanker = new Tanker(this.sceneManager.scene, this.audio, this.sceneManager);

    // Stage 2: Orbital Space Station Corridor, Vanguard Marine & Heavy Exosuit Mech
    this.level = new LevelBuilder(this.sceneManager.scene, this.assetLoader);
    this.player = new Player(this.sceneManager.scene, this.assetLoader, this.audio);
    this.mech = new Mech(this.sceneManager.scene, this.assetLoader, this.audio, this.sceneManager);
    this.weapons = new WeaponSystem(this.sceneManager.scene, this.audio, this.sceneManager);
    this.enemies = new EnemyManager(this.sceneManager.scene, this.assetLoader, this.audio);

    this.hud = new HUD(this.hudLayer, this.input, this.audio, {
      onTogglePause: () => this.togglePause(),
      onRestart: () => this.restart(),
      onSwitchStage: () => this.startStage(this.stageNum === 1 ? 2 : 1, false)
    });

    this.assetLoader.preloadAll().finally(() => {
      this.mech.initVisuals();
      this.startStage(1, false);
      this._loop = this._loop.bind(this);
      requestAnimationFrame(this._loop);
    });
  }

  togglePause() {
    if (this.state === 'gameover') return;
    this.state = this.state === 'playing' ? 'paused' : 'playing';
    this.input.clearQueued();
    this.hud.setPaused(this.state === 'paused', this.stageNum);
  }

  startStage(stageNum, carryScore = false) {
    const prevScore = carryScore ? this.wasteland.score : 0;
    const prevKills = carryScore ? this.wasteland.kills : 0;

    this.stageNum = stageNum;
    this.state = 'playing';
    this.input.clearQueued();
    this.hud.setPaused(false, stageNum);
    this.hud.setGameOver(false);
    this.weapons.clearAll();

    const isStage1 = stageNum === 1;
    this.wasteland.setVisible(isStage1);
    this.tanker.setVisible(isStage1);
    this.level.group.visible = !isStage1;
    this.player.root.visible = !isStage1;
    this.mech.root.visible = !isStage1;

    if (isStage1) {
      // Clear Stage 2 enemies/pickups while in Stage 1
      this.enemies.reset(this.level);
      for (const e of this.enemies.enemies) e.mesh.visible = false;
      this.tanker.reset();
      this.wasteland.reset();
      this.sceneManager.camPos.set(this.tanker.x + 2.4, 4.9, this.sceneManager.camPos.z);
      this.hud.updateStage1(this.tanker, this.wasteland);
    } else {
      this.level.resetCanisters();
      this.player.reset();
      this.mech.reset();
      this.enemies.reset(this.level);
      this.enemies.score = prevScore;
      this.enemies.kills = prevKills;
      if (carryScore) {
        this.enemies.waveBannerText = 'STAGE 2 // ORBITAL STATION';
        this.enemies.waveBannerTimer = 3.2;
        this.audio?.playPickup();
      }
      this.sceneManager.camPos.set(this.player.x + 2.4, 4.9, this.sceneManager.camPos.z);
      this.hud.update(this.player, this.enemies, this.level, this.mech);
    }
  }

  restart() {
    this.startStage(this.stageNum, false);
  }

  _loop(now) {
    requestAnimationFrame(this._loop);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (this.input.consumePause()) {
      this.togglePause();
    }

    const isMobilePortrait = window.innerHeight > window.innerWidth && window.innerWidth <= 720;

    if (this.state === 'playing' && !isMobilePortrait) {
      this.elapsedTime += dt;

      if (this.stageNum === 1) {
        // ==================== STAGE 1: WASTELAND TANKER ====================
        this.tanker.update(dt, this.elapsedTime, this.input, this.wasteland, this.weapons);
        this.wasteland.update(dt, this.elapsedTime, this.tanker, this.weapons);
        this.weapons.update(dt, this.wasteland, this.tanker, this.wasteland, null);

        this.sceneManager.update(
          dt,
          { x: this.tanker.x, y: this.tanker.y + 1.1 },
          this.tanker.facing,
          this.wasteland.bounds,
          this.elapsedTime
        );

        this.hud.updateStage1(this.tanker, this.wasteland);

        if (this.wasteland.completed) {
          this.startStage(2, true);
        } else if (this.tanker.health <= 0) {
          this.state = 'gameover';
          this.hud.setGameOver(true, this.wasteland.score, 1, this.wasteland.kills, 1);
        }
      } else {
        // ==================== STAGE 2: ORBITAL STATION (ZERO-G) ====================
        const touchJumpNearMech =
          !this.mech.piloted &&
          this.mech.canBoard(this.player) &&
          this.input.consumeTouchJumpPress();
        if (touchJumpNearMech) {
          this.input.consumeJumpPress();
          this.mech.board(this.player);
        } else {
          this.input.consumeTouchJumpPress();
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
          this.hud.setGameOver(true, this.enemies.score, this.enemies.wave, this.enemies.kills, 2);
        }
      }
    }

    this.sceneManager.render();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__zeroGVanguard = new ZeroGVanguardGame();
});
