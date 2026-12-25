import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import { isAngleAligned } from './rules';
import type { CollectibleDef, PuzzleDef } from './types';

export interface CollectibleObject {
  def: CollectibleDef;
  mesh: THREE.Group;
  lightGlow?: THREE.PointLight;
  collected: boolean;
  revealed: boolean;
  baseY: number;
}

export interface PuzzleObject {
  def: PuzzleDef;
  group: THREE.Group;
  rotatingPart: THREE.Object3D;
  statusLightMat: THREE.MeshStandardMaterial;
  beamMesh?: THREE.Mesh;
  runeMesh?: THREE.Mesh;
  flameMesh?: THREE.Mesh;
  angleDeg: number;
  symbolIndex: number;
  solved: boolean;
  revealed: boolean;
}

export interface GateObject {
  group: THREE.Group;
  leftDoor: THREE.Mesh;
  rightDoor: THREE.Mesh;
  auraRing: THREE.Mesh;
  auraMat: THREE.MeshBasicMaterial;
  x: number;
  z: number;
  unlocked: boolean;
  openProgress: number;
}

export function createCollectibleMesh(
  def: CollectibleDef,
  mats: MaterialLibrary,
): CollectibleObject {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, def.z);

  const isSeal = def.kind === 'seal';
  const isManuscript = def.kind === 'manuscript';

  // Floating rotating relic silhouette
  if (isSeal) {
    // Ornate golden 8-pointed Shamseh seal with turquoise gem core
    const outer = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.075, 8, 8), mats.goldGlow);
    const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mats.turquoiseGlow);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.08), mats.gold);
    const cross2 = cross.clone();
    cross2.rotation.z = Math.PI / 2;
    group.add(outer, inner, cross, cross2);
  } else if (isManuscript) {
    // Rolled parchment scroll with brass endcaps
    const scroll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.65, 10),
      new THREE.MeshStandardMaterial({ color: 0xeed9ad, roughness: 0.75, metalness: 0.04 }),
    );
    scroll.rotation.z = Math.PI / 2;
    const capL = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 10), mats.gold);
    capL.rotation.z = Math.PI / 2;
    capL.position.x = -0.34;
    const capR = capL.clone();
    capR.position.x = 0.34;
    group.add(scroll, capL, capR);
  } else {
    // Turquoise mystical artifact crystal
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mats.turquoiseGlow);
    gem.scale.set(0.8, 1.35, 0.8);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 6, 16), mats.gold);
    ring.rotation.x = Math.PI / 3;
    group.add(gem, ring);
  }

  // Contact shadow disc directly beneath at floor level
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 14), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -def.y + 0.03;
  group.add(shadow);

  const hiddenByLight = Boolean(def.hiddenByLight);
  if (hiddenByLight) {
    group.traverse((c) => {
      if ((c as THREE.Mesh).isMesh && c !== shadow) {
        c.visible = false;
      }
    });
  }

  return {
    def,
    mesh: group,
    collected: false,
    revealed: !hiddenByLight,
    baseY: def.y,
  };
}

