import * as THREE from 'three';
import { TextureFactory } from './TextureFactory.js';

/**
 * Player-controlled New-Age Armored Battle Tanker for Stage 1 (Wasteland Assault).
 * Features heavy suspension pitch/rumble, underside jump-thrusters, G-DRIVE Ram-Shield Boost,
 * rapid-fire roof plasma cannon, and rear 4-tube homing missile launcher.
 */
export class Tanker {
  constructor(scene, audioManager, sceneManager) {
    this.scene = scene;
    this.audio = audioManager;
    this.sceneManager = sceneManager;

    this.width = 4.2;
    this.height = 2.35;
    this.halfW = this.width * 0.5;
    this.halfH = this.height * 0.5;

    this.x = 0;
    this.y = this.halfH;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.gravityDir = 1;
    this.grounded = true;

    this.maxHealth = 200;
    this.health = 200;
    this.maxGDrive = 100;
    this.gDrive = 100;
    this.flipCost = 20;

    // Roof plasma cannon & rear homing missile rack
    this.maxAmmo = 40;
    this.ammo = 40;
    this.reloading = false;
    this.fireCooldown = 0;
    this.muzzleTimer = 0;

    this.maxMissiles = 6;
    this.missiles = 6;
    this.missileCooldown = 0;
    this.missileRegenTimer = 0;
    this.salvoRemaining = 0;
    this.salvoDelay = 0;
    this.missileFlashTimer = 0;

    this.boostActive = false;
    this.jetFuel = 1.0;
    this.isJetpacking = false;
    this.coyoteTimer = 0;
    this.invulnTimer = 0;
    this.damageFlash = 0;
    this.pitch = 0;
    this.recoilOffset = 0;
    this.barrelRecoil = [0, 0];
    this.activeBarrel = 0;
    this.missilePodRecoil = 0;
    this.wheelDist = 0;

    this.root = new THREE.Group();
    this.root.visible = false;
    this.scene.add(this.root);

    this.modelPivot = new THREE.Group();
    this.root.add(this.modelPivot);

    this._buildVisuals();
  }

