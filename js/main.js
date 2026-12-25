import * as THREE from 'three';
import {
  MAPS,
  getMapById,
  getTerrainHeight,
  getTerrainNormal,
  getSurfaceType,
  getMapFeatures
} from './maps.js';
import { AlpineWorld } from './world.js';
import { SkierModel } from './skier.js';
import { SkiPhysics } from './physics.js';
import { SkiAudio } from './audio.js';

// ---------------------------------------------------------------------------
// Constants & Storage Keys
// ---------------------------------------------------------------------------
const STORAGE_SETTINGS_KEY = 'alpine_descent_settings_v1';
const STORAGE_SCORES_KEY = 'alpine_descent_best_scores_v1';

const GRAPHICS_PRESETS = {
  low: {
    preset: 'low',
    shadows: 'off',
    shadowMapSize: 512,
    drawDistance: 700,
    snowParticles: 350,
    pixelRatioCap: 1.0,
    highDpi: false,
    showFps: false
  },
  medium: {
    preset: 'medium',
    shadows: 'low',
    shadowMapSize: 1024,
    drawDistance: 1000,
    snowParticles: 900,
    pixelRatioCap: 1.25,
    highDpi: true,
    showFps: false
  },
  high: {
    preset: 'high',
    shadows: 'medium',
    shadowMapSize: 2048,
    drawDistance: 1400,
    snowParticles: 1600,
    pixelRatioCap: 1.5,
    highDpi: true,
    showFps: false
  },
  ultra: {
    preset: 'ultra',
    shadows: 'ultra',
    shadowMapSize: 4096,
    drawDistance: 1800,
    snowParticles: 2400,
    pixelRatioCap: 2.0,
    highDpi: true,
    showFps: false
  }
};

const SHADOW_SIZE_MAP = {
  off: 0,
  low: 1024,
  medium: 2048,
  high: 2048,
  ultra: 4096
};

function formatTimeOfDay(hours) {
  const h = ((Number(hours) || 0) % 24 + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Persistent State Helpers
// ---------------------------------------------------------------------------
function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const base = GRAPHICS_PRESETS[parsed.preset] || GRAPHICS_PRESETS.ultra;
      return {
        ...base,
        timeOfDay: 13.5,
        autoTimeCycle: false,
        ...parsed
      };
    }
  } catch (_) {
    // Ignore storage errors
  }
  return {
    ...GRAPHICS_PRESETS.ultra,
    muted: false,
    timeOfDay: 13.5,
    autoTimeCycle: false
  };
}

function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  } catch (_) {
    // Ignore storage errors
  }
}

function loadBestScores() {
  try {
    const raw = localStorage.getItem(STORAGE_SCORES_KEY);
    if (raw) return JSON.parse(raw) || {};
  } catch (_) {
    // Ignore storage errors
  }
  return {};
}

function saveBestScores(scores) {
  try {
    localStorage.setItem(STORAGE_SCORES_KEY, JSON.stringify(scores));
  } catch (_) {
    // Ignore storage errors
  }
}

