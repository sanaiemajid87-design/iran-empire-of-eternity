import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import { angleDiffRad, canSeeTarget, computeAvoidanceSteer } from './rules';
import type { AABB, EnemySpawnDef, EnemyState, EnemyType, Vec2 } from './types';

export interface EnemyEntity {
  id: string;
  type: EnemyType;
  nameFa: string;
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  armorMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshBasicMaterial;
  telegraphRing: THREE.Mesh;
  telegraphMat: THREE.MeshBasicMaterial;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;

  x: number;
  y: number;
  z: number;
  yaw: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  attackRange: number;
  attackDamage: number;
  visionRange: number;
  visionAngleDeg: number;

  waypoints: Vec2[];
  waypointIdx: number;
  state: EnemyState;
  stateTimer: number;
  cooldown: number;
  lastKnownX: number;
  lastKnownZ: number;
  knockX: number;
  knockZ: number;
  flashTimer: number;
  koProgress: number;
  gaitPhase: number;
  patternIdx: number;
  hasDealtHitThisSwing: boolean;
  bossPhase: number;
}

export function createEnemyEntity(def: EnemySpawnDef, mats: MaterialLibrary): EnemyEntity {
  const root = new THREE.Group();
  root.position.set(def.x, 0, def.z);
  const body = new THREE.Group();
  root.add(body);

  const isSentinel = def.type === 'sentinel';
  const isHunter = def.type === 'hunter';
  const scale = isSentinel ? 1.72 : isHunter ? 0.94 : 1.06;
  body.scale.setScalar(scale);

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(isSentinel ? 1.55 : 0.72, 16),
    mats.contactShadow,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // Archetype console-grade armor materials
  const armorMat = new THREE.MeshStandardMaterial({
    color: isSentinel ? 0x2a2e38 : isHunter ? 0x42221e : 0x1e222e,
    roughness: isSentinel ? 0.34 : isHunter ? 0.56 : 0.44,
    metalness: isSentinel ? 0.82 : isHunter ? 0.48 : 0.68,
    envMapIntensity: isSentinel ? 1.15 : 0.85,
  });
  const trimMat = isSentinel ? mats.gold : isHunter ? mats.bronze : mats.turquoiseGlow;
  const eyeColor = isSentinel ? 0xffc84a : isHunter ? 0xff5a32 : 0x3ce0dc;
  const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor });

  // Sculpted Lathe Torso (broad armored chest tapering to waist)
  const torsoPts = isHunter
    ? [
        new THREE.Vector2(0.18, 0.72),
        new THREE.Vector2(0.24, 0.94),
        new THREE.Vector2(0.30, 1.18),
        new THREE.Vector2(0.24, 1.34),
      ]
    : [
        new THREE.Vector2(0.21, 0.82),
        new THREE.Vector2(0.24, 1.02),
        new THREE.Vector2(0.33, 1.28),
        new THREE.Vector2(0.28, 1.48),
      ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 14), armorMat);
  torso.scale.set(1.06, 1, 0.78);
  torso.castShadow = true;
  body.add(torso);

  // Armored chest band & glowing rune core
  const chestBand = new THREE.Mesh(new THREE.TorusGeometry(isHunter ? 0.25 : 0.28, 0.032, 6, 14), trimMat);
  chestBand.rotation.x = Math.PI / 2;
  chestBand.position.y = isHunter ? 1.14 : 1.32;
  chestBand.scale.set(1.08, 0.78, 1);
  body.add(chestBand);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(isSentinel ? 0.14 : 0.082, 0), eyeMat);
  core.position.set(0, isHunter ? 1.1 : 1.28, 0.26);
  body.add(core);

  // Armored waist tassets
  const tasset = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.34, 0.26, 10), armorMat);
  tasset.position.y = isHunter ? 0.72 : 0.84;
  tasset.scale.set(1.08, 1, 0.8);
  body.add(tasset);

  // Sculpted Helmet
  const head = new THREE.Mesh(
    isSentinel
      ? new THREE.CylinderGeometry(0.175, 0.215, 0.38, 12)
      : new THREE.ConeGeometry(0.23, 0.44, 10),
    armorMat,
  );
  head.position.y = isHunter ? 1.48 : 1.72;
  head.castShadow = true;
  body.add(head);

  // Glowing visor slit + brow guard
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.13), eyeMat);
  visor.position.set(0, isHunter ? 1.44 : 1.66, 0.17);
  const browGuard = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.04, 0.16), trimMat);
  browGuard.position.set(0, isHunter ? 1.49 : 1.71, 0.165);
  body.add(visor, browGuard);

  if (isSentinel) {
    // Bull-horned Achaemenid golden royal crown
    const hornGeo = new THREE.ConeGeometry(0.068, 0.5, 10);
    const lHorn = new THREE.Mesh(hornGeo, trimMat);
    lHorn.position.set(-0.26, 1.9, 0.02);
    lHorn.rotation.z = 0.82;
    lHorn.rotation.x = 0.18;
    const rHorn = new THREE.Mesh(hornGeo, trimMat);
    rHorn.position.set(0.26, 1.9, 0.02);
    rHorn.rotation.z = -0.82;
    rHorn.rotation.x = 0.18;
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mats.goldGlow);
    crest.position.set(0, 1.98, 0.1);
    const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.028, 8, 16), trimMat);
    crownBand.rotation.x = Math.PI / 2;
    crownBand.position.y = 1.84;
    body.add(lHorn, rHorn, crest, crownBand);
  } else if (isHunter) {
    // Swept dorsal blades for Hunter silhouette
    const spineGeo = new THREE.ConeGeometry(0.075, 0.56, 6);
    const spine = new THREE.Mesh(spineGeo, trimMat);
    spine.position.set(0, 1.32, -0.24);
    spine.rotation.x = -0.9;
    const spineL = new THREE.Mesh(spineGeo, armorMat);
    spineL.position.set(-0.14, 1.24, -0.2);
    spineL.rotation.set(-0.8, 0, 0.35);
    spineL.scale.setScalar(0.75);
    const spineR = spineL.clone();
    spineR.position.x = 0.14;
    spineR.rotation.z = -0.35;
    body.add(spine, spineL, spineR);
  }

  // Layered Pauldrons
  const pGeo = new THREE.SphereGeometry(isSentinel ? 0.22 : 0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const pL = new THREE.Mesh(pGeo, trimMat);
  pL.position.set(-0.37, 1.41, 0);
  pL.rotation.z = 0.32;
  const pR = pL.clone();
  pR.position.x = 0.37;
  pR.rotation.z = -0.32;
  body.add(pL, pR);

  // Arms + Weapons
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.37, 1.36, 0);
  const lMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.068, 0.64, 10), armorMat);
  lMesh.position.y = -0.3;
  lMesh.castShadow = true;
  leftArm.add(lMesh);
  if (isHunter) {
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.52, 6), trimMat);
    claw.position.set(0, -0.68, 0.14);
    claw.rotation.x = Math.PI * 0.42;
    leftArm.add(claw);
  } else if (!isSentinel) {
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.04, 12), mats.iron);
    shield.rotation.z = Math.PI / 2;
    shield.position.set(-0.1, -0.45, 0.12);
    leftArm.add(shield);
  }
  body.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.37, 1.36, 0);
  const rMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.068, 0.64, 10), armorMat);
  rMesh.position.y = -0.3;
  rMesh.castShadow = true;
  rightArm.add(rMesh);

  if (isSentinel) {
    // Colossal glowing gilded mace / halberd
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 1.9, 10), mats.bronze);
    shaft.position.set(0, -0.34, 0.28);
    shaft.rotation.x = Math.PI * 0.35;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 12), trimMat);
    collar.position.set(0, -0.1, 0.78);
    collar.rotation.x = Math.PI * 0.35;
    const headMace = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), mats.goldGlow);
    headMace.position.set(0, -0.02, 1.02);
    rightArm.add(shaft, collar, headMace);
  } else {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 8), mats.bronze);
    hilt.position.set(0, -0.58, 0.04);
    hilt.rotation.x = Math.PI * 0.5;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.88), mats.iron);
    blade.position.set(0, -0.58, 0.42);
    const edgeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.024, 0.82), eyeMat);
    edgeGlow.position.set(0, -0.52, 0.42);
    rightArm.add(hilt, blade, edgeGlow);
  }
  body.add(rightArm);

  // Sculpted Armored Legs & Greaves
  const legGeo = new THREE.CylinderGeometry(0.105, 0.075, 0.78, 10);
  const footGeo = new THREE.BoxGeometry(0.13, 0.1, 0.26);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.145, 0.82, 0);
  const llMesh = new THREE.Mesh(legGeo, armorMat);
  llMesh.position.y = -0.39;
  llMesh.castShadow = true;
  const llFoot = new THREE.Mesh(footGeo, armorMat);
  llFoot.position.set(0, -0.78, 0.06);
  leftLeg.add(llMesh, llFoot);
  body.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.145, 0.82, 0);
  const rlMesh = new THREE.Mesh(legGeo, armorMat);
  rlMesh.position.y = -0.39;
  rlMesh.castShadow = true;
  const rlFoot = new THREE.Mesh(footGeo, armorMat);
  rlFoot.position.set(0, -0.78, 0.06);
  rightLeg.add(rlMesh, rlFoot);
  body.add(rightLeg);

  // Attack telegraph ground ring
  const telegraphMat = new THREE.MeshBasicMaterial({
    color: 0xff5a36,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const teleRadius = isSentinel ? 3.5 : 2.1;
  const telegraphRing = new THREE.Mesh(
    new THREE.RingGeometry(teleRadius * 0.76, teleRadius, 28),
    telegraphMat,
  );
  telegraphRing.rotation.x = -Math.PI / 2;
  telegraphRing.position.y = 0.08;
  telegraphRing.visible = false;
  root.add(telegraphRing);

  // Floating HP bar above non-boss enemies
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.y = isSentinel ? 3.7 : 2.45;
  const hpBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(isSentinel ? 1.8 : 1.0, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x160f0b, side: THREE.DoubleSide }),
  );
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(isSentinel ? 1.72 : 0.94, 0.08),
    new THREE.MeshBasicMaterial({ color: isSentinel ? 0xf5b942 : 0xd64538, side: THREE.DoubleSide }),
  );
  hpBarFill.position.z = 0.01;
  hpBarGroup.add(hpBarBg, hpBarFill);
  hpBarGroup.visible = false;
  root.add(hpBarGroup);

  const stats = isSentinel
    ? { nameFa: 'دیده‌بان کهن', hp: 280, speed: 3.1, attackRange: 3.3, dmg: 26, radius: 1.05 }
    : isHunter
      ? { nameFa: 'شکارچی سایه', hp: 75, speed: 5.5, attackRange: 2.0, dmg: 14, radius: 0.62 }
      : { nameFa: 'نگهبان سایه', hp: 95, speed: 3.4, attackRange: 2.1, dmg: 12, radius: 0.65 };

  return {
    id: def.id,
    type: def.type,
    nameFa: stats.nameFa,
    root,
    body,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    armorMat,
    eyeMat,
    telegraphRing,
    telegraphMat,
    hpBarBg,
    hpBarFill,
    hpBarGroup,
    x: def.x,
    y: 0,
    z: def.z,
    yaw: 0,
    radius: stats.radius,
    hp: stats.hp,
    maxHp: stats.hp,
    speed: stats.speed,
    attackRange: stats.attackRange,
    attackDamage: stats.dmg,
    visionRange: def.visionRange,
    visionAngleDeg: def.visionAngleDeg,
    waypoints: def.waypoints.length > 0 ? def.waypoints : [{ x: def.x, z: def.z }],
    waypointIdx: 0,
    state: 'patrol',
    stateTimer: 0,
    cooldown: 0,
    lastKnownX: def.x,
    lastKnownZ: def.z,
    knockX: 0,
    knockZ: 0,
    flashTimer: 0,
    koProgress: 0,
    gaitPhase: Math.random() * 6,
    patternIdx: 0,
    hasDealtHitThisSwing: false,
    bossPhase: 1,
  };
}