  _buildVisuals() {
    const texLoader = new THREE.TextureLoader();
    const tex = texLoader.load('/assets/sprites/tanker.png');
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide
    });
    this.spriteMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 2.18), mat);
    this.spriteMesh.position.set(0, 0.14, 0.02);
    this.modelPivot.add(this.spriteMesh);

    // Animated Twin Recoiling Roof Plasma Barrels (aligned over the painted twin turret barrels)
    const barrelSteel = new THREE.MeshStandardMaterial({
      color: '#46586e',
      metalness: 0.78,
      roughness: 0.32
    });
    this.cannonBarrels = [];
    this.barrelTipMats = [];
    const barrelYs = [0.89, 0.72];
    for (let i = 0; i < 2; i++) {
      const bGroup = new THREE.Group();
      bGroup.position.set(1.06, barrelYs[i], 0.05);

      const tube = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.11, 0.12), barrelSteel);
      bGroup.add(tube);

      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.14), barrelSteel);
      collar.position.x = -0.32;
      bGroup.add(collar);

      const tipMat = new THREE.MeshBasicMaterial({ color: '#4ef4ff' });
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.13), tipMat);
      tip.position.x = 0.36;
      bGroup.add(tip);

      this.modelPivot.add(bGroup);
      this.cannonBarrels.push(bGroup);
      this.barrelTipMats.push(tipMat);
    }

    // Animated Recoiling Rear 4-Tube Missile Launcher Pod (aligned over the painted rear pod)
    this.missilePodBaseX = -1.25;
    this.missilePodBaseY = 0.92;
    this.missilePodBaseRot = 0.22;
    this.missilePod = new THREE.Group();
    this.missilePod.position.set(this.missilePodBaseX, this.missilePodBaseY, 0.05);
    this.missilePod.rotation.z = this.missilePodBaseRot;

    const podHousing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.48, 0.22), barrelSteel);
    this.missilePod.add(podHousing);

    const podStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.49, 0.23),
      new THREE.MeshBasicMaterial({ color: '#d98a2b' })
    );
    podStripe.position.x = -0.18;
    this.missilePod.add(podStripe);

    const facePlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.44, 0.24),
      new THREE.MeshBasicMaterial({ color: '#1b222c' })
    );
    facePlate.position.x = 0.46;
    this.missilePod.add(facePlate);

    this.missileTips = [];
    const tipOffsets = [
      [0.5, 0.11, 0.08],
      [0.5, -0.11, 0.08]
    ];
    for (const [tx, ty, tz] of tipOffsets) {
      const tipMat = new THREE.MeshBasicMaterial({ color: '#ff3b30' });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 8), tipMat);
      cone.rotation.z = -Math.PI * 0.5;
      cone.position.set(tx, ty, tz);
      this.missilePod.add(cone);
      this.missileTips.push(tipMat);
    }

    // Fiery backblast flare erupting out the rear of the missile pod on launch
    const backblastTex = TextureFactory.createStarburstSprite('#ffffff', '#ff9838', 'rgba(255,70,20,0)');
    this.missileBackblast = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: backblastTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.missileBackblast.position.set(-0.72, 0, 0.04);
    this.missileBackblast.scale.set(1.35, 1.05, 1);
    this.missileBackblast.visible = false;
    this.missilePod.add(this.missileBackblast);

    this.modelPivot.add(this.missilePod);

    // G-DRIVE Ram-Boost Energy Shield bubble
    const shieldGeo = new THREE.RingGeometry(2.15, 2.55, 32);
    this.shieldMesh = new THREE.Mesh(
      shieldGeo,
      new THREE.MeshBasicMaterial({
        color: '#00f0ff',
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.shieldMesh.scale.set(1.25, 0.72, 1);
    this.shieldMesh.position.set(0.15, 0.15, 0.08);
    this.shieldMesh.visible = false;
    this.modelPivot.add(this.shieldMesh);

    // Smooth 8-frame Top-Anchored Repulsor Plumes + Rear Afterburner Exhaust
    // (Anchored at nozzle exit so scaling stretches seamlessly FROM the painted hover-tanker vents!)
    this.plumeTex = TextureFactory.createThrusterPlumeSheet('#ffffff', '#28f0ff', 'rgba(0,180,255,0)', 8);
    this.boostPlumeTex = TextureFactory.createThrusterPlumeSheet('#ffffff', '#ff9b30', 'rgba(255,90,20,0)', 8);
    const plumeMat = new THREE.MeshBasicMaterial({
      map: this.plumeTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    // Top-anchored geometry: y = 0 is the exact repulsor vent lip, stretching downward to -1.55
    const underFlameGeo = new THREE.PlaneGeometry(1.18, 1.55);
    underFlameGeo.translate(0, -0.775, 0);

    const glowTex = TextureFactory.createGlowSprite();
    const ventGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#4ef4ff',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.jetFlames = [];
    this.ventGlows = [];
    for (const jx of [-1.26, 1.26]) {
      const ventGroup = new THREE.Group();
      ventGroup.position.set(jx, -0.88, 0.0);

      // Soft cyan glow right at the underside repulsor emitter
      const glow = new THREE.Sprite(ventGlowMat);
      glow.scale.set(1.25, 0.52, 1);
      ventGroup.add(glow);
      this.ventGlows.push(glow);

      // Animated plasma repulsor exhaust plume anchored at y = 0
      const flame = new THREE.Mesh(underFlameGeo, plumeMat);
      flame.position.set(0, -0.02, -0.01);
      ventGroup.add(flame);

      this.modelPivot.add(ventGroup);
      this.jetFlames.push(flame);
    }

    // Rear Afterburner Exhaust anchored directly at the painted rear jet nozzle mouth (-2.56, -0.02)
    const rearFlameGeo = new THREE.PlaneGeometry(1.05, 2.25);
    rearFlameGeo.translate(0, -1.125, 0);
    const rearFlameMat = new THREE.MeshBasicMaterial({
      map: this.boostPlumeTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.rearBoostFlame = new THREE.Mesh(rearFlameGeo, rearFlameMat);
    this.rearBoostFlame.rotation.z = -Math.PI * 0.5;
    this.rearBoostFlame.position.set(-2.54, -0.03, -0.01);
    this.rearBoostFlame.visible = false;
    this.modelPivot.add(this.rearBoostFlame);

    // Ground hover-wash glow ellipse projected onto the wasteland road beneath the hover-tanker
    this.hoverWash = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 0.62),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: '#28e8ff',
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    this.hoverWash.rotation.x = -Math.PI * 0.44;
    this.hoverWash.position.set(0, 0.08, 0.35);
    this.scene.add(this.hoverWash);

    this.thrusterLight = new THREE.PointLight('#2eeeff', 2.2, 11, 1.5);
    this.thrusterLight.position.set(0, -1.1, 0.6);
    this.modelPivot.add(this.thrusterLight);

    // Roof plasma cannon muzzle flash sprite
    const flashTex = TextureFactory.createStarburstSprite('#ffffff', '#4df4ff', 'rgba(0,180,255,0)');
    this.muzzleSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flashTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.muzzleSprite.position.set(1.92, 1.18, 0.08);
    this.muzzleSprite.scale.set(1.55, 1.55, 1);
    this.muzzleSprite.visible = false;
    this.modelPivot.add(this.muzzleSprite);

    // Rear missile rack launch flash sprite
    const mslTex = TextureFactory.createStarburstSprite('#ffffff', '#ff5233', 'rgba(255,60,20,0)');
    this.missileFlashSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: mslTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.missileFlashSprite.position.set(-1.1, 1.32, 0.08);
    this.missileFlashSprite.scale.set(1.35, 1.35, 1);
    this.missileFlashSprite.visible = false;
    this.modelPivot.add(this.missileFlashSprite);

    this.muzzleLight = new THREE.PointLight('#00e5ff', 0, 12, 1.4);
    this.muzzleLight.position.set(1.8, 1.2, 0.6);
    this.modelPivot.add(this.muzzleLight);
  }

  setVisible(visible) {
    this.root.visible = visible;
    if (this.hoverWash) this.hoverWash.visible = visible;
  }

  reset() {
    this.x = 0;
    this.y = this.halfH;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = true;
    this.health = this.maxHealth;
    this.gDrive = this.maxGDrive;
    this.missiles = this.maxMissiles;
    this.missileCooldown = 0;
    this.missileRegenTimer = 0;
    this.salvoRemaining = 0;
    this.fireCooldown = 0;
    this.muzzleTimer = 0;
    this.missileFlashTimer = 0;
    this.boostActive = false;
    this.jetFuel = 1.0;
    this.isJetpacking = false;
    this.coyoteTimer = 0;
    this.invulnTimer = 0;
    this.damageFlash = 0;
    this.pitch = 0;
    this.recoilOffset = 0;
    this.barrelRecoil = [0, 0];
    this.activeBarrel = 0;
    this.missilePodRecoil = 0;
    this.lastSafeX = 0;
    this.root.position.set(this.x, this.y, 0.42);
    this.modelPivot.rotation.set(0, 0, 0);
  }

  takeDamage(amount) {
    if (this.invulnTimer > 0 || this.health <= 0 || this.boostActive) return false;
    this.health = Math.max(0, this.health - amount);
    this.invulnTimer = 0.55;
    this.damageFlash = 0.9;
    this.audio?.playPlayerDamage();
    return true;
  }

  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  addGDrive(amount) {
    this.gDrive = Math.min(this.maxGDrive, this.gDrive + amount);
  }

  update(dt, elapsedTime, input, stage, weaponSystem) {
    if (this.health <= 0) return;

    const bounds = stage.bounds;
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.missileCooldown > 0) this.missileCooldown -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 3.5);

    // Auto-recharge rear missile pod
    if (this.missiles < this.maxMissiles) {
      this.missileRegenTimer += dt;
      if (this.missileRegenTimer >= 2.2) {
        this.missileRegenTimer = 0;
        this.missiles += 1;
      }
    }

    // G-DRIVE Ram-Boost & Energy Shield (Shift / E / G / Cyan Boost button)
    if (input.consumeFlip() && this.gDrive >= 22) {
      this.boostActive = !this.boostActive;
      if (this.boostActive) {
        this.audio?.playGravityFlip(true);
        this.sceneManager?.addShake(0.2);
      }
    }
    if (this.boostActive) {
      this.gDrive = Math.max(0, this.gDrive - dt * 34);
      if (this.gDrive <= 1) this.boostActive = false;
    } else {
      this.gDrive = Math.min(this.maxGDrive, this.gDrive + dt * 15);
    }

    // Driving horizontal acceleration (supports both forward & reverse)
    const move = input.moveX;
    const baseSpeed = move >= 0 ? 11.8 : 8.5;
    const topSpeed = this.boostActive ? baseSpeed * 1.55 : baseSpeed;
    const targetVx = move * topSpeed;
    const accel = this.grounded ? (Math.abs(move) > 0.1 ? 26 : 22) : 14;
    this.vx += (targetVx - this.vx) * Math.min(1, accel * dt);
    if (Math.abs(move) < 0.05 && Math.abs(this.vx) < 0.2) this.vx = 0;
    if (Math.abs(move) > 0.12) {
      this.facing = move > 0 ? 1 : -1;
    }

    // Underside Jump-Thrusters with coyote-time (0.14s) so joystick-UP jumps never miss at pit edges!
    if (this.grounded) {
      this.coyoteTimer = 0.14;
      this.jetFuel = Math.min(1.0, this.jetFuel + dt * 2.8);
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer -= dt;
    }

    const jumpPressed = input.consumeJumpPress();
    this.isJetpacking = false;
    if ((jumpPressed || (input.jumpHeld && this.grounded)) && this.coyoteTimer > 0) {
      this.vy = 14.2;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.audio?.playJump();
      this.pitch = 0.15;
    } else if (!this.grounded && input.jumpHeld && this.jetFuel > 0 && this.gDrive > 2) {
      this.vy += 38.0 * dt;
      if (this.vy > 8.2) this.vy = 8.2;
      this.jetFuel = Math.max(0, this.jetFuel - dt * 1.15);
      this.gDrive = Math.max(0, this.gDrive - dt * 16);
      this.isJetpacking = true;
      this.audio?.playJetpackHum();
    }

    // Gravity & Floor integration
    this.vy -= 25.5 * dt;
    this.vy = Math.max(-20, Math.min(18, this.vy));

    this.x += this.vx * dt;
    this.x = Math.max(bounds.minX + 2.2, Math.min(bounds.maxX - 2.2, this.x));

    this.y += this.vy * dt;
    const wasGrounded = this.grounded;
    this.grounded = false;

    // Clamp altitude so the Hover-Tanker stays cleanly inside the viewport frame!
    if (this.y > 7.6) {
      this.y = 7.6;
      if (this.vy > 0) this.vy = 0;
    }

    const overPit = typeof stage.isOverPit === 'function' ? stage.isOverPit(this.x) : false;

    if (!overPit && this.y - this.halfH <= bounds.floorY && this.y > -0.8) {
      if (!wasGrounded && this.vy < -6) {
        this.pitch = -0.09; // Suspension compression on landing
        this.sceneManager?.addShake(0.14);
      }
      this.y = bounds.floorY + this.halfH;
      this.vy = 0;
      this.grounded = true;
      // Record safe solid highway position (with margin away from pit edge)
      if (!stage.isOverPit?.(this.x - 1.8) && !stage.isOverPit?.(this.x + 1.8)) {
        this.lastSafeX = this.x;
      }
    } else if (this.y < -3.6) {
      // Fell into a wasteland highway chasm -> hull damage + emergency thruster recovery to last safe ledge!
      this.boostActive = false;
      this.invulnTimer = 0;
      this.takeDamage(28);
      this.sceneManager?.addShake(0.5);
      if (this.health > 0) {
        this.x = this.lastSafeX;
        this.y = bounds.floorY + this.halfH + 2.6;
        this.vx = 0;
        this.vy = 7.5;
        this.jetFuel = 1.0;
        this.audio?.playJump();
      }
    }

    // 1. Rapid-Fire Roof Twin Plasma Cannon with Alternating Animated Barrel Recoil
    //    + Smart Gun-Depression Assist so ground targets, barricades, barrels & pylons are always hittable!
    if (input.fireHeld && this.fireCooldown <= 0) {
      this.activeBarrel = 1 - this.activeBarrel;
      const barrelY = this.activeBarrel === 0 ? 0.89 : 0.72;
      const muzzleX = this.x + this.facing * 1.72;
      const muzzleY = this.y + barrelY + (this.grounded ? 0.3 : 0);

      // Subtle gun-depression toward nearest hostile / barricade / barrel in front of the Hover-Tanker
      let aimVy = -1.65; // Slight natural downward cant from roof turret toward road targets
      let bestDist = 20;
      const candidates = [
        ...(stage.enemies || []),
        ...(stage.canisters || []),
        ...(stage.obstacles || [])
      ];
      for (const c of candidates) {
        if (!c.alive) continue;
        const cdx = (c.x - muzzleX) * this.facing;
        if (cdx > 0.5 && cdx < bestDist) {
          bestDist = cdx;
          const t = cdx / 34.0;
          const desiredVy = (c.y - muzzleY) / Math.max(0.08, t);
          aimVy = Math.max(-10.5, Math.min(8.5, desiredVy));
        }
      }

      const spreadY = aimVy + (Math.random() - 0.5) * 0.5;
      weaponSystem.firePlayerBolt(muzzleX, muzzleY, this.facing, spreadY, 34.0, 24);
      this.fireCooldown = 0.11;
      this.muzzleTimer = 0.065;
      this.barrelRecoil[this.activeBarrel] = 0.38;
      this.recoilOffset = 0.18;
      this.pitch += 0.032;
      this.muzzleSprite.position.set(1.66, barrelY, 0.09);
      this.audio?.playPlasma();
      this.sceneManager?.addShake(0.055);
    }

    // 2. Rear 4-Tube Homing Missile Salvo (Q / M / Right-Click / MSL button)
    if ((input.consumeMissile() || input.missileHeld) && this.missileCooldown <= 0 && this.missiles > 0) {
      this.salvoRemaining = Math.min(2, this.missiles);
      this.salvoDelay = 0;
      this.missileCooldown = 0.7;
    }
    if (this.salvoRemaining > 0) {
      this.salvoDelay -= dt;
      if (this.salvoDelay <= 0 && this.missiles > 0) {
        this.missiles -= 1;
        this.salvoRemaining -= 1;
        this.salvoDelay = 0.14;
        const lx = this.x - this.facing * 0.85;
        const ly = this.y + 1.08 + (this.grounded ? 0.3 : 0);
        weaponSystem.fireMechMissile(lx, ly, this.facing, 2.2 + Math.random() * 1.2, stage);
        this.missileFlashTimer = 0.16;
        this.missilePodRecoil = 0.44;
        this.recoilOffset = 0.26;
        this.pitch -= 0.065;
        this.missileFlashSprite.position.set(-0.72, 1.04, 0.09);
        this.audio?.playMissileLaunch();
        this.sceneManager?.addShake(0.16);
      }
    }

    // Hovercraft float bob, aerodynamic pitch & recoil animation
    const hoverBob = this.grounded ? 0.3 + Math.sin(elapsedTime * 5.2) * 0.08 : 0;
    const targetPitch = this.grounded
      ? -this.vx * 0.0055 * this.facing + Math.sin(elapsedTime * 3.4) * 0.014
      : Math.max(-0.15, Math.min(0.18, this.vy * 0.015));
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 9);
    this.recoilOffset += (0 - this.recoilOffset) * Math.min(1, dt * 16);

    // Smooth spring-damped alternating twin barrel recoil & muzzle heat glow
    for (let i = 0; i < this.cannonBarrels.length; i++) {
      this.barrelRecoil[i] += (0 - this.barrelRecoil[i]) * Math.min(1, dt * 15);
      this.cannonBarrels[i].position.x = 1.06 - this.recoilOffset * 0.5 - this.barrelRecoil[i];
      if (this.barrelTipMats[i]) {
        const hot = this.barrelRecoil[i] > 0.08;
        this.barrelTipMats[i].color.set(hot ? '#ffffff' : '#4ef4ff');
      }
    }

    // Smooth spring-damped rear 4-tube missile pod recoil along its firing axis
    this.missilePodRecoil += (0 - this.missilePodRecoil) * Math.min(1, dt * 11);
    if (this.missilePod) {
      const cosR = Math.cos(this.missilePodBaseRot);
      const sinR = Math.sin(this.missilePodBaseRot);
      this.missilePod.position.set(
        this.missilePodBaseX - this.recoilOffset * 0.5 - this.missilePodRecoil * cosR,
        this.missilePodBaseY - this.missilePodRecoil * sinR,
        0.05
      );
      this.missilePod.rotation.z = this.missilePodBaseRot + this.missilePodRecoil * 0.28;
    }
    if (this.missileTips) {
      const tipColor = this.missiles > 0 ? (this.missilePodRecoil > 0.1 ? '#ffbb44' : '#ff3b30') : '#4a2a2a';
      for (const tm of this.missileTips) tm.color.set(tipColor);
    }

    this.spriteMesh.position.x = -this.recoilOffset;
    this.modelPivot.rotation.z = this.pitch;
    this.modelPivot.rotation.y = this.facing === 1 ? 0 : Math.PI;
    this.root.position.set(this.x, this.y + hoverBob, 0.42);

    // Visual VFX updates
    this.shieldMesh.visible = this.boostActive;
    if (this.boostActive) {
      this.shieldMesh.material.opacity = 0.35 + Math.sin(elapsedTime * 18) * 0.15;
    }

    // Animate 8-frame smooth plasma thruster plumes (top-anchored directly to repulsor vents!)
    const plumeFrame = Math.floor(elapsedTime * 30) % 8;
    if (this.plumeTex) this.plumeTex.offset.x = plumeFrame * 0.125;
    if (this.boostPlumeTex) this.boostPlumeTex.offset.x = ((plumeFrame + 3) % 8) * 0.125;

    const jetsFiring = this.isJetpacking || (!this.grounded && this.vy > 1.0);
    for (let i = 0; i < this.jetFlames.length; i++) {
      const flame = this.jetFlames[i];
      flame.visible = true;
      if (jetsFiring) {
        const scX = this.isJetpacking ? 1.15 : 0.98;
        const scY = (this.isJetpacking ? 1.35 : 1.08) + Math.sin(elapsedTime * 36 + i) * 0.14;
        flame.scale.set(scX, scY, 1);
      } else {
        // Smooth pulsing anti-grav hover exhaust anchored cleanly to the underside vents
        const idleY = 0.52 + Math.sin(elapsedTime * 22 + i * 1.4) * 0.08;
        flame.scale.set(0.86, idleY, 1);
      }
    }

    // Ground repulsor wash glow on the wasteland road directly beneath the hover-tanker
    if (this.hoverWash) {
      const altitude = Math.max(0, this.y - this.halfH + hoverBob);
      const showWash = !overPit && altitude < 3.6;
      this.hoverWash.visible = showWash;
      if (showWash) {
        const fade = Math.max(0, 1 - altitude / 3.6);
        this.hoverWash.position.set(this.x, 0.06, 0.35);
        this.hoverWash.material.opacity = fade * (0.38 + Math.sin(elapsedTime * 20) * 0.08);
        const wScale = 0.85 + fade * 0.3;
        this.hoverWash.scale.set(wScale, 1, 1);
      }
    }

    const movingFast = Math.abs(this.vx) > 1.8;
    if (this.rearBoostFlame) {
      this.rearBoostFlame.visible = this.boostActive || movingFast;
      if (this.boostActive) {
        this.rearBoostFlame.scale.set(1.25, 1.35 + Math.sin(elapsedTime * 40) * 0.16, 1);
      } else if (movingFast) {
        const spdRatio = Math.min(1, Math.abs(this.vx) / 12);
        this.rearBoostFlame.scale.set(0.75, 0.45 + spdRatio * 0.55 + Math.sin(elapsedTime * 32) * 0.08, 1);
      }
    }
    if (this.thrusterLight) {
      this.thrusterLight.intensity = jetsFiring ? 4.0 : this.boostActive ? 3.5 : 2.0;
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      this.muzzleLight.intensity = 4.0;
      this.muzzleSprite.visible = true;
      const s = 1.25 + Math.random() * 0.5;
      this.muzzleSprite.scale.set(s, s, 1);
      this.muzzleSprite.material.rotation = Math.random() * Math.PI;
    } else {
      this.muzzleLight.intensity = 0;
      this.muzzleSprite.visible = false;
    }

    if (this.missileFlashTimer > 0) {
      this.missileFlashTimer -= dt;
      this.missileFlashSprite.visible = true;
      const ms = 1.15 + Math.random() * 0.45;
      this.missileFlashSprite.scale.set(ms, ms, 1);
      this.missileFlashSprite.material.rotation = Math.random() * Math.PI;
      if (this.missileBackblast) {
        this.missileBackblast.visible = true;
        this.missileBackblast.scale.set(1.35 + Math.random() * 0.45, 0.95 + Math.random() * 0.3, 1);
      }
    } else {
      this.missileFlashSprite.visible = false;
      if (this.missileBackblast) this.missileBackblast.visible = false;
    }

    // Invulnerability blink
    if (this.invulnTimer > 0) {
      this.root.visible = Math.floor(this.invulnTimer * 24) % 2 === 0;
    } else {
      this.root.visible = true;
    }
  }
}