// ---------------------------------------------------------------------------
// DOM References
// ---------------------------------------------------------------------------
const dom = {
  canvas: document.getElementById('game-canvas'),
  hud: document.getElementById('hud'),
  hudMapName: document.getElementById('hud-map-name'),
  hudAltitude: document.getElementById('hud-altitude'),
  hudProgressFill: document.getElementById('hud-progress-fill'),
  hudProgressPct: document.getElementById('hud-progress-pct'),
  hudScore: document.getElementById('hud-score'),
  hudCombo: document.getElementById('hud-combo'),
  hudComboValue: document.getElementById('hud-combo-value'),
  hudFps: document.getElementById('hud-fps'),
  hudSpeed: document.getElementById('hud-speed'),
  hudSurface: document.getElementById('hud-surface'),
  hudCameraLabel: document.getElementById('hud-camera-label'),

  btnMute: document.getElementById('btn-mute'),
  btnSettings: document.getElementById('btn-settings'),
  btnPause: document.getElementById('btn-pause'),
  btnCamera: document.getElementById('btn-camera'),

  trickPopup: document.getElementById('trick-popup'),
  trickName: document.getElementById('trick-name'),
  trickMeta: document.getElementById('trick-meta'),

  statusBanner: document.getElementById('status-banner'),
  statusBannerText: document.getElementById('status-banner-text'),
  statusBannerSub: document.getElementById('status-banner-sub'),

  touchControls: document.getElementById('touch-controls'),

  // Menu Overlay
  menuOverlay: document.getElementById('menu-overlay'),
  mapList: document.getElementById('map-list'),
  menuPresetPills: document.getElementById('menu-preset-pills'),
  menuSettingsBtn: document.getElementById('menu-settings-btn'),
  playBtn: document.getElementById('play-btn'),

  // Pause Overlay
  pauseOverlay: document.getElementById('pause-overlay'),
  pauseResumeBtn: document.getElementById('pause-resume-btn'),
  pauseRestartBtn: document.getElementById('pause-restart-btn'),
  pauseSettingsBtn: document.getElementById('pause-settings-btn'),
  pauseMenuBtn: document.getElementById('pause-menu-btn'),

  // Finish Overlay
  finishOverlay: document.getElementById('finish-overlay'),
  finishMapName: document.getElementById('finish-map-name'),
  finishScore: document.getElementById('finish-score'),
  finishBest: document.getElementById('finish-best'),
  finishSpeed: document.getElementById('finish-speed'),
  finishTricks: document.getElementById('finish-tricks'),
  finishRestartBtn: document.getElementById('finish-restart-btn'),
  finishNextBtn: document.getElementById('finish-next-btn'),
  finishMenuBtn: document.getElementById('finish-menu-btn'),

  // Settings Panel
  settingsPanel: document.getElementById('settings-panel'),
  settingsCloseBtn: document.getElementById('settings-close-btn'),
  settingsDoneBtn: document.getElementById('settings-done-btn'),
  settingPreset: document.getElementById('setting-preset'),
  settingShadows: document.getElementById('setting-shadows'),
  settingDrawDistance: document.getElementById('setting-draw-distance'),
  settingDrawDistanceVal: document.getElementById('setting-draw-distance-val'),
  settingSnow: document.getElementById('setting-snow'),
  settingSnowVal: document.getElementById('setting-snow-val'),
  settingPixelRatio: document.getElementById('setting-pixel-ratio'),
  settingFps: document.getElementById('setting-fps'),
  settingMute: document.getElementById('setting-mute'),
  settingTimeOfDay: document.getElementById('setting-time-of-day'),
  settingTimeOfDayVal: document.getElementById('setting-time-of-day-val'),
  settingAutoCycle: document.getElementById('setting-auto-cycle'),
  timePresetPills: document.getElementById('time-preset-pills')
};

// ---------------------------------------------------------------------------
// App State
// ---------------------------------------------------------------------------
let settings = loadSettings();
let bestScores = loadBestScores();
let selectedMapId = MAPS[0]?.id || 'matterhorn';
let uiState = 'menu'; // 'menu' | 'playing' | 'paused' | 'finished'
let cameraMode = 'chase'; // 'chase' | 'helmet'
let lastState = null;

// Temporary timers for popups
let trickPopupTimer = 0;
let fpsAccum = 0;
let fpsFrames = 0;
let menuOrbitAngle = 0;

// Camera smoothing vectors
const camPos = new THREE.Vector3(0, 12, 20);
const camLook = new THREE.Vector3(0, 0, -20);
const targetCamPos = new THREE.Vector3();
const targetCamLook = new THREE.Vector3();

