import * as THREE from 'three';
import { TextureFactory } from './TextureFactory.js';

/**
 * Manages the 3 distinct animated enemy types, sector/wave progression,
 * enemy hit-flashes & mini HP bars, GPU texture cleanup, score tracking,
 * and health/G-DRIVE pickups.
 */
export class EnemyManager {
  constructor(scene, assetLoader, audioManager) {
    this.scene = scene;
    this.assetLoader = assetLoader;
    this.audio = audioManager;

    this.enemies = [];
    this.pickups = [];

    this.wave = 1;
    this.score = 0;
    this.kills = 0;
    this.waveClearTimer = 0;
    this.waveBannerText = '';
    this.waveBannerTimer = 0;

    const texLoader = new THREE.TextureLoader();
    this._textureClones = { drone: [], trooper: [], spider: [] };
    const loadStripTex = (key, url) => {
      const t = texLoader.load(url, (loaded) => {
        for (const clone of this._textureClones[key]) {
          clone.image = loaded.image;
          clone.needsUpdate = true;
        }
      });
      t.colorSpace = THREE.SRGBColorSpace;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.repeat.set(0.25, 1);
      t.offset.set(0, 0);
      return t;
    };

    this._spriteTextures = {
      drone: loadStripTex('drone', '/assets/sprites/drone_hover.png'),
      trooper: loadStripTex('trooper', '/assets/sprites/trooper_walk.png'),
      spider: loadStripTex('spider', '/assets/sprites/spider_crawl.png')
    };

    this._chargeTex = TextureFactory.createStarburstSprite('#ffffff', '#ff3352', 'rgba(255,40,60,0)');

    this._materials = {
      healthGlow: new THREE.MeshBasicMaterial({ color: '#3bf59a' }),
      energyGlow: new THREE.MeshBasicMaterial({ color: '#5ef4ff' }),
      hpBg: new THREE.MeshBasicMaterial({ color: '#0c121c', transparent: true, opacity: 0.8 }),
      hpFill: new THREE.MeshBasicMaterial({ color: '#ff3858' })
    };
  }

  _disposeEnemyVisuals(e) {
    this.scene.remove(e.mesh);
    const tex = e.mesh.userData?.animTex;
    const key = e.mesh.userData?.texKey;
    if (tex && key && this._textureClones[key]) {
      const idx = this._textureClones[key].indexOf(tex);
      if (idx !== -1) this._textureClones[key].splice(idx, 1);
      tex.dispose();
    }
    if (e.hpBarGroup) {
      this.scene.remove(e.hpBarGroup);
    }
  }

  reset(level) {
    for (const e of this.enemies) {
      this._disposeEnemyVisuals(e);
    }
    for (const p of this.pickups) {
      this.scene.remove(p.mesh);
    }
    this.enemies = [];
    this.pickups = [];
    this.wave = 1;
    this.score = 0;
    this.kills = 0;
    this.waveClearTimer = 0;
    this.spawnWave(1, level);
  }

  spawnWave(waveNum, level) {
    this.wave = waveNum;
    this.waveBannerText = `SECTOR WAVE ${String(waveNum).padStart(2, '0')}`;
    this.waveBannerTimer = 2.6;

    const droneCount = 2 + Math.min(4, Math.floor(waveNum * 0.8));
    const trooperCount = 2 + Math.min(3, Math.floor((waveNum + 1) * 0.6));
    const spiderCount = Math.min(level.spiderPillars.length, 1 + Math.floor(waveNum * 0.6));

    // Spawn Hover Drones
    const centralDroneXs = [-6.0, 5.8];
    for (let i = 0; i < droneCount; i++) {
      const x =
        i < centralDroneXs.length
          ? centralDroneXs[i]
          : -28 + (i + 0.5) * (56 / droneCount) + (Math.random() - 0.5) * 4;
      const y = i < centralDroneXs.length ? 4.8 + i * 0.4 : 3.2 + Math.random() * 3.8;
      this._spawnDrone(x, y, waveNum);
    }

    // Spawn Inverted Troopers
    for (let i = 0; i < trooperCount; i++) {
      const onCeiling = i % 2 === 0;
      const x = i === 0 ? 5.2 : (i % 2 === 0 ? 1 : -1) * (14 + Math.random() * 20);
      this._spawnTrooper(x, onCeiling, level, waveNum);
    }

    // Spawn Spider-Bots on the ground floor deck (larger heavy mechanical stalkers!)
    const spiderXs = [-8.5, 8.5, -26, 26];
    for (let i = 0; i < Math.max(2, spiderCount) && i < spiderXs.length; i++) {
      this._spawnSpider(spiderXs[i], level, waveNum);
    }
  }

