import * as THREE from 'three';
import { TextureFactory } from './TextureFactory.js';

/**
 * Builds the industrial sci-fi space station corridor matching the concept art:
 * - Brightly lit brushed-steel riveted hull panels, grated floor/ceiling decks, yellow handrails
 * - Thick copper-orange foreground pipe manifolds with steel clamps
 * - Beveled 45-degree bulkhead arches & multi-paned deep-space viewports
 * - Cylindrical glowing cyan Anti-Grav Reversal Shafts with circular emitter rings,
 *   helical swirling energy ribbons, hollow up/down arrows, X-braced crates,
 *   floating debris, and ribbed glowing orange explosive canisters
 * - Side-mounted cyan ("ANTI-GRAV REVERSAL ZONE") and orange ("WARNING: ZERO-G FIELD") signage
 */
export class LevelBuilder {
  constructor(scene, assetLoader) {
    this.scene = scene;
    this.assetLoader = assetLoader;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.bounds = {
      minX: -42,
      maxX: 42,
      floorY: 0,
      ceilingY: 9.8
    };

    /** @type {Array<{x:number, y:number, w:number, h:number, mesh:THREE.Object3D}>} */
    this.platforms = [];

    /** @type {Array<{x:number, width:number, minY:number, maxY:number, upArrow:THREE.Mesh, downArrow:THREE.Mesh, spirals:THREE.Mesh[], particles:THREE.Points, light:THREE.PointLight}>} */
    this.antiGravZones = [];

    /** @type {Array<{x:number, minY:number, maxY:number}>} */
    this.spiderPillars = [];

    /** @type {Array<{mesh:THREE.Object3D, baseY:number, phase:number, speed:number, rotSpeed:THREE.Vector3}>} */
    this.floatingCrates = [];

    /** @type {Array<{id:number, mesh:THREE.Object3D, x:number, y:number, baseY:number, phase:number, radius:number, hp:number, alive:boolean, respawnTimer:number}>} */
    this.canisters = [];

    this._canisterIdCounter = 1;
    this._materials = this._createMaterials();
    this.build();
  }

  _createMaterials() {
    const cautionTex = this._makeCautionTexture();
    cautionTex.wrapS = THREE.RepeatWrapping;
    cautionTex.wrapT = THREE.RepeatWrapping;
    cautionTex.repeat.set(30, 1);

    const floorPBR = TextureFactory.createGratePBR(28, 2);
    const wallPBR = TextureFactory.createSteelPanelPBR(2, 2);
    const cratePBR = TextureFactory.createCratePBR();

    return {
      hullDark: new THREE.MeshStandardMaterial({
        map: wallPBR.map,
        normalMap: wallPBR.normalMap,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughnessMap: wallPBR.roughnessMap,
        color: '#3c4b5e',
        metalness: 0.66,
        roughness: 0.44
      }),
      hullMid: new THREE.MeshStandardMaterial({
        map: wallPBR.map,
        normalMap: wallPBR.normalMap,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughnessMap: wallPBR.roughnessMap,
        color: '#5a6d85',
        metalness: 0.62,
        roughness: 0.4
      }),
      hullLight: new THREE.MeshStandardMaterial({
        map: wallPBR.map,
        normalMap: wallPBR.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: wallPBR.roughnessMap,
        color: '#7c91ab',
        metalness: 0.56,
        roughness: 0.35
      }),
      floorMetal: new THREE.MeshStandardMaterial({
        map: floorPBR.map,
        normalMap: floorPBR.normalMap,
        normalScale: new THREE.Vector2(1.15, 1.15),
        color: '#63768f',
        metalness: 0.65,
        roughness: 0.36
      }),
      cautionTrim: new THREE.MeshStandardMaterial({
        map: cautionTex,
        metalness: 0.25,
        roughness: 0.5
      }),
      copperPipe: new THREE.MeshStandardMaterial({
        color: '#c47435',
        metalness: 0.78,
        roughness: 0.28
      }),
      pipeClamp: new THREE.MeshStandardMaterial({
        color: '#344152',
        metalness: 0.78,
        roughness: 0.34
      }),
      handrail: new THREE.MeshStandardMaterial({
        color: '#e5b842',
        metalness: 0.48,
        roughness: 0.34
      }),
      cyanGlow: new THREE.MeshBasicMaterial({
        color: '#72f8ff'
      }),
      cyanCore: new THREE.MeshBasicMaterial({
        color: '#d4ffff'
      }),
      orangeGlow: new THREE.MeshBasicMaterial({
        color: '#ff9436'
      }),
      crateMat: new THREE.MeshStandardMaterial({
        map: cratePBR.map,
        normalMap: cratePBR.normalMap,
        normalScale: new THREE.Vector2(1.2, 1.2),
        color: '#8295ad',
        metalness: 0.58,
        roughness: 0.4
      }),
      debrisMat: new THREE.MeshStandardMaterial({
        color: '#5c6b7e',
        metalness: 0.55,
        roughness: 0.55
      }),
      canisterCore: new THREE.MeshBasicMaterial({
        color: '#ffaa3b'
      }),
      canisterFrame: new THREE.MeshStandardMaterial({
        color: '#46566b',
        metalness: 0.78,
        roughness: 0.28
      })
    };
  }