// ---------------------------------------------------------------------------
// Three.js Setup
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({
  canvas: dom.canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = settings.shadows !== 'off';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  65,
  window.innerWidth / window.innerHeight,
  0.2,
  settings.drawDistance || 1400
);

function handleResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const cap = settings.highDpi ? (settings.pixelRatioCap || 1.5) : 1.0;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', handleResize);
handleResize();

// ---------------------------------------------------------------------------
// Game Subsystems
// ---------------------------------------------------------------------------
const world = new AlpineWorld(scene);
const skier = new SkierModel();
scene.add(skier.getGroup());

const physics = new SkiPhysics({
  getTerrainHeight,
  getTerrainNormal,
  getSurfaceType,
  getMapFeatures
});

const audio = new SkiAudio();
audio.setMuted(Boolean(settings.muted));

function loadCurrentMap(mapId) {
  selectedMapId = mapId;
  const worldSettings = buildWorldSettings(settings);
  world.loadMap(mapId, worldSettings);
  const defaultTime = mapId === 'nightpark' ? 22.5 : 13.5;
  settings.timeOfDay = defaultTime;
  if (typeof world.setTimeOfDay === 'function') world.setTimeOfDay(defaultTime);
  if (typeof world.setAutoTimeCycle === 'function') world.setAutoTimeCycle(Boolean(settings.autoTimeCycle));
  syncSettingsUI();
  lastState = physics.reset(mapId);
  syncSkierTransform(lastState, 0.016);
  updateMapCardsSelection();
  const mapInfo = getMapById(mapId);
  if (dom.hudMapName && mapInfo) {
    dom.hudMapName.textContent = mapInfo.name;
  }
}

function buildWorldSettings(s) {
  const shadowSize = SHADOW_SIZE_MAP[s.shadows] ?? 4096;
  return {
    preset: s.preset,
    shadowQuality: s.shadows,
    shadowsEnabled: s.shadows !== 'off',
    shadowMapSize: shadowSize || 1024,
    drawDistance: s.drawDistance || 1800,
    fogDistance: s.drawDistance || 1800,
    snowParticles: s.snowParticles ?? 2400,
    particleCount: s.snowParticles ?? 2400,
    pixelRatio: s.highDpi ? Math.min(window.devicePixelRatio || 1, s.pixelRatioCap || 2.0) : 1.0
  };
}

function applyGraphicsSettings() {
  renderer.shadowMap.enabled = settings.shadows !== 'off';
  camera.far = settings.drawDistance || 1800;
  camera.updateProjectionMatrix();
  handleResize();

  world.applyGraphicsSettings(buildWorldSettings(settings));
  if (typeof world.setTimeOfDay === 'function') {
    world.setTimeOfDay(Number(settings.timeOfDay ?? 13.5));
  }
  if (typeof world.setAutoTimeCycle === 'function') {
    world.setAutoTimeCycle(Boolean(settings.autoTimeCycle));
  }

  if (dom.hudFps) {
    dom.hudFps.classList.toggle('hidden', !settings.showFps);
  }
  audio.setMuted(Boolean(settings.muted));
  if (dom.btnMute) {
    dom.btnMute.classList.toggle('muted', Boolean(settings.muted));
  }
  syncSettingsUI();
  saveSettings(settings);
}

// ---------------------------------------------------------------------------
// Input Handling (Keyboard + Touch)
// ---------------------------------------------------------------------------
const keys = new Set();
const touchState = {
  left: false,
  right: false,
  jump: false,
  tuck: false,
  grab: false,
  flip: false
};

let jumpQueued = false;

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
    e.preventDefault();
  }

  audio.unlock();

  if (code === 'KeyP' || code === 'Escape') {
    if (dom.settingsPanel && !dom.settingsPanel.classList.contains('hidden')) {
      closeSettings();
      return;
    }
    if (uiState === 'playing') {
      setUIState('paused');
    } else if (uiState === 'paused') {
      setUIState('playing');
    }
    return;
  }

  if (code === 'KeyC') {
    toggleCameraMode();
    return;
  }

  if (code === 'KeyR' && (uiState === 'playing' || uiState === 'paused' || uiState === 'finished')) {
    restartRun();
    return;
  }

  if (code === 'Space' && !keys.has(code)) {
    jumpQueued = true;
  }

  keys.add(code);
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  keys.clear();
});

function setupTouchControls() {
  if (!dom.touchControls) return;
  const buttons = dom.touchControls.querySelectorAll('.touch-btn[data-control]');
  buttons.forEach((btn) => {
    const ctrl = btn.dataset.control;
    const onDown = (e) => {
      e.preventDefault();
      audio.unlock();
      if (ctrl === 'jump') jumpQueued = true;
      touchState[ctrl] = true;
      btn.classList.add('active');
    };
    const onUp = (e) => {
      e.preventDefault();
      touchState[ctrl] = false;
      btn.classList.remove('active');
    };
    btn.addEventListener('pointerdown', onDown);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);
    btn.addEventListener('pointerleave', onUp);
  });
}

