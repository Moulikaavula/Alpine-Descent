// Alpine Descent — Deterministic Map Definitions & Terrain Math
// Pure JS module (no external dependencies)

export const MAPS = [
  {
    id: 'matterhorn',
    name: 'Matterhorn Ridge',
    description: 'Bright sunny Swiss Alps with crisp shadows, groomed pistes, slalom gates, and dramatic granite cliffs.',
    difficulty: 'Intermediate',
    length: 1200,
    skyColor: 0x5da9e9,
    skyZenith: 0x1c5da6,
    skyHorizon: 0xcbe8ff,
    fogColor: 0xcde4f7,
    fogDensity: 0.00145,
    sunColor: 0xfff6e0,
    sunIntensity: 2.4,
    sunPos: [180, 260, -140],
    hemiSky: 0x9bd0ff,
    hemiGround: 0x6b7c8e,
    ambientIntensity: 0.45,
    snowTint: 0xf4f8fc,
    hasFloodlights: false
  },
  {
    id: 'whistler',
    name: 'Whistler Powder Bowl',
    description: 'Deep soft powder, dense snow-laden pine forests, cool misty atmosphere, and natural alpine drops.',
    difficulty: 'Advanced',
    length: 1200,
    skyColor: 0x8ea9bd,
    skyZenith: 0x567185,
    skyHorizon: 0xd0dfe8,
    fogColor: 0xc6d5df,
    fogDensity: 0.0024,
    sunColor: 0xe6f0fa,
    sunIntensity: 1.65,
    sunPos: [-160, 210, -120],
    hemiSky: 0xc8d9e6,
    hemiGround: 0x50616e,
    ambientIntensity: 0.62,
    snowTint: 0xeef5fa,
    hasFloodlights: false
  },
  {
    id: 'alpenglow',
    name: 'Alpenglow Backcountry',
    description: 'Golden sunset lighting, dramatic orange and pink sky, steep cliff drops, and massive backcountry kickers.',
    difficulty: 'Expert',
    length: 1250,
    skyColor: 0xd97b5d,
    skyZenith: 0x3b2c5e,
    skyHorizon: 0xffa66b,
    fogColor: 0xdc9376,
    fogDensity: 0.00165,
    sunColor: 0xffb26b,
    sunIntensity: 2.6,
    sunPos: [-280, 95, -520],
    hemiSky: 0xffb8a0,
    hemiGround: 0x4b3b52,
    ambientIntensity: 0.42,
    snowTint: 0xfce7dc,
    hasFloodlights: false
  },
  {
    id: 'nightpark',
    name: 'Night Terrain Park',
    description: 'Moonlit alpine park lit by glowing floodlights, stacked with big-air kickers, grind rails, and half-pipe banks.',
    difficulty: 'Freestyle',
    length: 1150,
    skyColor: 0x0c162d,
    skyZenith: 0x050a18,
    skyHorizon: 0x1c2f54,
    fogColor: 0x101c36,
    fogDensity: 0.0021,
    sunColor: 0xaec8f5,
    sunIntensity: 1.15,
    sunPos: [140, 220, -300],
    hemiSky: 0x3b588c,
    hemiGround: 0x121926,
    ambientIntensity: 0.48,
    snowTint: 0xdde6f7,
    hasFloodlights: true
  }
];

const MAP_LOOKUP = Object.fromEntries(MAPS.map(m => [m.id, m]));
const FEATURE_CACHE = new Map();

export function getMapById(id) {
  return MAP_LOOKUP[id] || MAPS[0];
}

// ---------- Deterministic Noise ----------
function hash2(ix, iz, seed = 0) {
  let n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function valueNoise(x, z, seed = 0) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);

  return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fz;
}

function fbm(x, z, octaves = 4, seed = 0) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, z * freq, seed + i * 17);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// ---------- Centerline & Terrain ----------
export function getRunCenterX(mapId, z) {
  const d = -z;
  if (d <= 0) return 0;
  switch (mapId) {
    case 'matterhorn':
      return Math.sin(d * 0.0085) * 26 + Math.sin(d * 0.0031) * 14;
    case 'whistler':
      return Math.sin(d * 0.0062) * 32 + Math.cos(d * 0.0024) * 12;
    case 'alpenglow':
      return Math.sin(d * 0.0072) * 30 - Math.sin(d * 0.0028) * 18;
    case 'nightpark':
      return Math.sin(d * 0.0045) * 12;
    default:
      return 0;
  }
}

