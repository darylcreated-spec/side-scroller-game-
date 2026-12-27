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
      maxX: 292,
      floorY: 0,
      ceilingY: 11.2
    };
    this.goalX = 282;

    // Continuous uninterrupted wasteland highway all the way to the Orbital Airlock Gate
    this.pits = [];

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
      barricade: texLoader.load('/assets/sprites/wasteland_barricade.png'),
      hazard: texLoader.load('/assets/sprites/wasteland_hazard.png'),
      barrel: texLoader.load('/assets/sprites/wasteland_barrel.png'),
      megaCannon: texLoader.load('/assets/sprites/wasteland_mega_cannon.png'),
      gunship: texLoader.load('/assets/sprites/wasteland_gunship.png'),
      hound: loadStrip('hound', '/assets/sprites/robo_hound.png'),
      android: loadStrip('android', '/assets/sprites/trooper_walk.png'),
      spider: loadStrip('spider', '/assets/sprites/spider_crawl.png'),
      drone: loadStrip('drone', '/assets/sprites/drone_hover.png')
    };
    // Crop off the bottom 28% of wasteland_bg.jpg (its painted road) so ONLY the twilight sky,
    // orbital ring, ruined towers, crashed cruiser & dunes render on a zero-seam parallax horizon!
    this._textures.bg.colorSpace = THREE.SRGBColorSpace;
    this._textures.bg.wrapS = THREE.ClampToEdgeWrapping;
    this._textures.bg.wrapT = THREE.ClampToEdgeWrapping;
    this._textures.bg.repeat.set(1, 0.72);
    this._textures.bg.offset.set(0, 0.28);
    for (const k of ['barricade', 'hazard', 'barrel', 'megaCannon', 'gunship']) {
      this._textures[k].colorSpace = THREE.SRGBColorSpace;
      this._textures[k].minFilter = THREE.LinearMipmapLinearFilter;
      this._textures[k].magFilter = THREE.LinearFilter;
    }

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

    // 1. Zero-Seam Panoramic Twilight Wasteland Parallax Horizon (tracks camera smoothly — zero mirror seam!)
    this.bgPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 15.6),
      new THREE.MeshBasicMaterial({ map: this._textures.bg, color: '#eadfd5' })
    );
    this.bgPlane.position.set(10, 6.85, -5.2);
    this.group.add(this.bgPlane);

    // Warm desert dust-haze gradient along the rear road edge so the 3D cracked road melts into the dunes
    const hazeCanvas = document.createElement('canvas');
    hazeCanvas.width = 64;
    hazeCanvas.height = 128;
    const hCtx = hazeCanvas.getContext('2d');
    const hGrad = hCtx.createLinearGradient(0, 0, 0, 128);
    hGrad.addColorStop(0, 'rgba(92, 58, 38, 0)');
    hGrad.addColorStop(0.55, 'rgba(84, 52, 34, 0.58)');
    hGrad.addColorStop(1, 'rgba(54, 34, 24, 0.94)');
    hCtx.fillStyle = hGrad;
    hCtx.fillRect(0, 0, 64, 128);
    const hazeTex = new THREE.CanvasTexture(hazeCanvas);
    hazeTex.colorSpace = THREE.SRGBColorSpace;
    const horizonBlend = new THREE.Mesh(
      new THREE.PlaneGeometry(length + 18, 2.4),
      new THREE.MeshBasicMaterial({ map: hazeTex, transparent: true, depthWrite: false })
    );
    horizonBlend.position.set(centerX, 0.9, -3.45);
    this.group.add(horizonBlend);

    // 2. Segmented Cracked Wasteland Asphalt & Sand Highway Deck (warm desert palette matched to dunes!)
    const segments = [];
    let curX = this.bounds.minX - 14;
    for (const pit of this.pits) {
      segments.push({ x1: curX, x2: pit.x1 });
      curX = pit.x2;
    }
    segments.push({ x1: curX, x2: this.bounds.maxX + 14 });

    const sideRockMat = new THREE.MeshStandardMaterial({
      color: '#2b1e19',
      emissive: '#140b08',
      metalness: 0.08,
      roughness: 0.95
    });
    const cliffTrimMat = new THREE.MeshStandardMaterial({
      color: '#4a352a',
      emissive: '#1a0f0a',
      metalness: 0.14,
      roughness: 0.9
    });

    for (const seg of segments) {
      const segW = seg.x2 - seg.x1;
      const segCx = (seg.x1 + seg.x2) * 0.5;
      const roadTex = TextureFactory.createWastelandRoadPBR(Math.max(1, Math.round(segW * 0.14)), 1);
      const topRoadMat = new THREE.MeshStandardMaterial({
        map: roadTex.map,
        normalMap: roadTex.normalMap,
        color: '#cfa98e',
        emissive: '#24150d',
        metalness: 0.08,
        roughness: 0.92
      });

      // Box materials: [+x, -x, +y (top road), -y, +z (front cliff face), -z]
      const roadMats = [cliffTrimMat, cliffTrimMat, topRoadMat, sideRockMat, sideRockMat, sideRockMat];
      const road = new THREE.Mesh(new THREE.BoxGeometry(segW, 1.5, 5.8), roadMats);
      road.position.set(segCx, -0.75, -0.65);
      road.receiveShadow = true;
      this.group.add(road);

      // Dark rocky canyon embankment underneath each highway slab
      const bank = new THREE.Mesh(new THREE.BoxGeometry(segW - 0.6, 3.6, 4.4), sideRockMat);
      bank.position.set(segCx, -3.2, -1.1);
      this.group.add(bank);
    }

    // Visual Chasm Pits: weathered caution lip strips, soft gradient abyss glow & holographic JUMP >>> chevrons
    this._pitBeacons = [];
    const pitCanvas = document.createElement('canvas');
    pitCanvas.width = 128;
    pitCanvas.height = 128;
    const pCtx = pitCanvas.getContext('2d');
    const pGrad = pCtx.createLinearGradient(0, 0, 0, 128);
    pGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    pGrad.addColorStop(0.35, 'rgba(255, 86, 32, 0.25)');
    pGrad.addColorStop(1, 'rgba(255, 130, 42, 0.65)');
    pCtx.fillStyle = pGrad;
    pCtx.fillRect(0, 0, 128, 128);
    const pitTex = new THREE.CanvasTexture(pitCanvas);
    pitTex.colorSpace = THREE.SRGBColorSpace;
    const pitGlowMat = new THREE.MeshBasicMaterial({
      map: pitTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    // Holographic floating "JUMP >>>" chevron sign texture (replaces flat grey boxes!)
    const jCanvas = document.createElement('canvas');
    jCanvas.width = 256;
    jCanvas.height = 96;
    const jCtx = jCanvas.getContext('2d');
    jCtx.clearRect(0, 0, 256, 96);
    jCtx.strokeStyle = '#ff9838';
    jCtx.lineWidth = 4;
    jCtx.strokeRect(8, 10, 240, 76);
    jCtx.fillStyle = 'rgba(28, 14, 8, 0.65)';
    jCtx.fillRect(10, 12, 236, 72);
    jCtx.font = '800 32px "Segoe UI", system-ui, sans-serif';
    jCtx.textAlign = 'center';
    jCtx.fillStyle = '#ffbe44';
    jCtx.fillText('JUMP >>>', 128, 59);
    const jumpSignTex = new THREE.CanvasTexture(jCanvas);
    jumpSignTex.colorSpace = THREE.SRGBColorSpace;

    for (const pit of this.pits) {
      const pw = pit.x2 - pit.x1;
      const pcx = (pit.x1 + pit.x2) * 0.5;

      // Abyss glow rising from the chasm
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(pw + 0.6, 4.2), pitGlowMat);
      glow.position.set(pcx, -1.9, -0.35);
      this.group.add(glow);

      // Subtle weathered amber warning curbs flush with the broken road lips
      for (const edgeX of [pit.x1 - 0.28, pit.x2 + 0.28]) {
        const lip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 5.65), this._materials.hazardOrange);
        lip.position.set(edgeX, -0.05, -0.65);
        this.group.add(lip);
      }

      // Floating holographic JUMP >>> chevron sign ahead of each chasm
      const holoSign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 0.95),
        new THREE.MeshBasicMaterial({
          map: jumpSignTex,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      holoSign.position.set(pit.x1 - 2.6, 2.35, -0.8);
      this.group.add(holoSign);
      this._pitBeacons.push(holoSign);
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

  /**
   * Returns true when world X lies over an open wasteland chasm pit
   * (with a forgiving 0.55-unit edge margin so tires can launch cleanly off the lip).
   */
  isOverPit(x) {
    for (const pit of this.pits) {
      if (x > pit.x1 + 0.55 && x < pit.x2 - 0.55) return true;
    }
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

    // Purposeful Tactical Set-Pieces along the Wasteland Highway:
    // Each Checkpoint pairs an Armored Barricade (cover for Androids & blocks enemy/player fire)
    // with a Volatile Fuel Barrel right beside it (shoot barrel for instant chain-reaction breach!).
    const checkpoints = [28, 72, 122, 174, 224, 264];
    for (const cx of checkpoints) {
      this._spawnBarricade(cx);
      this._spawnBarrel(cx + 2.3); // Chain-reaction breach target right behind barricade!
      this._spawnAndroid(cx + 4.4); // Droid taking tactical cover behind barricade!
    }

    // Suppressible Electrified Plasma Hazard Pylons guarding pit landings & approaches
    // (Jump over them OR shoot them to short-circuit/disable for 3.5 seconds!)
    const pylonXs = [58, 108, 160, 212, 255];
    for (const px of pylonXs) {
      this._spawnSpikeTrap(px);
    }

    // Heavy Siege Mega-Cannon Turret strongholds along the continuous wasteland highway!
    const megaCannonXs = [54, 140, 208, 269];
    for (const mx of megaCannonXs) {
      this._spawnMegaCannon(mx);
    }

    // Heavy Assault Gunship Drones swooping in from above with twin-burst plasma barrages
    const gunshipXs = [40, 92, 152, 198, 246, 275];
    for (const gx of gunshipXs) {
      this._spawnGunship(gx, 4.9 + (gx % 3) * 0.65);
    }

    // Mechanised Creatures & Aerial Scout Drones flanking between checkpoints
    const houndXs = [21, 64, 114, 166, 218, 259];
    for (const hx of houndXs) this._spawnRoboHound(hx);

    const spiderXs = [82, 134, 186, 252];
    for (const sx of spiderXs) this._spawnWastelandSpider(sx);

    const droneXs = [32, 76, 126, 178, 232, 266];
    for (const dx of droneXs) this._spawnWastelandDrone(dx, 4.2 + Math.random() * 1.6);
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
    const mat = new THREE.MeshBasicMaterial({
      map: this._textures.barricade,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide
    });
    const sprite = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.55), mat);
    sprite.position.y = 0.78;
    g.add(sprite);
    g.position.set(x, 0, 0.22);
    this.group.add(g);
    this.obstacles.push({ type: 'barricade', mesh: g, x, y: 0.78, halfW: 1.05, halfH: 0.78, hp: 55, alive: true });
  }

  _spawnSpikeTrap(x) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      map: this._textures.hazard,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide
    });
    const sprite = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.55), mat);
    sprite.position.y = 0.76;
    g.add(sprite);

    // Pulsing crimson shock-field ring above pylon so threat is readable & disables when shot!
    const arcMat = new THREE.MeshBasicMaterial({
      color: '#ff2e4c',
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const arc = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.92, 18), arcMat);
    arc.position.set(0, 1.25, 0.04);
    g.add(arc);

    g.position.set(x, 0, 0.24);
    this.group.add(g);
    this.obstacles.push({
      type: 'spikes',
      mesh: g,
      spriteMat: mat,
      arcMesh: arc,
      x,
      y: 0.76,
      halfW: 0.95,
      halfH: 0.76,
      hp: 9999,
      disabledTimer: 0,
      alive: true
    });
  }

  _spawnBarrel(x) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      map: this._textures.barrel,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide
    });
    const sprite = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.55), mat);
    sprite.position.y = 0.16;
    g.add(sprite);
    g.position.set(x, 0.62, 0.25);
    this.group.add(g);
    this.canisters.push({
      mesh: g,
      x,
      y: 0.62,
      radius: 0.75,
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
      fireTimer: 1.1 + Math.random() * 0.7,
      bounceCooldown: 0,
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
      fireTimer: 0.65 + Math.random() * 0.55,
      bounceCooldown: 0,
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
      fireTimer: 0.75 + Math.random() * 0.6,
      bounceCooldown: 0,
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
      fireTimer: 0.7 + Math.random() * 0.55,
      bounceCooldown: 0,
      hitFlashTimer: 0,
      alive: true
    });
  }

  _spawnMegaCannon(x) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      map: this._textures.megaCannon,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.31), mat);
    plane.position.set(0, 0.04, 0.2);
    g.add(plane);

    // Telegraphed glowing crimson-amber charge-up flare at the siege barrel muzzle
    const chargeTex = TextureFactory.createStarburstSprite('#ffffff', '#ff3b30', 'rgba(255,40,20,0)');
    const chargeSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: chargeTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    chargeSprite.position.set(-1.65, 0.85, 0.26);
    chargeSprite.scale.set(0.1, 0.1, 1);
    chargeSprite.visible = false;
    g.add(chargeSprite);

    g.userData = { spriteMat: mat, spriteMesh: plane, chargeSprite };
    g.position.set(x, 1.15, 0.2);
    this.group.add(g);

    this.enemies.push({
      type: 'megaCannon',
      mesh: g,
      hpBarGroup: this._createMiniHpBar(),
      x,
      y: 1.15,
      vx: 0,
      radius: 1.45,
      hp: 165,
      maxHp: 165,
      scoreValue: 400,
      fireTimer: 1.5 + Math.random() * 0.5,
      chargeTimer: 0,
      recoil: 0,
      bounceCooldown: 0,
      hitFlashTimer: 0,
      alive: true
    });
  }

  _spawnGunship(x, y) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      map: this._textures.gunship,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.6), mat);
    plane.position.z = 0.22;
    g.add(plane);

    // Pulsing VTOL thruster glow beneath the gunship
    const glowTex = TextureFactory.createGlowSprite();
    const vtolGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#ff6e38',
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    vtolGlow.position.set(0.15, -0.78, 0.18);
    vtolGlow.scale.set(1.5, 0.65, 1);
    g.add(vtolGlow);

    g.userData = { spriteMat: mat, vtolGlow };
    g.position.set(x, y, 0.22);
    this.group.add(g);

    this.enemies.push({
      type: 'gunship',
      mesh: g,
      hpBarGroup: this._createMiniHpBar(),
      x,
      y,
      baseY: y,
      vx: -4.2,
      radius: 1.12,
      hp: 95,
      maxHp: 95,
      scoreValue: 260,
      phase: Math.random() * Math.PI * 2,
      fireTimer: 0.9 + Math.random() * 0.5,
      burstLeft: 0,
      burstDelay: 0,
      bounceCooldown: 0,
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
    // Allow shooting destructible barricades AND suppressing/short-circuiting plasma hazard pylons!
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (!o.alive) continue;
      if (Math.abs(bx - o.x) <= o.halfW + hitRadius && Math.abs(by - o.y) <= o.halfH + hitRadius) {
        if (o.type === 'barricade') {
          o.hp -= damage;
          if (o.hp <= 0) {
            o.alive = false;
            this.group.remove(o.mesh);
            this.obstacles.splice(i, 1);
            this.score += 100;
            return { killed: true, x: o.x, y: o.y };
          }
          return { killed: false, x: bx, y: by };
        } else if (o.type === 'spikes') {
          // Shooting a Plasma Hazard Pylon shorts it out for 3.5s so you can cruise safely over it!
          o.disabledTimer = 3.5;
          return { killed: false, x: bx, y: by };
        }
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
    // Smooth slow-parallax panoramic horizon pan (zero seams across the entire 282-unit highway!)
    if (this.bgPlane) {
      const progress = Math.max(0, Math.min(1, tanker.x / this.goalX));
      this.bgPlane.position.x = tanker.x + 2.4 + (0.5 - progress) * 14;
    }

    if (this._pitBeacons) {
      for (const sign of this._pitBeacons) {
        sign.material.opacity = 0.58 + Math.sin(elapsedTime * 7.5) * 0.32;
        sign.position.y = 2.35 + Math.sin(elapsedTime * 4) * 0.14;
      }
    }

    // Check reaching Orbital Airlock Gate -> Complete Stage 1!
    if (tanker.x >= this.goalX - 2.6) {
      this.completed = true;
      return;
    }

    // 1. Update Obstacles (Cover Barricades + Suppressible Plasma Hazard Pylons)
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (!o.alive) continue;

      if (o.type === 'spikes') {
        if (o.disabledTimer > 0) {
          o.disabledTimer -= dt;
          if (o.arcMesh) o.arcMesh.visible = false;
          if (o.spriteMat) o.spriteMat.color.set('#55606e');
        } else {
          if (o.arcMesh) {
            o.arcMesh.visible = true;
            const s = 0.85 + Math.sin(elapsedTime * 12 + o.x) * 0.22;
            o.arcMesh.scale.set(s, s, 1);
          }
          if (o.spriteMat) o.spriteMat.color.set('#ffffff');
        }
      }

      const overlapX = Math.abs(tanker.x - o.x) < tanker.halfW * 0.8 + o.halfW;
      const overlapY = tanker.y - tanker.halfH < o.y + o.halfH - 0.15;

      if (overlapX && overlapY) {
        if (o.type === 'barricade' && tanker.boostActive) {
          // Smash straight through barricade with G-DRIVE Ram-Shield!
          o.alive = false;
          this.group.remove(o.mesh);
          this.obstacles.splice(i, 1);
          this.score += 100;
          weaponSystem.spawnMiniBlast(o.x, o.y);
          this.audio?.playExplosion();
        } else if (o.type === 'spikes' && o.disabledTimer <= 0) {
          tanker.takeDamage(16);
          tanker.vy = Math.max(tanker.vy, 7.2);
          weaponSystem.spawnSparks(o.x, o.y + 0.5, '#ff3355', 10);
        } else if (o.type === 'barricade') {
          // Solid tactical barricade + ram-damage so player can also chip it down or jump over it
          const pushDir = tanker.x < o.x ? -1 : 1;
          tanker.x = o.x + pushDir * (tanker.halfW * 0.8 + o.halfW + 0.06);
          tanker.vx = pushDir * 3.5;
          tanker.takeDamage(8);
          o.hp -= 18;
          weaponSystem.spawnSparks(o.x, o.y, '#ffaa33', 8);
          if (o.hp <= 0) {
            o.alive = false;
            this.group.remove(o.mesh);
            this.obstacles.splice(i, 1);
            this.score += 100;
            weaponSystem.spawnMiniBlast(o.x, o.y);
            this.audio?.playExplosion();
          }
        }
      }
    }

    const hitsBarricade = (nx, radius) => {
      for (const o of this.obstacles) {
        if (o.alive && o.type === 'barricade' && Math.abs(nx - o.x) < o.halfW + radius) {
          return true;
        }
      }
      return false;
    };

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
      if (e.bounceCooldown > 0) e.bounceCooldown -= dt;

      if (Math.abs(dx) < 32) {
        if (e.type === 'hound') {
          // Fast galloping mechanised creature that lunges & spits short-range plasma bolts!
          const dir = Math.sign(dx) || -1;
          e.vx += (dir * 6.8 - e.vx) * Math.min(1, dt * 4);
          const nextHx = e.x + e.vx * dt;
          if ((!this.isOverPit(nextHx) && !hitsBarricade(nextHx, 0.7)) || e.y > 1.35) {
            e.x = nextHx;
          } else {
            e.vx = 0;
          }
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

          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && dist > 6.5 && dist < 24 && tanker.health > 0) {
            const fx = e.x + dir * 0.85;
            const fy = e.y + 0.35;
            weaponSystem.fireEnemyBolt(fx, fy, dx, dy, 14.5, 11);
            weaponSystem.spawnSparks(fx, fy, '#ff4d6d', 4);
            this.audio?.playEnemyLaser();
            e.fireTimer = 1.9 + Math.random() * 0.6;
          }
        } else if (e.type === 'android') {
          e.facing = dx >= 0 ? 1 : -1;
          if (Math.abs(dx) > 14) e.vx = e.facing * 4.2;
          else if (Math.abs(dx) < 7) e.vx = -e.facing * 2.8;
          else e.vx *= 0.85;
          const nextAx = e.x + e.vx * dt;
          if (!this.isOverPit(nextAx) && !hitsBarricade(nextAx, 0.65)) e.x = nextAx;
          else e.vx = 0;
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
          if (e.fireTimer <= 0 && dist < 26 && tanker.health > 0) {
            const fx = e.x + e.facing * 0.75;
            const fy = e.y + 0.25;
            weaponSystem.fireEnemyBolt(fx, fy, dx, dy, 15.5, 13);
            weaponSystem.spawnSparks(fx, fy, '#ff4d6d', 5);
            this.audio?.playEnemyLaser();
            e.fireTimer = 1.35 + Math.random() * 0.35;
          }
        } else if (e.type === 'spider') {
          const dir = Math.abs(dx) > 6 ? Math.sign(dx) : -Math.sign(dx) * 0.4;
          e.vx += (dir * 4.0 - e.vx) * Math.min(1, dt * 3.5);
          const nextSx = e.x + e.vx * dt;
          if (!this.isOverPit(nextSx) && !hitsBarricade(nextSx, 0.75)) e.x = nextSx;
          else e.vx = 0;
          e.mesh.position.set(e.x, e.y, 0.15);
          e.mesh.rotation.y = dx >= 0 ? 0 : Math.PI;
          if (e.mesh.userData?.animTex && Math.abs(e.vx) > 0.3) {
            e.animDist += Math.abs(e.vx) * dt * 2.2;
            e.mesh.userData.animTex.offset.x = (Math.floor(e.animDist) % 4) * 0.25;
          }
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && dist < 25 && tanker.health > 0) {
            const fx = e.x;
            const fy = e.y + 0.25;
            weaponSystem.fireEnemyBolt(fx, fy, dx, dy, 14.5, 13);
            weaponSystem.spawnSparks(fx, fy, '#ff4d6d', 5);
            this.audio?.playEnemyLaser();
            e.fireTimer = 1.45 + Math.random() * 0.35;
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
          if (e.fireTimer <= 0 && dist < 26 && tanker.health > 0) {
            weaponSystem.fireEnemyBolt(e.x, e.y, dx, dy, 14.0, 12);
            weaponSystem.spawnSparks(e.x, e.y, '#ff4d6d', 5);
            this.audio?.playEnemyLaser();
            e.fireTimer = 1.5 + Math.random() * 0.4;
          }
        } else if (e.type === 'megaCannon') {
          // Imposing fortified siege turret: telegraphs a bright crimson charge-up, then fires a 3-bolt siege barrage!
          const facingSign = dx <= 0 ? -1 : 1;
          e.mesh.rotation.y = dx <= 0 ? 0 : Math.PI;
          e.recoil += (0 - e.recoil) * Math.min(1, dt * 10);
          if (e.mesh.userData?.spriteMesh) {
            e.mesh.userData.spriteMesh.position.x = e.recoil;
          }

          const chargeSprite = e.mesh.userData?.chargeSprite;
          if (e.chargeTimer > 0) {
            e.chargeTimer -= dt;
            if (chargeSprite) {
              chargeSprite.visible = true;
              const prog = 1 - Math.max(0, e.chargeTimer / 0.55);
              const sc = 0.6 + prog * 1.65;
              chargeSprite.scale.set(sc, sc, 1);
              chargeSprite.material.rotation = elapsedTime * 10;
            }
            if (e.chargeTimer <= 0 && tanker.health > 0) {
              if (chargeSprite) chargeSprite.visible = false;
              const mx = e.x + facingSign * 1.65;
              const my = e.y + 0.85;
              // 3-bolt heavy siege plasma fan (center heavy shell + 2 angled flank bolts)
              weaponSystem.fireEnemyBolt(mx, my, dx, dy, 17.5, 18);
              weaponSystem.fireEnemyBolt(mx, my, dx, dy + 2.4, 15.5, 12);
              weaponSystem.fireEnemyBolt(mx, my, dx, dy - 1.6, 15.5, 12);
              weaponSystem.spawnSparks(mx, my, '#ff6a2b', 10);
              this.audio?.playExplosion();
              e.recoil = 0.35;
              e.fireTimer = 2.4 + Math.random() * 0.5;
            }
          } else {
            if (chargeSprite) chargeSprite.visible = false;
            e.fireTimer -= dt;
            if (e.fireTimer <= 0 && dist < 28 && tanker.health > 0) {
              e.chargeTimer = 0.55;
            }
          }
        } else if (e.type === 'gunship') {
          // Heavy Assault Gunship Drone: swooping strafing runs + rapid 2-round red plasma bursts!
          const desiredX = tanker.x + (dx <= 0 ? 9.5 : -9.5);
          e.vx += (Math.sign(desiredX - e.x) * 5.2 - e.vx) * Math.min(1, dt * 1.8);
          e.x += e.vx * dt;
          e.y = e.baseY + Math.sin(elapsedTime * 2.1 + e.phase) * 0.95;
          e.mesh.position.set(e.x, e.y, 0.22);
          e.mesh.rotation.y = dx <= 0 ? 0 : Math.PI;
          e.mesh.rotation.z = -e.vx * 0.035;
          if (e.mesh.userData?.vtolGlow) {
            e.mesh.userData.vtolGlow.material.opacity = 0.55 + Math.sin(elapsedTime * 24) * 0.22;
          }

          if (e.burstLeft > 0) {
            e.burstDelay -= dt;
            if (e.burstDelay <= 0 && tanker.health > 0) {
              e.burstLeft -= 1;
              e.burstDelay = 0.2;
              const fx = e.x + (dx <= 0 ? -0.9 : 0.9);
              const fy = e.y - 0.3;
              weaponSystem.fireEnemyBolt(fx, fy, dx, dy, 16.0, 13);
              weaponSystem.spawnSparks(fx, fy, '#ff4d6d', 6);
              this.audio?.playEnemyLaser();
            }
          } else {
            e.fireTimer -= dt;
            if (e.fireTimer <= 0 && dist < 27 && tanker.health > 0) {
              e.burstLeft = 2;
              e.burstDelay = 0;
              e.fireTimer = 1.85 + Math.random() * 0.45;
            }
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

      // Hover-Tanker collision:
      // - With RAM SHIELD: obliterates enemy cleanly with zero hull damage.
      // - Normal collision: elastic bounce! Deals ram/bounce damage to enemy AND deals recoil damage to Hover-Tanker.
      if (dist < e.radius + 1.85) {
        if (tanker.boostActive) {
          weaponSystem.spawnMiniBlast(e.x, e.y);
          this.audio?.playExplosion();
          this._killEnemy(i);
          continue;
        } else if (e.bounceCooldown <= 0) {
          e.bounceCooldown = 0.45;
          const pushDir = e.x >= tanker.x ? 1 : -1;
          const impactSpeed = Math.abs(tanker.vx);
          const stomping = tanker.y > e.y + 0.75 && tanker.vy < 0;
          const enemyDmg = stomping ? 42 : impactSpeed > 6 ? 34 : 26;

          // Deal bounce/ram damage to enemy + knock them back!
          e.hp -= enemyDmg;
          e.hitFlashTimer = 0.14;
          e.vx = pushDir * 12.5;
          if (typeof e.vy === 'number') e.vy = 6.2;
          const knockedX = e.x + pushDir * 1.15;
          if (!this.isOverPit(knockedX) || e.type === 'drone') {
            e.x = knockedX;
          }

          // Hover-Tanker bounces back and also takes collision damage
          tanker.vx = -pushDir * 7.2;
          tanker.vy = Math.max(tanker.vy, stomping ? 8.8 : 4.8);
          tanker.takeDamage(12);

          const midX = (tanker.x + e.x) * 0.5;
          const midY = (tanker.y + e.y) * 0.5;
          weaponSystem.spawnSparks(midX, midY, '#ffaa33', 12);
          this.audio?.playHit(true);
          tanker.sceneManager?.addShake(0.32);

          if (e.hp <= 0) {
            weaponSystem.spawnMiniBlast(e.x, e.y);
            this.audio?.playExplosion();
            this._killEnemy(i);
            continue;
          }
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