function getInputSnapshot() {
  const left = keys.has('KeyA') || keys.has('ArrowLeft') || touchState.left;
  const right = keys.has('KeyD') || keys.has('ArrowRight') || touchState.right;
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  const tuck = up || touchState.tuck;
  const jump = keys.has('Space') || touchState.jump || jumpQueued;
  const grab = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyK') || touchState.grab;
  const spinLeft = keys.has('KeyQ') || keys.has('KeyJ');
  const spinRight = keys.has('KeyE') || keys.has('KeyL');
  const flipFront = up || touchState.flip;
  const flipBack = down;

  jumpQueued = false;

  return {
    left,
    right,
    up,
    down,
    jump,
    tuck,
    grab,
    flipFront,
    flipBack,
    spinLeft,
    spinRight,
    reset: false
  };
}

// ---------------------------------------------------------------------------
// UI State & Overlays
// ---------------------------------------------------------------------------
function setUIState(next) {
  uiState = next;
  if (dom.menuOverlay) dom.menuOverlay.classList.toggle('hidden', next !== 'menu');
  if (dom.pauseOverlay) dom.pauseOverlay.classList.toggle('hidden', next !== 'paused');
  if (dom.finishOverlay) dom.finishOverlay.classList.toggle('hidden', next !== 'finished');
  if (dom.hud) dom.hud.classList.toggle('hidden', next === 'menu');

  if (next === 'playing') {
    if (dom.statusBanner) dom.statusBanner.classList.add('hidden');
  }
}

function openSettings() {
  audio.unlock();
  audio.playEvent('click');
  syncSettingsUI();
  if (dom.settingsPanel) dom.settingsPanel.classList.remove('hidden');
}

function closeSettings() {
  audio.playEvent('click');
  if (dom.settingsPanel) dom.settingsPanel.classList.add('hidden');
}

function syncSettingsUI() {
  if (dom.settingPreset) dom.settingPreset.value = settings.preset || 'high';
  if (dom.settingShadows) dom.settingShadows.value = settings.shadows || 'medium';
  if (dom.settingDrawDistance) dom.settingDrawDistance.value = String(settings.drawDistance || 1400);
  if (dom.settingDrawDistanceVal) dom.settingDrawDistanceVal.textContent = `${settings.drawDistance || 1400}m`;
  if (dom.settingSnow) dom.settingSnow.value = String(settings.snowParticles ?? 1600);
  if (dom.settingSnowVal) dom.settingSnowVal.textContent = String(settings.snowParticles ?? 1600);
  if (dom.settingPixelRatio) dom.settingPixelRatio.checked = Boolean(settings.highDpi);
  if (dom.settingFps) dom.settingFps.checked = Boolean(settings.showFps);
  if (dom.settingMute) dom.settingMute.checked = Boolean(settings.muted);
  if (dom.settingTimeOfDay) dom.settingTimeOfDay.value = String(settings.timeOfDay ?? 13.5);
  if (dom.settingTimeOfDayVal) dom.settingTimeOfDayVal.textContent = formatTimeOfDay(settings.timeOfDay ?? 13.5);
  if (dom.settingAutoCycle) dom.settingAutoCycle.checked = Boolean(settings.autoTimeCycle);

  if (dom.timePresetPills) {
    const t = Number(settings.timeOfDay ?? 13.5);
    dom.timePresetPills.querySelectorAll('.pill-btn[data-time]').forEach((btn) => {
      const bt = Number(btn.dataset.time);
      btn.classList.toggle('active', Math.abs(t - bt) < 0.75);
    });
  }

  if (dom.menuPresetPills) {
    dom.menuPresetPills.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === settings.preset);
    });
  }
}

function toggleCameraMode() {
  cameraMode = cameraMode === 'chase' ? 'helmet' : 'chase';
  if (dom.hudCameraLabel) {
    dom.hudCameraLabel.textContent = cameraMode === 'chase' ? 'Chase Cam' : 'Helmet Cam';
  }
  audio.playEvent('click');
}