  _makeCautionTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1f2630';
    ctx.fillRect(0, 0, 128, 32);
    ctx.fillStyle = '#f5a623';
    for (let x = -32; x < 160; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 32);
      ctx.lineTo(x + 15, 32);
      ctx.lineTo(x + 31, 0);
      ctx.lineTo(x + 16, 0);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _makeSignTexture(line1, line2, accentColor = '#00e5ff', bgTint = 'rgba(8, 22, 36, 0.9)') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 176;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = bgTint;
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 156, 18);
    ctx.fill();

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(14, 14, 484, 148, 16);
    ctx.stroke();

    ctx.font = '800 44px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(line1, 256, 68);

    ctx.font = '700 32px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = accentColor;
    ctx.fillText(line2, 256, 120);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _makeHollowArrowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 160, 160);

    // Glowing hollow block arrow matching the concept art
    ctx.strokeStyle = '#9efcff';
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(0, 229, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(80, 18);
    ctx.lineTo(136, 76);
    ctx.lineTo(104, 76);
    ctx.lineTo(104, 140);
    ctx.lineTo(56, 140);
    ctx.lineTo(56, 76);
    ctx.lineTo(24, 76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  build() {
    const length = this.bounds.maxX - this.bounds.minX + 12;
    const ceilY = this.bounds.ceilingY;

    // 1. Main Grated Metal Floor & Ceiling Walkways
    const floorDeck = new THREE.Mesh(
      new THREE.BoxGeometry(length, 1.1, 5.4),
      this._materials.floorMetal
    );
    floorDeck.position.set(0, -0.55, -0.8);
    floorDeck.receiveShadow = true;
    this.group.add(floorDeck);

    const floorTrim = new THREE.Mesh(
      new THREE.BoxGeometry(length, 0.22, 0.3),
      this._materials.cautionTrim
    );
    floorTrim.position.set(0, -0.14, 1.92);
    this.group.add(floorTrim);

    const ceilingDeck = new THREE.Mesh(
      new THREE.BoxGeometry(length, 1.2, 5.4),
      this._materials.hullMid
    );
    ceilingDeck.position.set(0, ceilY + 0.6, -0.8);
    ceilingDeck.receiveShadow = true;
    this.group.add(ceilingDeck);

    const ceilingTrim = new THREE.Mesh(
      new THREE.BoxGeometry(length, 0.22, 0.3),
      this._materials.cautionTrim
    );
    ceilingTrim.position.set(0, ceilY + 0.14, 1.92);
    this.group.add(ceilingTrim);

    // 2. Thick Copper-Orange Pipe Manifolds (top foreground & bottom foreground, matching concept art!)
    const bigPipeGeo = new THREE.CylinderGeometry(0.24, 0.24, length, 12);
    bigPipeGeo.rotateZ(Math.PI * 0.5);
    const pipePositions = [
      { y: ceilY + 0.95, z: 2.15 },
      { y: ceilY + 1.48, z: 2.15 },
      { y: -1.15, z: 2.15 },
      { y: -1.65, z: 2.15 },
      // Midground rear pipes
      { y: 2.1, z: -3.2 },
      { y: 1.5, z: -3.4 }
    ];
    for (const p of pipePositions) {
      const pipe = new THREE.Mesh(bigPipeGeo, this._materials.copperPipe);
      pipe.position.set(0, p.y, p.z);
      this.group.add(pipe);
    }

    // Steel pipe clamps spaced along the corridor
    for (let x = -38; x <= 38; x += 6) {
      for (const cy of [ceilY + 1.22, -1.4]) {
        const clamp = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.95, 0.65),
          this._materials.pipeClamp
        );
        clamp.position.set(x, cy, 2.15);
        this.group.add(clamp);
      }
    }

    // 3. Yellow-Gold Catwalk Safety Handrails along the rear edge of the floor
    const railBarGeo = new THREE.CylinderGeometry(0.055, 0.055, length, 8);
    railBarGeo.rotateZ(Math.PI * 0.5);
    const topRail = new THREE.Mesh(railBarGeo, this._materials.handrail);
    topRail.position.set(0, 0.95, -2.0);
    this.group.add(topRail);

    const midRail = new THREE.Mesh(railBarGeo, this._materials.handrail);
    midRail.position.set(0, 0.52, -2.0);
    this.group.add(midRail);

    const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.98, 6);
    for (let x = -40; x <= 40; x += 2.6) {
      const post = new THREE.Mesh(postGeo, this._materials.handrail);
      post.position.set(x, 0.49, -2.0);
      this.group.add(post);
    }

    // 4. High-Detail Illustrated Space Station Corridor Backdrop (tiled seamlessly with mirrored UV)
    const texLoader = new THREE.TextureLoader();
    const bgTex = texLoader.load('/assets/sprites/corridor_bg.jpg');
    bgTex.colorSpace = THREE.SRGBColorSpace;
    bgTex.wrapS = THREE.MirroredRepeatWrapping;
    bgTex.wrapT = THREE.ClampToEdgeWrapping;
    bgTex.repeat.set(4, 1);

    const bgMat = new THREE.MeshBasicMaterial({
      map: bgTex,
      color: '#dce8f5'
    });
    const bgPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(length + 8, ceilY + 2.2),
      bgMat
    );
    bgPlane.position.set(0, ceilY * 0.5, -3.6);
    this.group.add(bgPlane);

    // Subtle overhead cyan light strips along the ceiling bay
    const baySpacing = 12;
    for (let x = -36; x <= 36; x += baySpacing) {
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.1, 0.25),
        this._materials.cyanCore
      );
      lamp.position.set(x, ceilY - 0.06, -1.8);
      this.group.add(lamp);
    }

    // 5. Slim Climbable Support Pillars for Spider-Bots (flush into floor & ceiling decks)
    const spiderPillarXs = [-30, -8.2, 8.2, 30];
    for (const px of spiderPillarXs) {
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, ceilY + 1.4, 0.58),
        this._materials.hullDark
      );
      col.position.set(px, ceilY * 0.5, -1.35);
      col.receiveShadow = true;
      this.group.add(col);

      for (const by of [0.22, ceilY - 0.22]) {
        const collar = new THREE.Mesh(
          new THREE.BoxGeometry(0.86, 0.48, 0.86),
          this._materials.hullMid
        );
        collar.position.set(px, by, -1.35);
        this.group.add(collar);
      }

      this.spiderPillars.push({ x: px, minY: 1.7, maxY: ceilY - 1.8 });
    }

    // 6. Side-mounted Neon Bulkhead Signage flanking the central chamber (clear of pillars!)
    const leftSignTex = this._makeSignTexture(
      'ANTI-GRAV',
      'REVERSAL ZONE',
      '#4df2ff',
      'rgba(6, 26, 44, 0.92)'
    );
    const leftSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.12),
      new THREE.MeshBasicMaterial({ map: leftSignTex, transparent: true })
    );
    leftSign.position.set(-11.4, 5.4, -2.35);
    this.group.add(leftSign);

    const rightSignTex = this._makeSignTexture(
      'WARNING:',
      'ZERO-G FIELD',
      '#ff9f2e',
      'rgba(44, 22, 6, 0.92)'
    );
    const rightSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.3, 1.15),
      new THREE.MeshBasicMaterial({ map: rightSignTex, transparent: true })
    );
    rightSign.position.set(11.4, 5.4, -2.35);
    this.group.add(rightSign);

    // End-cap armored bulkhead doors at minX and maxX
    for (const endX of [this.bounds.minX - 0.8, this.bounds.maxX + 0.8]) {
      const bulkhead = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, ceilY + 2.4, 7.2),
        this._materials.hullDark
      );
      bulkhead.position.set(endX, ceilY * 0.5, -1.4);
      this.group.add(bulkhead);

      const doorLight = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 2.6, 2.2),
        this._materials.orangeGlow
      );
      doorLight.position.set(endX + (endX < 0 ? 0.95 : -0.95), ceilY * 0.5, 0);
      this.group.add(doorLight);
    }

    // 7. Elevated Mid-Air Steel Platforms with Glowing Orange Corner Lights (ample head clearance!)
    const platformDefs = [
      { x: -33, y: 3.6, w: 5.8, h: 0.55 },
      { x: -16.5, y: 6.3, w: 5.4, h: 0.55 },
      { x: -5.4, y: 3.55, w: 4.4, h: 0.55 },
      { x: 5.4, y: 3.55, w: 4.4, h: 0.55 },
      { x: 16.5, y: 6.3, w: 5.4, h: 0.55 },
      { x: 33, y: 3.6, w: 5.8, h: 0.55 }
    ];

    for (const def of platformDefs) {
      const platGroup = new THREE.Group();
      // Offset platform slightly into midground (front edge at Z = +0.20) so Z=0.36+ sprites never clip behind it while jumping up!
      platGroup.position.set(def.x, def.y, -0.85);

      // Thick beveled steel deck
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(def.w, def.h, 2.1),
        this._materials.hullLight
      );
      body.castShadow = true;
      body.receiveShadow = true;
      platGroup.add(body);

      // Dark under-frame trim
      const under = new THREE.Mesh(
        new THREE.BoxGeometry(def.w - 0.25, 0.22, 1.75),
        this._materials.hullDark
      );
      under.position.y = -0.22;
      platGroup.add(under);

      // Glowing orange corner indicator lights on front edge
      for (const sx of [-def.w * 0.42, def.w * 0.42]) {
        const indicator = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.14, 0.12),
          this._materials.orangeGlow
        );
        indicator.position.set(sx, -0.02, 1.06);
        platGroup.add(indicator);
      }

      // Rear mounting struts
      for (const sx of [-def.w * 0.35, def.w * 0.35]) {
        const strut = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.28, 2.2),
          this._materials.hullDark
        );
        strut.position.set(sx, -0.1, -1.8);
        platGroup.add(strut);
      }

      this.group.add(platGroup);
      this.platforms.push({ ...def, mesh: platGroup });
    }

    // 8. Cylindrical Glowing Cyan Anti-Grav Reversal Shafts (Central + Flanking)
    this._buildAntiGravZone(0, 4.6, true);
    this._buildAntiGravZone(-24, 4.0, false);
    this._buildAntiGravZone(24, 4.0, false);
  }

  _buildAntiGravZone(centerX, width, isCentral) {
    const ceilY = this.bounds.ceilingY;
    const radius = width * 0.36;
    const zoneGroup = new THREE.Group();
    zoneGroup.position.set(centerX, 0, 0);
    this.group.add(zoneGroup);

    // Heavy circular steel floor & ceiling emitter pads with bright glowing cyan rims
    for (const ey of [0.05, ceilY - 0.05]) {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.28, radius * 1.38, 0.26, 28),
        this._materials.hullDark
      );
      pad.position.set(0, ey, -0.2);
      zoneGroup.add(pad);

      const glowRing = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 1.05, 0.11, 10, 32),
        this._materials.cyanCore
      );
      glowRing.rotation.x = Math.PI * 0.5;
      glowRing.position.set(0, ey + (ey < 1 ? 0.12 : -0.12), -0.2);
      zoneGroup.add(glowRing);
    }

    // Layered cylindrical glowing cyan vortex beam (balanced opacity so player stays crisp inside!)
    const outerBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.05, radius * 1.05, ceilY - 0.2, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#00d8ff',
        transparent: true,
        opacity: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    outerBeam.position.set(0, ceilY * 0.5, -0.55);
    zoneGroup.add(outerBeam);

    const innerBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, ceilY - 0.2, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#88f4ff',
        transparent: true,
        opacity: 0.11,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    innerBeam.position.set(0, ceilY * 0.5, -0.55);
    zoneGroup.add(innerBeam);

    // Swirling helical cyan vortex rings wrapping up/down the shaft
    const spirals = [];
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius * (0.88 + (i % 2) * 0.18), 0.045, 8, 28),
        new THREE.MeshBasicMaterial({
          color: '#7df6ff',
          transparent: true,
          opacity: 0.58,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      ring.rotation.x = Math.PI * 0.5 + (i % 2 === 0 ? 0.22 : -0.22);
      ring.position.set(0, 0.9 + (i / 6) * (ceilY - 1.8), -0.2);
      ring.userData = { speed: i % 2 === 0 ? 1.5 : -1.35, tilt: ring.rotation.x };
      zoneGroup.add(ring);
      spirals.push(ring);
    }

    // Crisp glowing hollow up/down block-arrows (matching concept art center column!)
    const arrowTex = this._makeHollowArrowTexture();
    const upArrow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.35, 1.35),
      new THREE.MeshBasicMaterial({
        map: arrowTex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    upArrow.position.set(0, ceilY * 0.64, 0.65);
    zoneGroup.add(upArrow);

    const downArrow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.35, 1.35),
      new THREE.MeshBasicMaterial({
        map: arrowTex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    downArrow.rotation.z = Math.PI;
    downArrow.position.set(0, ceilY * 0.36, 0.65);
    zoneGroup.add(downArrow);

    // Swirling anti-grav particles
    const pCount = 56;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * radius * 1.25;
      pPos[i * 3] = Math.cos(ang) * r;
      pPos[i * 3 + 1] = Math.random() * ceilY;
      pPos[i * 3 + 2] = Math.sin(ang) * r - 0.2;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: '#a8fbff',
      size: 0.14,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const particles = new THREE.Points(pGeo, pMat);
    zoneGroup.add(particles);

    // Bright cyan shaft light illuminating surrounding steel panels
    const light = new THREE.PointLight('#3beeff', isCentral ? 4.2 : 2.8, 18, 1.3);
    light.position.set(centerX, ceilY * 0.5, 1.6);
    this.group.add(light);

    // Floating X-braced crates & metallic debris chunks inside the shaft
    const crateConfigs = isCentral
      ? [
          { dx: 1.45, y: 5.5, scale: 0.92 },
          { dx: 1.65, y: 2.3, scale: 0.85 },
          { dx: -1.7, y: 4.0, scale: 0.5, debris: true }
        ]
      : [{ dx: 1.25, y: 4.8, scale: 0.85 }];

    for (const cfg of crateConfigs) {
      const mesh = cfg.debris
        ? new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), this._materials.debrisMat)
        : this.assetLoader.getMesh('crate', () => this._createProceduralCrate());
      mesh.scale.setScalar(cfg.scale);
      mesh.position.set(centerX + cfg.dx, cfg.y, -0.65);
      this.group.add(mesh);
      this.floatingCrates.push({
        mesh,
        baseY: cfg.y,
        phase: Math.random() * Math.PI * 2,
        speed: 0.95 + Math.random() * 0.45,
        rotSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 0.55,
          (Math.random() - 0.5) * 0.75,
          (Math.random() - 0.5) * 0.45
        )
      });
    }

    // Shootable ribbed glowing orange explosive canisters at Z = 0
    const canisterConfigs = isCentral
      ? [
          { dx: -1.35, y: 5.2 },
          { dx: -1.25, y: 2.6 }
        ]
      : [{ dx: -0.9, y: 4.6 }];

    for (const cfg of canisterConfigs) {
      const canMesh = this.assetLoader.getMesh('canister', () => this._createProceduralCanister());
      const worldX = centerX + cfg.dx;
      canMesh.position.set(worldX, cfg.y, 0);
      this.group.add(canMesh);
      this.canisters.push({
        id: this._canisterIdCounter++,
        mesh: canMesh,
        x: worldX,
        y: cfg.y,
        baseY: cfg.y,
        phase: Math.random() * Math.PI * 2,
        radius: 0.65,
        hp: 25,
        alive: true,
        respawnTimer: 0
      });
    }

    this.antiGravZones.push({
      x: centerX,
      width,
      minY: 0,
      maxY: ceilY,
      upArrow,
      downArrow,
      spirals,
      particles,
      light
    });
  }

  _createProceduralCrate() {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), this._materials.crateMat);
    box.castShadow = true;
    g.add(box);
    return g;
  }

  _createProceduralCanister() {
    const g = new THREE.Group();
    // Bright glowing orange plasma core
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.92, 12),
      this._materials.canisterCore
    );
    g.add(core);

    // Metallic end caps
    for (const dy of [-0.5, 0.5]) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.38, 0.18, 12),
        this._materials.canisterFrame
      );
      cap.position.y = dy;
      g.add(cap);
    }

    // 4 protective vertical steel ribs around the glowing core (matching concept art!)
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.96, 0.08),
        this._materials.canisterFrame
      );
      rib.position.set(Math.cos(ang) * 0.34, 0, Math.sin(ang) * 0.34);
      g.add(rib);
    }
    return g;
  }

  isInsideAntiGrav(x) {
    for (const z of this.antiGravZones) {
      if (Math.abs(x - z.x) <= z.width * 0.5) return true;
    }
    return false;
  }

  resetCanisters() {
    for (const c of this.canisters) {
      c.alive = true;
      c.hp = 25;
      c.respawnTimer = 0;
      c.mesh.visible = true;
    }
  }

  update(dt, elapsedTime) {
    const ceilY = this.bounds.ceilingY;

    // Animate anti-grav vortex zones
    for (const zone of this.antiGravZones) {
      zone.upArrow.position.y = ceilY * 0.64 + Math.sin(elapsedTime * 3.0) * 0.28;
      zone.downArrow.position.y = ceilY * 0.36 - Math.sin(elapsedTime * 3.0) * 0.28;

      for (const ring of zone.spirals) {
        let y = ring.position.y + ring.userData.speed * dt;
        if (y > ceilY - 0.5) y = 0.5;
        if (y < 0.5) y = ceilY - 0.5;
        ring.position.y = y;
        ring.rotation.z += dt * 1.4;
      }

      const posAttr = zone.particles.geometry.getAttribute('position');
      for (let i = 0; i < posAttr.count; i++) {
        let py = posAttr.getY(i) + dt * (i % 2 === 0 ? 2.1 : -1.7);
        if (py > ceilY - 0.2) py = 0.2;
        if (py < 0.2) py = ceilY - 0.2;
        const px = posAttr.getX(i);
        const pz = posAttr.getZ(i) + 0.2;
        const ang = dt * 1.2;
        const nx = px * Math.cos(ang) - pz * Math.sin(ang);
        const nz = px * Math.sin(ang) + pz * Math.cos(ang);
        posAttr.setXYZ(i, nx, py, nz - 0.2);
      }
      posAttr.needsUpdate = true;
      zone.light.intensity = 3.6 + Math.sin(elapsedTime * 3.8 + zone.x) * 0.45;
    }

    // Float crates & debris
    for (const c of this.floatingCrates) {
      c.mesh.position.y = c.baseY + Math.sin(elapsedTime * c.speed + c.phase) * 0.52;
      c.mesh.rotation.x += c.rotSpeed.x * dt;
      c.mesh.rotation.y += c.rotSpeed.y * dt;
      c.mesh.rotation.z += c.rotSpeed.z * dt;
    }

    // Float explosive canisters & handle respawns
    for (const c of this.canisters) {
      if (!c.alive) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.alive = true;
          c.hp = 25;
          c.mesh.visible = true;
        }
        continue;
      }
      c.y = c.baseY + Math.sin(elapsedTime * 1.5 + c.phase) * 0.45;
      c.mesh.position.y = c.y;
      c.mesh.rotation.y += dt * 0.9;
      c.mesh.rotation.z = 0.28 + Math.sin(elapsedTime * 1.1 + c.phase) * 0.14;
    }
  }
}