export function getTerrainHeight(mapId, x, z) {
  const map = getMapById(mapId);
  const id = map.id;
  const d = -z; // distance down the mountain (0 at summit, +length at finish)
  const len = map.length;
  const t = clamp(d / len, 0, 1.15);

  const cx = getRunCenterX(id, z);
  const dx = x - cx;
  const absDx = Math.abs(dx);

  // Base elevation profile (summit around 380m down to ~20m)
  let startElev = 380;
  let slope = 0.27;
  let seed = 11;

  if (id === 'whistler') {
    startElev = 365;
    slope = 0.255;
    seed = 23;
  } else if (id === 'alpenglow') {
    startElev = 425;
    slope = 0.305;
    seed = 37;
  } else if (id === 'nightpark') {
    startElev = 310;
    slope = 0.235;
    seed = 53;
  }

  // Smooth start plateau & finish runout
  const startEase = smoothstep(clamp((d - 8) / 45, 0, 1));
  const finishEase = 1 - 0.55 * smoothstep(clamp((d - (len - 90)) / 90, 0, 1));

  let h = startElev - Math.max(0, d) * slope * (0.35 + 0.65 * startEase) * finishEase;

  // Natural rollers / waves along the slope
  if (id === 'matterhorn') {
    h += Math.sin(d * 0.028) * 3.8 * startEase;
    h += (fbm(x * 0.011, z * 0.011, 4, seed) - 0.5) * 14 * smoothstep(clamp(absDx / 38, 0.22, 1));
    // Steep alpine walls flanking the groomed piste
    const wall = Math.max(0, absDx - 34);
    h += Math.pow(wall * 0.16, 1.58) * 1.4;
    // Slight crowned piste feel
    h -= Math.max(0, 1 - absDx / 22) * 1.1;
  } else if (id === 'whistler') {
    h += Math.sin(d * 0.021) * 4.5 * startEase;
    // Soft undulating powder pillows
    h += (fbm(x * 0.016, z * 0.016, 4, seed) - 0.5) * 12 * smoothstep(clamp(absDx / 26, 0.35, 1));
    // Wide natural bowl walls
    const bowl = Math.max(0, absDx - 44);
    h += Math.pow(bowl * 0.145, 1.52) * 1.3;
    // Natural bowl dip
    h += Math.pow(absDx / 55, 2) * 4.2;
  } else if (id === 'alpenglow') {
    // Dramatic steep chutes & drop shelves
    h += Math.sin(d * 0.032) * 5.2 * startEase;
    h += Math.cos(d * 0.014) * 3.4 * startEase;
    h += (fbm(x * 0.013, z * 0.013, 4, seed) - 0.5) * 18 * smoothstep(clamp(absDx / 32, 0.3, 1));
    const wall = Math.max(0, absDx - 32);
    h += Math.pow(wall * 0.175, 1.62) * 1.65;
  } else if (id === 'nightpark') {
    // Terrain park with smooth floor and half-pipe style banks
    h += Math.sin(d * 0.019) * 2.2 * startEase;
    h += (fbm(x * 0.012, z * 0.012, 3, seed) - 0.5) * 3.2;
    if (absDx > 16) {
      const bank = absDx - 16;
      const pipeCurve = Math.min(bank, 22);
      h += Math.pow(pipeCurve * 0.21, 1.78) * 1.6;
      if (bank > 22) {
        h += Math.pow((bank - 22) * 0.14, 1.45) * 1.2;
      }
    }
  }

  // Slight back-wall behind summit so camera looks great
  if (d < 0) {
    h += Math.min(28, (-d) * 0.55);
  }

  // Gentle finish apron flatten
  if (d > len) {
    h = startElev - len * slope * 0.8 + (d - len) * 0.05;
  }

  return h + (t > 1 ? 0 : 0);
}