function startRun() {
  audio.unlock();
  audio.playEvent('click');
  lastState = physics.reset(selectedMapId);
  syncSkierTransform(lastState, 0.016);
  snapCameraToSkier(lastState);
  setUIState('playing');
}

function restartRun() {
  audio.unlock();
  audio.playEvent('click');
  lastState = physics.reset(selectedMapId);
  syncSkierTransform(lastState, 0.016);
  snapCameraToSkier(lastState);
  hideTrickPopup();
  setUIState('playing');
}

function goToMenu() {
  audio.playEvent('click');
  hideTrickPopup();
  if (dom.statusBanner) dom.statusBanner.classList.add('hidden');
  setUIState('menu');
}

function nextMap() {
  const idx = MAPS.findIndex((m) => m.id === selectedMapId);
  const next = MAPS[(idx + 1) % MAPS.length];
  if (next) {
    loadCurrentMap(next.id);
    startRun();
  }
}

// ---------------------------------------------------------------------------
// Map Selection Cards
// ---------------------------------------------------------------------------
function renderMapCards() {
  if (!dom.mapList) return;
  dom.mapList.innerHTML = '';
  MAPS.forEach((map) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'map-card' + (map.id === selectedMapId ? ' selected' : '');
    card.dataset.mapId = map.id;
    const best = bestScores[map.id] || 0;
    card.innerHTML = `
      <div class="map-card-top">
        <span class="map-card-name">${map.name}</span>
        <span class="map-card-diff">${map.difficulty}</span>
      </div>
      <p class="map-card-desc">${map.description}</p>
      <div class="map-card-meta">
        <span>Best: ${best.toLocaleString()}</span>
        <span>${Math.round(map.length)}m</span>
      </div>
    `;
    card.addEventListener('click', () => {
      audio.unlock();
      audio.playEvent('click');
      if (selectedMapId !== map.id) {
        loadCurrentMap(map.id);
      }
    });
    dom.mapList.appendChild(card);
  });
}

function updateMapCardsSelection() {
  if (!dom.mapList) return;
  dom.mapList.querySelectorAll('.map-card').forEach((card) => {
    card.classList.toggle('selected', card.dataset.mapId === selectedMapId);
  });
}

// ---------------------------------------------------------------------------
// HUD & Notifications
// ---------------------------------------------------------------------------
function showTrickPopup(name, meta) {
  if (!dom.trickPopup) return;
  if (dom.trickName) dom.trickName.textContent = name;
  if (dom.trickMeta) dom.trickMeta.textContent = meta;
  dom.trickPopup.classList.remove('hidden');
  trickPopupTimer = 1.8;
}

function hideTrickPopup() {
  if (dom.trickPopup) dom.trickPopup.classList.add('hidden');
  trickPopupTimer = 0;
}

function updateHUD(state, dt) {
  if (!state) return;

  if (dom.hudAltitude) dom.hudAltitude.textContent = `${Math.round(state.altitude)} m`;
  const pct = Math.max(0, Math.min(100, Math.round((state.progress || 0) * 100)));
  if (dom.hudProgressFill) dom.hudProgressFill.style.width = `${pct}%`;
  if (dom.hudProgressPct) dom.hudProgressPct.textContent = `${pct}%`;

  if (dom.hudScore) dom.hudScore.textContent = Math.round(state.score || 0).toLocaleString();
  if (dom.hudCombo && dom.hudComboValue) {
    const combo = state.combo || 1;
    dom.hudCombo.classList.toggle('hidden', combo <= 1);
    dom.hudComboValue.textContent = `x${combo}`;
  }

  const kmh = Math.round((state.speed || 0) * 3.6);
  if (dom.hudSpeed) dom.hudSpeed.textContent = `${kmh}`;

  if (dom.hudSurface) {
    const surf = state.surfaceType || 'groomed';
    dom.hudSurface.textContent = surf.charAt(0).toUpperCase() + surf.slice(1);
    dom.hudSurface.className = `surface-badge surface-${surf}`;
  }

  if (state.currentTrick && !state.isGrounded) {
    showTrickPopup(state.currentTrick, `${(state.airTime || 0).toFixed(1)}s AIR`);
  } else if (trickPopupTimer > 0) {
    trickPopupTimer -= dt;
    if (trickPopupTimer <= 0) hideTrickPopup();
  }

  if (dom.statusBanner) {
    if (state.isCrashed) {
      dom.statusBanner.classList.remove('hidden', 'finish');
      if (dom.statusBannerText) dom.statusBannerText.textContent = 'WIPEOUT!';
      if (dom.statusBannerSub) dom.statusBannerSub.textContent = 'Recovering… (Press R to restart)';
    } else if (!state.isFinished) {
      dom.statusBanner.classList.add('hidden');
    }
  }
}

