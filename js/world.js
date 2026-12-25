// Alpine Descent — Ultra-Detail 3D World Builder with Procedural PBR & Dynamic Day/Night Cycle
import * as THREE from 'three';
import {
  getMapById,
  getTerrainHeight,
  getTerrainNormal,
  getSurfaceType,
  getMapFeatures,
  getRunCenterX
} from './maps.js';

function createSnowTextures() {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Subtle corduroy + wind-blown micro-ripples
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 4) {
    bCtx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.07)';
    bCtx.fillRect(0, y, size, 2);
  }
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 105 + Math.floor(Math.random() * 65);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);
  // Sparkle glints
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    rCtx.fillStyle = Math.random() > 0.88 ? '#303030' : '#dcdcdc';
    rCtx.fillRect(x, y, 2, 2);
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(22, 95);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(22, 95);

  return { bumpMap, roughnessMap };
}

function createRockTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#626973';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 4 + Math.random() * 20;
    const h = 3 + Math.random() * 14;
    const s = 68 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgba(${s},${s + 2},${s + 6},0.35)`;
    ctx.fillRect(x, y, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createWoodTexture(base = '#6b442a') {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 24) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y, size, 2);
    ctx.fillStyle = 'rgba(255,220,180,0.06)';
    ctx.fillRect(0, y + 2, size, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createGlowSprite(innerHex, outerHex) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.28, outerHex);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true
  });
  return new THREE.Sprite(mat);
}

function lerpColor(out, a, b, t) {
  out.copy(a).lerp(b, t);
  return out;
}

export class AlpineWorld {
  constructor(scene) {
    this.scene = scene;
    this.mapGroup = new THREE.Group();
    this.scene.add(this.mapGroup);

    this.currentMap = null;
    this.sunLight = null;
    this.hemiLight = null;
    this.ambientLight = null;
    this.skyMesh = null;
    this.starPoints = null;
    this.sunSprite = null;
    this.moonSprite = null;
    this.horizonRing = null;

    this.lodgeWindowMats = [];
    this.floodlightObjs = [];

    // Shared procedural textures
    this.textures = {
      snow: null,
      rock: null,
      wood: null,
      bark: null
    };

    // Day/Night cycle state
    this.timeOfDay = 13.5; // 0..24 hours
    this.autoTimeCycle = false;
    this.cycleSpeed = 0.25; // hours per second when auto-cycling

    // Particle systems
    this.snowPoints = null;
    this.snowBaseCount = 1500;
    this.sprayPoints = null;
    this.sprayMax = 360;
    this.sprayPositions = null;
    this.sprayVelocities = null;
    this.sprayLife = null;
    this.sprayCursor = 0;

    this.settings = {
      shadowQuality: 'ultra',
      shadowMapSize: 4096,
      drawDistance: 1.0,
      snowParticles: 1.0
    };

    // Scratch colors for zero-alloc time updates
    this._tmpColor = new THREE.Color();
    this._cDayTop = new THREE.Color(0x1b5ca8);
    this._cDayBot = new THREE.Color(0xcce8ff);
    this._cDuskTop = new THREE.Color(0x3a2a5e);
    this._cDuskBot = new THREE.Color(0xff9c63);
    this._cNightTop = new THREE.Color(0x050a18);
    this._cNightBot = new THREE.Color(0x18294a);
    this._cSunDay = new THREE.Color(0xfff5e0);
    this._cSunDusk = new THREE.Color(0xff994f);
    this._cMoon = new THREE.Color(0xaec8f5);
  }

  _ensureTextures() {
    if (!this.textures.snow) this.textures.snow = createSnowTextures();
    if (!this.textures.rock) this.textures.rock = createRockTexture();
    if (!this.textures.wood) this.textures.wood = createWoodTexture('#6b442a');
    if (!this.textures.bark) this.textures.bark = createWoodTexture('#3f2d1f');
  }

  loadMap(mapId, graphicsSettings = {}) {
    this.settings = { ...this.settings, ...graphicsSettings };
    this._ensureTextures();
    this._clearMap();

    const map = getMapById(mapId);
    this.currentMap = map;
    const features = getMapFeatures(map.id);

    // Default time-of-day tuned per map
    if (map.id === 'nightpark') this.timeOfDay = 22.5;
    else if (map.id === 'alpenglow') this.timeOfDay = 18.1;
    else if (map.id === 'whistler') this.timeOfDay = 11.0;
    else this.timeOfDay = 13.5;

    // Sky, Stars, Sun/Moon & Lighting
    this._buildSkyDome(map);
    this._buildStarfield();
    this._buildCelestialSprites();
    this._buildLighting(map);
    this.scene.fog = new THREE.FogExp2(map.fogColor, map.fogDensity / (this.settings.drawDistance || 1));

    // Distant dramatic alpine peak ring
    this._buildPeakRing(map);

    // Terrain & Environment
    this._buildTerrain(map);
    this._buildCliffs(features.cliffs, map);
    this._buildTrees(features.trees, map);
    this._buildRocks(features.rocks);
    this._buildKickers(features.kickers, map);
    this._buildRails(features.rails);
    this._buildGates(features.gates);
    this._buildChairlift(features.liftTowers);
    this._buildLodge(features.lodgeStart, false);
    this._buildLodge(features.lodgeFinish, true);
    this._buildFinishBanner(map);
    this._buildFloodlights(map);

    // Particles & Atmosphere
    this._buildSunRays();
    this._buildGlacialLake(map);
    this._buildClouds(map);
    this._buildSkiTracks();
    this._buildSnowSystem(map);
    this._buildSprayPool();

    this.applyGraphicsSettings(this.settings);
    this.setTimeOfDay(this.timeOfDay);
  }

  setAutoTimeCycle(enabled) {
    this.autoTimeCycle = Boolean(enabled);
  }

  setTimeOfDay(hours) {
    this.timeOfDay = ((Number(hours) % 24) + 24) % 24;
    if (!this.skyMesh || !this.sunLight || !this.currentMap) return;

    // Sun angle: 6:00 = horizon east, 12:00 = zenith, 18:00 = horizon west
    const angle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(angle); // -1..1
    const sunHoriz = Math.cos(angle);
    const sunDir = new THREE.Vector3(sunHoriz * 0.85, sunElev, -0.45).normalize();
    const moonDir = sunDir.clone().negate();

    // Smooth day/dusk/night weights
    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.08) / 0.45, 0, 1);
    const nightFactor = THREE.MathUtils.clamp((-sunElev + 0.05) / 0.35, 0, 1);
    const duskFactor = Math.max(0, 1 - Math.abs(sunElev - 0.05) / 0.28);

    // Sky gradient colors
    const topCol = lerpColor(this._tmpColor, this._cNightTop, this._cDayTop, dayFactor).clone();
    topCol.lerp(this._cDuskTop, duskFactor * 0.72);
    const botCol = new THREE.Color().copy(this._cNightBot).lerp(this._cDayBot, dayFactor);
    botCol.lerp(this._cDuskBot, duskFactor * 0.85);

    const activeDir = sunElev >= -0.05 ? sunDir : moonDir;
    const activeColor = sunElev >= -0.05
      ? new THREE.Color().copy(this._cSunDusk).lerp(this._cSunDay, THREE.MathUtils.clamp(sunElev / 0.45, 0, 1))
      : this._cMoon;

    const u = this.skyMesh.material.uniforms;
    u.topColor.value.copy(topCol);
    u.bottomColor.value.copy(botCol);
    u.sunDir.value.copy(sunDir);
    u.sunColor.value.copy(activeColor);

    // Fog smoothly tracks horizon
    if (this.scene.fog) {
      this.scene.fog.color.copy(botCol).lerp(topCol, 0.25);
    }

    // Stars fade in at dusk/night
    if (this.starPoints) {
      this.starPoints.material.opacity = THREE.MathUtils.clamp(nightFactor * 0.95 + duskFactor * 0.2, 0, 0.95);
    }

    // Celestial sprites
    if (this.sunSprite) {
      this.sunSprite.userData.dir.copy(sunDir);
      this.sunSprite.visible = sunElev > -0.15;
    }
    if (this.sunRaysGroup) {
      this.sunRaysGroup.visible = sunElev > 0.02;
      const rayOpacity = THREE.MathUtils.clamp(dayFactor * 0.22 + duskFactor * 0.14, 0, 0.26);
      for (const ray of this.sunRaysGroup.children) {
        ray.material.opacity = rayOpacity;
        ray.material.color.copy(activeColor);
      }
    }
    if (this.moonSprite) {
      this.moonSprite.userData.dir.copy(moonDir);
      this.moonSprite.visible = moonDir.y > -0.1;
    }

    // Lighting
    this.sunLight.color.copy(activeColor);
    const baseInt = sunElev >= -0.05
      ? THREE.MathUtils.lerp(0.85, 2.55, dayFactor)
      : 1.05;
    this.sunLight.intensity = baseInt;
    this.sunLight.userData.dir.copy(activeDir);

    if (this.hemiLight) {
      this.hemiLight.color.copy(topCol).lerp(new THREE.Color(0xffffff), 0.35);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.45, 0.9, dayFactor);
    }
    if (this.ambientLight) {
      this.ambientLight.intensity = THREE.MathUtils.lerp(0.38, 0.52, dayFactor);
    }

    // Lodge windows & floodlights brighten at dusk/night
    const lampOn = THREE.MathUtils.clamp(nightFactor + duskFactor * 0.65, 0, 1);
    for (const m of this.lodgeWindowMats) {
      m.emissiveIntensity = 0.25 + lampOn * 1.4;
    }
    for (const fl of this.floodlightObjs) {
      const show = this.currentMap.hasFloodlights || lampOn > 0.35;
      fl.light.intensity = show ? (0.4 + lampOn * 1.8) : 0;
      fl.bulbMat.color.setHex(show ? 0xf0f7ff : 0x556070);
    }
  }

  applyGraphicsSettings(settings = {}) {
    this.settings = { ...this.settings, ...settings };

    if (this.currentMap && this.scene.fog) {
      const dd = Math.max(0.4, Math.min(2.0, this.settings.drawDistance || 1.0));
      this.scene.fog.density = this.currentMap.fogDensity / dd;
    }

    if (this.sunLight) {
      const sq = this.settings.shadowQuality || 'ultra';
      if (sq === 'off') {
        this.sunLight.castShadow = false;
      } else {
        this.sunLight.castShadow = true;
        const size = this.settings.shadowMapSize
          || (sq === 'low' ? 1024 : sq === 'medium' ? 2048 : 4096);
        if (this.sunLight.shadow.mapSize.x !== size) {
          this.sunLight.shadow.mapSize.set(size, size);
          if (this.sunLight.shadow.map) {
            this.sunLight.shadow.map.dispose();
            this.sunLight.shadow.map = null;
          }
        }
      }
    }

    if (this.snowPoints) {
      const mult = Math.max(0, Math.min(2.0, this.settings.snowParticles ?? 1.0));
      this.snowPoints.geometry.setDrawRange(0, Math.floor(this.snowBaseCount * Math.min(1, mult)));
    }
  }

  _clearMap() {
    this.mapGroup.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
    while (this.mapGroup.children.length > 0) {
      this.mapGroup.remove(this.mapGroup.children[0]);
    }
    this.sunLight = null;
    this.hemiLight = null;
    this.ambientLight = null;
    this.skyMesh = null;
    this.starPoints = null;
    this.sunSprite = null;
    this.moonSprite = null;
    this.horizonRing = null;
    this.snowPoints = null;
    this.sprayPoints = null;
    this.lodgeWindowMats = [];
    this.floodlightObjs = [];
  }

  _buildSkyDome(map) {
    const geo = new THREE.SphereGeometry(1900, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(map.skyZenith ?? map.skyColor) },
        bottomColor: { value: new THREE.Color(map.skyHorizon ?? map.fogColor) },
        sunDir: { value: new THREE.Vector3(...map.sunPos).normalize() },
        sunColor: { value: new THREE.Color(map.sunColor) }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 0.92 + 0.1, 0.0, 1.0);
          vec3 col = mix(bottomColor, topColor, pow(h, 0.62));
          float sunDot = max(dot(dir, sunDir), 0.0);
          col += sunColor * pow(sunDot, 140.0) * 1.15;
          col += sunColor * pow(sunDot, 10.0) * 0.24;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyMesh = new THREE.Mesh(geo, mat);
    this.mapGroup.add(this.skyMesh);
  }

  _buildStarfield() {
    const count = 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 1750;
      const y = Math.abs(Math.cos(phi)) * r;
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      positions[i * 3 + 1] = y + 40;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 2.2,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.starPoints = new THREE.Points(geo, mat);
    this.starPoints.frustumCulled = false;
    this.mapGroup.add(this.starPoints);
  }

  _buildCelestialSprites() {
    this.sunSprite = createGlowSprite('rgba(255,250,220,1)', 'rgba(255,190,110,0.45)');
    this.sunSprite.scale.set(240, 240, 1);
    this.sunSprite.userData.dir = new THREE.Vector3(0.5, 0.7, -0.4).normalize();
    this.mapGroup.add(this.sunSprite);

    this.moonSprite = createGlowSprite('rgba(235,245,255,0.95)', 'rgba(150,190,255,0.28)');
    this.moonSprite.scale.set(135, 135, 1);
    this.moonSprite.userData.dir = new THREE.Vector3(-0.5, 0.6, 0.4).normalize();
    this.mapGroup.add(this.moonSprite);
  }

  _buildPeakRing(map) {
    const group = new THREE.Group();
    const peakMat = new THREE.MeshStandardMaterial({
      color: map.id === 'alpenglow' ? 0x8a727e : 0x7e92a8,
      roughness: 0.88,
      metalness: 0.04,
      fog: true
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: map.snowTint,
      roughness: 0.65,
      metalness: 0.05,
      fog: true
    });
    const peakGeo = new THREE.ConeGeometry(210, 460, 18, 4);
    const pPos = peakGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const vx = pPos.getX(i);
      const vy = pPos.getY(i);
      const vz = pPos.getZ(i);
      const ridge = 1 + 0.14 * Math.sin(Math.atan2(vz, vx) * 5 + vy * 0.01);
      pPos.setX(i, vx * ridge);
      pPos.setZ(i, vz * ridge);
    }
    peakGeo.computeVertexNormals();

    const capGeo = new THREE.ConeGeometry(92, 185, 18, 2);

    const ringCount = 18;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2;
      const dist = 1220 + (i % 3) * 140;
      const hScale = 0.78 + ((i * 37) % 10) * 0.08;
      const g = new THREE.Group();
      g.position.set(Math.cos(a) * dist, -120, Math.sin(a) * dist);
      g.scale.set(1.15 + (i % 2) * 0.35, hScale, 1.0 + (i % 3) * 0.25);

      const p = new THREE.Mesh(peakGeo, peakMat);
      p.position.y = 190;
      g.add(p);

      const c = new THREE.Mesh(capGeo, capMat);
      c.position.y = 330;
      g.add(c);

      group.add(g);
    }
    this.horizonRing = group;
    this.mapGroup.add(group);
  }

  _buildLighting(map) {
    this.ambientLight = new THREE.AmbientLight(0xffffff, map.ambientIntensity);
    this.mapGroup.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(map.hemiSky, map.hemiGround, 0.85);
    this.mapGroup.add(this.hemiLight);

    const sun = new THREE.DirectionalLight(map.sunColor, map.sunIntensity);
    sun.position.set(...map.sunPos);
    sun.userData.dir = new THREE.Vector3(...map.sunPos).normalize();
    sun.castShadow = true;
    const initSize = this.settings.shadowMapSize || 4096;
    sun.shadow.mapSize.set(initSize, initSize);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 700;
    const d = 125;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    this.sunLight = sun;
    this.mapGroup.add(sun);
    this.mapGroup.add(sun.target);
  }

  _buildTerrain(map) {
    const width = 260;
    const length = map.length + 120;
    const segX = 180;
    const segZ = 340;

    const geo = new THREE.PlaneGeometry(width, length, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const tint = new THREE.Color(map.snowTint);
    const cGroomed = new THREE.Color(0xf6f9fd).lerp(tint, 0.45);
    const cPowder = new THREE.Color(0xeaf2fa).lerp(tint, 0.55);
    const cIce = new THREE.Color(0xb8dcf5);
    const cRock = new THREE.Color(0x525a64);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i) - map.length / 2 + 20;
      const cx = getRunCenterX(map.id, lz);
      const wx = lx + cx * 0.45;
      const wy = getTerrainHeight(map.id, wx, lz);

      pos.setXYZ(i, wx, wy, lz);

      const surface = getSurfaceType(map.id, wx, lz);
      const n = getTerrainNormal(map.id, wx, lz);

      if (surface === 'rock') tmp.copy(cRock);
      else if (surface === 'ice') tmp.copy(cIce);
      else if (surface === 'powder') tmp.copy(cPowder);
      else tmp.copy(cGroomed);

      const shade = 0.86 + 0.14 * n.y;
      colors[i * 3] = tmp.r * shade;
      colors[i * 3 + 1] = tmp.g * shade;
      colors[i * 3 + 2] = tmp.b * shade;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: this.textures.snow.bumpMap,
      bumpScale: 0.18,
      roughnessMap: this.textures.snow.roughnessMap,
      roughness: map.id === 'nightpark' ? 0.52 : 0.68,
      metalness: 0.06
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.mapGroup.add(mesh);
  }

  _buildCliffs(cliffs, map) {
    const rockMat = new THREE.MeshStandardMaterial({
      color: map.id === 'alpenglow' ? 0x7c6362 : 0x6c7785,
      map: this.textures.rock,
      roughness: 0.9,
      metalness: 0.05
    });
    const baseGeo = new THREE.DodecahedronGeometry(1, 3);

    for (const c of cliffs) {
      const m = new THREE.Mesh(baseGeo, rockMat);
      m.position.set(c.x, c.y + c.scaleY * 0.25, c.z);
      m.scale.set(c.scaleX, c.scaleY, c.scaleZ);
      m.rotation.set(0.15, c.rotY, 0.08);
      m.castShadow = true;
      m.receiveShadow = true;
      this.mapGroup.add(m);
    }
  }

  _buildTrees(trees, map) {
    const trunkMat = new THREE.MeshStandardMaterial({ map: this.textures.bark, roughness: 0.95 });
    const leafColor = map.id === 'nightpark' ? 0x182b24 : map.id === 'whistler' ? 0x1e3f32 : 0x204736;
    const leafMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.82 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: map.snowTint, roughness: 0.68 });

    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 12);
    const cone1 = new THREE.ConeGeometry(2.8, 4.4, 16);
    const cone2 = new THREE.ConeGeometry(2.2, 3.8, 16);
    const cone3 = new THREE.ConeGeometry(1.45, 3.0, 16);
    const capGeo = new THREE.ConeGeometry(1.5, 1.1, 16);

    for (const t of trees) {
      const g = new THREE.Group();
      g.position.set(t.x, t.y - 0.2, t.z);
      g.scale.setScalar(t.scale);
      g.rotation.y = t.rotY;

      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.6;
      trunk.castShadow = true;
      g.add(trunk);

      const c1 = new THREE.Mesh(cone1, leafMat);
      c1.position.y = 4.2;
      c1.castShadow = true;
      c1.receiveShadow = true;
      g.add(c1);

      const c2 = new THREE.Mesh(cone2, leafMat);
      c2.position.y = 6.5;
      c2.castShadow = true;
      g.add(c2);

      const c3 = new THREE.Mesh(cone3, leafMat);
      c3.position.y = 8.4;
      c3.castShadow = true;
      g.add(c3);

      const cap = new THREE.Mesh(capGeo, snowCapMat);
      cap.position.y = 9.35;
      g.add(cap);

      this.mapGroup.add(g);
    }
  }

  _buildRocks(rocks) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x67707a,
      map: this.textures.rock,
      roughness: 0.9
    });
    const geo = new THREE.DodecahedronGeometry(0.95, 3);
    for (const r of rocks) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(r.x, r.y + r.scale * 0.2, r.z);
      m.scale.set(r.scale * 1.15, r.scale * 0.72, r.scale);
      m.rotation.set(r.rotY * 0.4, r.rotY, 0.2);
      m.castShadow = true;
      m.receiveShadow = true;
      this.mapGroup.add(m);
    }
  }

  _buildKickers(kickers, map) {
    const snowMat = new THREE.MeshStandardMaterial({
      color: map.snowTint,
      bumpMap: this.textures.snow.bumpMap,
      bumpScale: 0.12,
      roughness: 0.62
    });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xff5e2b, roughness: 0.45 });

    for (const k of kickers) {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(k.length, 0);
      shape.lineTo(k.length, k.height);
      shape.quadraticCurveTo(k.length * 0.45, k.height * 0.35, 0, 0);

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: k.width,
        bevelEnabled: false
      });
      geo.rotateY(Math.PI / 2);
      geo.translate(-k.width / 2, -0.35, k.length / 2);

      const mesh = new THREE.Mesh(geo, snowMat);
      mesh.position.set(k.x, k.y, k.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.mapGroup.add(mesh);

      const lip = new THREE.Mesh(new THREE.BoxGeometry(k.width, 0.22, 0.45), stripeMat);
      lip.position.set(k.x, k.y + k.height - 0.32, k.z - k.length / 2 + 0.25);
      this.mapGroup.add(lip);
    }
  }

  _buildRails(rails) {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.25, metalness: 0.78 });
    const boxTopMat = new THREE.MeshStandardMaterial({ color: 0x1da1f2, roughness: 0.24, metalness: 0.35 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x2b323b, roughness: 0.5, metalness: 0.75 });

    for (const r of rails) {
      const g = new THREE.Group();
      g.position.set(r.x, r.y, r.z);

      if (r.type === 'box') {
        const box = new THREE.Mesh(new THREE.BoxGeometry(r.width, 0.32, r.length), boxTopMat);
        box.position.y = r.height;
        box.castShadow = true;
        box.receiveShadow = true;
        g.add(box);
      } else {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, r.length, 16), metalMat);
        bar.rotation.x = Math.PI / 2;
        bar.position.y = r.height;
        bar.castShadow = true;
        g.add(bar);
      }

      for (const s of [-r.length * 0.4, 0, r.length * 0.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, r.height + 0.6, 0.18), postMat);
        post.position.set(0, (r.height - 0.2) / 2, s);
        g.add(post);
      }

      this.mapGroup.add(g);
    }
  }

  _buildGates(gates) {
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.08, 3.2, 16);
    const flagGeo = new THREE.PlaneGeometry(0.95, 0.65);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.5, side: THREE.DoubleSide });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d70b8, roughness: 0.5, side: THREE.DoubleSide });

    for (const g of gates) {
      const mat = g.color === 'red' ? redMat : blueMat;
      const half = g.width * 0.5;
      for (const side of [-half, half]) {
        const pole = new THREE.Mesh(poleGeo, mat);
        pole.position.set(g.x + side, g.y + 1.4, g.z);
        pole.castShadow = true;
        this.mapGroup.add(pole);
      }
      const flag = new THREE.Mesh(flagGeo, mat);
      flag.position.set(g.x, g.y + 2.55, g.z);
      this.mapGroup.add(flag);
    }
  }

  _buildChairlift(towers) {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b444f, roughness: 0.45, metalness: 0.72 });
    const cableMat = new THREE.LineBasicMaterial({ color: 0x1c222a });

    const points = [];
    for (const t of towers) {
      const g = new THREE.Group();
      g.position.set(t.x, t.y, t.z);

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 16, 16), steelMat);
      mast.position.y = 7.5;
      mast.castShadow = true;
      g.add(mast);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.6, 0.6), steelMat);
      arm.position.y = 14.5;
      arm.castShadow = true;
      g.add(arm);

      this.mapGroup.add(g);
      points.push(new THREE.Vector3(t.x, t.y + 14.5, t.z));
    }

    if (points.length > 1) {
      for (const off of [-3.2, 3.2]) {
        const linePts = points.map(p => new THREE.Vector3(p.x + off, p.y, p.z));
        const cableGeo = new THREE.BufferGeometry().setFromPoints(linePts);
        this.mapGroup.add(new THREE.Line(cableGeo, cableMat));
      }
    }
  }

  _buildLodge(lodge, isFinish) {
    const g = new THREE.Group();
    g.position.set(lodge.x, lodge.y - 0.5, lodge.z);
    g.rotation.y = lodge.rotY;

    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, roughness: 0.86 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xeef4fa, roughness: 0.7 });
    const winMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xff9f1c,
      emissiveIntensity: 0.7,
      roughness: 0.2
    });
    this.lodgeWindowMats.push(winMat);

    const base = new THREE.Mesh(new THREE.BoxGeometry(isFinish ? 14 : 11, 5.5, 9), woodMat);
    base.position.y = 2.75;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(isFinish ? 11.5 : 9.4, 4.8, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 7.7;
    roof.castShadow = true;
    g.add(roof);

    const win = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 0.25), winMat);
    win.position.set(0, 3.0, -4.52);
    g.add(win);

    this.mapGroup.add(g);
  }

  _buildFinishBanner(map) {
    const fz = -map.length + 18;
    const fx = getRunCenterX(map.id, fz);
    const fy = getTerrainHeight(map.id, fx, fz);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.5 });
    const bannerMat = new THREE.MeshStandardMaterial({
      color: 0xff5e2b,
      emissive: 0x551100,
      roughness: 0.4,
      side: THREE.DoubleSide
    });

    for (const side of [-12, 12]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 9, 16), poleMat);
      p.position.set(fx + side, fy + 4.2, fz);
      this.mapGroup.add(p);
    }

    const banner = new THREE.Mesh(new THREE.PlaneGeometry(24, 2.2), bannerMat);
    banner.position.set(fx, fy + 7.6, fz);
    this.mapGroup.add(banner);
  }

  _buildFloodlights(map) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x27303f, roughness: 0.55, metalness: 0.7 });

    for (let d = 90; d < map.length - 60; d += 140) {
      const z = -d;
      const side = (d / 140) % 2 === 0 ? -1 : 1;
      const x = getRunCenterX(map.id, z) + side * 24;
      const y = getTerrainHeight(map.id, x, z);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 15, 16), poleMat);
      pole.position.set(x, y + 7.5, z);
      this.mapGroup.add(pole);

      const bulbMat = new THREE.MeshBasicMaterial({ color: map.hasFloodlights ? 0xe6f2ff : 0x556070 });
      const head = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 0.8), bulbMat);
      head.position.set(x, y + 15.2, z);
      this.mapGroup.add(head);

      const light = new THREE.PointLight(0xd9ecff, map.hasFloodlights ? 1.5 : 0, 100, 1.5);
      light.position.set(x - side * 1.5, y + 14.5, z);
      this.mapGroup.add(light);

      this.floodlightObjs.push({ light, bulbMat });
    }
  }

  _getSoftCircleTexture() {
    if (this._softCircleTex) return this._softCircleTex;
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    this._softCircleTex = tex;
    return tex;
  }

  _buildSnowSystem(map) {
    const count = this.snowBaseCount;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 140;
      positions[i * 3 + 1] = Math.random() * 60;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: map.id === 'nightpark' ? 0xddeaff : 0xffffff,
      map: this._getSoftCircleTexture(),
      size: map.id === 'whistler' ? 0.52 : 0.38,
      transparent: true,
      opacity: map.id === 'whistler' ? 0.78 : 0.62,
      depthWrite: false
    });

    this.snowPoints = new THREE.Points(geo, mat);
    this.snowPoints.frustumCulled = false;
    this.mapGroup.add(this.snowPoints);
  }

  _buildSprayPool() {
    this.sprayPositions = new Float32Array(this.sprayMax * 3);
    this.sprayVelocities = new Float32Array(this.sprayMax * 3);
    this.sprayLife = new Float32Array(this.sprayMax);

    for (let i = 0; i < this.sprayMax; i++) {
      this.sprayPositions[i * 3 + 1] = -9999;
      this.sprayLife[i] = 0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.sprayPositions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: this._getSoftCircleTexture(),
      size: 0.48,
      transparent: true,
      opacity: 0.38,
      depthWrite: false
    });

    this.sprayPoints = new THREE.Points(geo, mat);
    this.sprayPoints.frustumCulled = false;
    this.mapGroup.add(this.sprayPoints);
  }

  update(dt, skierPos, skierVel, isGrounded, surfaceType) {
    if (this.autoTimeCycle) {
      this.setTimeOfDay(this.timeOfDay + this.cycleSpeed * dt);
    }
    if (!skierPos) return;

    // Keep shadow frustum tightly centered on skier for razor-sharp shadows
    if (this.sunLight && this.sunLight.userData.dir) {
      const dir = this.sunLight.userData.dir;
      this.sunLight.position.set(
        skierPos.x + dir.x * 220,
        skierPos.y + Math.max(40, dir.y * 220),
        skierPos.z + dir.z * 220
      );
      this.sunLight.target.position.copy(skierPos);
      this.sunLight.target.updateMatrixWorld();
    }

    // Center sky, stars, sprites, and distant peaks on skier
    if (this.skyMesh) this.skyMesh.position.copy(skierPos);
    if (this.starPoints) this.starPoints.position.copy(skierPos);
    if (this.horizonRing) this.horizonRing.position.set(skierPos.x, skierPos.y - 120, skierPos.z);

    if (this.sunSprite && this.sunSprite.userData.dir) {
      const d = this.sunSprite.userData.dir;
      this.sunSprite.position.set(skierPos.x + d.x * 1500, skierPos.y + d.y * 1500, skierPos.z + d.z * 1500);
    }
    if (this.moonSprite && this.moonSprite.userData.dir) {
      const d = this.moonSprite.userData.dir;
      this.moonSprite.position.set(skierPos.x + d.x * 1500, skierPos.y + d.y * 1500, skierPos.z + d.z * 1500);
    }

    // Falling snow wrap
    if (this.snowPoints) {
      const arr = this.snowPoints.geometry.attributes.position.array;
      const fallSpeed = this.currentMap?.id === 'whistler' ? 14 : 9.5;
      const driftX = this.currentMap?.id === 'alpenglow' ? 3.5 : 1.8;

      for (let i = 0; i < this.snowBaseCount; i++) {
        const idx = i * 3;
        arr[idx] += driftX * dt;
        arr[idx + 1] -= fallSpeed * dt;
        arr[idx + 2] += 1.2 * dt;

        if (arr[idx + 1] < skierPos.y - 12) {
          arr[idx] = skierPos.x + (Math.random() - 0.5) * 130;
          arr[idx + 1] = skierPos.y + 28 + Math.random() * 24;
          arr[idx + 2] = skierPos.z + (Math.random() - 0.5) * 130;
        }
        if (Math.abs(arr[idx] - skierPos.x) > 75) {
          arr[idx] = skierPos.x + (Math.random() - 0.5) * 130;
        }
        if (Math.abs(arr[idx + 2] - skierPos.z) > 75) {
          arr[idx + 2] = skierPos.z + (Math.random() - 0.5) * 130;
        }
      }
      this.snowPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Sun rays track sun direction
    if (this.sunRaysGroup && this.sunSprite) {
      const d = this.sunSprite.userData.dir;
      this.sunRaysGroup.position.set(skierPos.x + d.x * 950, skierPos.y + d.y * 950, skierPos.z + d.z * 950);
      this.sunRaysGroup.lookAt(skierPos.x, skierPos.y + 8, skierPos.z);
    }

    // Animated glacial lake shimmer + water splash when near/crossing water
    if (this.lakeMesh) {
      this._lakeTime = (this._lakeTime || 0) + dt;
      this.lakeMesh.material.roughness = 0.06 + 0.03 * Math.sin(this._lakeTime * 2.4);
      const dx = skierPos.x - this.lakeMesh.position.x;
      const dz = skierPos.z - this.lakeMesh.position.z;
      const distSq = dx * dx + dz * dz;
      const r = this.lakeMesh.userData.radius || 46;
      if (distSq < r * r && Math.abs(skierPos.y - this.lakeMesh.position.y) < 3.5 && this.sprayPoints) {
        for (let e = 0; e < 8; e++) {
          const i = this.sprayCursor;
          this.sprayCursor = (this.sprayCursor + 1) % this.sprayMax;
          const idx = i * 3;
          this.sprayPositions[idx] = skierPos.x + (Math.random() - 0.5) * 2.2;
          this.sprayPositions[idx + 1] = this.lakeMesh.position.y + 0.2;
          this.sprayPositions[idx + 2] = skierPos.z + (Math.random() - 0.5) * 2.2;
          this.sprayVelocities[idx] = (Math.random() - 0.5) * 7.5;
          this.sprayVelocities[idx + 1] = 4.5 + Math.random() * 5.0;
          this.sprayVelocities[idx + 2] = (Math.random() - 0.5) * 7.5;
          this.sprayLife[i] = 0.65 + Math.random() * 0.35;
        }
      }
    }

    // Drifting clouds
    if (this.cloudsGroup) {
      for (const c of this.cloudsGroup.children) {
        c.position.x += (c.userData.speed || 2.5) * dt;
        if (c.position.x > 650) c.position.x = -650;
      }
    }

    // Real-time carved dual ski tracks
    if (this.trackPoints && isGrounded && skierVel && surfaceType !== 'rock') {
      const spd = Math.hypot(skierVel.x || 0, skierVel.z || 0);
      if (spd > 2.5) {
        const nx = -(skierVel.z || 0) / spd;
        const nz = (skierVel.x || 0) / spd;
        const halfStance = 0.22;
        const yOff = 0.08;
        for (const side of [-1, 1]) {
          const i = this.trackCursor;
          this.trackCursor = (this.trackCursor + 1) % this.trackMax;
          const idx = i * 3;
          this.trackPositions[idx] = skierPos.x + nx * halfStance * side;
          this.trackPositions[idx + 1] = skierPos.y + yOff;
          this.trackPositions[idx + 2] = skierPos.z + nz * halfStance * side;
        }
        this.trackPoints.geometry.attributes.position.needsUpdate = true;
      }
    }

    // Powder spray emission
    if (this.sprayPoints && skierVel) {
      const speed = Math.hypot(skierVel.x || 0, skierVel.z || 0);
      if (isGrounded && speed > 5 && surfaceType !== 'rock') {
        const emitCount = surfaceType === 'powder' ? 6 : 3;
        for (let e = 0; e < emitCount; e++) {
          const i = this.sprayCursor;
          this.sprayCursor = (this.sprayCursor + 1) % this.sprayMax;
          const idx = i * 3;
          this.sprayPositions[idx] = skierPos.x + (Math.random() - 0.5) * 1.1;
          this.sprayPositions[idx + 1] = skierPos.y + 0.25 + Math.random() * 0.35;
          this.sprayPositions[idx + 2] = skierPos.z + (Math.random() - 0.5) * 1.1;

          this.sprayVelocities[idx] = -(skierVel.x || 0) * 0.15 + (Math.random() - 0.5) * 3.8;
          this.sprayVelocities[idx + 1] = 2.2 + Math.random() * 2.8;
          this.sprayVelocities[idx + 2] = -(skierVel.z || 0) * 0.15 + (Math.random() - 0.5) * 3.8;
          this.sprayLife[i] = 0.45 + Math.random() * 0.35;
        }
      }

      for (let i = 0; i < this.sprayMax; i++) {
        if (this.sprayLife[i] > 0) {
          this.sprayLife[i] -= dt;
          const idx = i * 3;
          this.sprayPositions[idx] += this.sprayVelocities[idx] * dt;
          this.sprayPositions[idx + 1] += this.sprayVelocities[idx + 1] * dt;
          this.sprayPositions[idx + 2] += this.sprayVelocities[idx + 2] * dt;
          this.sprayVelocities[idx + 1] -= 9.8 * dt;
          if (this.sprayLife[i] <= 0) {
            this.sprayPositions[idx + 1] = -9999;
          }
        }
      }
      this.sprayPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  _buildSunRays() {
    const group = new THREE.Group();
    const rayGeo = new THREE.ConeGeometry(28, 720, 12, 1, true);
    rayGeo.translate(0, -360, 0);
    rayGeo.rotateX(Math.PI / 2);

    const offsets = [
      { rx: 0, ry: 0, sx: 1.4, sy: 1.4 },
      { rx: 0.14, ry: 0.08, sx: 0.9, sy: 0.9 },
      { rx: -0.12, ry: 0.1, sx: 1.0, sy: 1.0 },
      { rx: 0.08, ry: -0.14, sx: 0.75, sy: 0.75 },
      { rx: -0.15, ry: -0.09, sx: 1.15, sy: 1.15 }
    ];
    for (const o of offsets) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfff0cc,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const beam = new THREE.Mesh(rayGeo, mat);
      beam.rotation.set(o.rx, o.ry, 0);
      beam.scale.set(o.sx, o.sy, 1);
      group.add(beam);
    }
    this.sunRaysGroup = group;
    this.mapGroup.add(group);
  }

  _buildGlacialLake(map) {
    const lz = -Math.round(map.length * 0.72);
    const lx = getRunCenterX(map.id, lz) + 52;
    const ly = getTerrainHeight(map.id, lx, lz) - 0.6;
    const radius = 48;

    const lakeGeo = new THREE.CircleGeometry(radius, 48);
    lakeGeo.rotateX(-Math.PI / 2);
    const lakeMat = new THREE.MeshStandardMaterial({
      color: map.id === 'nightpark' ? 0x102847 : map.id === 'alpenglow' ? 0x3f6d91 : 0x1e7ab3,
      roughness: 0.08,
      metalness: 0.78,
      transparent: true,
      opacity: 0.88
    });
    const lake = new THREE.Mesh(lakeGeo, lakeMat);
    lake.position.set(lx, ly, lz);
    lake.userData.radius = radius;
    lake.receiveShadow = true;
    this.lakeMesh = lake;
    this.mapGroup.add(lake);
  }

  _buildClouds(map) {
    const group = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: map.id === 'alpenglow' ? 0xffcdb2 : map.id === 'nightpark' ? 0x263859 : 0xffffff,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: map.id === 'nightpark' ? 0.35 : 0.78,
      depthWrite: false
    });
    const puffGeo = new THREE.SphereGeometry(1, 14, 10);
    for (let i = 0; i < 16; i++) {
      const cluster = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        m.position.set((p - 1.5) * 26, (p % 2) * 8, (p % 3 - 1) * 14);
        m.scale.set(28 + (p * 7) % 14, 12 + (p * 3) % 6, 20 + (p * 5) % 10);
        cluster.add(m);
      }
      cluster.position.set(
        -550 + ((i * 197) % 1100),
        460 + (i % 4) * 38,
        -150 - (i * 75)
      );
      cluster.userData.speed = 1.8 + (i % 4) * 0.9;
      group.add(cluster);
    }
    this.cloudsGroup = group;
    this.mapGroup.add(group);
  }

  _buildSkiTracks() {
    this.trackMax = 1600;
    this.trackCursor = 0;
    this.trackPositions = new Float32Array(this.trackMax * 3);
    for (let i = 0; i < this.trackMax; i++) {
      this.trackPositions[i * 3 + 1] = -9999;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.trackPositions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x9ab4cc,
      map: this._getSoftCircleTexture(),
      size: 0.42,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this.trackPoints = new THREE.Points(geo, mat);
    this.trackPoints.frustumCulled = false;
    this.mapGroup.add(this.trackPoints);
  }

  dispose() {
    this._clearMap();
    this.scene.remove(this.mapGroup);
  }
}
