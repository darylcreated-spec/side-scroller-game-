import * as THREE from 'three';
import { TextureFactory } from './TextureFactory.js';

/**
 * STAGE 1: DESOLATE WASTELAND CONVOY ("SECTOR 00: WASTELAND ASSAULT")
 * Scrolling wasteland highway with obstacles (barricades, energy spike traps, explosive barrels),
 * Enemy Androids, Mechanised Creatures (galloping Robo-Hounds, Wasteland Mech-Spiders, Drones),
 * and the Orbital Spaceport Airlock Gate leading into Stage 2 (Space Station).
 */
export class WastelandStage {
  constructor(scene, audioManager) {
    this.scene = scene;
    this.audio = audioManager;

    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this.bounds = {
      minX: -14,
      maxX: 168,
      floorY: 0,
      ceilingY: 11.2
    };
    this.goalX = 160;

    // Compatible interface with WeaponSystem & HUD minimap
    this.platforms = [];
    this.antiGravZones = [];
    this.canisters = [];
    this.obstacles = [];
    this.enemies = [];
    this.pickups = [];

    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.waveBannerText = 'STAGE 1 // WASTELAND ASSAULT';
    this.waveBannerTimer = 0;
    this.completed = false;

    const texLoader = new THREE.TextureLoader();
    this._textureClones = { hound: [], android: [], spider: [], drone: [] };
    const loadStrip = (key, url) => {
      const t = texLoader.load(url, (loaded) => {
        for (const c of this._textureClones[key]) {
          c.image = loaded.image;
          c.needsUpdate = true;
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

    this._textures = {
      bg: texLoader.load('/assets/sprites/wasteland_bg.jpg'),
      hound: loadStrip('hound', '/assets/sprites/robo_hound.png'),
      android: loadStrip('android', '/assets/sprites/trooper_walk.png'),
      spider: loadStrip('spider', '/assets/sprites/spider_crawl.png'),
      drone: loadStrip('drone', '/assets/sprites/drone_hover.png')
    };
    this._textures.bg.colorSpace = THREE.SRGBColorSpace;
    this._textures.bg.wrapS = THREE.MirroredRepeatWrapping;
    this._textures.bg.wrapT = THREE.ClampToEdgeWrapping;
    this._textures.bg.repeat.set(6, 1);
    this._textures.bg.offset.set(0.45, 0);

    this._materials = {
      road: new THREE.MeshStandardMaterial({
        map: TextureFactory.createGratePBR(52, 2).map,
        normalMap: TextureFactory.createGratePBR(52, 2).normalMap,
        color: '#524943',
        metalness: 0.45,
        roughness: 0.72
      }),
      barricade: new THREE.MeshStandardMaterial({
        color: '#495666',
        metalness: 0.65,
        roughness: 0.48
      }),
      hazardOrange: new THREE.MeshBasicMaterial({ color: '#ff7b29' }),
      hazardRed: new THREE.MeshBasicMaterial({ color: '#ff2e4c' }),
      cyanGlow: new THREE.MeshBasicMaterial({ color: '#5ef4ff' }),
      healthGlow: new THREE.MeshBasicMaterial({ color: '#3bf59a' }),
      hpBg: new THREE.MeshBasicMaterial({ color: '#0c121c', transparent: true, opacity: 0.8 }),
      hpFill: new THREE.MeshBasicMaterial({ color: '#ff3858' }),
      canisterCore: new THREE.MeshBasicMaterial({ color: '#ffaa3b' }),
      canisterFrame: new THREE.MeshStandardMaterial({ color: '#3e4c5e', metalness: 0.75, roughness: 0.3 })
    };

    this._buildEnvironment();
  }

  _buildEnvironment() {
    const length = this.bounds.maxX - this.bounds.minX + 28;
    const centerX = (this.bounds.minX + this.bounds.maxX) * 0.5;

    // 1. Panoramic Painted Twilight Wasteland Backdrop
    const bgPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(length + 18, 15.6),
      new THREE.MeshBasicMaterial({ map: this._textures.bg, color: '#e6e0da' })
    );
    bgPlane.position.set(centerX, 6.0, -3.6);
    this.group.add(bgPlane);

    // 2. Cracked Wasteland Highway Deck
    const road = new THREE.Mesh(
      new THREE.BoxGeometry(length, 1.2, 5.4),
      this._materials.road
    );
    road.position.set(centerX, -0.6, -0.8);
    road.receiveShadow = true;
    this.group.add(road);

    // Roadside glowing amber kilometer markers
    for (let x = -8; x <= this.goalX - 6; x += 14) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 1.4, 0.24),
        this._materials.barricade
      );
      post.position.set(x, 0.7, -2.0);
      this.group.add(post);

      const beacon = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.22, 0.28),
        this._materials.hazardOrange
      );
      beacon.position.set(x, 1.48, -2.0);
      this.group.add(beacon);
    }

    // 3. Spaceport Orbital Airlock Gate at goalX (end of Stage 1 -> enters Stage 2!)
    const gateGroup = new THREE.Group();
    gateGroup.position.set(this.goalX, 0, -0.4);

    for (const gx of [-1.8, 1.8]) {
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 7.2, 2.2),
        this._materials.barricade
      );
      pillar.position.set(gx, 3.6, 0);
      gateGroup.add(pillar);
    }
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 1.3, 2.4),
      this._materials.barricade
    );
    lintel.position.set(0, 7.4, 0);
    gateGroup.add(lintel);

    const portal = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 6.6),
      new THREE.MeshBasicMaterial({
        color: '#00e5ff',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    portal.position.set(0, 3.3, 0.4);
    gateGroup.add(portal);
    this.portalMesh = portal;

    // Gate sign: "ORBITAL AIRLOCK // STAGE 2"
    const sCanvas = document.createElement('canvas');
    sCanvas.width = 512;
    sCanvas.height = 128;
    const sCtx = sCanvas.getContext('2d');
    sCtx.fillStyle = 'rgba(8, 22, 38, 0.94)';
    sCtx.fillRect(6, 6, 500, 116);
    sCtx.strokeStyle = '#00e5ff';
    sCtx.lineWidth = 6;
    sCtx.strokeRect(8, 8, 496, 112);
    sCtx.font = '800 36px "Segoe UI", system-ui, sans-serif';
    sCtx.textAlign = 'center';
    sCtx.fillStyle = '#ffffff';
    sCtx.fillText('ORBITAL AIRLOCK', 256, 54);
    sCtx.font = '700 24px "Segoe UI", system-ui, sans-serif';
    sCtx.fillStyle = '#4df4ff';
    sCtx.fillText('ENTER FOR STAGE 2', 256, 94);
    const sTex = new THREE.CanvasTexture(sCanvas);
    sTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 1.15),
      new THREE.MeshBasicMaterial({ map: sTex, transparent: true })
    );
    sign.position.set(0, 7.4, 1.25);
    gateGroup.add(sign);

    const gateLight = new THREE.PointLight('#00e5ff', 3.5, 16, 1.4);
    gateLight.position.set(0, 4.0, 2.0);
    gateGroup.add(gateLight);
    this.group.add(gateGroup);
  }

  setVisible(visible) {
    this.group.visible = visible;
  }

  isInsideAntiGrav() {
    return false;
  }

  resetCanisters() {
    for (const c of this.canisters) {
      c.alive = true;
      c.hp = 25;
      c.mesh.visible = true;
    }
  }

  _cloneStrip(key) {
    const base = this._textures[key];
    const tex = base.clone();
    tex.repeat.set(0.25, 1);
    tex.offset.set(0, 0);
    if (base.image) {
      tex.image = base.image;
      tex.needsUpdate = true;
    }
    this._textureClones[key].push(tex);
    return tex;
  }

  _clearDynamic() {
    for (const e of this.enemies) {
      this.group.remove(e.mesh);
      if (e.hpBarGroup) this.group.remove(e.hpBarGroup);
      const tex = e.mesh.userData?.animTex;
      const key = e.mesh.userData?.texKey;
      if (tex && key && this._textureClones[key]) {
        const idx = this._textureClones[key].indexOf(tex);
        if (idx !== -1) this._textureClones[key].splice(idx, 1);
        tex.dispose();
      }
    }
    for (const o of this.obstacles) this.group.remove(o.mesh);
    for (const c of this.canisters) this.group.remove(c.mesh);
    for (const p of this.pickups) this.group.remove(p.mesh);

    this.enemies = [];
    this.obstacles = [];
    this.canisters = [];
    this.pickups = [];
  }

  reset() {
    this._clearDynamic();
    this.score = 0;
    this.kills = 0;
    this.completed = false;
    this.waveBannerText = 'STAGE 1 // WASTELAND ASSAULT';
    this.waveBannerTimer = 3.2;

    // 1. Spawn Wasteland Obstacles (destructible barricades + jumpable plasma spike traps)
    const barricadeXs = [24, 54, 86, 118, 142];
    for (const bx of barricadeXs) {
      this._spawnBarricade(bx);
    }
    const spikeXs = [38, 70, 102, 130];
    for (const sx of spikeXs) {
      this._spawnSpikeTrap(sx);
    }

    // 2. Spawn Explosive Fuel Barrels near ambush zones
    const barrelXs = [28, 60, 92, 124, 146];
    for (const cx of barrelXs) {
      this._spawnBarrel(cx);
    }

    // 3. Spawn Enemy Androids & Mechanised Creatures along the highway!
    const houndXs = [18, 44, 76, 108, 136, 150];
    for (const hx of houndXs) this._spawnRoboHound(hx);

    const androidXs = [30, 58, 90, 122, 148];
    for (const ax of androidXs) this._spawnAndroid(ax);

    const spiderXs = [48, 98, 138];
    for (const sx of spiderXs) this._spawnWastelandSpider(sx);

    const droneXs = [36, 78, 116, 152];
    for (const dx of droneXs) this._spawnWastelandDrone(dx, 4.4 + Math.random() * 1.8);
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
    this.group.add(g);
    return g;
  }

  _spawnBarricade(x) {
    const g = new THREE.Group();
    const block = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.65, 2.2), this._materials.barricade);
    block.position.y = 0.825;
    g.add(block);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 2.26), this._materials.hazardOrange);
    stripe.position.y = 1.35;
    g.add(stripe);
    g.position.set(x, 0, 0.1);
    this.group.add(g);
    this.obstacles.push({ type: 'barricade', mesh: g, x, y: 0.85, halfW: 0.72, halfH: 0.85, hp: 55, alive: true });
  }

  _spawnSpikeTrap(x) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 2.0), this._materials.barricade);
    base.position.y = 0.125;
    g.add(base);
    for (let sx = -0.9; sx <= 0.9; sx += 0.45) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 6), this._materials.hazardRed);
      spike.position.set(sx, 0.56, 0);
      g.add(spike);
    }
    g.position.set(x, 0, 0.15);
    this.group.add(g);
    this.obstacles.push({ type: 'spikes', mesh: g, x, y: 0.45, halfW: 1.25, halfH: 0.45, hp: 9999, alive: true });
  }

  _spawnBarrel(x) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.05, 10), this._materials.canisterCore);
    g.add(core);
    for (const dy of [-0.52, 0.52]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.16, 10), this._materials.canisterFrame);
      cap.position.y = dy;
      g.add(cap);
    }
    g.position.set(x, 0.62, 0.15);
    this.group.add(g);
    this.canisters.push({
      mesh: g,
      x,
      y: 0.62,
      radius: 0.7,
      hp: 24,
      alive: true,
      respawnTimer: 9999
    });
  }

  _spawnRoboHound(x) {
    const g = new THREE.Group();
    const tex = this._cloneStrip('hound');
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 2.45), mat);
    plane.position.set(0, 0.35, 0.18);
    g.add(plane);
    g.userData = { animTex: tex, texKey: 'hound', spriteMat: mat };
    g.position.set(x, 0.9, 0.18);
    this.group.add(g);

    this.enemies.push({
      type: 'hound',
      mesh: g,
      hpBarGroup: this._createMiniHpBar(),
      x,
      y: 0.9,
      vx: -5.8,
      vy: 0,
      radius: 0.95,
      hp: 50,
      maxHp: 50,
      scoreValue: 180,
      animDist: Math.random() * 4,
      lungeTimer: 1.2 + Math.random(),
      hitFlashTimer: 0,
      alive: true
    });
  }

  _spawnAndroid(x) {
    const g = new THREE.Group();
    const tex = this._cloneStrip('android');
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 2.05), mat);
    plane.position.set(0, 0.18, 0.16);
    g.add(plane);
    g.userData = { animTex: tex, texKey: 'android', spriteMat: mat };
    g.position.set(x, 0.88, 0.16);
    this.group.add(g);

    this.enemies.push({
      type: 'android',
      mesh: g,
      hpBarGroup: this._createMiniHpBar(),
      x,
      y: 0.88,
      vx: 0,
      facing: -1,
      radius: 0.82,
      hp: 65,
      maxHp: 65,
      scoreValue: 200,
      animDist: 0,
      fireTimer: 1.2 + Math.random(),
      hitFlashTimer: 0,
      alive: true
    });
  }

  _spawnWastelandSpider(x) {
    const g = new THREE.Group();
    const tex = this._cloneStrip('spider');
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), mat);
    plane.position.set(0, 0.16, 0.15);
    g.add(plane);
    g.userData = { animTex: tex, texKey: 'spider', spriteMat: mat };
    g.position.set(x, 1.05, 0.15);
    this.group.add(g);

    this.enemies.push({
      type: 'spider',
      mesh: g,
      hpBarGroup: this._createMiniHpBar(),
      x,
      y: 1.05,
      vx: -3.2,
      radius: 1.0,
      hp: 75,
      maxHp: 75,
      scoreValue: 225,
      animDist: Math.random() * 4,
      fireTimer: 1.3 + Math.random(),
      hitFlashTimer: 0,
      alive: true
    });
  }

  _spawnWastelandDrone(x, y) {
    const g = new THREE.Group();
    const tex = this._cloneStrip('drone');
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.85), mat);
    plane.position.z = 0.15;
    g.add(plane);
    g.userData = { animTex: tex, texKey: 'drone', spriteMat: mat };
    g.position.set(x, y, 0.15);
    this.group.add(g);

    this.enemies.push({
      type: 'drone',
      mesh: g,
      hpBarGroup: this._createMiniHpBar(),
      x,
      y,
      baseY: y,
      vx: -3.0,
      radius: 0.78,
      hp: 55,
      maxHp: 55,
      scoreValue: 160,
      phase: Math.random() * Math.PI * 2,
      animTime: Math.random() * 4,
      fireTimer: 1.4 + Math.random(),
      hitFlashTimer: 0,
      alive: true
    });
  }

  _spawnPickup(x, y) {
    const isHealth = Math.random() < 0.7;
    const g = new THREE.Group();
    const mat = isHealth ? this._materials.healthGlow : this._materials.cyanGlow;
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), mat));
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 8, 16), mat));
    g.position.set(x, Math.max(0.8, y), 0.35);
    this.group.add(g);
    this.pickups.push({ type: isHealth ? 'health' : 'gdrive', mesh: g, x, y: g.position.y, life: 20 });
  }

  hitTest(bx, by, hitRadius, damage) {
    // Allow shooting destructible roadblock barricades!
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (!o.alive || o.type !== 'barricade') continue;
      if (Math.abs(bx - o.x) <= o.halfW + hitRadius && Math.abs(by - o.y) <= o.halfH + hitRadius) {
        o.hp -= damage;
        if (o.hp <= 0) {
          o.alive = false;
          this.group.remove(o.mesh);
          this.obstacles.splice(i, 1);
          this.score += 75;
          return { killed: true, x: o.x, y: o.y };
        }
        return { killed: false, x: bx, y: by };
      }
    }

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
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (!o.alive || o.type !== 'barricade') continue;
      if (Math.hypot(o.x - cx, o.y - cy) <= radius) {
        o.alive = false;
        this.group.remove(o.mesh);
        this.obstacles.splice(i, 1);
      }
    }
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      const dist = Math.hypot(e.x - cx, e.y - cy);
      if (dist <= radius) {
        e.hp -= damage * (1 - (dist / radius) * 0.4);
        e.hitFlashTimer = 0.12;
        if (e.hp <= 0) this._killEnemy(i);
      }
    }
  }

  _killEnemy(index) {
    const e = this.enemies[index];
    e.alive = false;
    this.group.remove(e.mesh);
    if (e.hpBarGroup) this.group.remove(e.hpBarGroup);
    const tex = e.mesh.userData?.animTex;
    const key = e.mesh.userData?.texKey;
    if (tex && key && this._textureClones[key]) {
      const idx = this._textureClones[key].indexOf(tex);
      if (idx !== -1) this._textureClones[key].splice(idx, 1);
      tex.dispose();
    }
    this.enemies.splice(index, 1);
    this.score += e.scoreValue;
    this.kills += 1;
    if (Math.random() < 0.4) this._spawnPickup(e.x, e.y);
  }

  update(dt, elapsedTime, tanker, weaponSystem) {
    if (this.waveBannerTimer > 0) this.waveBannerTimer -= dt;
    if (this.portalMesh) {
      this.portalMesh.material.opacity = 0.28 + Math.sin(elapsedTime * 4) * 0.12;
    }

    // Check reaching Orbital Airlock Gate -> Complete Stage 1!
    if (tanker.x >= this.goalX - 2.6) {
      this.completed = true;
      return;
    }

    // 1. Update Obstacles (Collision + G-DRIVE Ram-Boost smash!)
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (!o.alive) continue;
      const overlapX = Math.abs(tanker.x - o.x) < tanker.halfW * 0.82 + o.halfW;
      const overlapY = tanker.y - tanker.halfH < o.y + o.halfH - 0.1;

      if (overlapX && overlapY) {
        if (o.type === 'barricade' && tanker.boostActive) {
          // Smash straight through barricade with G-DRIVE Ram-Shield!
          o.alive = false;
          this.group.remove(o.mesh);
          this.obstacles.splice(i, 1);
          this.score += 100;
          weaponSystem.spawnMiniBlast(o.x, o.y);
          this.audio?.playExplosion();
        } else if (o.type === 'spikes') {
          tanker.takeDamage(18);
          tanker.vy = Math.max(tanker.vy, 6.0);
        } else if (o.type === 'barricade') {
          // Solid stop + light bump damage
          const pushDir = tanker.x < o.x ? -1 : 1;
          tanker.x = o.x + pushDir * (tanker.halfW * 0.82 + o.halfW + 0.05);
          tanker.vx = pushDir * 2.5;
          tanker.takeDamage(10);
        }
      }
    }

    // 2. Update Wasteland Enemies (only activate when within ~28 units of Tanker)
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) continue;

      const spriteMat = e.mesh.userData?.spriteMat;
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (spriteMat) spriteMat.color.set('#ffffff').multiplyScalar(2.2);
      } else if (spriteMat) {
        spriteMat.color.set('#ffffff');
      }

      const dx = tanker.x - e.x;
      const dy = tanker.y - e.y;
      const dist = Math.hypot(dx, dy);

      if (Math.abs(dx) < 30) {
        if (e.type === 'hound') {
          // Fast galloping mechanised creature that lunges at the Tanker!
          const dir = Math.sign(dx) || -1;
          e.vx += (dir * 6.8 - e.vx) * Math.min(1, dt * 4);
          e.x += e.vx * dt;
          e.lungeTimer -= dt;
          if (e.lungeTimer <= 0 && Math.abs(dx) < 9.5 && e.y <= 0.95) {
            e.vy = 8.4;
            e.lungeTimer = 2.0 + Math.random();
          }
          e.vy -= 24 * dt;
          e.y = Math.max(0.9, e.y + e.vy * dt);
          if (e.y <= 0.9) e.vy = 0;

          e.mesh.position.set(e.x, e.y, 0.18);
          e.mesh.rotation.y = e.vx > 0 ? Math.PI : 0;
          if (e.mesh.userData?.animTex) {
            e.animDist += Math.abs(e.vx) * dt * 2.0;
            e.mesh.userData.animTex.offset.x = (Math.floor(e.animDist) % 4) * 0.25;
          }
        } else if (e.type === 'android') {
          e.facing = dx >= 0 ? 1 : -1;
          if (Math.abs(dx) > 13) e.vx = e.facing * 4.2;
          else if (Math.abs(dx) < 7) e.vx = -e.facing * 2.8;
          else e.vx *= 0.85;
          e.x += e.vx * dt;
          e.mesh.position.set(e.x, e.y, 0.16);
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
          if (e.fireTimer <= 0 && dist < 22 && tanker.health > 0) {
            weaponSystem.fireEnemyBolt(e.x + e.facing * 0.7, e.y + 0.15, dx, dy, 14.5, 14);
            this.audio?.playEnemyLaser();
            e.fireTimer = 1.65;
          }
        } else if (e.type === 'spider') {
          const dir = Math.abs(dx) > 6 ? Math.sign(dx) : -Math.sign(dx) * 0.4;
          e.vx += (dir * 4.0 - e.vx) * Math.min(1, dt * 3.5);
          e.x += e.vx * dt;
          e.mesh.position.set(e.x, e.y, 0.15);
          e.mesh.rotation.y = dx >= 0 ? 0 : Math.PI;
          if (e.mesh.userData?.animTex && Math.abs(e.vx) > 0.3) {
            e.animDist += Math.abs(e.vx) * dt * 2.2;
            e.mesh.userData.animTex.offset.x = (Math.floor(e.animDist) % 4) * 0.25;
          }
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && dist < 20 && tanker.health > 0) {
            weaponSystem.fireEnemyBolt(e.x, e.y + 0.2, dx, dy, 14.0, 14);
            this.audio?.playEnemyLaser();
            e.fireTimer = 1.75;
          }
        } else if (e.type === 'drone') {
          e.vx += (Math.sign(dx) * 3.2 - e.vx) * Math.min(1, dt * 1.6);
          e.x += e.vx * dt;
          e.y = e.baseY + Math.sin(elapsedTime * 2.5 + e.phase) * 0.75;
          e.mesh.position.set(e.x, e.y, 0.15);
          e.mesh.rotation.y = dx > 0 ? Math.PI : 0;
          e.mesh.rotation.z = -e.vx * 0.04;
          e.animTime += dt * 8.0;
          if (e.mesh.userData?.animTex) {
            e.mesh.userData.animTex.offset.x = (Math.floor(e.animTime) % 4) * 0.25;
          }
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && dist < 21 && tanker.health > 0) {
            weaponSystem.fireEnemyBolt(e.x, e.y, dx, dy, 13.0, 12);
            this.audio?.playEnemyLaser();
            e.fireTimer = 1.9;
          }
        }
      }

      // Floating Mini HP Bar
      if (e.hpBarGroup) {
        const damaged = e.hp < e.maxHp;
        e.hpBarGroup.visible = damaged;
        if (damaged) {
          e.hpBarGroup.position.set(e.x, e.y + 1.15, 0.52);
          const ratio = Math.max(0.02, e.hp / e.maxHp);
          const fill = e.hpBarGroup.getObjectByName('hpFill');
          if (fill) {
            fill.scale.x = ratio;
            fill.position.x = -(1 - ratio) * 0.55;
          }
        }
      }

      // Tanker collision: G-DRIVE Ram-Boost obliterates enemies on contact!
      if (dist < e.radius + 1.75) {
        if (tanker.boostActive) {
          weaponSystem.spawnMiniBlast(e.x, e.y);
          this.audio?.playExplosion();
          this._killEnemy(i);
          continue;
        } else {
          tanker.takeDamage(15);
        }
      }
    }

    // 3. Update Pickups with magnetic pull to Tanker
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      p.mesh.rotation.y += dt * 2.8;
      const pdx = tanker.x - p.x;
      const pdy = tanker.y - p.y;
      const pDist = Math.hypot(pdx, pdy);
      if (pDist < 5.2 && pDist > 0.05) {
        const pull = (1 - pDist / 5.2) * 15;
        p.x += (pdx / pDist) * pull * dt;
        p.y += (pdy / pDist) * pull * dt;
      }
      p.mesh.position.set(p.x, p.y + Math.sin(elapsedTime * 3.8 + i) * 0.16, 0.38);

      if (pDist < 2.3) {
        if (p.type === 'health') tanker.heal(35);
        else tanker.addGDrive(45);
        this.audio?.playPickup();
        this.group.remove(p.mesh);
        this.pickups.splice(i, 1);
      } else if (p.life <= 0) {
        this.group.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }
}