function handlePhysicsEvents(state) {
  if (!state || !Array.isArray(state.lastEvents)) return;
  for (const ev of state.lastEvents) {
    const type = typeof ev === 'string' ? ev : ev.type;
    if (type === 'jump') {
      audio.playEvent('jump');
    } else if (type === 'land') {
      audio.playEvent('land');
      if (ev.name || ev.points) {
        showTrickPopup(ev.name || 'LANDED!', ev.points ? `+${ev.points}` : '');
      }
    } else if (type === 'trick') {
      audio.playEvent('trick');
      if (ev.name) {
        showTrickPopup(ev.name, ev.points ? `+${ev.points}` : '');
      }
    } else if (type === 'gate') {
      audio.playEvent('gate');
      showTrickPopup('GATE!', ev.points ? `+${ev.points}` : '+100');
    } else if (type === 'crash') {
      audio.playEvent('crash');
    } else if (type === 'finish') {
      audio.playEvent('finish');
      showFinishOverlay(state);
    }
  }
}

function showFinishOverlay(state) {
  const score = Math.round(state.score || 0);
  const prevBest = bestScores[selectedMapId] || 0;
  if (score > prevBest) {
    bestScores[selectedMapId] = score;
    saveBestScores(bestScores);
    renderMapCards();
  }
  const best = bestScores[selectedMapId] || score;
  const mapInfo = getMapById(selectedMapId);

  if (dom.finishMapName) dom.finishMapName.textContent = mapInfo ? mapInfo.name : selectedMapId;
  if (dom.finishScore) dom.finishScore.textContent = score.toLocaleString();
  if (dom.finishBest) dom.finishBest.textContent = best.toLocaleString();
  if (dom.finishSpeed) dom.finishSpeed.textContent = `${Math.round((state.maxSpeed || 0) * 3.6)} km/h`;
  if (dom.finishTricks) dom.finishTricks.textContent = String(state.tricksLanded || 0);

  setUIState('finished');
}

// ---------------------------------------------------------------------------
// Skier & Camera Sync
// ---------------------------------------------------------------------------
function syncSkierTransform(state, dt) {
  if (!state) return;
  const group = skier.getGroup();
  group.position.set(state.pos.x, state.pos.y, state.pos.z);
  group.rotation.order = 'YXZ';
  group.rotation.y = state.heading || 0;
  group.rotation.x = state.pitch || 0;
  group.rotation.z = state.roll || 0;
  skier.updateAnimation(dt, state);
}