export interface EnemyUpdateResult {
  hitPlayerDamage: number;
  hitPlayerHeavy: boolean;
  attackerX: number;
  attackerZ: number;
  telegraphTriggered: boolean;
}

/**
 * Updates enemy AI (patrol, chase, flank, search, telegraphed windup, attack, recover, stun, KO).
 */
export function updateEnemyAI(
  e: EnemyEntity,
  dt: number,
  playerX: number,
  playerZ: number,
  colliders: readonly AABB[],
  worldRadius: number,
  cameraPos: THREE.Vector3,
  attackTokenAvailable: boolean,
  onConsumeAttackToken: () => void,
  clampWalkable?: (x: number, z: number, radius: number) => { x: number; z: number },
): EnemyUpdateResult {
  const result: EnemyUpdateResult = {
    hitPlayerDamage: 0,
    hitPlayerHeavy: false,
    attackerX: e.x,
    attackerZ: e.z,
    telegraphTriggered: false,
  };

  if (e.state === 'dead') {
    const baseScale = e.type === 'sentinel' ? 1.72 : e.type === 'hunter' ? 0.94 : 1.06;
    e.koProgress = Math.min(1, e.koProgress + dt * 2.2);
    e.body.rotation.x = -Math.PI * 0.48 * e.koProgress;
    e.body.position.y = -0.55 * e.koProgress;
    e.body.scale.setScalar(Math.max(0.01, baseScale * (1 - e.koProgress * 0.35)));
    e.telegraphRing.visible = false;
    e.hpBarGroup.visible = false;
    if (e.koProgress >= 1) {
      e.root.visible = false;
    }
    return result;
  }

  // Boss phase escalation
  if (e.type === 'sentinel' && e.hp < e.maxHp * 0.5 && e.bossPhase === 1) {
    e.bossPhase = 2;
    e.speed = 4.1;
    e.eyeMat.color.setHex(0xff4f2e);
  }

  // Damage flash
  if (e.flashTimer > 0) {
    e.flashTimer -= dt;
    e.armorMat.emissive.setHex(0xffc970);
    e.armorMat.emissiveIntensity = 1.4;
  } else {
    e.armorMat.emissive.setHex(0x000000);
    e.armorMat.emissiveIntensity = 0;
  }

  e.stateTimer += dt;
  e.cooldown = Math.max(0, e.cooldown - dt);

  // Knockback decay with solid bounds clamp
  if (Math.abs(e.knockX) > 0.05 || Math.abs(e.knockZ) > 0.05) {
    let kx = e.x + e.knockX * dt;
    let kz = e.z + e.knockZ * dt;
    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      if (box.maxY < 0.7) continue;
      const cx = Math.max(box.minX, Math.min(kx, box.maxX));
      const cz = Math.max(box.minZ, Math.min(kz, box.maxZ));
      const dx = kx - cx;
      const dz = kz - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < e.radius * e.radius && dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        kx += (dx / d) * (e.radius - d);
        kz += (dz / d) * (e.radius - d);
      }
    }
    const rDist = Math.hypot(kx, kz);
    if (rDist > worldRadius - 1.2) {
      const s = (worldRadius - 1.2) / rDist;
      kx *= s;
      kz *= s;
    }
    if (clampWalkable) {
      const cl = clampWalkable(kx, kz, e.radius);
      kx = cl.x;
      kz = cl.z;
    }
    e.x = kx;
    e.z = kz;
    e.knockX *= Math.exp(-8 * dt);
    e.knockZ *= Math.exp(-8 * dt);
  }

  const distToPlayer = Math.hypot(playerX - e.x, playerZ - e.z);
  const seesPlayer = canSeeTarget(
    e.x,
    e.z,
    e.yaw,
    playerX,
    playerZ,
    e.visionRange,
    e.visionAngleDeg,
    e.type === 'sentinel' ? 12 : 4.2,
  );

  let moveX = 0;
  let moveZ = 0;
  let moveSpeed = 0;
  e.telegraphRing.visible = false;

  if (e.state === 'stunned') {
    e.body.rotation.z = Math.sin(e.stateTimer * 24) * 0.16;
    if (e.stateTimer >= 0.72) {
      e.state = 'chase';
      e.stateTimer = 0;
      e.body.rotation.z = 0;
    }
  } else if (e.state === 'windup') {
    // Telegraph attack clearly for fairness
    const windupDur = e.type === 'sentinel' ? (e.bossPhase === 2 ? 0.56 : 0.75) : e.type === 'hunter' ? 0.36 : 0.48;
    const targetYaw = Math.atan2(playerX - e.x, playerZ - e.z);
    e.yaw += angleDiffRad(e.yaw, targetYaw) * Math.min(1, dt * 6);
    e.rightArm.rotation.x = THREE.MathUtils.damp(e.rightArm.rotation.x, -2.2, 12, dt);
    e.telegraphRing.visible = true;
    const progress = Math.min(1, e.stateTimer / windupDur);
    e.telegraphMat.opacity = 0.25 + progress * 0.55;
    e.telegraphRing.scale.setScalar(0.7 + progress * 0.35);

    if (e.stateTimer >= windupDur) {
      e.state = 'attack';
      e.stateTimer = 0;
      e.hasDealtHitThisSwing = false;
    }
  } else if (e.state === 'attack') {
    const attackDur = 0.28;
    e.rightArm.rotation.x = THREE.MathUtils.damp(e.rightArm.rotation.x, 0.25, 20, dt);
    e.leftArm.rotation.x = THREE.MathUtils.damp(e.leftArm.rotation.x, -0.45, 16, dt);
    if (!e.hasDealtHitThisSwing && e.stateTimer >= 0.06) {
      e.hasDealtHitThisSwing = true;
      const reach = e.attackRange + (e.type === 'sentinel' ? 1.15 : 0.75);
      if (distToPlayer <= reach) {
        result.hitPlayerDamage = e.type === 'sentinel' && e.bossPhase === 2 ? e.attackDamage + 6 : e.attackDamage;
        result.hitPlayerHeavy = e.type === 'sentinel';
      }
    }
    if (e.stateTimer >= attackDur) {
      e.state = 'recover';
      e.stateTimer = 0;
      e.cooldown = e.type === 'sentinel' ? (e.bossPhase === 2 ? 0.95 : 1.35) : e.type === 'hunter' ? 0.7 : 1.1;
      e.patternIdx = (e.patternIdx + 1) % 2;
    }
  } else if (e.state === 'recover') {
    e.rightArm.rotation.x = THREE.MathUtils.damp(e.rightArm.rotation.x, 0, 8, dt);
    e.leftArm.rotation.x = THREE.MathUtils.damp(e.leftArm.rotation.x, 0, 8, dt);
    if (e.stateTimer >= 0.45) {
      e.state = 'chase';
      e.stateTimer = 0;
    }
  } else if (e.state === 'patrol') {
    if (seesPlayer) {
      e.state = 'chase';
      e.stateTimer = 0;
      e.lastKnownX = playerX;
      e.lastKnownZ = playerZ;
    } else {
      const wp = e.waypoints[e.waypointIdx];
      const wpDist = Math.hypot(wp.x - e.x, wp.z - e.z);
      if (wpDist < 1.1) {
        e.waypointIdx = (e.waypointIdx + 1) % e.waypoints.length;
      } else {
        const steer = computeAvoidanceSteer(e.x, e.z, wp.x, wp.z, colliders);
        moveX = steer.x;
        moveZ = steer.z;
        moveSpeed = e.speed * 0.48;
      }
    }
  } else if (e.state === 'chase') {
    if (seesPlayer) {
      e.lastKnownX = playerX;
      e.lastKnownZ = playerZ;
      e.stateTimer = 0;
    } else if (e.stateTimer > 3.2) {
      e.state = 'search';
      e.stateTimer = 0;
    }

    if (distToPlayer <= e.attackRange && e.cooldown <= 0 && attackTokenAvailable) {
      e.state = 'windup';
      e.stateTimer = 0;
      result.telegraphTriggered = true;
      onConsumeAttackToken();
    } else if (distToPlayer > e.attackRange * 0.78) {
      // Hunters flank sideways slightly while pursuing
      let targetX = e.lastKnownX;
      let targetZ = e.lastKnownZ;
      if (e.type === 'hunter' && distToPlayer > 3.2) {
        const ang = Math.atan2(playerZ - e.z, playerX - e.x) + Math.PI * 0.25 * (e.patternIdx === 0 ? 1 : -1);
        targetX = playerX - Math.cos(ang) * 2.2;
        targetZ = playerZ - Math.sin(ang) * 2.2;
      }
      const steer = computeAvoidanceSteer(e.x, e.z, targetX, targetZ, colliders);
      moveX = steer.x;
      moveZ = steer.z;
      moveSpeed = e.speed;
    }
  } else if (e.state === 'search') {
    e.yaw += dt * 1.4;
    if (seesPlayer) {
      e.state = 'chase';
      e.stateTimer = 0;
    } else if (e.stateTimer > 3.4) {
      e.state = 'patrol';
      e.stateTimer = 0;
    }
  }

  // Apply movement & simple obstacle clamp
  if (moveSpeed > 0.01) {
    let nx = e.x + moveX * moveSpeed * dt;
    let nz = e.z + moveZ * moveSpeed * dt;
    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      if (box.maxY < 0.7) continue;
      const cx = Math.max(box.minX, Math.min(nx, box.maxX));
      const cz = Math.max(box.minZ, Math.min(nz, box.maxZ));
      const dx = nx - cx;
      const dz = nz - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < e.radius * e.radius && dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        nx += (dx / d) * (e.radius - d);
        nz += (dz / d) * (e.radius - d);
      }
    }
    const rDist = Math.hypot(nx, nz);
    if (rDist > worldRadius - 1.2) {
      const s = (worldRadius - 1.2) / rDist;
      nx *= s;
      nz *= s;
    }
    if (clampWalkable) {
      const cl = clampWalkable(nx, nz, e.radius);
      nx = cl.x;
      nz = cl.z;
    }
    e.x = nx;
    e.z = nz;
    const desiredYaw = Math.atan2(moveX, moveZ);
    e.yaw += angleDiffRad(e.yaw, desiredYaw) * Math.min(1, dt * 8);

    e.gaitPhase += dt * moveSpeed * 1.9;
    e.leftLeg.rotation.x = Math.sin(e.gaitPhase) * 0.62;
    e.rightLeg.rotation.x = -Math.sin(e.gaitPhase) * 0.62;
    e.body.position.y = Math.abs(Math.cos(e.gaitPhase)) * 0.06;
  } else {
    e.leftLeg.rotation.x = THREE.MathUtils.damp(e.leftLeg.rotation.x, 0, 10, dt);
    e.rightLeg.rotation.x = THREE.MathUtils.damp(e.rightLeg.rotation.x, 0, 10, dt);
  }

  e.root.position.set(e.x, e.y, e.z);
  e.root.rotation.y = e.yaw;

  // Floating HP bar for injured non-boss enemies
  if (e.type !== 'sentinel' && e.hp < e.maxHp) {
    e.hpBarGroup.visible = true;
    e.hpBarGroup.lookAt(cameraPos);
    const ratio = Math.max(0.01, e.hp / e.maxHp);
    e.hpBarFill.scale.x = ratio;
    e.hpBarFill.position.x = -(1 - ratio) * 0.47;
  } else {
    e.hpBarGroup.visible = false;
  }

  return result;
}

export function disposeEnemy(e: EnemyEntity): void {
  const seen = new Set<THREE.BufferGeometry>();
  e.root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry && !seen.has(m.geometry)) {
      seen.add(m.geometry);
      m.geometry.dispose();
    }
  });
  e.armorMat.dispose();
  e.eyeMat.dispose();
  e.telegraphMat.dispose();
  (e.hpBarBg.material as THREE.Material).dispose();
  (e.hpBarFill.material as THREE.Material).dispose();
}
