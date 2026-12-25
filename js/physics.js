const GRAB_NAMES = ['Indy', 'Mute', 'Tail', 'Japan', 'Spread Eagle'];

const SURFACE_PARAMS = {
  groomed: { drag: 0.008, grip: 7.2, maxSpeed: 42 },
  powder: { drag: 0.022, grip: 4.5, maxSpeed: 31 },
  ice: { drag: 0.003, grip: 2.3, maxSpeed: 48 },
  rock: { drag: 0.045, grip: 3.0, maxSpeed: 22 },
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class SkiPhysics {
  constructor(mapsApi) {
    this.mapsApi = mapsApi;
    this.mapId = 'alpine-run';
    this.features = {};
    this.passedGates = new Set();
    this.reset(this.mapId);
  }

  reset(mapId) {
    if (mapId) this.mapId = mapId;

    this.features = this.mapsApi?.getMapFeatures?.(this.mapId) ?? {};
    const startPos = this.features.startPos ?? { x: 0, z: 0 };
    const startX = startPos.x ?? 0;
    const startZ = startPos.z ?? 0;
    const startY = this._getHeight(startX, startZ);

    this.pos = { x: startX, y: startY, z: startZ };
    this.vel = { x: 0, y: 0, z: -2.0 };
    this.heading = 0; // 0 = facing -Z (downhill)
    this.pitch = 0;
    this.roll = 0;

    this.speed = 2.0;
    this.maxSpeed = 0;
    this.altitude = startY;
    this.startY = startY;
    this.finishZ = this.features.finishZ ?? -600;

    this.isGrounded = true;
    this.isGrinding = false;
    this.activeRail = null;
    this.isCrashed = false;
    this.isFinished = false;
    this.crashTimer = 0;

    this.airTime = 0;
    this.coyoteTimer = 0;
    this.jumpBuffer = 0;
    this.jumpCooldown = 0;
    this.jumpPop = false;
    this.landingImpact = 0;

    // Trick tracking
    this.airPitchAcc = 0;
    this.airYawAcc = 0;
    this.airRollAcc = 0;
    this.grabHeld = false;
    this.grabTime = 0;
    this.grabType = null;
    this.grabIndex = 0;
    this.currentTrick = '';
    this.tricksLanded = 0;

    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.grindScoreAcc = 0;
    this.passedGates = new Set();

    this.surfaceType = 'groomed';
    this.turnRate = 0;
    this.isTucking = false;
    this.progress = 0;
    this.lastEvents = [];
  }

  _getHeight(x, z) {
    if (this.mapsApi?.getTerrainHeight) {
      return this.mapsApi.getTerrainHeight(x, z, this.mapId);
    }
    return Math.max(0, 120 + z * 0.22);
  }

  _getNormal(x, z) {
    if (this.mapsApi?.getTerrainNormal) {
      const n = this.mapsApi.getTerrainNormal(x, z, this.mapId);
      if (n) {
        const len = Math.hypot(n.x, n.y, n.z) || 1;
        return { x: n.x / len, y: n.y / len, z: n.z / len };
      }
    }
    // Finite difference fallback
    const e = 0.8;
    const hL = this._getHeight(x - e, z);
    const hR = this._getHeight(x + e, z);
    const hD = this._getHeight(x, z - e);
    const hU = this._getHeight(x, z + e);
    const nx = hL - hR;
    const ny = 2 * e;
    const nz = hD - hU;
    const len = Math.hypot(nx, ny, nz) || 1;
    return { x: nx / len, y: ny / len, z: nz / len };
  }

  _getSurface(x, z) {
    if (this.mapsApi?.getSurfaceType) {
      return this.mapsApi.getSurfaceType(x, z, this.mapId) || 'groomed';
    }
    return 'groomed';
  }

  step(dt, input = {}) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.05);
    this.lastEvents = [];
    this.jumpPop = false;

    if (input.reset) {
      this.reset(this.mapId);
      return this.getSnapshot();
    }

    if (this.isFinished) {
      // Gentle coast after finish line
      this.vel.x *= Math.pow(0.25, safeDt);
      this.vel.z *= Math.pow(0.25, safeDt);
      this.pos.x += this.vel.x * safeDt;
      this.pos.z += this.vel.z * safeDt;
      this.pos.y = this._getHeight(this.pos.x, this.pos.z);
      this.speed = Math.hypot(this.vel.x, this.vel.z);
      return this.getSnapshot();
    }

    if (this.isCrashed) {
      this.crashTimer += safeDt;
      this.vel.x *= Math.pow(0.18, safeDt);
      this.vel.z *= Math.pow(0.18, safeDt);
      this.pos.x += this.vel.x * safeDt;
      this.pos.z += this.vel.z * safeDt;
      this.pos.y = this._getHeight(this.pos.x, this.pos.z);
      this.speed = Math.hypot(this.vel.x, this.vel.z);
      if (this.crashTimer > 1.8) {
        // Auto-recover
        this.isCrashed = false;
        this.crashTimer = 0;
        this.pitch = 0;
        this.roll = 0;
        this.vel.z = -4.0;
        this.vel.x = 0;
      }
      return this.getSnapshot();
    }

    // Combo decay timer
    if (this.comboTimer > 0 && this.isGrounded) {
      this.comboTimer -= safeDt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    if (this.jumpCooldown > 0) this.jumpCooldown -= safeDt;
    if (input.jump) this.jumpBuffer = 0.14;
    else if (this.jumpBuffer > 0) this.jumpBuffer -= safeDt;

    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.turnRate += (steer - this.turnRate) * clamp(10 * safeDt, 0, 1);
    this.isTucking = Boolean(input.tuck || (input.up && this.isGrounded));
    const braking = Boolean(input.down && this.isGrounded);

    this.surfaceType = this._getSurface(this.pos.x, this.pos.z);
    const surf = SURFACE_PARAMS[this.surfaceType] || SURFACE_PARAMS.groomed;

    const normal = this._getNormal(this.pos.x, this.pos.z);
    const groundY = this._getHeight(this.pos.x, this.pos.z);

    // Rail grinding state
    if (this.isGrinding && this.activeRail) {
      const r = this.activeRail;
      const rLen = r.length ?? 14;
      const rAngle = r.angle ?? 0;
      const dirX = -Math.sin(rAngle);
      const dirZ = -Math.cos(rAngle);

      const grindSpeed = Math.max(this.speed, 10);
      this.vel.x = dirX * grindSpeed;
      this.vel.z = dirZ * grindSpeed;
      this.vel.y = 0;

      this.pos.x += this.vel.x * safeDt;
      this.pos.z += this.vel.z * safeDt;
      this.pos.y = (r.y ?? groundY + 1.0) + 0.05;
      this.heading = rAngle;
      this.pitch = 0;
      this.roll = 0;
      this.speed = grindSpeed;

      this.grindScoreAcc += safeDt * 180 * this.combo;
      this.currentTrick = `GRIND +${Math.floor(this.grindScoreAcc)}`;
      this.comboTimer = 2.8;

      const dx = this.pos.x - (r.x ?? 0);
      const dz = this.pos.z - (r.z ?? 0);
      const along = dx * dirX + dz * dirZ;

      if (this.jumpBuffer > 0 || Math.abs(along) > rLen * 0.55) {
        const pts = Math.floor(this.grindScoreAcc);
        if (pts > 20) {
          this.score += pts;
          this.combo = Math.min(this.combo + 1, 10);
          this.tricksLanded += 1;
          this.lastEvents.push({ type: 'trick', label: `RAIL GRIND +${pts}`, points: pts });
        }
        this.grindScoreAcc = 0;
        this.isGrinding = false;
        this.activeRail = null;
        this.isGrounded = false;
        this.vel.y = this.jumpBuffer > 0 ? 8.5 : 3.0;
        this.jumpBuffer = 0;
        this.jumpCooldown = 0.25;
        this.jumpPop = true;
        this.lastEvents.push({ type: 'jump', label: 'JUMP' });
      }
      return this.getSnapshot();
    }

    // Grounded physics
    if (this.isGrounded) {
      this.coyoteTimer = 0.12;
      this.airTime = 0;

      // Heading steering
      const turnSpeed = (this.isTucking ? 1.55 : 2.25) * (0.55 + 0.45 * (surf.grip / 7.2));
      this.heading = wrapAngle(this.heading - steer * turnSpeed * safeDt);

      const fwdX = -Math.sin(this.heading);
      const fwdZ = -Math.cos(this.heading);
      const rightX = Math.cos(this.heading);
      const rightZ = -Math.sin(this.heading);

      // Gravity along slope tangent
      const g = 24.0;
      const dotGN = -g * normal.y;
      const gravSlopeX = -normal.x * dotGN;
      const gravSlopeZ = -normal.z * dotGN;

      this.vel.x += gravSlopeX * safeDt;
      this.vel.z += gravSlopeZ * safeDt;

      // Tucking gives slight aerodynamic boost downhill
      if (this.isTucking) {
        this.vel.x += fwdX * 5.2 * safeDt;
        this.vel.z += fwdZ * 5.2 * safeDt;
      }

      // Project velocity onto ski forward & lateral axes for carving grip
      let vFwd = this.vel.x * fwdX + this.vel.z * fwdZ;
      let vLat = this.vel.x * rightX + this.vel.z * rightZ;

      // Lateral edge grip
      vLat *= Math.exp(-surf.grip * safeDt);

      // Forward drag / braking
      const dragFactor = surf.drag * (this.isTucking ? 0.52 : 1.0);
      vFwd -= vFwd * Math.abs(vFwd) * dragFactor * safeDt;
      if (braking) {
        vFwd = Math.max(0, vFwd - 16.0 * safeDt);
      }

      const maxSpd = surf.maxSpeed * (this.isTucking ? 1.18 : 1.0);
      vFwd = clamp(vFwd, -4, maxSpd);

      this.vel.x = fwdX * vFwd + rightX * vLat;
      this.vel.z = fwdZ * vFwd + rightZ * vLat;

      this.pos.x += this.vel.x * safeDt;
      this.pos.z += this.vel.z * safeDt;

      const newGroundY = this._getHeight(this.pos.x, this.pos.z);
      const slopeDy = newGroundY - groundY;
      this.vel.y = slopeDy / safeDt;

      // Launch off kicker features
      let kickerBoost = 0;
      const kickers = this.features.kickers || [];
      for (const k of kickers) {
        const dx = this.pos.x - k.x;
        const dz = this.pos.z - k.z;
        const r = k.radius ?? 4.0;
        if (dx * dx + dz * dz < r * r && this.jumpCooldown <= 0) {
          kickerBoost = k.boost ?? 10.5;
          break;
        }
      }

      // Jump or kicker launch
      if (kickerBoost > 0 || (this.jumpBuffer > 0 && this.jumpCooldown <= 0)) {
        this.isGrounded = false;
        this.pos.y = newGroundY + 0.15;
        this.vel.y = Math.max(this.vel.y, 0) + (kickerBoost > 0 ? kickerBoost : 8.2);
        this.jumpBuffer = 0;
        this.jumpCooldown = 0.25;
        this.jumpPop = true;
        this.airPitchAcc = 0;
        this.airYawAcc = 0;
        this.airRollAcc = 0;
        this.grabTime = 0;
        this.grabType = null;
        this.currentTrick = '';
        this.lastEvents.push({ type: 'jump', label: kickerBoost > 0 ? 'BIG AIR!' : 'JUMP' });
      } else if (newGroundY < this.pos.y - 0.55) {
        // Ski off a cliff / steep drop
        this.isGrounded = false;
        this.airPitchAcc = 0;
        this.airYawAcc = 0;
        this.airRollAcc = 0;
        this.grabTime = 0;
        this.grabType = null;
      } else {
        this.pos.y = newGroundY;
        const slopePitch = Math.asin(clamp(-normal.z, -0.7, 0.7)) * Math.cos(this.heading);
        this.pitch += (slopePitch - this.pitch) * clamp(10 * safeDt, 0, 1);
        this.roll += (-this.turnRate * 0.35 - this.roll) * clamp(10 * safeDt, 0, 1);
      }
    } else {
      // Airborne physics
      if (this.coyoteTimer > 0) this.coyoteTimer -= safeDt;
      this.airTime += safeDt;

      // Coyote jump
      if (this.jumpBuffer > 0 && this.coyoteTimer > 0 && this.jumpCooldown <= 0) {
        this.vel.y = Math.max(this.vel.y, 0) + 8.0;
        this.jumpBuffer = 0;
        this.coyoteTimer = 0;
        this.jumpCooldown = 0.25;
        this.jumpPop = true;
        this.lastEvents.push({ type: 'jump', label: 'JUMP' });
      }

      // Gravity
      this.vel.y -= 21.5 * safeDt;
      this.pos.x += this.vel.x * safeDt;
      this.pos.y += this.vel.y * safeDt;
      this.pos.z += this.vel.z * safeDt;

      // Air trick rotations
      const flipInput = (input.flipFront || input.up ? 1 : 0) - (input.flipBack || input.down ? 1 : 0);
      const spinInput = (input.spinLeft || input.left ? 1 : 0) - (input.spinRight || input.right ? 1 : 0);

      const pitchRate = flipInput * 6.2;
      const yawRate = spinInput * 5.8;
      const rollRate = (flipInput !== 0 && spinInput !== 0) ? spinInput * 3.0 : 0;

      this.pitch += pitchRate * safeDt;
      this.heading = wrapAngle(this.heading + yawRate * safeDt);
      this.roll += rollRate * safeDt;

      this.airPitchAcc += pitchRate * safeDt;
      this.airYawAcc += yawRate * safeDt;
      this.airRollAcc += rollRate * safeDt;

      if (input.grab) {
        if (!this.grabHeld) {
          this.grabHeld = true;
          this.grabType = GRAB_NAMES[this.grabIndex % GRAB_NAMES.length];
          this.grabIndex += 1;
        }
        this.grabTime += safeDt;
      } else {
        this.grabHeld = false;
      }

      // Live trick name preview
      this.currentTrick = this._buildTrickName(false);

      // Check landing
      const landY = this._getHeight(this.pos.x, this.pos.z);
      if (this.pos.y <= landY) {
        this.pos.y = landY;
        this.isGrounded = true;
        this._resolveLanding();
      }
    }

    // Track speed & max speed
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    if (this.speed > this.maxSpeed) this.maxSpeed = this.speed;
    this.altitude = this.pos.y;

    // Collisions with features
    this._handleCollisions();

    // Progress (0..1)
    const startZ = this.features.startPos?.z ?? 0;
    const totalDist = Math.abs(startZ - this.finishZ) || 600;
    this.progress = clamp(Math.abs(this.pos.z - startZ) / totalDist, 0, 1);

    // Finish line check
    if (this.pos.z <= this.finishZ && !this.isFinished) {
      this.isFinished = true;
      this.lastEvents.push({ type: 'finish', label: 'FINISH!' });
    }

    // Track boundary soft pushback
    const halfWidth = this.features.halfWidth ?? 85;
    if (this.pos.x < -halfWidth) {
      this.pos.x = -halfWidth;
      this.vel.x = Math.abs(this.vel.x) * 0.4;
    } else if (this.pos.x > halfWidth) {
      this.pos.x = halfWidth;
      this.vel.x = -Math.abs(this.vel.x) * 0.4;
    }

    return this.getSnapshot();
  }

  _buildTrickName(final = false) {
    const parts = [];
    const flips = Math.round(Math.abs(this.airPitchAcc) / (Math.PI * 1.65));
    const spins = Math.round(Math.abs(this.airYawAcc) / (Math.PI * 0.85)) * 180;
    const corks = Math.round(Math.abs(this.airRollAcc) / (Math.PI * 1.3));

    if (flips > 0) {
      const dir = this.airPitchAcc > 0 ? 'FRONTFLIP' : 'BACKFLIP';
      parts.push(flips > 1 ? `${flips}x ${dir}` : dir);
    }
    if (corks > 0 && spins >= 360) {
      parts.push(`CORK ${spins}`);
    } else if (spins >= 180) {
      parts.push(`${spins}`);
    }
    if (this.grabType && (this.grabTime > 0.15 || final)) {
      parts.push(this.grabType.toUpperCase());
    }
    return parts.join(' ');
  }

  _resolveLanding() {
    const pErr = Math.abs(wrapAngle(this.pitch));
    const rErr = Math.abs(wrapAngle(this.roll));
    const trickName = this._buildTrickName(true);

    const flips = Math.round(Math.abs(this.airPitchAcc) / (Math.PI * 1.65));
    const spins = Math.round(Math.abs(this.airYawAcc) / (Math.PI * 0.85));
    const hasGrab = this.grabTime > 0.2;

    let basePoints = 0;
    if (flips > 0) basePoints += flips * 350;
    if (spins > 0) basePoints += spins * 140;
    if (hasGrab) basePoints += Math.floor(this.grabTime * 220);

    this.landingImpact = clamp(Math.abs(this.vel.y) / 14, 0.3, 1.0);

    if ((pErr > 1.35 || rErr > 1.45) && this.airTime > 0.45) {
      // Crash landing
      this._triggerCrash('WIPEOUT!');
    } else if (basePoints > 0) {
      const sketchy = pErr > 0.72 || rErr > 0.82;
      const mult = sketchy ? 0.6 : 1.0;
      const pts = Math.round(basePoints * this.combo * mult);
      this.score += pts;
      this.combo = Math.min(this.combo + (sketchy ? 0 : 1), 10);
      this.comboTimer = 3.2;
      this.tricksLanded += 1;
      this.lastEvents.push({
        type: 'trick',
        label: `${sketchy ? 'SKETCHY ' : ''}${trickName || 'AIR'} +${pts}`,
        points: pts,
      });
      this.lastEvents.push({ type: 'land', label: sketchy ? 'SKETCHY' : 'CLEAN' });
    } else if (this.airTime > 0.35) {
      this.lastEvents.push({ type: 'land', label: 'LAND' });
    }

    this.pitch = 0;
    this.roll = 0;
    this.vel.y = 0;
    this.airPitchAcc = 0;
    this.airYawAcc = 0;
    this.airRollAcc = 0;
    this.grabTime = 0;
    this.grabType = null;
    this.grabHeld = false;
    this.currentTrick = '';
  }

  _triggerCrash(label = 'CRASH!') {
    this.isCrashed = true;
    this.crashTimer = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.currentTrick = '';
    this.grabType = null;
    this.lastEvents.push({ type: 'crash', label });
  }

  _handleCollisions() {
    // Trees & Rocks
    const obstacles = [
      ...(this.features.trees || []),
      ...(this.features.rocks || []),
    ];
    for (const o of obstacles) {
      const ox = o.x ?? 0;
      const oz = o.z ?? 0;
      const radius = (o.radius ?? 1.2) + 0.5;
      const dx = this.pos.x - ox;
      const dz = this.pos.z - oz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        const d = Math.sqrt(d2) || 0.01;
        this.pos.x = ox + (dx / d) * radius;
        this.pos.z = oz + (dz / d) * radius;
        if (this.speed > 9) {
          this.vel.x = (dx / d) * this.speed * 0.35;
          this.vel.z = (dz / d) * this.speed * 0.35;
          this._triggerCrash('TREE/ROCK HIT!');
        } else {
          this.vel.x = (dx / d) * 4.0;
          this.vel.z = (dz / d) * 4.0;
        }
        break;
      }
    }

    // Slalom Gates
    const gates = this.features.gates || [];
    for (let i = 0; i < gates.length; i++) {
      if (this.passedGates.has(i)) continue;
      const g = gates[i];
      const gx = g.x ?? 0;
      const gz = g.z ?? 0;
      const halfW = (g.width ?? 7.5) * 0.5;
      if (Math.abs(this.pos.z - gz) < 2.2 && Math.abs(this.pos.x - gx) <= halfW) {
        this.passedGates.add(i);
        const pts = 150 * this.combo;
        this.score += pts;
        this.combo = Math.min(this.combo + 1, 10);
        this.comboTimer = 3.2;
        this.lastEvents.push({ type: 'gate', label: `GATE +${pts}`, points: pts });
      }
    }

    // Rails / Boxes
    if (!this.isGrinding && this.jumpCooldown <= 0) {
      const rails = this.features.rails || [];
      for (const r of rails) {
        const rx = r.x ?? 0;
        const rz = r.z ?? 0;
        const rLen = r.length ?? 14;
        const rWidth = (r.width ?? 1.2) + 0.8;
        const dx = this.pos.x - rx;
        const dz = this.pos.z - rz;
        if (Math.abs(dx) < rWidth && Math.abs(dz) < rLen * 0.5) {
          const ry = r.y ?? (this._getHeight(rx, rz) + 1.0);
          if (Math.abs(this.pos.y - ry) < 1.35) {
            this.isGrinding = true;
            this.activeRail = r;
            this.isGrounded = false;
            this.grindScoreAcc = 0;
            this.lastEvents.push({ type: 'land', label: 'GRIND!' });
            break;
          }
        }
      }
    }
  }

  getSnapshot() {
    return {
      pos: { ...this.pos },
      vel: { ...this.vel },
      heading: this.heading,
      pitch: this.pitch,
      roll: this.roll,
      speed: this.speed,
      altitude: this.altitude,
      isGrounded: this.isGrounded,
      isGrinding: this.isGrinding,
      isCrashed: this.isCrashed,
      isFinished: this.isFinished,
      airTime: this.airTime,
      currentTrick: this.currentTrick,
      score: Math.floor(this.score),
      combo: this.combo,
      lastEvents: this.lastEvents,
      surfaceType: this.surfaceType,
      progress: this.progress,
      maxSpeed: this.maxSpeed,
      tricksLanded: this.tricksLanded,
      turnRate: this.turnRate,
      isTucking: this.isTucking,
      grabType: this.grabType,
      landingImpact: this.landingImpact,
      jumpPop: this.jumpPop,
    };
  }
}