function snapCameraToSkier(state) {
  if (!state) return;
  const h = state.heading || 0;
  camPos.set(
    state.pos.x + Math.sin(h) * 8,
    state.pos.y + 4.2,
    state.pos.z + Math.cos(h) * 8
  );
  camLook.set(
    state.pos.x - Math.sin(h) * 14,
    state.pos.y + 1.0,
    state.pos.z - Math.cos(h) * 14
  );
  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

function updateCamera(state, dt) {
  if (!state) return;
  const h = state.heading || 0;
  const speed = state.speed || 0;

  if (cameraMode === 'helmet') {
    const forwardX = -Math.sin(h);
    const forwardZ = -Math.cos(h);
    const eyeY = state.pos.y + (state.isTucking ? 1.35 : 1.72);
    camera.position.set(state.pos.x + forwardX * 0.25, eyeY, state.pos.z + forwardZ * 0.25);
    camera.lookAt(
      state.pos.x + forwardX * 22,
      eyeY - 2.6 + (state.pitch || 0) * 6,
      state.pos.z + forwardZ * 22
    );
    const targetFov = 78 + Math.min(20, speed * 0.4);
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6));
    camera.updateProjectionMatrix();
    return;
  }

  // Smooth third-person chase camera
  const dist = 7.8 + Math.min(3.5, speed * 0.08);
  const height = 3.8 + Math.min(1.4, speed * 0.03);
  targetCamPos.set(
    state.pos.x + Math.sin(h) * dist,
    state.pos.y + height + (state.isGrounded ? 0 : 0.8),
    state.pos.z + Math.cos(h) * dist
  );
  targetCamLook.set(
    state.pos.x - Math.sin(h) * 14,
    state.pos.y + 1.2,
    state.pos.z - Math.cos(h) * 14
  );

  const smooth = 1 - Math.exp(-dt * 8.5);
  camPos.lerp(targetCamPos, smooth);
  camLook.lerp(targetCamLook, smooth);
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  // Dynamic FOV widening with speed
  const targetFov = 62 + Math.min(22, speed * 0.42);
  camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 5));
  camera.updateProjectionMatrix();

  // Subtle roll tilt when carving
  const tilt = THREE.MathUtils.clamp(-(state.turnRate || 0) * 0.08, -0.09, 0.09);
  camera.rotation.z += tilt;
}

function updateMenuOrbitCamera(dt) {
  menuOrbitAngle += dt * 0.14;
  const centerZ = -260;
  const radius = 140;
  const x = Math.sin(menuOrbitAngle) * radius;
  const z = centerZ + Math.cos(menuOrbitAngle) * radius;
  const groundY = getTerrainHeight(selectedMapId, x, z);
  camera.position.set(x, groundY + 62, z);
  camera.lookAt(0, getTerrainHeight(selectedMapId, 0, centerZ - 40) + 12, centerZ - 40);
  camera.fov = 58;
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------------------
// Event Wiring
// ---------------------------------------------------------------------------
function bindUIEvents() {
  if (dom.playBtn) dom.playBtn.addEventListener('click', startRun);
  if (dom.menuSettingsBtn) dom.menuSettingsBtn.addEventListener('click', openSettings);
  if (dom.btnSettings) dom.btnSettings.addEventListener('click', openSettings);
  if (dom.pauseSettingsBtn) dom.pauseSettingsBtn.addEventListener('click', openSettings);
  if (dom.settingsCloseBtn) dom.settingsCloseBtn.addEventListener('click', closeSettings);
  if (dom.settingsDoneBtn) dom.settingsDoneBtn.addEventListener('click', closeSettings);

  if (dom.btnPause) {
    dom.btnPause.addEventListener('click', () => {
      if (uiState === 'playing') setUIState('paused');
      else if (uiState === 'paused') setUIState('playing');
    });
  }
  if (dom.pauseResumeBtn) dom.pauseResumeBtn.addEventListener('click', () => setUIState('playing'));
  if (dom.pauseRestartBtn) dom.pauseRestartBtn.addEventListener('click', restartRun);
  if (dom.pauseMenuBtn) dom.pauseMenuBtn.addEventListener('click', goToMenu);

  if (dom.finishRestartBtn) dom.finishRestartBtn.addEventListener('click', restartRun);
  if (dom.finishNextBtn) dom.finishNextBtn.addEventListener('click', nextMap);
  if (dom.finishMenuBtn) dom.finishMenuBtn.addEventListener('click', goToMenu);

  if (dom.btnCamera) dom.btnCamera.addEventListener('click', toggleCameraMode);
  if (dom.btnMute) {
    dom.btnMute.addEventListener('click', () => {
      audio.unlock();
      settings.muted = !settings.muted;
      applyGraphicsSettings();
    });
  }

  // Menu graphics preset pills
  if (dom.menuPresetPills) {
    dom.menuPresetPills.querySelectorAll('.pill-btn[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.unlock();
        audio.playEvent('click');
        const preset = btn.dataset.preset;
        if (GRAPHICS_PRESETS[preset]) {
          settings = { ...GRAPHICS_PRESETS[preset], muted: settings.muted };
          applyGraphicsSettings();
        }
      });
    });
  }

  // Settings panel controls
  if (dom.settingPreset) {
    dom.settingPreset.addEventListener('change', () => {
      const preset = dom.settingPreset.value;
      if (GRAPHICS_PRESETS[preset]) {
        settings = { ...GRAPHICS_PRESETS[preset], muted: settings.muted, showFps: settings.showFps };
        applyGraphicsSettings();
      }
    });
  }
  if (dom.settingShadows) {
    dom.settingShadows.addEventListener('change', () => {
      settings.shadows = dom.settingShadows.value;
      applyGraphicsSettings();
    });
  }
  if (dom.settingDrawDistance) {
    dom.settingDrawDistance.addEventListener('input', () => {
      settings.drawDistance = Number(dom.settingDrawDistance.value);
      applyGraphicsSettings();
    });
  }
  if (dom.settingSnow) {
    dom.settingSnow.addEventListener('input', () => {
      settings.snowParticles = Number(dom.settingSnow.value);
      applyGraphicsSettings();
    });
  }
  if (dom.settingPixelRatio) {
    dom.settingPixelRatio.addEventListener('change', () => {
      settings.highDpi = dom.settingPixelRatio.checked;
      applyGraphicsSettings();
    });
  }
  if (dom.settingFps) {
    dom.settingFps.addEventListener('change', () => {
      settings.showFps = dom.settingFps.checked;
      applyGraphicsSettings();
    });
  }
  if (dom.settingMute) {
    dom.settingMute.addEventListener('change', () => {
      settings.muted = dom.settingMute.checked;
      applyGraphicsSettings();
    });
  }
  if (dom.settingTimeOfDay) {
    dom.settingTimeOfDay.addEventListener('input', () => {
      settings.timeOfDay = Number(dom.settingTimeOfDay.value);
      applyGraphicsSettings();
    });
  }
  if (dom.settingAutoCycle) {
    dom.settingAutoCycle.addEventListener('change', () => {
      settings.autoTimeCycle = dom.settingAutoCycle.checked;
      applyGraphicsSettings();
    });
  }
  if (dom.timePresetPills) {
    dom.timePresetPills.querySelectorAll('.pill-btn[data-time]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.unlock();
        audio.playEvent('click');
        settings.timeOfDay = Number(btn.dataset.time);
        applyGraphicsSettings();
      });
    });
  }
}

