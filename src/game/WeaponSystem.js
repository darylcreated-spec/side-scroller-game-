import * as THREE from 'three';
import { TextureFactory } from './TextureFactory.js';

/**
 * Object-pooled projectile, homing missile, target lock-on reticle,
 * impact spark, and explosion system. Strictly locked to Z = 0 for 60 FPS zero-GC combat.
 */
export class WeaponSystem {
  constructor(scene, audioManager, sceneManager) {
    this.scene = scene;
    this.audio = audioManager;
    this.sceneManager = sceneManager;

    this.playerBolts = [];
    this.enemyBolts = [];
    this.missiles = [];
    this.sparks = [];
    this.explosions = [];

    this._initPools();
    this._initLockReticle();
  }

  _initLockReticle() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);

    // Crisp sci-fi diamond/corner target-lock brackets
    ctx.strokeStyle = '#ff6b35';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    const b = 18;
    const len = 26;
    // 4 corner brackets
    ctx.beginPath();
    ctx.moveTo(b, b + len); ctx.lineTo(b, b); ctx.lineTo(b + len, b);
    ctx.moveTo(128 - b - len, b); ctx.lineTo(128 - b, b); ctx.lineTo(128 - b, b + len);
    ctx.moveTo(128 - b, 128 - b - len); ctx.lineTo(128 - b, 128 - b); ctx.lineTo(128 - b - len, 128 - b);
    ctx.moveTo(b + len, 128 - b); ctx.lineTo(b, 128 - b); ctx.lineTo(b, 128 - b - len);
    ctx.stroke();

    // Inner crosshair ticks
    ctx.strokeStyle = '#ffd066';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(64, 64, 18, 0, Math.PI * 2);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.lockReticle = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.lockReticle.scale.set(1.65, 1.65, 1);
    this.lockReticle.visible = false;
    this.scene.add(this.lockReticle);
  }

  _initPools() {
    // 4-frame animated plasma & laser bolt sprite sheets
    this.playerBoltTex = TextureFactory.createBoltSpriteSheet(
      '#ffffff',
      '#28f0ff',
      'rgba(0, 180, 255, 0)',
      4
    );
    this.enemyBoltTex = TextureFactory.createBoltSpriteSheet(
      '#fff0d8',
      '#ff2e4c',
      'rgba(255, 30, 60, 0)',
      4
    );
    this._boltAnimTime = 0;

    // Player blue plasma / rotary autocannon animated sprite bolts (pool of 72)
    const pGeo = new THREE.PlaneGeometry(1.75, 0.72);
    const pMat = new THREE.MeshBasicMaterial({
      map: this.playerBoltTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    for (let i = 0; i < 72; i++) {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(pGeo, pMat));
      group.visible = false;
      this.scene.add(group);
      this.playerBolts.push({
        active: false,
        mesh: group,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        damage: 20
      });
    }

    // Enemy red laser animated sprite bolts (pool of 60)
    const eGeo = new THREE.PlaneGeometry(1.6, 0.66);
    const eMat = new THREE.MeshBasicMaterial({
      map: this.enemyBoltTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    for (let i = 0; i < 60; i++) {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(eGeo, eMat));
      group.visible = false;
      this.scene.add(group);
      this.enemyBolts.push({
        active: false,
        mesh: group,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        damage: 14
      });
    }

    // Homing Explosive Missiles for the Combat Mech (pool of 16)
    const mBodyGeo = new THREE.CylinderGeometry(0.16, 0.19, 1.05, 8);
    mBodyGeo.rotateZ(-Math.PI * 0.5);
    const mNoseGeo = new THREE.ConeGeometry(0.17, 0.36, 8);
    mNoseGeo.rotateZ(-Math.PI * 0.5);
    const mFinGeo = new THREE.BoxGeometry(0.28, 0.44, 0.04);
    const mBodyMat = new THREE.MeshBasicMaterial({ color: '#f0f6ff' });
    const mNoseMat = new THREE.MeshBasicMaterial({ color: '#ff3b30' });
    const mFinMat = new THREE.MeshBasicMaterial({ color: '#394b63' });
    const mGlowTex = TextureFactory.createStarburstSprite('#ffffff', '#ff9838', 'rgba(255,90,20,0)');

    for (let i = 0; i < 16; i++) {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(mBodyGeo, mBodyMat));
      const nose = new THREE.Mesh(mNoseGeo, mNoseMat);
      nose.position.x = 0.68;
      group.add(nose);
      const fin = new THREE.Mesh(mFinGeo, mFinMat);
      fin.position.x = -0.38;
      group.add(fin);

      const jet = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: mGlowTex,
          color: '#ffaa38',
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      jet.position.x = -0.68;
      jet.scale.set(1.25, 1.25, 1);
      group.add(jet);

      group.visible = false;
      this.scene.add(group);
      this.missiles.push({
        active: false,
        mesh: group,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        age: 0,
        trailTimer: 0,
        target: null
      });
    }

    // Crisp additive glowing spark sprites (pool of 128)
    const sparkTex = TextureFactory.createGlowSprite();
    for (let i = 0; i < 128; i++) {
      const mat = new THREE.SpriteMaterial({
        map: sparkTex,
        color: '#66f3ff',
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Sprite(mat);
      mesh.scale.set(0.32, 0.32, 1);
      mesh.visible = false;
      this.scene.add(mesh);
      this.sparks.push({
        active: false,
        mesh,
        mat,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.3
      });
    }

    // Multi-layered sprite explosions: expanding shockwave ring + bright starburst flash (pool of 14)
    const shockTex = TextureFactory.createShockwaveSprite('#ff8c2e');
    const flashTex = TextureFactory.createStarburstSprite('#ffffff', '#ffaa33', 'rgba(255,90,20,0)');
    for (let i = 0; i < 14; i++) {
      const ringMat = new THREE.SpriteMaterial({
        map: shockTex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ring = new THREE.Sprite(ringMat);
      ring.visible = false;
      this.scene.add(ring);

      const flashMat = new THREE.SpriteMaterial({
        map: flashTex,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const flash = new THREE.Sprite(flashMat);
      flash.visible = false;
      this.scene.add(flash);

      const light = new THREE.PointLight('#ff7b29', 0, 16, 1.4);
      this.scene.add(light);
      this.explosions.push({
        active: false,
        mesh: ring,
        mat: ringMat,
        flash,
        flashMat,
        light,
        life: 0,
        maxLife: 0.45,
        maxRadius: 6.2
      });
    }
  }

  firePlayerBolt(x, y, dirX, spreadY = 0, speed = 29.0, damage = 20) {
    const bolt = this.playerBolts.find((b) => !b.active);
    if (!bolt) return;
    bolt.active = true;
    bolt.x = x;
    bolt.y = y;
    bolt.vx = dirX * speed;
    bolt.vy = spreadY;
    bolt.life = 1.4;
    bolt.damage = damage;
    bolt.mesh.position.set(x, y, 0.44);
    bolt.mesh.rotation.z = Math.atan2(spreadY, bolt.vx);
    bolt.mesh.visible = true;
  }

  fireMechMissile(x, y, dirX, initialVy = 1.4, enemyManager = null) {
    const m = this.missiles.find((item) => !item.active);
    if (!m) return;
    m.active = true;
    m.x = x;
    m.y = y;
    m.vx = dirX * 14.0;
    m.vy = initialVy;
    m.life = 4.0;
    m.age = 0;
    m.trailTimer = 0;
    m.target = this._acquireMissileTarget(x, y, dirX, enemyManager);
    m.mesh.position.set(x, y, 0.48);
    m.mesh.rotation.z = Math.atan2(m.vy, m.vx);
    m.mesh.visible = true;
  }

  _acquireMissileTarget(mx, my, dirX, enemyManager) {
    if (!enemyManager || enemyManager.enemies.length === 0) return null;
    let bestFront = null;
    let bestFrontDist = Infinity;
    let bestAny = null;
    let bestAnyDist = Infinity;

    for (const e of enemyManager.enemies) {
      if (!e.alive) continue;
      const dx = e.x - mx;
      const d = Math.hypot(dx, e.y - my);
      if (d < bestAnyDist) {
        bestAnyDist = d;
        bestAny = e;
      }
      if (dx * dirX > -2.0 && d < bestFrontDist) {
        bestFrontDist = d;
        bestFront = e;
      }
    }
    return bestFront || bestAny;
  }

  fireEnemyBolt(x, y, dirX, dirY, speed = 13.5, damage = 14) {
    const bolt = this.enemyBolts.find((b) => !b.active);
    if (!bolt) return;
    const len = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / len;
    const ny = dirY / len;
    bolt.active = true;
    bolt.x = x;
    bolt.y = y;
    bolt.vx = nx * speed;
    bolt.vy = ny * speed;
    bolt.life = 2.4;
    bolt.damage = damage;
    bolt.mesh.position.set(x, y, 0.42);
    bolt.mesh.rotation.z = Math.atan2(ny, nx);
    bolt.mesh.visible = true;
  }

  spawnSparks(x, y, colorHex = '#5cf2ff', count = 8) {
    let spawned = 0;
    for (const s of this.sparks) {
      if (s.active) continue;
      s.active = true;
      s.x = x;
      s.y = y;
      s.z = 0.46;
      const ang = Math.random() * Math.PI * 2;
      const spd = 3.2 + Math.random() * 8.2;
      s.vx = Math.cos(ang) * spd;
      s.vy = Math.sin(ang) * spd;
      s.vz = (Math.random() - 0.5) * 3.0;
      s.maxLife = 0.18 + Math.random() * 0.22;
      s.life = s.maxLife;
      s.mat.color.set(colorHex);
      s.mat.opacity = 1;
      s.mesh.position.set(x, y, 0.46);
      s.mesh.scale.set(0.35, 0.35, 1);
      s.mesh.visible = true;
      spawned++;
      if (spawned >= count) break;
    }
  }

  triggerExplosion(x, y, radius = 4.6, damage = 95, enemyManager = null, player = null, mech = null) {
    const exp = this.explosions.find((e) => !e.active);
    if (exp) {
      exp.active = true;
      exp.life = exp.maxLife;
      exp.maxRadius = radius * 1.4;
      exp.mesh.position.set(x, y, 0.48);
      exp.mesh.scale.set(0.6, 0.6, 1);
      exp.mesh.visible = true;
      exp.flash.position.set(x, y, 0.52);
      exp.flash.scale.set(2.4, 2.4, 1);
      exp.flash.visible = true;
      exp.light.position.set(x, y, 1.8);
      exp.light.intensity = 7.5;
    }

    this.spawnSparks(x, y, '#ff9838', 22);
    this.audio?.playExplosion();
    this.sceneManager?.addShake(0.58);

    if (enemyManager && damage > 0) {
      enemyManager.applyExplosionDamage(x, y, radius, damage);
    }

    // Light knockback/damage only if player/mech is point-blank to a canister blast
    if (mech && mech.piloted && mech.armor > 0) {
      const d = Math.hypot(mech.x - x, mech.y - y);
      if (d < radius * 0.4) {
        mech.takeDamage(10);
      }
    } else if (player && player.health > 0) {
      const d = Math.hypot(player.x - x, player.y - y);
      if (d < radius * 0.45) {
        player.takeDamage(12);
      }
    }
  }

  spawnMiniBlast(x, y) {
    const exp = this.explosions.find((e) => !e.active);
    if (exp) {
      exp.active = true;
      exp.life = 0.28;
      exp.maxLife = 0.28;
      exp.maxRadius = 2.6;
      exp.mesh.position.set(x, y, 0.46);
      exp.mesh.scale.set(0.45, 0.45, 1);
      exp.mesh.visible = true;
      exp.flash.position.set(x, y, 0.5);
      exp.flash.scale.set(1.6, 1.6, 1);
      exp.flash.visible = true;
      exp.light.position.set(x, y, 1.5);
      exp.light.intensity = 4.2;
    }
    this.spawnSparks(x, y, '#ff8833', 14);
  }

  clearAll() {
    for (const b of this.playerBolts) {
      b.active = false;
      b.mesh.visible = false;
    }
    for (const b of this.enemyBolts) {
      b.active = false;
      b.mesh.visible = false;
    }
    for (const m of this.missiles) {
      m.active = false;
      m.target = null;
      m.mesh.visible = false;
    }
    for (const s of this.sparks) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const e of this.explosions) {
      e.active = false;
      e.maxLife = 0.45;
      e.mesh.visible = false;
      e.flash.visible = false;
      e.light.intensity = 0;
    }
    if (this.lockReticle) {
      this.lockReticle.visible = false;
    }
  }

  update(dt, level, player, enemyManager, mech = null) {
    const bounds = level.bounds;

    // Advance 4-frame animated projectile sprite sheets (~26 FPS)
    this._boltAnimTime += dt;
    const boltFrame = Math.floor(this._boltAnimTime * 26) % 4;
    if (this.playerBoltTex) this.playerBoltTex.offset.x = boltFrame * 0.25;
    if (this.enemyBoltTex) this.enemyBoltTex.offset.x = ((boltFrame + 2) % 4) * 0.25;

    // Live Missile Target Lock-On Reticle when piloting Mech OR Stage 1 Battle Tanker with missiles ready
    if (this.lockReticle) {
      const missileBearer =
        mech && mech.piloted && mech.missiles > 0
          ? mech
          : player && typeof player.missiles === 'number' && player.missiles > 0
            ? player
            : null;
      if (missileBearer && enemyManager && enemyManager.enemies.length > 0) {
        const lockTarget = this._acquireMissileTarget(
          missileBearer.x,
          missileBearer.y,
          missileBearer.facing,
          enemyManager
        );
        if (lockTarget && Math.hypot(lockTarget.x - missileBearer.x, lockTarget.y - missileBearer.y) < 28) {
          this.lockReticle.visible = true;
          const retZ = lockTarget.type === 'spider' ? -0.1 : 0.24;
          this.lockReticle.position.set(lockTarget.x, lockTarget.y, retZ);
          this.lockReticle.material.rotation += dt * 2.2;
          const pulse = 1.55 + Math.sin(performance.now() * 0.01) * 0.14;
          this.lockReticle.scale.set(pulse, pulse, 1);
        } else {
          this.lockReticle.visible = false;
        }
      } else {
        this.lockReticle.visible = false;
      }
    }

    // 0. Update Homing Mech Missiles (tight proportional guidance + auto re-lock)
    for (const m of this.missiles) {
      if (!m.active) continue;
      m.life -= dt;
      m.age += dt;

      if (!m.target || !m.target.alive) {
        m.target = this._acquireMissileTarget(m.x, m.y, Math.sign(m.vx) || 1, enemyManager);
      }

      if (m.target && m.target.alive) {
        const desiredAng = Math.atan2(m.target.y - m.y, m.target.x - m.x);
        const curAng = Math.atan2(m.vy, m.vx);
        let diff = desiredAng - curAng;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxTurn = 12.5 * dt;
        const newAng = curAng + Math.max(-maxTurn, Math.min(maxTurn, diff));
        const spd = Math.min(19.0, Math.hypot(m.vx, m.vy) + 15.0 * dt);
        m.vx = Math.cos(newAng) * spd;
        m.vy = Math.sin(newAng) * spd;
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;

      // Soft corridor ceiling/floor guidance clearance
      if (m.y < bounds.floorY + 0.45) {
        m.y = bounds.floorY + 0.45;
        if (m.vy < 0) m.vy = Math.abs(m.vy) * 0.4;
      } else if (m.y > bounds.ceilingY - 0.45) {
        m.y = bounds.ceilingY - 0.45;
        if (m.vy > 0) m.vy = -Math.abs(m.vy) * 0.4;
      }

      m.mesh.position.set(m.x, m.y, 0.48);
      m.mesh.rotation.z = Math.atan2(m.vy, m.vx);

      // Fiery orange-gold exhaust spark trail
      m.trailTimer -= dt;
      if (m.trailTimer <= 0) {
        m.trailTimer = 0.022;
        this.spawnSparks(
          m.x - Math.cos(m.mesh.rotation.z) * 0.68,
          m.y - Math.sin(m.mesh.rotation.z) * 0.68,
          '#ffaa38',
          2
        );
      }

      let detonate = m.life <= 0 || m.x < bounds.minX || m.x > bounds.maxX;

      if (!detonate) {
        for (const c of level.canisters) {
          if (!c.alive) continue;
          if (Math.hypot(m.x - c.x, m.y - c.y) <= c.radius + 0.75) {
            c.alive = false;
            c.mesh.visible = false;
            c.respawnTimer = 14.0;
            detonate = true;
            break;
          }
        }
      }

      if (!detonate && enemyManager) {
        for (const e of enemyManager.enemies) {
          if (!e.alive) continue;
          if (Math.hypot(m.x - e.x, m.y - e.y) <= e.radius + 0.95) {
            detonate = true;
            break;
          }
        }
      }

      if (detonate) {
        m.active = false;
        m.target = null;
        m.mesh.visible = false;
        this.triggerExplosion(m.x, m.y, 5.8, 130, enemyManager, null, null);
      }
    }

    // 1. Update player / autocannon bolts
    for (const b of this.playerBolts) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      b.mesh.position.set(b.x, b.y, 0.44);

      let hit = false;
      if (b.life <= 0) {
        hit = true;
      } else if (
        b.x < bounds.minX ||
        b.x > bounds.maxX ||
        b.y < bounds.floorY ||
        b.y > bounds.ceilingY
      ) {
        hit = true;
        this.spawnSparks(b.x, b.y, '#5cf2ff', 4);
      }

      // Check explosive canisters
      if (!hit) {
        for (const c of level.canisters) {
          if (!c.alive) continue;
          if (Math.hypot(b.x - c.x, b.y - c.y) <= c.radius + 0.35) {
            hit = true;
            c.hp -= b.damage;
            this.spawnSparks(b.x, b.y, '#ffaa33', 6);
            this.audio?.playHit(true);
            if (c.hp <= 0) {
              c.alive = false;
              c.mesh.visible = false;
              c.respawnTimer = 14.0;
              this.triggerExplosion(c.x, c.y, 5.4, 110, enemyManager, player, mech);
            }
            break;
          }
        }
      }

      // Check enemies
      if (!hit && enemyManager) {
        const struck = enemyManager.hitTest(b.x, b.y, 0.45, b.damage);
        if (struck) {
          hit = true;
          this.spawnSparks(b.x, b.y, '#3bf0ff', 7);
          this.audio?.playHit(true);
          if (struck.killed) {
            this.spawnMiniBlast(struck.x, struck.y);
            this.sceneManager?.addShake(0.28);
          }
        }
      }

      if (hit) {
        b.active = false;
        b.mesh.visible = false;
      }
    }

    // 2. Update enemy bolts
    for (const b of this.enemyBolts) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      b.mesh.position.set(b.x, b.y, 0.42);

      let hit = false;
      if (b.life <= 0) {
        hit = true;
      } else if (
        b.x < bounds.minX ||
        b.x > bounds.maxX ||
        b.y < bounds.floorY ||
        b.y > bounds.ceilingY
      ) {
        hit = true;
        this.spawnSparks(b.x, b.y, '#ff4d6d', 4);
      }

      // Check platform occlusion & Stage 1 Barricade Cover (barricades block enemy laser fire too!)
      if (!hit) {
        for (const p of level.platforms) {
          if (
            Math.abs(b.x - p.x) < p.w * 0.5 &&
            Math.abs(b.y - p.y) < p.h * 0.5
          ) {
            hit = true;
            this.spawnSparks(b.x, b.y, '#ff4d6d', 4);
            break;
          }
        }
      }
      if (!hit && Array.isArray(level.obstacles)) {
        for (const o of level.obstacles) {
          if (!o.alive || o.type !== 'barricade') continue;
          if (Math.abs(b.x - o.x) < o.halfW && Math.abs(b.y - o.y) < o.halfH) {
            hit = true;
            this.spawnSparks(b.x, b.y, '#ff9944', 5);
            break;
          }
        }
      }

      // Check piloted Mech or Player hit
      if (!hit && mech && mech.piloted && mech.armor > 0) {
        if (
          Math.abs(b.x - mech.x) < mech.halfW + 0.25 &&
          Math.abs(b.y - mech.y) < mech.halfH + 0.2
        ) {
          hit = true;
          if (mech.takeDamage(b.damage)) {
            this.spawnSparks(b.x, b.y, '#ffaa33', 8);
            this.sceneManager?.addShake(0.26);
          }
        }
      } else if (!hit && player.health > 0 && !(mech && mech.piloted)) {
        if (
          Math.abs(b.x - player.x) < player.halfW + 0.25 &&
          Math.abs(b.y - player.y) < player.halfH + 0.15
        ) {
          hit = true;
          if (player.takeDamage(b.damage)) {
            this.spawnSparks(b.x, b.y, '#ff3355', 10);
            this.sceneManager?.addShake(0.42);
          }
        }
      }

      if (hit) {
        b.active = false;
        b.mesh.visible = false;
      }
    }

    // 3. Update sparks
    for (const s of this.sparks) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vx *= 0.94;
      s.vy *= 0.94;
      const ratio = s.life / s.maxLife;
      s.mat.opacity = ratio;
      s.mesh.position.set(s.x, s.y, s.z);
      const sz = 0.22 + ratio * 0.28;
      s.mesh.scale.set(sz, sz, 1);
    }

    // 4. Update multi-layered sprite explosions
    for (const e of this.explosions) {
      if (!e.active) continue;
      e.life -= dt;
      if (e.life <= 0) {
        e.active = false;
        e.maxLife = 0.45;
        e.mesh.visible = false;
        e.flash.visible = false;
        e.light.intensity = 0;
        continue;
      }
      const progress = 1 - e.life / e.maxLife;
      const ringScale = 0.7 + progress * e.maxRadius;
      e.mesh.scale.set(ringScale, ringScale, 1);
      e.mat.opacity = (1 - progress) * 0.95;

      const flashScale = 2.6 * (1 - progress * 0.55);
      e.flash.scale.set(flashScale, flashScale, 1);
      e.flashMat.opacity = Math.max(0, 1 - progress * 1.6);
      e.light.intensity = (1 - progress) * 7.5;
    }
  }
}
