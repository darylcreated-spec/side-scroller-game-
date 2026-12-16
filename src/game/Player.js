import * as THREE from 'three';
import { TextureFactory } from './TextureFactory.js';

/**
 * 2.5D Player Controller locked to Z = 0.
 * Features smooth 180-degree Gravity Flip (G-DRIVE), Jetpack boost,
 * rapid-fire plasma rifle, and stylized low-poly procedural armor.
 */
export class Player {
  constructor(scene, assetLoader, audioManager) {
    this.scene = scene;
    this.assetLoader = assetLoader;
    this.audio = audioManager;

    this.width = 0.85;
    this.standHeight = 1.75;
    this.crouchHeight = 1.08;
    this.height = this.standHeight;
    this.halfH = this.height * 0.5;
    this.halfW = this.width * 0.5;
    this.crouching = false;
    this.crouchBlend = 0;

    this.x = -5.5;
    this.y = this.halfH;
    this.vx = 0;
    this.vy = 0;
    this.damageFlash = 0;

    this.facing = 1; // 1 = right, -1 = left
    this.gravityDir = 1; // 1 = floor, -1 = ceiling
    this.grounded = false;

    this.maxHealth = 100;
    this.health = 100;

    this.maxGDrive = 100;
    this.gDrive = 100;
    this.flipCost = 22;
    this.flipCooldown = 0;

    this.maxAmmo = 32;
    this.ammo = 32;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;

    this.jetFuel = 1.0;
    this.isJetpacking = false;

    this.invulnTimer = 0;
    this.walkDist = 0;
    this.walkFrame = 1;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.currentFlipAngle = 0;
    this.muzzleTimer = 0;
    this.recoilOffset = 0;
    this.mixer = null;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.modelPivot = new THREE.Group();
    this.root.add(this.modelPivot);

    this._parts = {};
    this._buildVisuals();
  }

  _buildVisuals() {
    const customMesh = this.assetLoader.getMesh('player', () => this._createProceduralModel());
    this.modelPivot.add(customMesh);
    this.mixer = customMesh.userData?.mixer || null;
    this._bodyRoot = customMesh;

    // Crisp starburst plasma muzzle-flash sprite
    const muzzleTex = TextureFactory.createStarburstSprite('#ffffff', '#4df4ff', 'rgba(0,180,255,0)');
    this.muzzleSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: muzzleTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.muzzleSprite.position.set(1.06, 0.2, 0.06);
    this.muzzleSprite.scale.set(1.35, 1.35, 1);
    this.muzzleSprite.visible = false;
    this.modelPivot.add(this.muzzleSprite);

    // Muzzle flash light
    this.muzzleLight = new THREE.PointLight('#00e5ff', 0, 8, 1.5);
    this.muzzleLight.position.set(1.05, 0.16, 0.1);
    this.modelPivot.add(this.muzzleLight);
  }