export function getTerrainNormal(mapId, x, z) {
  const eps = 0.6;
  const hL = getTerrainHeight(mapId, x - eps, z);
  const hR = getTerrainHeight(mapId, x + eps, z);
  const hD = getTerrainHeight(mapId, x, z - eps);
  const hU = getTerrainHeight(mapId, x, z + eps);

  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

export function getSurfaceType(mapId, x, z) {
  const cx = getRunCenterX(mapId, z);
  const absDx = Math.abs(x - cx);
  const n = getTerrainNormal(mapId, x, z);
  const patch = fbm(x * 0.045, z * 0.045, 2, 91);

  if (n.y < 0.72 || absDx > 64) return 'rock';

  if (mapId === 'matterhorn') {
    if (absDx < 18) return patch > 0.78 ? 'ice' : 'groomed';
    if (absDx < 36) return patch > 0.65 ? 'ice' : 'powder';
    return n.y < 0.82 ? 'rock' : 'powder';
  }
  if (mapId === 'whistler') {
    if (absDx < 11 && patch > 0.6) return 'groomed';
    if (absDx < 48) return 'powder';
    return n.y < 0.8 ? 'rock' : 'powder';
  }
  if (mapId === 'alpenglow') {
    if (absDx < 14 && patch > 0.55) return 'groomed';
    if (n.y < 0.82 && patch > 0.5) return 'ice';
    return absDx > 42 && n.y < 0.85 ? 'rock' : 'powder';
  }
  if (mapId === 'nightpark') {
    if (absDx < 20) return 'groomed';
    if (absDx < 38) return patch > 0.65 ? 'ice' : 'groomed';
    return n.y < 0.78 ? 'rock' : 'powder';
  }
  return 'groomed';
}

// ---------- Map Features ----------
export function getMapFeatures(mapId) {
  const map = getMapById(mapId);
  const id = map.id;
  if (FEATURE_CACHE.has(id)) return FEATURE_CACHE.get(id);

  const seedMap = { matterhorn: 101, whistler: 202, alpenglow: 303, nightpark: 404 };
  const rand = seededRand(seedMap[id] || 101);
  const len = map.length;

  const kickers = [];
  const cliffs = [];
  const gates = [];
  const rails = [];
  const trees = [];
  const rocks = [];
  const liftTowers = [];

  // Lodges
  const startZ = -6;
  const finishZ = -len + 18;
  const lodgeStart = {
    x: getRunCenterX(id, startZ) + 18,
    y: getTerrainHeight(id, getRunCenterX(id, startZ) + 18, startZ),
    z: startZ,
    rotY: -0.25
  };
  const lodgeFinish = {
    x: getRunCenterX(id, finishZ) - 22,
    y: getTerrainHeight(id, getRunCenterX(id, finishZ) - 22, finishZ),
    z: finishZ,
    rotY: 0.2
  };

  // Chairlift towers running along the side
  const liftSide = id === 'alpenglow' ? -1 : 1;
  for (let d = 55; d < len - 60; d += 115) {
    const z = -d;
    const x = getRunCenterX(id, z) + liftSide * 38;
    liftTowers.push({ x, y: getTerrainHeight(id, x, z), z });
  }

  // Kickers / Jumps
  const kickerCount = id === 'nightpark' ? 11 : id === 'alpenglow' ? 10 : id === 'whistler' ? 7 : 6;
  for (let i = 0; i < kickerCount; i++) {
    const d = 110 + (i / kickerCount) * (len - 240) + (rand() - 0.5) * 30;
    const z = -d;
    const offset = id === 'nightpark' ? (i % 2 === 0 ? -5.5 : 5.5) : (rand() - 0.5) * 18;
    const x = getRunCenterX(id, z) + offset;
    const width = id === 'alpenglow' || id === 'nightpark' ? 9.5 + rand() * 3.5 : 7 + rand() * 3;
    const height = id === 'alpenglow' ? 4.2 + rand() * 1.6 : id === 'nightpark' ? 3.8 + rand() * 1.4 : 2.6 + rand() * 1.2;
    const length = 11 + rand() * 5;
    kickers.push({
      x,
      y: getTerrainHeight(id, x, z),
      z,
      width,
      height,
      length,
      rotY: 0
    });
  }

  // Slalom gates (dense on Matterhorn, light on others)
  const gateCount = id === 'matterhorn' ? 22 : id === 'nightpark' ? 6 : 8;
  for (let i = 0; i < gateCount; i++) {
    const d = 75 + i * ((len - 180) / gateCount);
    const z = -d;
    const side = i % 2 === 0 ? -1 : 1;
    const x = getRunCenterX(id, z) + side * (id === 'matterhorn' ? 7.5 : 10);
    gates.push({
      x,
      y: getTerrainHeight(id, x, z),
      z,
      color: i % 2 === 0 ? 'red' : 'blue',
      width: 5.5
    });
  }

  // Rails / Funboxes (heavy on Night Park)
  const railCount = id === 'nightpark' ? 12 : id === 'matterhorn' ? 3 : 2;
  for (let i = 0; i < railCount; i++) {
    const d = 95 + (i / railCount) * (len - 230) + 18;
    const z = -d;
    const side = i % 2 === 0 ? 1 : -1;
    const x = getRunCenterX(id, z) + (id === 'nightpark' ? side * 9.5 : side * 12);
    const length = 10 + rand() * 6;
    const type = i % 3 === 0 ? 'box' : 'rail';
    rails.push({
      x,
      y: getTerrainHeight(id, x, z),
      z,
      length,
      height: 1.15,
      width: type === 'box' ? 1.8 : 0.45,
      type
    });
  }

  // Cliffs / Granite outcrops
  const cliffCount = id === 'alpenglow' ? 26 : id === 'matterhorn' ? 22 : 16;
  for (let i = 0; i < cliffCount; i++) {
    const d = 50 + rand() * (len - 110);
    const z = -d;
    const side = rand() > 0.5 ? 1 : -1;
    const dist = 42 + rand() * 58;
    const x = getRunCenterX(id, z) + side * dist;
    cliffs.push({
      x,
      y: getTerrainHeight(id, x, z),
      z,
      scaleX: 7 + rand() * 14,
      scaleY: 8 + rand() * 16,
      scaleZ: 7 + rand() * 14,
      rotY: rand() * Math.PI * 2
    });
  }

  // Pine trees (dense on Whistler, moderate elsewhere)
  const treeCount = id === 'whistler' ? 240 : id === 'matterhorn' ? 155 : id === 'alpenglow' ? 130 : 120;
  for (let i = 0; i < treeCount; i++) {
    const d = 25 + rand() * (len - 40);
    const z = -d;
    const side = rand() > 0.5 ? 1 : -1;
    const minOff = id === 'whistler' ? 16 : 22;
    const dist = minOff + rand() * 78;
    const x = getRunCenterX(id, z) + side * dist;
    trees.push({
      x,
      y: getTerrainHeight(id, x, z),
      z,
      scale: 0.78 + rand() * 0.95,
      rotY: rand() * Math.PI * 2,
      radius: 1.35
    });
  }

  // Scatter rocks (avoid dead center)
  const rockCount = id === 'alpenglow' ? 75 : id === 'matterhorn' ? 60 : 45;
  for (let i = 0; i < rockCount; i++) {
    const d = 35 + rand() * (len - 75);
    const z = -d;
    const side = rand() > 0.5 ? 1 : -1;
    const dist = 16 + rand() * 52;
    const x = getRunCenterX(id, z) + side * dist;
    const scale = 0.8 + rand() * 2.1;
    rocks.push({
      x,
      y: getTerrainHeight(id, x, z),
      z,
      scale,
      rotY: rand() * Math.PI * 2,
      radius: scale * 0.85
    });
  }

  const features = {
    kickers,
    cliffs,
    gates,
    rails,
    trees,
    rocks,
    lodgeStart,
    lodgeFinish,
    liftTowers
  };
  FEATURE_CACHE.set(id, features);
  return features;
}
