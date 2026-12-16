import * as THREE from 'three';
import { TextureFactory } from './TextureFactory.js';

/**
 * Pilotable Heavy Combat Exosuit Mech ("VANGUARD-MK4") locked to Z = 0.
 * Uses the weathered painterly 4-frame animated Exosuit sprite sheet (mech_walk.png),
 * outfitted with Rapid-Fire Rotary Autocannons, Shoulder Homing Missile Pod,
 * braced crouching, heavy thruster jump, and 180-degree Gravity Flip.
 */
export class Mech {
  constructor(scene, assetLoader, audioManager, sceneManager) {
    this.scene = scene;
    this.assetLoader = assetLoader;
    this.audio = audioManager;
    this.sceneManager = sceneManager;

    this.width = 1.75;
    this.standHeight = 3.1;
    this.crouchHeight = 2.2;
    this.height = this.standHeight;
    this.halfW = this.width * 0.5;
    this.halfH = this.height * 0.5;
    this.crouching = false;
    this.crouchBlend = 0;

    this.spawnX = -10.5;
    this.x = this.spawnX;
    this.y = this.halfH;
    this.vx = 0;
    this.vy = 0;

    this.facing = 1;
    this.gravityDir = 1;
    this.grounded = true;

    this.piloted = false;
    this.maxArmor = 250;
    this.armor = 250;
    this.repairTimer = 0;
    this.damageFlash = 0;

    // Rapid-fire twin rotary autocannons
    this.gunCooldown = 0;
    this.barrelToggle = 0;
    this.muzzleTimer = 0;

    // Shoulder homing missile pod (6-tube auto-recharging salvo)
    this.maxMissiles = 6;
    this.missiles = 6;
    this.missileCooldown = 0;
    this.missileRegenTimer = 0;
    this.salvoRemaining = 0;
    this.salvoDelay = 0;

    this.flipCooldown = 0;
    this.jetFuel = 1.0;
    this.isJetpacking = false;
    this.currentFlipAngle = 0;
    this.stepTimer = 0;
    this.walkDist = 0;
    this.recoilOffset = 0;
    this.missileFlashTimer = 0;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.modelPivot = new THREE.Group();
    this.root.add(this.modelPivot);

    this._parts = {};
    this._built = false;
  }