// ---------------------------------------------------------------------------
// Main Loop
// ---------------------------------------------------------------------------
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  // FPS counter
  if (settings.showFps && dom.hudFps) {
    fpsAccum += dt;
    fpsFrames += 1;
    if (fpsAccum >= 0.4) {
      const fps = Math.round(fpsFrames / fpsAccum);
      dom.hudFps.textContent = `${fps} FPS`;
      fpsAccum = 0;
      fpsFrames = 0;
    }
  }

  if (uiState === 'menu') {
    updateMenuOrbitCamera(dt);
    world.update(dt, camera.position, { x: 0, y: 0, z: 0 }, false, 'groomed');
  } else if (uiState === 'playing') {
    const input = getInputSnapshot();
    const state = physics.step(dt, input);
    lastState = state;

    syncSkierTransform(state, dt);
    updateCamera(state, dt);
    world.update(dt, state.pos, state.vel, state.isGrounded, state.surfaceType);
    audio.update(dt, {
      speed: state.speed,
      isGrounded: state.isGrounded,
      isGrinding: state.isGrinding,
      isCrashed: state.isCrashed,
      isTurning: Math.abs(state.turnRate || 0) > 0.25,
      surfaceType: state.surfaceType
    });
    handlePhysicsEvents(state);
    updateHUD(state, dt);

    if (state.isFinished && uiState === 'playing') {
      showFinishOverlay(state);
    }
  } else if (uiState === 'paused' || uiState === 'finished') {
    if (lastState) {
      world.update(dt * 0.2, lastState.pos, { x: 0, y: 0, z: 0 }, false, lastState.surfaceType);
    }
    audio.update(dt, { speed: 0, isGrounded: false, isGrinding: false, isCrashed: false, isTurning: false });
  }

  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------
renderMapCards();
bindUIEvents();
setupTouchControls();
applyGraphicsSettings();
loadCurrentMap(selectedMapId);
setUIState('menu');
requestAnimationFrame(animate);