export function createPuzzleObject(
  def: PuzzleDef,
  mats: MaterialLibrary,
  prismTarget?: THREE.Vector3,
): PuzzleObject {
  const group = new THREE.Group();
  group.position.set(def.x, 0, def.z);

  const statusLightMat = new THREE.MeshStandardMaterial({
    color: 0xb67a32,
    emissive: 0x6b3e12,
    emissiveIntensity: 0.6,
    roughness: 0.3,
    metalness: 0.5,
  });

  // Grounded carved pedestal base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.15, 0.4, 8), mats.sandstoneDark);
  plinth.position.y = 0.2;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);

  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.62, 1.05, 8), mats.sandstone);
  column.position.y = 0.92;
  column.castShadow = true;
  group.add(column);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 6, 12), statusLightMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.46;
  group.add(collar);

  const rotatingPart = new THREE.Group();
  rotatingPart.position.y = 1.95;
  group.add(rotatingPart);

  let beamMesh: THREE.Mesh | undefined;
  let runeMesh: THREE.Mesh | undefined;
  let flameMesh: THREE.Mesh | undefined;

  if (def.type === 'mirror') {
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.09, 8, 16), mats.gold);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.58, 18), mats.mirrorGlass);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 16), mats.bronze);
    back.rotation.x = Math.PI / 2;
    back.position.z = -0.06;
    rotatingPart.add(frame, glass, back);

    // Visible light beam pointing along +Z locally
    const beamLen = prismTarget ? Math.hypot(prismTarget.x - def.x, prismTarget.z - def.z) : 14;
    const beamGeo = new THREE.CylinderGeometry(0.08, 0.14, beamLen, 8, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, beamLen * 0.5);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffdf7a,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    beamMesh = new THREE.Mesh(beamGeo, beamMat);
    rotatingPart.add(beamMesh);
  } else if (def.type === 'symbol_dial') {
    // Rotating Persian stone dial with golden pointer
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.24, 8), mats.persianTile);
    wheel.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.07, 6, 12), mats.gold);
    const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 4), mats.turquoiseGlow);
    pointer.position.set(0, 0.58, 0.16);
    rotatingPart.add(wheel, rim, pointer);
  } else if (def.type === 'flame_altar') {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.48, 0.52, 10), mats.gold);
    bowl.position.y = -0.1;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), mats.turquoiseGlow);
    core.position.y = 0.55;
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xffc84a,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    flameMesh = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.8, 8), flameMat);
    flameMesh.position.y = 1.05;
    flameMesh.visible = false;
    rotatingPart.add(bowl, core, flameMesh);
  } else {
    // Hidden inscription stele revealed by Ancient Light
    const stele = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.1, 0.26), mats.sandstoneDark);
    stele.position.y = 0.05;
    stele.castShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.55, 4), mats.gold);
    cap.position.y = 1.32;
    cap.rotation.y = Math.PI / 4;
    rotatingPart.add(stele, cap);

    runeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), mats.inscriptionGlow.clone());
    runeMesh.position.set(0, 0.08, 0.15);
    rotatingPart.add(runeMesh);
  }

  const initialAngle = def.initialAngleDeg ?? 0;
  rotatingPart.rotation.y = THREE.MathUtils.degToRad(initialAngle);

  return {
    def,
    group,
    rotatingPart,
    statusLightMat,
    beamMesh,
    runeMesh,
    flameMesh,
    angleDeg: initialAngle,
    symbolIndex: def.symbolIndex ?? 0,
    solved: false,
    revealed: !def.requiresLight,
  };
}

export function setFlameAltarReady(p: PuzzleObject, ready: boolean): void {
  if (p.def.type !== 'flame_altar' || p.solved) return;
  if (ready) {
    p.statusLightMat.color.setHex(0xffd76a);
    p.statusLightMat.emissive.setHex(0xe89b1e);
    p.statusLightMat.emissiveIntensity = 1.8;
  } else {
    p.statusLightMat.color.setHex(0x6b5642);
    p.statusLightMat.emissive.setHex(0x2a1a10);
    p.statusLightMat.emissiveIntensity = 0.3;
  }
}