  _createMiniHpBar() {
    const g = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.14), this._materials.hpBg);
    g.add(bg);
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.08), this._materials.hpFill);
    fill.position.z = 0.01;
    fill.name = 'hpFill';
    g.add(fill);
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  _spawnDrone(x, y, waveNum) {
    const mesh = this.assetLoader.getMesh('drone', () => this._createDroneMesh());
    mesh.position.set(x, y, 0);
    this.scene.add(mesh);

    const hp = 45 + waveNum * 8;
    this.enemies.push({
      type: 'drone',
      mesh,
      hpBarGroup: this._createMiniHpBar(),
      x,
      y,
      baseY: y,
      vx: (Math.random() > 0.5 ? 1 : -1) * 2.8,
      radius: 0.72,
      hp,
      maxHp: hp,
      scoreValue: 150,
      phase: Math.random() * Math.PI * 2,
      animTime: Math.random() * 4,
      fireTimer: 1.2 + Math.random() * 1.6,
      hitFlashTimer: 0,
      alive: true
    });
  }

  _spawnTrooper(x, onCeiling, level, waveNum) {
    const mesh = this.assetLoader.getMesh('trooper', () => this._createTrooperMesh());
    const halfH = 0.85;
    const y = onCeiling ? level.bounds.ceilingY - halfH : level.bounds.floorY + halfH;
    mesh.position.set(x, y, 0);
    if (onCeiling) {
      mesh.rotation.x = Math.PI;
    }
    this.scene.add(mesh);

    const hp = 55 + waveNum * 10;
    this.enemies.push({
      type: 'trooper',
      mesh,
      hpBarGroup: this._createMiniHpBar(),
      x,
      y,
      onCeiling,
      vx: 0,
      facing: -1,
      radius: 0.78,
      hp,
      maxHp: hp,
      scoreValue: 200,
      animDist: Math.random() * 4,
      fireTimer: 1.4 + Math.random() * 1.4,
      hitFlashTimer: 0,
      alive: true
    });
  }

  _spawnSpider(x, level, waveNum) {
    const mesh = this.assetLoader.getMesh('spider', () => this._createSpiderMesh());
    // Larger ground-stalking mechanical spider seated cleanly on the floor deck!
    const y = level.bounds.floorY + 1.05;
    mesh.position.set(x, y, 0.12);
    this.scene.add(mesh);

    const hp = 60 + waveNum * 10;
    this.enemies.push({
      type: 'spider',
      mesh,
      hpBarGroup: this._createMiniHpBar(),
      x,
      y,
      vx: (Math.random() > 0.5 ? 1 : -1) * 3.4,
      radius: 1.0,
      hp,
      maxHp: hp,
      scoreValue: 200,
      animDist: Math.random() * 4,
      fireTimer: 1.1 + Math.random() * 1.2,
      hitFlashTimer: 0,
      alive: true
    });
  }

  _cloneStripTexture(key) {
    const baseTex = this._spriteTextures[key];
    const tex = baseTex.clone();
    tex.repeat.set(0.25, 1);
    tex.offset.set(0, 0);
    if (baseTex.image) {
      tex.image = baseTex.image;
      tex.needsUpdate = true;
    }
    this._textureClones[key].push(tex);
    return tex;
  }

  _createDroneMesh() {
    const g = new THREE.Group();
    const tex = this._cloneStripTexture('drone');
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), mat);
    plane.position.z = 0.1;
    g.add(plane);
    g.userData.animTex = tex;
    g.userData.texKey = 'drone';
    g.userData.spriteMat = mat;

    const chargeSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this._chargeTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    chargeSprite.name = 'chargeFlare';
    chargeSprite.position.set(-0.24, -0.02, 0.24);
    chargeSprite.scale.set(0.95, 0.95, 1);
    chargeSprite.visible = false;
    g.add(chargeSprite);

    return g;
  }

  _createTrooperMesh() {
    const g = new THREE.Group();
    const tex = this._cloneStripTexture('trooper');
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), mat);
    plane.position.set(0, 0.04, 0.1);
    g.add(plane);
    g.userData.animTex = tex;
    g.userData.texKey = 'trooper';
    g.userData.spriteMat = mat;
    return g;
  }

  _createSpiderMesh() {
    const g = new THREE.Group();
    const tex = this._cloneStripTexture('spider');
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), mat);
    plane.position.set(0, 0.14, 0.12);
    g.add(plane);
    g.userData.animTex = tex;
    g.userData.texKey = 'spider';
    g.userData.spriteMat = mat;
    return g;
  }

  _spawnPickup(x, y) {
    const isHealth = Math.random() < 0.65;
    const g = new THREE.Group();
    const mat = isHealth ? this._materials.healthGlow : this._materials.energyGlow;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mat);
    g.add(core);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.04, 8, 16), mat);
    g.add(ring);

    g.position.set(x, Math.max(1.0, Math.min(8.8, y)), 0.25);
    this.scene.add(g);

    this.pickups.push({
      type: isHealth ? 'health' : 'gdrive',
      mesh: g,
      x,
      y: g.position.y,
      vy: 2.2,
      life: 18.0
    });
  }

  hitTest(bx, by, hitRadius, damage) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      if (Math.hypot(bx - e.x, by - e.y) <= e.radius + hitRadius) {
        e.hp -= damage;
        e.hitFlashTimer = 0.09;
        if (e.hp <= 0) {
          this._killEnemy(i);
          return { killed: true, x: e.x, y: e.y };
        }
        return { killed: false, x: e.x, y: e.y };
      }
    }
    return null;
  }

  applyExplosionDamage(cx, cy, radius, damage) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      const dist = Math.hypot(e.x - cx, e.y - cy);
      if (dist <= radius) {
        const falloff = 1 - (dist / radius) * 0.45;
        e.hp -= damage * falloff;
        e.hitFlashTimer = 0.12;
        if (e.hp <= 0) {
          this._killEnemy(i);
        }
      }
    }
  }

  _killEnemy(index) {
    const e = this.enemies[index];
    e.alive = false;
    this._disposeEnemyVisuals(e);
    this.enemies.splice(index, 1);

    this.score += e.scoreValue;
    this.kills += 1;

    if (Math.random() < 0.42) {
      this._spawnPickup(e.x, e.y);
    }
  }

  update(dt, elapsedTime, level, player, weaponSystem, mech = null) {
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
    }

    // Check wave completion
    if (this.enemies.length === 0) {
      if (this.waveClearTimer === 0) {
        this.waveBannerText = `WAVE ${String(this.wave).padStart(2, '0')} CLEARED!`;
        this.waveBannerTimer = 2.0;
      }
      this.waveClearTimer += dt;
      if (this.waveClearTimer >= 2.2) {
        this.waveClearTimer = 0;
        player.heal(20);
        if (mech && mech.isAvailable()) {
          mech.armor = Math.min(mech.maxArmor, mech.armor + 50);
        }
        level.resetCanisters();
        this.spawnWave(this.wave + 1, level);
      }
    }

    const bounds = level.bounds;

    // Update active enemies
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.mesh.userData?.mixer) {
        e.mesh.userData.mixer.update(dt);
      }

      // Hit-flash tint feedback
      const spriteMat = e.mesh.userData?.spriteMat;
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (spriteMat) spriteMat.color.set('#ffffff').multiplyScalar(2.2);
      } else if (spriteMat) {
        spriteMat.color.set('#ffffff');
      }

      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy);

      if (e.type === 'drone') {
        e.x += e.vx * dt;
        if (e.x < bounds.minX + 3 || e.x > bounds.maxX - 3) {
          e.vx *= -1;
        }
        if (Math.abs(dx) > 15) {
          e.vx += Math.sign(dx) * dt * 4.0;
          e.vx = Math.max(-4.2, Math.min(4.2, e.vx));
        }
        e.y = e.baseY + Math.sin(elapsedTime * 2.4 + e.phase) * 0.7;
        e.mesh.position.set(e.x, e.y, 0);
        e.mesh.rotation.y = dx > 0 ? Math.PI : 0;
        e.mesh.rotation.z = -e.vx * 0.045;

        e.animTime += dt * 8.0;
        if (e.mesh.userData?.animTex) {
          e.mesh.userData.animTex.offset.x = (Math.floor(e.animTime) % 4) * 0.25;
        }

        e.fireTimer -= dt;
        const chargeFlare = e.mesh.getObjectByName('chargeFlare');
        if (e.fireTimer <= 0.45 && dist < 20) {
          if (chargeFlare) {
            chargeFlare.visible = true;
            const pulse = 0.7 + (0.45 - Math.max(0, e.fireTimer)) * 1.4;
            chargeFlare.scale.set(pulse, pulse, 1);
          }
        } else if (chargeFlare) {
          chargeFlare.visible = false;
        }
        if (e.fireTimer <= 0 && dist < 20 && player.health > 0) {
          weaponSystem.fireEnemyBolt(e.x, e.y, dx, dy, 12.5, 12);
          this.audio?.playEnemyLaser();
          e.fireTimer = Math.max(1.1, 2.3 - this.wave * 0.1);
        }
      } else if (e.type === 'trooper') {
        e.facing = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) > 12) {
          e.vx = e.facing * 4.4;
        } else if (Math.abs(dx) < 6) {
          e.vx = -e.facing * 3.0;
        } else {
          e.vx *= 0.85;
        }
        e.x = Math.max(bounds.minX + 2, Math.min(bounds.maxX - 2, e.x + e.vx * dt));
        e.mesh.position.set(e.x, e.y, 0);
        e.mesh.rotation.y = e.facing === 1 ? Math.PI : 0;

        if (e.mesh.userData?.animTex) {
          if (Math.abs(e.vx) > 0.35) {
            e.animDist += Math.abs(e.vx) * dt;
            e.mesh.userData.animTex.offset.x = (Math.floor(e.animDist / 1.05) % 4) * 0.25;
          } else {
            e.mesh.userData.animTex.offset.x = 0.25;
          }
        }

        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && dist < 22 && player.health > 0) {
          weaponSystem.fireEnemyBolt(e.x + e.facing * 0.7, e.y, dx, dy * 0.85, 14.0, 14);
          this.audio?.playEnemyLaser();
          e.fireTimer = Math.max(1.0, 2.0 - this.wave * 0.08);
        }
      } else if (e.type === 'spider') {
        // Large ground-stalking Mech Spider patrolling & closing distance on the floor deck!
        const desiredDir = Math.abs(dx) > 5.5 ? Math.sign(dx) : -Math.sign(dx) * 0.4;
        const targetVx = Math.abs(dx) < 24 ? desiredDir * 4.2 : e.vx;
        e.vx += (targetVx - e.vx) * Math.min(1, dt * 3.5);
        e.x += e.vx * dt;
        if (e.x < bounds.minX + 2.5) {
          e.x = bounds.minX + 2.5;
          e.vx = Math.abs(e.vx);
        } else if (e.x > bounds.maxX - 2.5) {
          e.x = bounds.maxX - 2.5;
          e.vx = -Math.abs(e.vx);
        }
        e.y = bounds.floorY + 1.05;
        e.mesh.position.set(e.x, e.y, 0.12);
        // Face red optic eye toward player
        e.mesh.rotation.y = dx >= 0 ? 0 : Math.PI;
        e.mesh.rotation.z = Math.sin(elapsedTime * 9 + e.x) * 0.03;

        // Animate 4-frame arachnid leg scuttling synced to ground crawl speed
        if (e.mesh.userData?.animTex) {
          const crawlSpd = Math.abs(e.vx);
          if (crawlSpd > 0.3) {
            e.animDist += crawlSpd * dt * 2.2;
            e.mesh.userData.animTex.offset.x = (Math.floor(e.animDist) % 4) * 0.25;
          }
        }

        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && dist < 19 && player.health > 0) {
          weaponSystem.fireEnemyBolt(e.x, e.y + 0.15, dx, dy, 13.8, 12);
          this.audio?.playEnemyLaser();
          e.fireTimer = Math.max(0.95, 1.85 - this.wave * 0.08);
        }
      }

      // Update floating mini HP bar (shown once damaged)
      if (e.hpBarGroup) {
        const damaged = e.hp < e.maxHp;
        e.hpBarGroup.visible = damaged;
        if (damaged) {
          const barYOffset = e.type === 'trooper' && e.onCeiling ? -1.15 : 1.05;
          e.hpBarGroup.position.set(e.x, e.y + barYOffset, 0.52);
          const ratio = Math.max(0.02, e.hp / e.maxHp);
          const fill = e.hpBarGroup.getObjectByName('hpFill');
          if (fill) {
            fill.scale.x = ratio;
            fill.position.x = -(1 - ratio) * 0.55;
          }
        }
      }

      // Contact damage (respects piloted Exosuit Mech armor!)
      if (mech && mech.piloted && mech.armor > 0) {
        if (dist < e.radius + 1.05) {
          mech.takeDamage(12 * dt * 4);
        }
      } else if (player.health > 0 && dist < e.radius + 0.65) {
        player.takeDamage(15);
      }
    }

    // Update pickups (settle gently onto floor/platforms outside anti-grav + magnetic pull when close!)
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      p.mesh.rotation.y += dt * 2.8;

      const inZone = level.isInsideAntiGrav(p.x);
      if (inZone) {
        // Gently drift anti-grav pickups toward mid-shaft (y = 4.6) so they stay easily reachable
        p.y += (4.6 - p.y) * Math.min(1, dt * 1.4);
      } else {
        p.vy = Math.max(-10, p.vy - 18 * dt);
        let nextY = p.y + p.vy * dt;

        // Rest on elevated platforms if dropping onto them
        for (const plat of level.platforms) {
          if (Math.abs(p.x - plat.x) < plat.w * 0.5) {
            const topY = plat.y + plat.h * 0.5 + 0.55;
            if (p.vy <= 0 && p.y >= topY - 0.15 && nextY <= topY) {
              nextY = topY;
              p.vy = 0;
            }
          }
        }
        // Rest cleanly on floor deck
        const floorRest = bounds.floorY + 0.65;
        if (nextY <= floorRest) {
          nextY = floorRest;
          p.vy = 0;
        }
        p.y = nextY;
      }

      // Smooth magnetic attraction when player/Mech comes within 4.4 units
      const pdx = player.x - p.x;
      const pdy = player.y - p.y;
      const pDist = Math.hypot(pdx, pdy);
      if (player.health > 0 && pDist < 4.4 && pDist > 0.05) {
        const pull = (1 - pDist / 4.4) * 14.0;
        p.x += (pdx / pDist) * pull * dt;
        p.y += (pdy / pDist) * pull * dt;
      }

      p.mesh.position.set(p.x, p.y + Math.sin(elapsedTime * 3.8 + i) * 0.16, 0.38);

      const pickupRadius = mech && mech.piloted ? 1.85 : 1.3;
      const collected =
        player.health > 0 &&
        Math.hypot(player.x - p.x, player.y - p.mesh.position.y) < pickupRadius;

      if (collected) {
        if (p.type === 'health') {
          player.heal(25);
          if (mech && mech.piloted) {
            mech.armor = Math.min(mech.maxArmor, mech.armor + 45);
          }
        } else {
          player.addGDrive(45);
        }
        this.audio?.playPickup();
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      } else if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }
}
