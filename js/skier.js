import * as THREE from 'three';

function setShadow(obj) {
  obj.castShadow = true;
  obj.receiveShadow = true;
  return obj;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

export class SkierModel {
  constructor(options = {}) {
    this.root = new THREE.Group();
    this.root.name = 'skier_root';

    const jacketColor = options.jacketColor ?? 0xe85d2a;
    const pantsColor = options.pantsColor ?? 0x1e2a38;
    const helmetColor = options.helmetColor ?? 0xf4f7fb;
    const accentColor = options.accentColor ?? 0x00c2ff;
    const skiColor = options.skiColor ?? 0x1a73e8;

    // Materials (PBR MeshStandardMaterial)
    const jacketMat = new THREE.MeshStandardMaterial({
      color: jacketColor,
      roughness: 0.55,
      metalness: 0.08,
    });
    const jacketAccentMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.05,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: pantsColor,
      roughness: 0.72,
      metalness: 0.05,
    });
    const helmetMat = new THREE.MeshStandardMaterial({
      color: helmetColor,
      roughness: 0.2,
      metalness: 0.15,
    });
    const goggleLensMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.05,
      metalness: 0.92,
      emissive: 0x003344,
      emissiveIntensity: 0.25,
    });
    const goggleFrameMat = new THREE.MeshStandardMaterial({
      color: 0x11161d,
      roughness: 0.4,
      metalness: 0.2,
    });
    const gaiterMat = new THREE.MeshStandardMaterial({
      color: 0x222933,
      roughness: 0.9,
      metalness: 0.0,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xe6b89c,
      roughness: 0.65,
      metalness: 0.0,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: 0x181c22,
      roughness: 0.6,
      metalness: 0.1,
    });
    const backpackMat = new THREE.MeshStandardMaterial({
      color: 0x2c3643,
      roughness: 0.8,
      metalness: 0.05,
    });
    const bootMat = new THREE.MeshStandardMaterial({
      color: 0x151921,
      roughness: 0.32,
      metalness: 0.25,
    });
    const bootAccentMat = new THREE.MeshStandardMaterial({
      color: jacketColor,
      roughness: 0.35,
      metalness: 0.2,
    });
    const skiTopMat = new THREE.MeshStandardMaterial({
      color: skiColor,
      roughness: 0.28,
      metalness: 0.25,
    });
    const skiEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.18,
      metalness: 0.92,
    });
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0xd8dee9,
      roughness: 0.25,
      metalness: 0.85,
    });
    const bindingMat = new THREE.MeshStandardMaterial({
      color: 0x262b33,
      roughness: 0.4,
      metalness: 0.5,
    });

    // Pelvis (center of gravity)
    this.pelvis = new THREE.Group();
    this.pelvis.name = 'pelvis';
    this.pelvis.position.set(0, 0.92, 0);
    this.root.add(this.pelvis);

    const pelvisMesh = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.16, 0.2),
      pantsMat
    ));
    this.pelvis.add(pelvisMesh);

    // Torso
    this.torso = new THREE.Group();
    this.torso.name = 'torso';
    this.torso.position.set(0, 0.08, 0);
    this.pelvis.add(this.torso);

    const chestMesh = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.46, 0.23),
      jacketMat
    ));
    chestMesh.position.y = 0.24;
    this.torso.add(chestMesh);

    // Subtle chest stripe
    const stripe = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.39, 0.07, 0.24),
      jacketAccentMat
    ));
    stripe.position.y = 0.34;
    this.torso.add(stripe);

    // Collar
    const collar = setShadow(new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.125, 0.1, 12),
      jacketMat
    ));
    collar.position.y = 0.49;
    this.torso.add(collar);

    // Backpack (on back = +Z since skier faces -Z or forward)
    // Convention: skier faces -Z in Three.js so back is +Z
    const backpack = new THREE.Group();
    backpack.name = 'backpack';
    backpack.position.set(0, 0.25, 0.18);
    const packBody = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.36, 0.14),
      backpackMat
    ));
    backpack.add(packBody);

    const packFlap = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.29, 0.09, 0.155),
      new THREE.MeshStandardMaterial({ color: jacketColor, roughness: 0.65, metalness: 0.05 })
    ));
    packFlap.position.set(0, 0.15, 0.005);
    backpack.add(packFlap);

    const strapGeo = new THREE.BoxGeometry(0.045, 0.32, 0.27);
    const leftStrap = setShadow(new THREE.Mesh(strapGeo, goggleFrameMat));
    leftStrap.position.set(-0.11, 0.02, -0.09);
    const rightStrap = setShadow(new THREE.Mesh(strapGeo, goggleFrameMat));
    rightStrap.position.set(0.11, 0.02, -0.09);
    backpack.add(leftStrap, rightStrap);
    this.torso.add(backpack);

    // Head
    this.head = new THREE.Group();
    this.head.name = 'head';
    this.head.position.set(0, 0.56, 0);
    this.torso.add(this.head);

    // Neck gaiter
    const gaiter = setShadow(new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.096, 0.11, 14),
      gaiterMat
    ));
    gaiter.position.y = 0.02;
    this.head.add(gaiter);

    // Face / head core
    const headCore = setShadow(new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 16, 14),
      skinMat
    ));
    headCore.position.y = 0.1;
    this.head.add(headCore);

    // Helmet
    const helmet = setShadow(new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      helmetMat
    ));
    helmet.position.set(0, 0.115, 0.005);
    this.head.add(helmet);

    // Helmet back shell
    const helmetBack = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.1, 0.13),
      helmetMat
    ));
    helmetBack.position.set(0, 0.08, 0.06);
    this.head.add(helmetBack);

    // Goggles frame (facing -Z)
    const goggleFrame = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.085, 0.06),
      goggleFrameMat
    ));
    goggleFrame.position.set(0, 0.115, -0.098);
    this.head.add(goggleFrame);

    // Reflective tinted goggle lens
    const goggleLens = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.188, 0.064, 0.022),
      goggleLensMat
    ));
    goggleLens.position.set(0, 0.115, -0.125);
    this.head.add(goggleLens);

    // Goggle strap around helmet
    const goggleStrap = setShadow(new THREE.Mesh(
      new THREE.TorusGeometry(0.128, 0.014, 8, 20),
      goggleFrameMat
    ));
    goggleStrap.rotation.x = Math.PI / 2;
    goggleStrap.position.set(0, 0.12, 0.005);
    this.head.add(goggleStrap);

    // Arms
    this.leftArm = this._buildArm(-1, jacketMat, gloveMat, poleMat, goggleFrameMat);
    this.rightArm = this._buildArm(1, jacketMat, gloveMat, poleMat, goggleFrameMat);
    this.torso.add(this.leftArm.shoulder, this.rightArm.shoulder);

    // Legs & Skis
    this.leftLeg = this._buildLeg(-1, pantsMat, bootMat, bootAccentMat, skiTopMat, skiEdgeMat, bindingMat);
    this.rightLeg = this._buildLeg(1, pantsMat, bootMat, bootAccentMat, skiTopMat, skiEdgeMat, bindingMat);
    this.pelvis.add(this.leftLeg.hip, this.rightLeg.hip);

    // Animation state
    this.animTime = 0;
    this.landingSquash = 0;
    this.jumpPop = 0;
    this.prevGrounded = true;
    this.crashAngleX = 0;
    this.crashAngleZ = 0;
    this.polePlantPhase = 0;
  }

  _buildArm(side, jacketMat, gloveMat, poleMat, strapMat) {
    const shoulder = new THREE.Group();
    shoulder.name = side < 0 ? 'left_arm' : 'right_arm';
    shoulder.position.set(side * 0.24, 0.41, 0);

    const shoulderBall = setShadow(new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 10, 10),
      jacketMat
    ));
    shoulder.add(shoulderBall);

    const upperArm = setShadow(new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.05, 0.28, 10),
      jacketMat
    ));
    upperArm.position.y = -0.14;
    shoulder.add(upperArm);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.28, 0);
    shoulder.add(forearm);

    const lowerArm = setShadow(new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.04, 0.25, 10),
      jacketMat
    ));
    lowerArm.position.y = -0.12;
    forearm.add(lowerArm);

    const hand = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.08, 0.072),
      gloveMat
    ));
    hand.position.set(0, -0.26, 0);
    forearm.add(hand);

    // Ski pole
    const pole = new THREE.Group();
    pole.position.set(0, -0.26, -0.02);
    pole.rotation.x = 0.55;

    const grip = setShadow(new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.012, 0.14, 8),
      strapMat
    ));
    pole.add(grip);

    const shaft = setShadow(new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.006, 1.12, 8),
      poleMat
    ));
    shaft.position.y = -0.56;
    pole.add(shaft);

    const strap = setShadow(new THREE.Mesh(
      new THREE.TorusGeometry(0.03, 0.005, 6, 12),
      strapMat
    ));
    strap.position.set(0, 0.05, 0.025);
    strap.rotation.y = Math.PI / 2;
    pole.add(strap);

    const basket = setShadow(new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.008, 12),
      strapMat
    ));
    basket.position.y = -1.04;
    pole.add(basket);

    forearm.add(pole);

    return { shoulder, forearm, pole };
  }

  _buildLeg(side, pantsMat, bootMat, bootAccentMat, skiTopMat, skiEdgeMat, bindingMat) {
    const hip = new THREE.Group();
    hip.name = side < 0 ? 'left_leg' : 'right_leg';
    hip.position.set(side * 0.125, -0.04, 0);

    const thigh = setShadow(new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.068, 0.42, 12),
      pantsMat
    ));
    thigh.position.y = -0.21;
    hip.add(thigh);

    const shin = new THREE.Group();
    shin.position.set(0, -0.42, 0);
    hip.add(shin);

    const lowerLeg = setShadow(new THREE.Mesh(
      new THREE.CylinderGeometry(0.066, 0.058, 0.36, 12),
      pantsMat
    ));
    lowerLeg.position.y = -0.18;
    shin.add(lowerLeg);

    // Ski Boot
    const boot = new THREE.Group();
    boot.position.set(0, -0.38, -0.03);
    shin.add(boot);

    const bootCuff = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.16, 0.12),
      bootMat
    ));
    bootCuff.position.set(0, 0.06, 0.03);
    boot.add(bootCuff);

    const bootFoot = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.105, 0.085, 0.28),
      bootMat
    ));
    bootFoot.position.set(0, -0.02, -0.03);
    boot.add(bootFoot);

    const buckle = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.115, 0.022, 0.04),
      bootAccentMat
    ));
    buckle.position.set(0, 0.03, -0.02);
    boot.add(buckle);

    // Ski Group
    const ski = new THREE.Group();
    ski.position.set(0, -0.455, -0.05);
    shin.add(ski);

    // Main ski deck
    const skiBody = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.125, 0.018, 1.65),
      skiTopMat
    ));
    ski.add(skiBody);

    // Metallic edges
    const edgeGeo = new THREE.BoxGeometry(0.01, 0.014, 1.64);
    const leftEdge = setShadow(new THREE.Mesh(edgeGeo, skiEdgeMat));
    leftEdge.position.set(-0.064, -0.002, 0);
    const rightEdge = setShadow(new THREE.Mesh(edgeGeo, skiEdgeMat));
    rightEdge.position.set(0.064, -0.002, 0);
    ski.add(leftEdge, rightEdge);

    // Curved upturned ski tip (front = -Z)
    const tip = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.014, 0.24),
      skiTopMat
    ));
    tip.position.set(0, 0.036, -0.92);
    tip.rotation.x = 0.38;
    ski.add(tip);

    // Slightly upturned tail (+Z)
    const tail = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.115, 0.014, 0.14),
      skiTopMat
    ));
    tail.position.set(0, 0.018, 0.87);
    tail.rotation.x = -0.26;
    ski.add(tail);

    // Bindings (toe & heel)
    const toeBinding = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.035, 0.09),
      bindingMat
    ));
    toeBinding.position.set(0, 0.022, -0.14);
    const heelBinding = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.045, 0.1),
      bindingMat
    ));
    heelBinding.position.set(0, 0.026, 0.12);
    ski.add(toeBinding, heelBinding);

    return { hip, shin, ski };
  }

  getGroup() {
    return this.root;
  }

  updateAnimation(dt, state = {}) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.1);
    this.animTime += safeDt;

    const isGrounded = state.isGrounded ?? true;
    const isGrinding = state.isGrinding ?? false;
    const isCrashed = state.isCrashed ?? false;
    const isTucking = state.isTucking ?? false;
    const turnRate = clamp(state.turnRate ?? 0, -1, 1);
    const speed = state.speed ?? 0;
    const grabType = state.grabType ?? null;
    const airTime = state.airTime ?? 0;
    const smooth = 10 * safeDt;

    // Detect landing event for knee absorption
    if (!this.prevGrounded && isGrounded) {
      this.landingSquash = clamp((state.landingImpact ?? 0.6), 0.35, 1.0);
    }
    this.prevGrounded = isGrounded;
    this.landingSquash = Math.max(0, this.landingSquash - safeDt * 3.2);

    // Detect jump pop
    if (state.jumpPop) {
      this.jumpPop = 0.22;
    }
    this.jumpPop = Math.max(0, this.jumpPop - safeDt * 1.4);

    if (isCrashed) {
      // Crash tumble pose
      this.crashAngleX += safeDt * 6.0;
      this.crashAngleZ += safeDt * 4.2;
      this.pelvis.position.y = lerp(this.pelvis.position.y, 0.42, smooth * 0.8);
      this.pelvis.rotation.set(
        Math.sin(this.crashAngleX) * 0.9 + 0.8,
        Math.sin(this.crashAngleZ) * 0.6,
        Math.cos(this.crashAngleZ) * 0.9
      );
      this.torso.rotation.set(0.45, Math.sin(this.crashAngleX * 1.3) * 0.4, 0.25);
      this.leftArm.shoulder.rotation.set(-0.9, 0, -1.2);
      this.rightArm.shoulder.rotation.set(-0.4, 0, 1.3);
      this.leftLeg.hip.rotation.set(-0.6, 0.2, -0.35);
      this.rightLeg.hip.rotation.set(-0.2, -0.3, 0.4);
      this.leftLeg.shin.rotation.x = 0.7;
      this.rightLeg.shin.rotation.x = 0.4;
      this.leftLeg.ski.rotation.y = 0.2;
      this.rightLeg.ski.rotation.y = -0.35;
      return;
    }

    // Default athletic stance targets
    let pelvisY = 0.90;
    let pelvisRotX = 0;
    let pelvisRotY = 0;
    let pelvisRotZ = 0;

    let torsoRotX = 0.22;
    let torsoRotY = 0;
    let torsoRotZ = 0;

    let headRotX = -0.14;
    let headRotY = 0;

    let lArmX = -0.45, lArmZ = -0.32, lForeX = -0.6;
    let rArmX = -0.45, rArmZ = 0.32, rForeX = -0.6;

    let lHipX = -0.32, lHipZ = 0, lShinX = 0.58;
    let rHipX = -0.32, rHipZ = 0, rShinX = 0.58;
    let lSkiY = 0, rSkiY = 0;

    if (isGrinding) {
      // Rail grind balance pose
      const wobble = Math.sin(this.animTime * 9.0) * 0.12;
      pelvisY = 0.80;
      pelvisRotY = 0.75; // sideways stance
      torsoRotY = -0.55;
      torsoRotX = 0.18;
      torsoRotZ = wobble * 0.5;
      lArmX = -0.25; lArmZ = -1.15 + wobble; lForeX = -0.3;
      rArmX = -0.25; rArmZ = 1.15 + wobble; rForeX = -0.3;
      lHipX = -0.48; lShinX = 0.82;
      rHipX = -0.42; rShinX = 0.76;
    } else if (!isGrounded) {
      // Airborne trick pose
      pelvisY = 0.96;
      const tuckAmt = 0.35;
      lHipX = -0.55 - tuckAmt * 0.4;
      rHipX = -0.55 - tuckAmt * 0.4;
      lShinX = 0.95;
      rShinX = 0.95;
      torsoRotX = 0.35;
      lArmX = -0.55; lArmZ = -0.75; lForeX = -0.4;
      rArmX = -0.55; rArmZ = 0.75; rForeX = -0.4;

      if (grabType === 'Indy') {
        lHipX = -1.05; rHipX = -0.9; lShinX = 1.35; rShinX = 1.2;
        rArmX = -1.15; rArmZ = -0.15; rForeX = -0.3;
        lArmX = -0.35; lArmZ = -1.1;
        torsoRotX = 0.55; torsoRotY = -0.25;
      } else if (grabType === 'Mute') {
        lHipX = -1.05; rHipX = -0.95; lShinX = 1.35; rShinX = 1.25;
        lArmX = -1.15; lArmZ = 0.2; lForeX = -0.3;
        rArmX = -0.3; rArmZ = 1.15;
        torsoRotX = 0.52; torsoRotY = 0.25;
      } else if (grabType === 'Tail') {
        lHipX = -0.8; rHipX = -1.05; lShinX = 1.1; rShinX = 1.45;
        rArmX = 0.25; rArmZ = 0.45; rForeX = -0.8;
        lArmX = -0.55; lArmZ = -0.95;
        torsoRotX = 0.3; torsoRotY = -0.35;
      } else if (grabType === 'Japan') {
        lHipX = -1.15; rHipX = -0.75; lShinX = 1.5; rShinX = 0.95;
        lSkiY = 0.45; rSkiY = 0.25;
        rArmX = -0.95; rArmZ = 0.35;
        lArmX = -0.4; lArmZ = -1.2;
        torsoRotX = 0.4; torsoRotZ = -0.25;
      } else if (grabType === 'Spread Eagle' || airTime > 1.2) {
        lArmX = -0.1; lArmZ = -1.45; lForeX = -0.1;
        rArmX = -0.1; rArmZ = 1.45; rForeX = -0.1;
        lHipX = -0.15; lHipZ = -0.42; lShinX = 0.15;
        rHipX = -0.15; rHipZ = 0.42; rShinX = 0.15;
        torsoRotX = -0.05;
      }
    } else {
      // Grounded carving / tucking / absorption
      const lean = turnRate * clamp(0.4 + speed / 35, 0.4, 1.0);
      pelvisRotZ = -lean * 0.42;
      torsoRotZ = lean * 0.18; // counter-balance
      torsoRotY = -lean * 0.15;
      headRotY = -lean * 0.22;

      // Knee angulation into turn
      lHipZ = -lean * 0.18;
      rHipZ = -lean * 0.18;

      // Subtle carving bounce & pole plant feel
      if (Math.abs(turnRate) > 0.35 && speed > 4) {
        this.polePlantPhase += safeDt * 6;
        if (turnRate < 0) {
          lArmX = -0.72 + Math.sin(this.polePlantPhase) * 0.1;
        } else {
          rArmX = -0.72 + Math.sin(this.polePlantPhase) * 0.1;
        }
      }

      if (isTucking) {
        pelvisY = 0.72;
        torsoRotX = 0.72;
        headRotX = -0.58;
        lHipX = -0.85; lShinX = 1.38;
        rHipX = -0.85; rShinX = 1.38;
        lArmX = -0.95; lArmZ = -0.12; lForeX = -0.9;
        rArmX = -0.95; rArmZ = 0.12; rForeX = -0.9;
      }

      // Landing absorption
      if (this.landingSquash > 0.01) {
        pelvisY -= this.landingSquash * 0.22;
        lHipX -= this.landingSquash * 0.48;
        rHipX -= this.landingSquash * 0.48;
        lShinX += this.landingSquash * 0.72;
        rShinX += this.landingSquash * 0.72;
        torsoRotX += this.landingSquash * 0.32;
      }

      // Jump pop extension
      if (this.jumpPop > 0.01) {
        pelvisY += this.jumpPop * 0.35;
        lHipX += this.jumpPop * 0.8;
        rHipX += this.jumpPop * 0.8;
        lShinX -= this.jumpPop * 1.1;
        rShinX -= this.jumpPop * 1.1;
      }
    }

    // Apply smooth interpolation
    this.pelvis.position.y = lerp(this.pelvis.position.y, pelvisY, smooth);
    this.pelvis.rotation.x = lerp(this.pelvis.rotation.x, pelvisRotX, smooth);
    this.pelvis.rotation.y = lerp(this.pelvis.rotation.y, pelvisRotY, smooth);
    this.pelvis.rotation.z = lerp(this.pelvis.rotation.z, pelvisRotZ, smooth);

    this.torso.rotation.x = lerp(this.torso.rotation.x, torsoRotX, smooth);
    this.torso.rotation.y = lerp(this.torso.rotation.y, torsoRotY, smooth);
    this.torso.rotation.z = lerp(this.torso.rotation.z, torsoRotZ, smooth);

    this.head.rotation.x = lerp(this.head.rotation.x, headRotX, smooth);
    this.head.rotation.y = lerp(this.head.rotation.y, headRotY, smooth);

    this.leftArm.shoulder.rotation.x = lerp(this.leftArm.shoulder.rotation.x, lArmX, smooth);
    this.leftArm.shoulder.rotation.z = lerp(this.leftArm.shoulder.rotation.z, lArmZ, smooth);
    this.leftArm.forearm.rotation.x = lerp(this.leftArm.forearm.rotation.x, lForeX, smooth);

    this.rightArm.shoulder.rotation.x = lerp(this.rightArm.shoulder.rotation.x, rArmX, smooth);
    this.rightArm.shoulder.rotation.z = lerp(this.rightArm.shoulder.rotation.z, rArmZ, smooth);
    this.rightArm.forearm.rotation.x = lerp(this.rightArm.forearm.rotation.x, rForeX, smooth);

    this.leftLeg.hip.rotation.x = lerp(this.leftLeg.hip.rotation.x, lHipX, smooth);
    this.leftLeg.hip.rotation.z = lerp(this.leftLeg.hip.rotation.z, lHipZ, smooth);
    this.leftLeg.shin.rotation.x = lerp(this.leftLeg.shin.rotation.x, lShinX, smooth);
    this.leftLeg.ski.rotation.y = lerp(this.leftLeg.ski.rotation.y, lSkiY, smooth);

    this.rightLeg.hip.rotation.x = lerp(this.rightLeg.hip.rotation.x, rHipX, smooth);
    this.rightLeg.hip.rotation.z = lerp(this.rightLeg.hip.rotation.z, rHipZ, smooth);
    this.rightLeg.shin.rotation.x = lerp(this.rightLeg.shin.rotation.x, rShinX, smooth);
    this.rightLeg.ski.rotation.y = lerp(this.rightLeg.ski.rotation.y, rSkiY, smooth);
  }
}