export function interactWithPuzzle(p: PuzzleObject): { solvedNow: boolean; messageFa: string } {
  if (p.solved) {
    return { solvedNow: false, messageFa: `${p.def.titleFa} فعال است.` };
  }

  if (p.def.requiresLight && !p.revealed) {
    return { solvedNow: false, messageFa: 'ابتدا با کلید F نور باستانی را بتابانید تا نقش آشکار شود.' };
  }

  if (p.def.type === 'mirror') {
    p.angleDeg = (p.angleDeg + 45) % 360;
    const aligned = isAngleAligned(p.angleDeg, p.def.targetAngleDeg ?? 0, 20);
    if (aligned) {
      p.solved = true;
      p.statusLightMat.color.setHex(0x49d1cf);
      p.statusLightMat.emissive.setHex(0x1f9a9c);
      p.statusLightMat.emissiveIntensity = 2.0;
      return { solvedNow: true, messageFa: `${p.def.titleFa} هم‌راستا شد!` };
    }
    return { solvedNow: false, messageFa: 'آینه چرخانده شد — پرتو را به سوی محراب میانی هدایت کنید.' };
  }

  if (p.def.type === 'symbol_dial') {
    p.symbolIndex = (p.symbolIndex + 1) % 4;
    p.angleDeg = p.symbolIndex * 90;
    if (p.symbolIndex === (p.def.targetSymbol ?? 0)) {
      p.solved = true;
      p.statusLightMat.color.setHex(0x49d1cf);
      p.statusLightMat.emissive.setHex(0x1f9a9c);
      p.statusLightMat.emissiveIntensity = 2.0;
      return { solvedNow: true, messageFa: `${p.def.titleFa} با نقش اصلی هم‌خوان شد!` };
    }
    return { solvedNow: false, messageFa: 'صفحه سنگی چرخید. نقش طلایی را در راستای نور قرار دهید.' };
  }

  if (p.def.type === 'inscription') {
    p.solved = true;
    p.statusLightMat.color.setHex(0xf8d47b);
    p.statusLightMat.emissive.setHex(0xe4b54f);
    p.statusLightMat.emissiveIntensity = 2.2;
    return {
      solvedNow: true,
      messageFa: p.def.loreFa ?? 'کتیبه باستانی رمزگشایی شد.',
    };
  }

  // flame_altar
  p.solved = true;
  if (p.flameMesh) p.flameMesh.visible = true;
  p.statusLightMat.color.setHex(0xffc84a);
  p.statusLightMat.emissive.setHex(0xff7722);
  p.statusLightMat.emissiveIntensity = 2.8;
  return { solvedNow: true, messageFa: 'نخستین شعله برافروخته شد!' };
}

export function createSanctuaryGate(
  x: number,
  z: number,
  mats: MaterialLibrary,
  isFinal = false,
): GateObject {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // Monumental Persian iwan archway with solid jambs
  const jambGeo = new THREE.BoxGeometry(1.8, 7.6, 2.1);
  const leftJamb = new THREE.Mesh(jambGeo, mats.sandstoneDark);
  leftJamb.position.set(-3.3, 3.8, 0);
  leftJamb.castShadow = true;
  leftJamb.receiveShadow = true;
  const rightJamb = leftJamb.clone();
  rightJamb.position.x = 3.3;

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.8, 2.4), mats.persianTile);
  lintel.position.set(0, 8.2, 0);
  lintel.castShadow = true;

  const pediment = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.7, 2.6), mats.gold);
  pediment.position.set(0, 9.3, 0);

  // Ornate arch ring above portal
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.25, 8, 24, Math.PI), mats.gold);
  arch.position.set(0, 5.2, 1.05);

  const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 6.9, 0.35), isFinal ? mats.gold : mats.bronze);
  leftDoor.position.set(-1.2, 3.45, 0);
  leftDoor.castShadow = true;

  const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 6.9, 0.35), isFinal ? mats.gold : mats.bronze);
  rightDoor.position.set(1.2, 3.45, 0);
  rightDoor.castShadow = true;

  const auraMat = new THREE.MeshBasicMaterial({
    color: isFinal ? 0xffd76a : 0x49d1cf,
    transparent: true,
    opacity: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const auraRing = new THREE.Mesh(new THREE.CircleGeometry(2.6, 28), auraMat);
  auraRing.position.set(0, 3.5, 0.45);

  group.add(leftJamb, rightJamb, lintel, pediment, arch, leftDoor, rightDoor, auraRing);

  return {
    group,
    leftDoor,
    rightDoor,
    auraRing,
    auraMat,
    x,
    z,
    unlocked: false,
    openProgress: 0,
  };
}

function disposeGroupGeometries(root: THREE.Object3D): void {
  const seen = new Set<THREE.BufferGeometry>();
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry && !seen.has(m.geometry)) {
      seen.add(m.geometry);
      m.geometry.dispose();
    }
  });
}

export function disposeCollectible(c: CollectibleObject): void {
  disposeGroupGeometries(c.mesh);
}

export function disposePuzzle(p: PuzzleObject): void {
  disposeGroupGeometries(p.group);
  p.statusLightMat.dispose();
  if (p.beamMesh) (p.beamMesh.material as THREE.Material).dispose();
  if (p.runeMesh) (p.runeMesh.material as THREE.Material).dispose();
  if (p.flameMesh) (p.flameMesh.material as THREE.Material).dispose();
}

export function disposeGate(g: GateObject): void {
  disposeGroupGeometries(g.group);
  g.auraMat.dispose();
}