  _createProceduralModel() {
    const g = new THREE.Group();

    // Unified 4-frame Vanguard sprite sheet (Frame 1 = upright idle/aim, Frames 0..3 = smooth walk cycle)
    // Using one consistent sheet eliminates idle-to-walk silhouette popping!
    const texLoader = new THREE.TextureLoader();
    const walkTex = texLoader.load('/assets/sprites/vanguard_walk.png');
    walkTex.colorSpace = THREE.SRGBColorSpace;
    walkTex.minFilter = THREE.LinearMipmapLinearFilter;
    walkTex.magFilter = THREE.LinearFilter;
    walkTex.wrapS = THREE.ClampToEdgeWrapping;
    walkTex.wrapT = THREE.ClampToEdgeWrapping;
    walkTex.repeat.set(0.25, 1);
    walkTex.offset.set(0.25, 0);

    this._walkTex = walkTex;

    const spriteMat = new THREE.MeshBasicMaterial({
      map: walkTex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide
    });
    this._spriteMat = spriteMat;

    const spriteMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), spriteMat);
    // Offset Y=+0.18 so boots rest cleanly ON TOP of floorY=0 (never sinking into the floor!)
    spriteMesh.position.set(0.04, 0.18, 0);
    g.add(spriteMesh);
    this._parts.spriteMesh = spriteMesh;

    // Jetpack thruster flare cone behind back
    const jetMat = new THREE.MeshBasicMaterial({
      color: '#4deeff',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.82, 8), jetMat);
    flame.rotation.x = Math.PI;
    // Aligned directly under the armored jetpack thruster bell nozzle
    flame.position.set(-0.42, -0.18, -0.02);
    flame.visible = false;
    g.add(flame);
    this._parts.jetFlame = flame;

    return g;
  }

  reset() {
    this.x = -5.5;
    this.crouching = false;
    this.crouchBlend = 0;
    this.height = this.standHeight;
    this.halfH = this.height * 0.5;
    this.y = this.halfH;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.gravityDir = 1;
    this.currentFlipAngle = 0;
    this.grounded = true;
    this.health = this.maxHealth;
    this.gDrive = this.maxGDrive;
    this.ammo = this.maxAmmo;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.invulnTimer = 0;
    this.damageFlash = 0;
    this.jetFuel = 1.0;
    this.isJetpacking = false;
    this.root.visible = true;
    this._syncTransform(1);
  }

  getMuzzleWorldPos() {
    const yOff = this.crouching ? 0.05 : 0.2;
    return {
      x: this.x + this.facing * 1.0,
      y: this.y + this.gravityDir * yOff
    };
  }

  takeDamage(amount) {
    if (this.invulnTimer > 0 || this.health <= 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.invulnTimer = 0.55;
    this.damageFlash = 1.0;
    this.audio?.playPlayerDamage();
    return true;
  }

  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  addGDrive(amount) {
    this.gDrive = Math.min(this.maxGDrive, this.gDrive + amount);
  }

  startReload() {
    if (this.reloading || this.ammo === this.maxAmmo) return;
    this.reloading = true;
    this.reloadTimer = 0.85;
    this.audio?.playReload();
  }

  update(dt, input, level, weaponSystem) {
    if (this.health <= 0) return;

    const bounds = level.bounds;
    const inAntiGrav = level.isInsideAntiGrav(this.x);

    // Passive G-DRIVE regen (boosted inside anti-grav shafts)
    const regenRate = inAntiGrav ? 28 : 16;
    this.gDrive = Math.min(this.maxGDrive, this.gDrive + regenRate * dt);

    if (this.flipCooldown > 0) this.flipCooldown -= dt;
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 3.5);

    // Reload handling
    if (input.consumeReload()) {
      this.startReload();
    }
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        this.ammo = this.maxAmmo;
      }
    }

    // Crouch handling (ArrowDown / S while grounded — lowers hitbox to duck under lasers!)
    const wantsCrouch = this.grounded && input.crouchHeld;
    if (wantsCrouch !== this.crouching) {
      const oldHalfH = this.halfH;
      this.crouching = wantsCrouch;
      this.height = this.crouching ? this.crouchHeight : this.standHeight;
      this.halfH = this.height * 0.5;
      // Keep boots anchored cleanly to floor or ceiling surface
      if (this.gravityDir === 1) {
        this.y += this.halfH - oldHalfH;
      } else {
        this.y -= this.halfH - oldHalfH;
      }
    }

    // Horizontal movement with crisp grounded accel/decel (slower tactical crouch-walk)
    const move = input.moveX;
    const moveSpeed = this.crouching ? 4.4 : 9.4;
    const targetVx = move * moveSpeed;
    const accel = this.grounded ? (Math.abs(move) > 0.1 ? 44 : 58) : 24;
    this.vx += (targetVx - this.vx) * Math.min(1, accel * dt);
    if (Math.abs(move) < 0.05 && Math.abs(this.vx) < 0.25) {
      this.vx = 0;
    }

    if (Math.abs(move) > 0.1) {
      this.facing = move > 0 ? 1 : -1;
    }

    // Gravity Flip (G-DRIVE)
    if (input.consumeFlip() && this.flipCooldown <= 0 && this.gDrive >= this.flipCost) {
      this.gDrive = Math.max(0, this.gDrive - this.flipCost);
      this.gravityDir *= -1;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.flipCooldown = 0.24;
      this.vy = -this.gravityDir * 5.2;
      this.audio?.playGravityFlip(this.gravityDir === -1);
    }

    // Jump (with coyote time + jump buffer) & Jetpack
    if (this.grounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (input.consumeJumpPress()) {
      this.jumpBufferTimer = 0.11;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    this.isJetpacking = false;

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.vy = this.gravityDir * 10.8;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.audio?.playJump();
    } else if (!this.grounded && input.jumpHeld && this.jetFuel > 0 && this.gDrive > 2) {
      // Short jetpack boost opposing current gravity (consumes G-DRIVE energy)
      this.vy += this.gravityDir * 36.0 * dt;
      const maxJetVy = 6.8;
      if (this.gravityDir === 1 && this.vy > maxJetVy) this.vy = maxJetVy;
      if (this.gravityDir === -1 && this.vy < -maxJetVy) this.vy = -maxJetVy;
      this.jetFuel = Math.max(0, this.jetFuel - dt * 1.35);
      this.gDrive = Math.max(0, this.gDrive - dt * 26);
      this.isJetpacking = true;
      this.audio?.playJetpackHum();
    }

    if (this.grounded) {
      this.jetFuel = Math.min(1.0, this.jetFuel + dt * 2.6);
    }

    // Apply gravity (slightly lighter inside Anti-Grav zones)
    const gravityStrength = inAntiGrav ? 18.5 : 27.5;
    this.vy -= this.gravityDir * gravityStrength * dt;

    // Clamp terminal velocity
    const maxFall = 19.0;
    this.vy = Math.max(-maxFall, Math.min(maxFall, this.vy));

    // Integrate X and clamp to corridor bulkheads
    this.x += this.vx * dt;
    this.x = Math.max(bounds.minX + 0.8, Math.min(bounds.maxX - 0.8, this.x));

    // Integrate Y and resolve floor/ceiling/platform collisions
    const prevY = this.y;
    this.y += this.vy * dt;
    this.grounded = false;

    // Platform collisions (solid from top when normal gravity, underside when inverted)
    for (const p of level.platforms) {
      const withinX =
        this.x + this.halfW > p.x - p.w * 0.5 &&
        this.x - this.halfW < p.x + p.w * 0.5;
      if (!withinX) continue;

      const platTop = p.y + p.h * 0.5;
      const platBot = p.y - p.h * 0.5;

      if (this.gravityDir === 1) {
        // Falling down onto top of platform
        if (this.vy <= 0 && prevY - this.halfH >= platTop - 0.18 && this.y - this.halfH <= platTop) {
          this.y = platTop + this.halfH;
          this.vy = 0;
          this.grounded = true;
        }
      } else {
        // Falling up onto underside of platform
        if (this.vy >= 0 && prevY + this.halfH <= platBot + 0.18 && this.y + this.halfH >= platBot) {
          this.y = platBot - this.halfH;
          this.vy = 0;
          this.grounded = true;
        }
      }
    }

    // Main floor & ceiling bounds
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

    // Plasma Rifle Firing
    if (input.fireHeld && this.fireCooldown <= 0 && !this.reloading) {
      if (this.ammo > 0) {
        const muzzle = this.getMuzzleWorldPos();
        weaponSystem.firePlayerBolt(muzzle.x, muzzle.y, this.facing);
        this.ammo -= 1;
        this.fireCooldown = 0.135;
        this.muzzleTimer = 0.065;
        this.recoilOffset = 0.16;
        this.audio?.playPlasma();
        if (this.ammo === 0) {
          this.startReload();
        }
      }
    }

    // Animate procedural character
    this._animate(dt);
    this._syncTransform(dt);
  }

  _animate(dt) {
    // Update GLB skeletal AnimationMixer if a custom rigged model is loaded
    if (this.mixer) {
      this.mixer.update(dt);
    }

    // Muzzle flash cone + crisp starburst sprite
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      this.muzzleLight.intensity = 3.6;
      if (this._parts.muzzleMesh) this._parts.muzzleMesh.visible = true;
      if (this.muzzleSprite) {
        this.muzzleSprite.visible = true;
        const s = 1.05 + Math.random() * 0.55;
        this.muzzleSprite.scale.set(s, s, 1);
        this.muzzleSprite.material.rotation = Math.random() * Math.PI;
      }
    } else {
      this.muzzleLight.intensity = 0;
      if (this._parts.muzzleMesh) this._parts.muzzleMesh.visible = false;
      if (this.muzzleSprite) this.muzzleSprite.visible = false;
    }

    // Smooth crouch squash/lower visual transition (boots stay strictly on top of floor/ceiling!)
    const targetCrouch = this.crouching ? 1 : 0;
    this.crouchBlend += (targetCrouch - this.crouchBlend) * Math.min(1, dt * 16);
    if (this._parts.spriteMesh) {
      const sy = 1 - this.crouchBlend * 0.34;
      const sx = 1 + this.crouchBlend * 0.1;
      this._parts.spriteMesh.scale.set(sx, sy, 1);
      // Keep boots flush at -halfH (zero sinking into floor deck!)
      const spriteHalf = 1.05 * sy;
      this._parts.spriteMesh.position.y = spriteHalf - this.halfH + 0.02;
    }
    if (this.muzzleSprite) {
      this.muzzleSprite.position.y = 0.2 - this.crouchBlend * 0.14;
    }

    // Smooth recoil kickback + distance-synced 4-frame walk cycle (boots stay planted, zero idle pop!)
    this.recoilOffset += (0 - this.recoilOffset) * Math.min(1, dt * 18);
    if (this._bodyRoot) {
      this._bodyRoot.position.x = -this.recoilOffset * 0.55;
      const speed = Math.abs(this.vx);

      if (this.grounded && speed > 0.45) {
        // Advance 1 stride frame per ~1.18 world units traveled (~8 FPS at full run, zero foot skating)
        this.walkDist += speed * dt;
        this.walkFrame = Math.floor(this.walkDist / 1.18) % 4;
        if (this._walkTex) {
          this._walkTex.offset.x = this.walkFrame * 0.25;
        }
        this._bodyRoot.position.y = 0;
        this._bodyRoot.rotation.z = -0.025;
      } else if (!this.grounded) {
        // Clean mid-air athletic stride pose (frame 0)
        if (this._walkTex) {
          this._walkTex.offset.x = 0;
        }
        this._bodyRoot.position.y = 0;
        this._bodyRoot.rotation.z = Math.max(-0.1, Math.min(0.1, this.vy * this.gravityDir * 0.008));
      } else {
        // Planted upright idle/aim pose (frame 1 of same sheet = zero visual pop!)
        if (this._walkTex) {
          this._walkTex.offset.x = 0.25;
        }
        this._bodyRoot.position.y = 0;
        this._bodyRoot.rotation.z *= 0.78;
      }
    }

    // Jetpack flame
    if (this._parts.jetFlame) {
      this._parts.jetFlame.visible = this.isJetpacking;
      if (this.isJetpacking) {
        const s = 0.8 + Math.random() * 0.5;
        this._parts.jetFlame.scale.set(1, s, 1);
      }
    }

    // Invulnerability blink
    if (this.invulnTimer > 0) {
      this.root.visible = Math.floor(this.invulnTimer * 24) % 2 === 0;
    } else {
      this.root.visible = true;
    }
  }

  _syncTransform(dt) {
    // Keep Z offset on root (outside modelPivot yaw rotation) so facing left never pushes sprite behind platforms!
    this.root.position.set(this.x, this.y, 0.42);

    // Smoothly flip 180 degrees around X axis when gravity inverts
    const targetFlip = this.gravityDir === 1 ? 0 : Math.PI;
    this.currentFlipAngle += (targetFlip - this.currentFlipAngle) * Math.min(1, dt * 16);
    this.modelPivot.rotation.x = this.currentFlipAngle;

    // Face left or right via Y rotation
    const targetYaw = this.facing === 1 ? 0 : Math.PI;
    this.modelPivot.rotation.y = targetYaw;
  }
}