  initVisuals() {
    if (this._built) return;
    this._built = true;

    const texLoader = new THREE.TextureLoader();
    const mechTex = texLoader.load('/assets/sprites/mech_walk.png');
    mechTex.colorSpace = THREE.SRGBColorSpace;
    mechTex.minFilter = THREE.LinearMipmapLinearFilter;
    mechTex.magFilter = THREE.LinearFilter;
    mechTex.wrapS = THREE.ClampToEdgeWrapping;
    mechTex.wrapT = THREE.ClampToEdgeWrapping;
    mechTex.repeat.set(0.25, 1);
    mechTex.offset.set(0.25, 0);
    this._mechTex = mechTex;

    const spriteMat = new THREE.MeshBasicMaterial({
      map: mechTex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide
    });
    const spriteMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.45, 3.45), spriteMat);
    spriteMesh.position.set(0.15, 0.18, 0);
    this.modelPivot.add(spriteMesh);
    this._parts.spriteMesh = spriteMesh;

    // Standby glowing cyan boarding pad ring (visible when parked)
    const padRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.06, 8, 28),
      new THREE.MeshBasicMaterial({
        color: '#00f0ff',
        transparent: true,
        opacity: 0.85
      })
    );
    padRing.rotation.x = Math.PI * 0.5;
    padRing.position.set(0, -this.halfH + 0.08, 0.15);
    this.modelPivot.add(padRing);
    this._parts.padRing = padRing;

    // Jetpack thruster flare cone behind back pack
    const jetMat = new THREE.MeshBasicMaterial({
      color: '#4deeff',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const jetFlame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.05, 10), jetMat);
    jetFlame.rotation.x = Math.PI;
    // Aligned directly under the heavy jump-jet thruster bell nozzle
    jetFlame.position.set(-0.64, -0.44, -0.02);
    jetFlame.visible = false;
    this.modelPivot.add(jetFlame);
    this._parts.jetFlame = jetFlame;

    // Rotary Gatling muzzle flash sprite + dynamic light
    const flashTex = TextureFactory.createStarburstSprite('#ffffff', '#ffbe42', 'rgba(255,140,20,0)');
    this.muzzleSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flashTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.muzzleSprite.position.set(1.62, 0.24, 0.08);
    this.muzzleSprite.scale.set(1.55, 1.55, 1);
    this.muzzleSprite.visible = false;
    this.modelPivot.add(this.muzzleSprite);

    // Shoulder Missile Pod launch flash sprite
    const mslTex = TextureFactory.createStarburstSprite('#ffffff', '#ff5233', 'rgba(255,60,20,0)');
    this.missileFlashSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: mslTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.missileFlashSprite.position.set(0.32, 1.18, 0.08);
    this.missileFlashSprite.scale.set(1.3, 1.3, 1);
    this.missileFlashSprite.visible = false;
    this.modelPivot.add(this.missileFlashSprite);

    this.muzzleLight = new THREE.PointLight('#ffaa33', 0, 11, 1.4);
    this.muzzleLight.position.set(1.5, 0.25, 0.7);
    this.modelPivot.add(this.muzzleLight);
  }

  _standUpCleanly() {
    if (!this.crouching) return;
    const oldHalfH = this.halfH;
    this.crouching = false;
    this.height = this.standHeight;
    this.halfH = this.height * 0.5;
    if (this.gravityDir === 1) {
      this.y += this.halfH - oldHalfH;
    } else {
      this.y -= this.halfH - oldHalfH;
    }
  }

  reset() {
    this.crouching = false;
    this.crouchBlend = 0;
    this.height = this.standHeight;
    this.halfH = this.height * 0.5;
    this.x = this.spawnX;
    this.y = this.halfH;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.gravityDir = 1;
    this.grounded = true;
    this.piloted = false;
    this.armor = this.maxArmor;
    this.repairTimer = 0;
    this.damageFlash = 0;
    this.missiles = this.maxMissiles;
    this.missileCooldown = 0;
    this.missileRegenTimer = 0;
    this.salvoRemaining = 0;
    this.salvoDelay = 0;
    this.walkDist = 0;
    this.recoilOffset = 0;
    this.muzzleTimer = 0;
    this.missileFlashTimer = 0;
    this.currentFlipAngle = 0;
    this.root.visible = true;
    if (this._parts.spriteMesh) {
      this._parts.spriteMesh.scale.set(1, 1, 1);
      this._parts.spriteMesh.position.set(0.15, 0.18, 0);
    }
    if (this._mechTex) this._mechTex.offset.x = 0.25;
    this._syncTransform(1);
  }

  isAvailable() {
    return this.repairTimer <= 0 && this.armor > 0;
  }

  canBoard(player) {
    if (this.piloted || !this.isAvailable()) return false;
    return Math.hypot(player.x - this.x, player.y - this.y) <= 3.1;
  }

  board(player) {
    if (!this.canBoard(player)) return false;
    this.piloted = true;
    this.facing = player.facing;
    player.root.visible = false;
    this.audio?.playMechBoard(true);
    this.sceneManager?.addShake(0.22);
    return true;
  }

  eject(player) {
    if (!this.piloted) return;
    this._standUpCleanly();
    this.piloted = false;
    this.crouchBlend = 0;
    if (this._parts.spriteMesh) {
      this._parts.spriteMesh.scale.set(1, 1, 1);
      this._parts.spriteMesh.position.set(0.15, 0.18, 0);
    }
    if (this._mechTex) this._mechTex.offset.x = 0.25;
    // Tactical eject hop cleanly beside the parked Exosuit so Vanguard is immediately visible
    player.x = Math.max(-41, Math.min(41, this.x - this.facing * 1.05));
    player.y = Math.max(player.halfH, Math.min(9.8 - player.halfH, this.y));
    player.vx = -this.facing * 4.2 + this.vx * 0.35;
    player.vy = this.gravityDir * 7.2;
    player.facing = this.facing;
    player.gravityDir = this.gravityDir;
    player.grounded = false;
    player.invulnTimer = 0.75;
    player.root.visible = true;
    this.vx = 0;
    this.salvoRemaining = 0;
    this.audio?.playMechBoard(false);
  }

  takeDamage(amount) {
    if (!this.piloted || this.armor <= 0) return false;
    this.armor = Math.max(0, this.armor - amount);
    this.damageFlash = 0.75;
    this.audio?.playHit(true);
    return true;
  }

  update(dt, elapsedTime, input, level, player, weaponSystem, enemyManager) {
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 4.0);
    }

    // Handle destroyed/repairing state
    if (this.repairTimer > 0) {
      this.repairTimer -= dt;
      if (this.repairTimer <= 0) {
        this.armor = this.maxArmor;
        this.missiles = this.maxMissiles;
        this.x = Math.max(level.bounds.minX + 4, Math.min(level.bounds.maxX - 4, player.x));
        this.y = this.halfH;
        this.gravityDir = 1;
        this.currentFlipAngle = 0;
        this.root.visible = true;
      }
      return;
    }

    // Auto-recharge shoulder missile pod over time
    if (this.missiles < this.maxMissiles) {
      this.missileRegenTimer += dt;
      if (this.missileRegenTimer >= 2.2) {
        this.missileRegenTimer = 0;
        this.missiles += 1;
      }
    }

    // Pulse boarding pad ring when parked
    if (this._parts.padRing) {
      this._parts.padRing.visible = !this.piloted;
      if (!this.piloted) {
        const s = 0.95 + Math.sin(elapsedTime * 4) * 0.1;
        this._parts.padRing.scale.set(s, s, 1);
      }
    }

    if (!this.piloted) {
      this.vy -= this.gravityDir * 24 * dt;
      this.y += this.vy * dt;
      if (this.y - this.halfH <= level.bounds.floorY) {
        this.y = level.bounds.floorY + this.halfH;
        this.vy = 0;
      }
      if (this.y + this.halfH >= level.bounds.ceilingY) {
        this.y = level.bounds.ceilingY - this.halfH;
        this.vy = 0;
      }
      this.muzzleLight.intensity = 0;
      if (this.muzzleSprite) this.muzzleSprite.visible = false;
      if (this.missileFlashSprite) this.missileFlashSprite.visible = false;
      if (this._parts.jetFlame) this._parts.jetFlame.visible = false;
      this._syncTransform(dt);
      return;
    }

    // ==================== PILOTED MECH CONTROLS ====================
    const bounds = level.bounds;
    const inAntiGrav = level.isInsideAntiGrav(this.x);

    const regenRate = inAntiGrav ? 28 : 16;
    player.gDrive = Math.min(player.maxGDrive, player.gDrive + regenRate * dt);

    if (this.flipCooldown > 0) this.flipCooldown -= dt;
    if (this.gunCooldown > 0) this.gunCooldown -= dt;
    if (this.missileCooldown > 0) this.missileCooldown -= dt;

    // Crouch / Brace mode (ArrowDown / S / Touch Crouch)
    const wantsCrouch = this.grounded && input.crouchHeld;
    if (wantsCrouch !== this.crouching) {
      const oldHalfH = this.halfH;
      this.crouching = wantsCrouch;
      this.height = this.crouching ? this.crouchHeight : this.standHeight;
      this.halfH = this.height * 0.5;
      if (this.gravityDir === 1) {
        this.y += this.halfH - oldHalfH;
      } else {
        this.y -= this.halfH - oldHalfH;
      }
    }

    // Movement
    const move = input.moveX;
    const moveSpeed = this.crouching ? 4.0 : 8.4;
    const targetVx = move * moveSpeed;
    const accel = this.grounded ? 36 : 20;
    this.vx += (targetVx - this.vx) * Math.min(1, accel * dt);
    if (Math.abs(move) < 0.05 && Math.abs(this.vx) < 0.2) this.vx = 0;
    if (Math.abs(move) > 0.1) {
      this.facing = move > 0 ? 1 : -1;
    }

    // Gravity Flip inside Mech
    if (input.consumeFlip() && this.flipCooldown <= 0 && player.gDrive >= player.flipCost) {
      this._standUpCleanly();
      player.gDrive = Math.max(0, player.gDrive - player.flipCost);
      this.gravityDir *= -1;
      this.grounded = false;
      this.flipCooldown = 0.28;
      this.vy = -this.gravityDir * 5.0;
      this.audio?.playGravityFlip(this.gravityDir === -1);
      this.sceneManager?.addShake(0.25);
    }

    // Jump & Heavy Thruster Hover
    const jumpPressed = input.consumeJumpPress();
    this.isJetpacking = false;
    if (jumpPressed && this.grounded) {
      this._standUpCleanly();
      this.vy = this.gravityDir * 11.2;
      this.grounded = false;
      this.audio?.playJump();
    } else if (!this.grounded && input.jumpHeld && this.jetFuel > 0 && player.gDrive > 2) {
      this.vy += this.gravityDir * 35.0 * dt;
      const maxJet = 6.5;
      if (this.gravityDir === 1 && this.vy > maxJet) this.vy = maxJet;
      if (this.gravityDir === -1 && this.vy < -maxJet) this.vy = -maxJet;
      this.jetFuel = Math.max(0, this.jetFuel - dt * 1.2);
      player.gDrive = Math.max(0, player.gDrive - dt * 24);
      this.isJetpacking = true;
      this.audio?.playJetpackHum();
    }
    if (this.grounded) {
      this.jetFuel = Math.min(1.0, this.jetFuel + dt * 2.4);
    }

    // Gravity & Bounds
    const grav = inAntiGrav ? 18.0 : 27.0;
    this.vy -= this.gravityDir * grav * dt;
    this.vy = Math.max(-18, Math.min(18, this.vy));

    this.x += this.vx * dt;
    this.x = Math.max(bounds.minX + 1.2, Math.min(bounds.maxX - 1.2, this.x));

    const prevY = this.y;
    this.y += this.vy * dt;
    this.grounded = false;

    for (const p of level.platforms) {
      const withinX =
        this.x + this.halfW > p.x - p.w * 0.5 &&
        this.x - this.halfW < p.x + p.w * 0.5;
      if (!withinX) continue;
      const platTop = p.y + p.h * 0.5;
      const platBot = p.y - p.h * 0.5;
      if (this.gravityDir === 1) {
        if (this.vy <= 0 && prevY - this.halfH >= platTop - 0.25 && this.y - this.halfH <= platTop) {
          this.y = platTop + this.halfH;
          this.vy = 0;
          this.grounded = true;
        }
      } else {
        if (this.vy >= 0 && prevY + this.halfH <= platBot + 0.25 && this.y + this.halfH >= platBot) {
          this.y = platBot - this.halfH;
          this.vy = 0;
          this.grounded = true;
        }
      }
    }

    if (this.y - this.halfH <= bounds.floorY) {
      this.y = bounds.floorY + this.halfH;
      if (this.gravityDir === 1) {
        this.vy = 0;
        this.grounded = true;
      } else if (this.vy < 0) {
        this.vy = 0;
      }
    }
    if (this.y + this.halfH >= bounds.ceilingY) {
      this.y = bounds.ceilingY - this.halfH;
      if (this.gravityDir === -1) {
        this.vy = 0;
        this.grounded = true;
      } else if (this.vy > 0) {
        this.vy = 0;
      }
    }

    // Keep hidden player synced to Mech position
    player.x = this.x;
    player.y = this.y;
    player.facing = this.facing;
    player.gravityDir = this.gravityDir;

    // 1. RAPID-FIRE TWIN ROTARY AUTOCANNONS
    if (input.fireHeld && this.gunCooldown <= 0) {
      this.barrelToggle = 1 - this.barrelToggle;
      const crouchOffset = this.crouching ? -0.18 : 0;
      const muzzleX = this.x + this.facing * 1.55;
      const muzzleY = this.y + this.gravityDir * (0.24 + crouchOffset + (this.barrelToggle ? 0.08 : -0.06));
      const spreadY = (Math.random() - 0.5) * (this.crouching ? 0.5 : 1.5);
      weaponSystem.firePlayerBolt(muzzleX, muzzleY, this.facing, spreadY, 34.0, 16);
      this.gunCooldown = 0.072;
      this.muzzleTimer = 0.055;
      this.recoilOffset = 0.12;
      this.audio?.playAutocannon();
      this.sceneManager?.addShake(0.055);
    }

    // 2. HOMING SHOULDER MISSILE SALVO (2 missiles per launch)
    if ((input.consumeMissile() || input.missileHeld) && this.missileCooldown <= 0 && this.missiles > 0) {
      const count = Math.min(2, this.missiles);
      this.salvoRemaining = count;
      this.salvoDelay = 0;
      this.missileCooldown = 0.7;
    }

    if (this.salvoRemaining > 0) {
      this.salvoDelay -= dt;
      if (this.salvoDelay <= 0 && this.missiles > 0) {
        this.missiles -= 1;
        this.salvoRemaining -= 1;
        this.salvoDelay = 0.14;
        const launchX = this.x + this.facing * 0.45;
        const launchY = this.y + this.gravityDir * (this.crouching ? 0.78 : 1.12);
        const launchVy = this.gravityDir * (1.2 + Math.random() * 1.0);
        weaponSystem.fireMechMissile(launchX, launchY, this.facing, launchVy, enemyManager);
        this.missileFlashTimer = 0.14;
        this.audio?.playMissileLaunch();
        this.sceneManager?.addShake(0.18);
      }
    }

    // Heavy stomp audio while walking
    if (this.grounded && Math.abs(this.vx) > 1.2) {
      this.stepTimer += dt;
      if (this.stepTimer >= 0.38) {
        this.stepTimer = 0;
        this.audio?.playMechStep();
      }
    } else {
      this.stepTimer = 0.25;
    }

    // Smooth crouch visual squash & lowered muzzle alignment (boots stay strictly on top of floor!)
    const targetCrouch = this.crouching ? 1 : 0;
    this.crouchBlend += (targetCrouch - this.crouchBlend) * Math.min(1, dt * 14);
    if (this._parts.spriteMesh) {
      const sy = 1 - this.crouchBlend * 0.26;
      this._parts.spriteMesh.scale.set(1 + this.crouchBlend * 0.08, sy, 1);
      const spriteHalf = 1.725 * sy;
      this._parts.spriteMesh.position.y = spriteHalf - this.halfH + 0.02;
    }
    if (this.muzzleSprite) {
      this.muzzleSprite.position.y = 0.24 - this.crouchBlend * 0.2;
    }
    if (this.missileFlashSprite) {
      this.missileFlashSprite.position.y = 1.18 - this.crouchBlend * 0.35;
    }

    // Animate 4-frame Heavy Mech sprite strip
    this.recoilOffset += (0 - this.recoilOffset) * Math.min(1, dt * 20);
    if (this._parts.spriteMesh && this._mechTex) {
      this._parts.spriteMesh.position.x = 0.15 - this.recoilOffset;
      const speed = Math.abs(this.vx);
      if (this.grounded && speed > 0.45) {
        this.walkDist += speed * dt;
        const frame = Math.floor(this.walkDist / 1.32) % 4;
        this._mechTex.offset.x = frame * 0.25;
      } else if (!this.grounded) {
        this._mechTex.offset.x = 0;
      } else {
        this._mechTex.offset.x = input.fireHeld && Math.floor(elapsedTime * 20) % 2 === 0 ? 0.75 : 0.25;
      }
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      this.muzzleLight.intensity = 4.4;
      if (this.muzzleSprite) {
        this.muzzleSprite.visible = true;
        const s = 1.25 + Math.random() * 0.55;
        this.muzzleSprite.scale.set(s, s, 1);
        this.muzzleSprite.material.rotation = Math.random() * Math.PI;
      }
    } else {
      this.muzzleLight.intensity = 0;
      if (this.muzzleSprite) this.muzzleSprite.visible = false;
    }

    if (this.missileFlashTimer > 0) {
      this.missileFlashTimer -= dt;
      if (this.missileFlashSprite) {
        this.missileFlashSprite.visible = true;
        const s = 1.1 + Math.random() * 0.4;
        this.missileFlashSprite.scale.set(s, s, 1);
      }
    } else if (this.missileFlashSprite) {
      this.missileFlashSprite.visible = false;
    }

    if (this._parts.jetFlame) {
      this._parts.jetFlame.visible = this.isJetpacking;
      if (this.isJetpacking) {
        this._parts.jetFlame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
      }
    }

    // Auto-eject if Mech armor reaches 0
    if (this.armor <= 0) {
      weaponSystem.triggerExplosion(this.x, this.y, 5.2, 80, enemyManager, null, null);
      this.eject(player);
      this.root.visible = false;
      this.repairTimer = 12.0;
    }

    this._syncTransform(dt);
  }

  _syncTransform(dt) {
    // Keep Z offset on root (outside modelPivot yaw rotation) so facing left stays cleanly in front of platforms!
    this.root.position.set(this.x, this.y, 0.34);
    const targetFlip = this.gravityDir === 1 ? 0 : Math.PI;
    this.currentFlipAngle += (targetFlip - this.currentFlipAngle) * Math.min(1, dt * 14);
    this.modelPivot.rotation.x = this.currentFlipAngle;
    this.modelPivot.rotation.y = this.facing === 1 ? 0 : Math.PI;
  }
}
