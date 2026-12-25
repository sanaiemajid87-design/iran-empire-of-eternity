import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MaterialLibrary } from './materials';
import type { TextureBundle } from './textures';
import type { PlayerAnimState } from './types';

/**
 * Applies crisp front-projected (+Z) planar UVs onto an eye sphere so the painted
 * iris/pupil/catchlight always sits centered and undistorted facing forward.
 */
function applyPlanarFrontUVs(geo: THREE.SphereGeometry, radius: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (z >= -radius * 0.15) {
      const u = THREE.MathUtils.clamp(0.5 + (x / (radius * 1.15)) * 0.48, 0.02, 0.98);
      const v = THREE.MathUtils.clamp(0.5 + (y / (radius * 1.15)) * 0.48, 0.02, 0.98);
      uv.setXY(i, u, v);
    } else {
      uv.setXY(i, 0.05, 0.5);
    }
  }
  uv.needsUpdate = true;
}

/**
 * Anatomically sculpted, high-detail 3D protagonist: ARMAN.
 * Supports optional external MetaHuman/GLB model override via loadExternalCharacterGlb(url).
 * Pivoted at bottom-center (feet at y = 0), facing +Z locally.
 */
export class ArmanCharacter {
  public readonly root = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();

  private readonly proceduralRoot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly rightForearm = new THREE.Group();
  private readonly leftForearm = new THREE.Group();
  private readonly leftLeg = new THREE.Group();
  private readonly rightLeg = new THREE.Group();
  private readonly cloakPivot = new THREE.Group();
  private readonly cloakGeo: THREE.PlaneGeometry;
  private readonly cloakBasePos: Float32Array;
  private readonly swordMesh: THREE.Group;
  private readonly pendantMat: THREE.MeshStandardMaterial;
  private readonly pendantLight: THREE.PointLight;
  private readonly cloakMat: THREE.MeshPhysicalMaterial;
  private readonly tunicMat: THREE.MeshPhysicalMaterial;
  private readonly shadowDisc: THREE.Mesh;
  private readonly swordTrailMat: THREE.MeshBasicMaterial;
  private readonly swordTrail: THREE.Mesh;
  private readonly ownedMaterials: THREE.Material[] = [];

  // Optional external GLB / MetaHuman state
  private externalRoot: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private glbActions = new Map<string, THREE.AnimationAction>();
  private activeGlbAction: THREE.AnimationAction | null = null;

  private gaitPhase = 0;
  private flashTimer = 0;
  private animState: PlayerAnimState = 'idle';
  private stateTime = 0;
  private squashX = 1;
  private squashY = 1;
  private lastYaw = 0;

  constructor(mats: MaterialLibrary, tex: TextureBundle, isSoftwareGl: boolean) {
    this.root.add(this.bodyPivot);
    this.bodyPivot.add(this.proceduralRoot);

    // Contact shadow grounding disc
    this.shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.72, 24),
      mats.contactShadow,
    );
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.02;
    this.root.add(this.shadowDisc);

    // --- Calibrated Console-Grade Character PBR Materials ---
    this.tunicMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.heroClothMap,
      normalMap: tex.heroClothNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.78,
      metalness: 0.08,
      sheen: isSoftwareGl ? 0 : 0.48,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0x3b6380),
      envMapIntensity: isSoftwareGl ? 0.55 : 0.85,
    });

    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0xc8a488,
      map: tex.heroLeatherMap,
      normalMap: tex.heroLeatherNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.56,
      metalness: 0.14,
      envMapIntensity: isSoftwareGl ? 0.6 : 0.92,
    });

    const darkLeatherMat = new THREE.MeshStandardMaterial({
      color: 0x623e27,
      map: tex.heroLeatherMap,
      normalMap: tex.heroLeatherNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.6,
      metalness: 0.1,
    });

    const skinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.heroSkinMap,
      normalMap: tex.heroSkinNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.58,
      metalness: 0.0,
      sheen: isSoftwareGl ? 0 : 0.22,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xe89974),
      envMapIntensity: isSoftwareGl ? 0.45 : 0.65,
    });

    const faceMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.heroFaceMap,
      normalMap: tex.heroSkinNormal,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughness: 0.54,
      metalness: 0.0,
      sheen: isSoftwareGl ? 0 : 0.24,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xec9e7a),
      envMapIntensity: isSoftwareGl ? 0.45 : 0.65,
    });

    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.heroEyeMap,
      roughness: 0.05,
      metalness: 0.02,
      clearcoat: isSoftwareGl ? 0 : 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 1.4,
    });

    const hairMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.heroHairMap,
      normalMap: tex.heroHairNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.64,
      metalness: 0.08,
      envMapIntensity: isSoftwareGl ? 0.5 : 0.85,
    });

    this.cloakMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.heroCloakMap,
      roughness: 0.8,
      metalness: 0.04,
      sheen: isSoftwareGl ? 0 : 0.65,
      sheenRoughness: 0.58,
      sheenColor: new THREE.Color(0xc93a32),
      side: THREE.DoubleSide,
      envMapIntensity: isSoftwareGl ? 0.45 : 0.72,
    });

    const sashMat = new THREE.MeshPhysicalMaterial({
      color: 0x168f94,
      roughness: 0.5,
      metalness: 0.14,
      sheen: isSoftwareGl ? 0 : 0.55,
      sheenColor: new THREE.Color(0x52e0dc),
    });

    this.pendantMat = new THREE.MeshStandardMaterial({
      color: 0xffd76a,
      emissive: 0xf2a322,
      emissiveIntensity: 0.9,
      metalness: 0.9,
      roughness: 0.16,
    });

    const damascusMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6edf4,
      map: tex.heroDamascusMap,
      metalness: 0.95,
      roughness: 0.18,
      clearcoat: isSoftwareGl ? 0 : 0.6,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.35,
    });

    this.ownedMaterials.push(
      leatherMat,
      darkLeatherMat,
      skinMat,
      faceMat,
      eyeMat,
      hairMat,
      sashMat,
      damascusMat,
    );

    // --- Sculpted Anatomical Torso (LatheGeometry chest -> ribs -> waist -> hips) ---
    const torsoPts = [
      new THREE.Vector2(0.18, 0.88),
      new THREE.Vector2(0.195, 0.98),
      new THREE.Vector2(0.215, 1.12),
      new THREE.Vector2(0.262, 1.28),
      new THREE.Vector2(0.258, 1.39),
      new THREE.Vector2(0.19, 1.47),
      new THREE.Vector2(0.105, 1.50),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPts, 18);
    const torso = new THREE.Mesh(torsoGeo, this.tunicMat);
    torso.scale.set(1.06, 1.0, 0.72);
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.proceduralRoot.add(torso);

    // Embossed Leather Lamellar Breastplate overlapping upper chest
    const armorPts = [
      new THREE.Vector2(0.21, 1.08),
      new THREE.Vector2(0.232, 1.18),
      new THREE.Vector2(0.272, 1.31),
      new THREE.Vector2(0.258, 1.41),
      new THREE.Vector2(0.175, 1.46),
    ];
    const breastplate = new THREE.Mesh(new THREE.LatheGeometry(armorPts, 16), leatherMat);
    breastplate.scale.set(1.05, 1.0, 0.74);
    breastplate.castShadow = true;
    this.proceduralRoot.add(breastplate);

    // Flared lower tunic skirt / coat tails
    const skirtPts = [
      new THREE.Vector2(0.325, 0.56),
      new THREE.Vector2(0.285, 0.72),
      new THREE.Vector2(0.228, 0.86),
      new THREE.Vector2(0.205, 0.93),
    ];
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPts, 16), this.tunicMat);
    skirt.scale.set(1.08, 1.0, 0.76);
    skirt.castShadow = true;
    this.proceduralRoot.add(skirt);

    // Pleated Turquoise Silk Sash + Embossed Belt + Gold Shamseh Buckle
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.055, 8, 22), sashMat);
    sash.rotation.x = Math.PI / 2;
    sash.position.y = 0.93;
    sash.scale.set(1.08, 0.77, 1.0);
    this.proceduralRoot.add(sash);

    const sashTail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.34, 0.024), sashMat);
    sashTail.position.set(0.11, 0.76, 0.195);
    sashTail.rotation.z = 0.18;
    sashTail.rotation.x = -0.14;
    this.proceduralRoot.add(sashTail);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.232, 0.052, 18), leatherMat);
    belt.position.y = 0.955;
    belt.scale.set(1.08, 1, 0.77);
    this.proceduralRoot.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.078, 0.044), mats.gold);
    buckle.position.set(0, 0.955, 0.182);
    const buckleGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), mats.turquoiseGlow);
    buckleGem.position.set(0, 0.955, 0.204);
    this.proceduralRoot.add(buckle, buckleGem);

    // Flush front-mounted leather baldric straps (never clip through collar or back cloak)
    const strapGeo = new THREE.BoxGeometry(0.044, 0.42, 0.018);
    const strap1 = new THREE.Mesh(strapGeo, darkLeatherMat);
    strap1.position.set(-0.075, 1.24, 0.192);
    strap1.rotation.z = 0.48;
    strap1.rotation.x = -0.1;
    const strap2 = new THREE.Mesh(strapGeo, darkLeatherMat);
    strap2.position.set(0.075, 1.24, 0.192);
    strap2.rotation.z = -0.48;
    strap2.rotation.x = -0.1;
    this.proceduralRoot.add(strap1, strap2);

    // Ancient Shamseh Pendant on chest (+Z front)
    const pendant = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), this.pendantMat);
    pendant.position.set(0, 1.29, 0.21);
    pendant.scale.set(1, 1, 0.45);
    const pendantRim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 8, 16), mats.gold);
    pendantRim.position.set(0, 1.29, 0.206);
    this.proceduralRoot.add(pendant, pendantRim);

    this.pendantLight = new THREE.PointLight(0xffcb5c, 1.0, 7.5, 1.5);
    this.pendantLight.position.set(0, 1.32, 0.4);
    this.proceduralRoot.add(this.pendantLight);

    // --- Sculpted High-Detail Head, Realistic UV Face, Glossy Eyes & Layered Hair ---
    this.headGroup.position.set(0, 1.51, 0.01);
    this.proceduralRoot.add(this.headGroup);

    // Anatomical tapered neck
    const neckPts = [
      new THREE.Vector2(0.095, -0.02),
      new THREE.Vector2(0.072, 0.055),
      new THREE.Vector2(0.078, 0.12),
    ];
    const neck = new THREE.Mesh(new THREE.LatheGeometry(neckPts, 14), skinMat);
    neck.castShadow = true;
    this.headGroup.add(neck);

    // Sculpted ovoid head with contoured jawline (u=0.5 aligned STRICTLY to +Z front via phiStart=-PI/2)
    const headGeo = new THREE.SphereGeometry(0.142, 28, 22, -Math.PI / 2, Math.PI * 2);
    const hp = headGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hp.count; i++) {
      let hx = hp.getX(i);
      let hy = hp.getY(i);
      let hz = hp.getZ(i);
      // Elongate cranium vertically and slightly narrow jawline toward chin
      hy *= 1.12;
      if (hy < 0) {
        const t = THREE.MathUtils.clamp(-hy / 0.16, 0, 1);
        hx *= 1 - t * 0.26;
        if (hz > 0) hz *= 1 + t * 0.08; // heroic strong chin
      }
      // Subtle cheekbone ridge
      if (hy > -0.04 && hy < 0.03 && hz > 0.04) {
        hx *= 1.03;
      }
      // Subtle brow ridge overhang for realistic eye sockets
      if (hy > 0.025 && hy < 0.055 && hz > 0.06 && Math.abs(hx) < 0.075) {
        hz += 0.009;
      }
      // Slight eye socket recess
      if (hy > -0.01 && hy < 0.028 && hz > 0.08 && Math.abs(hx) > 0.018 && Math.abs(hx) < 0.072) {
        hz -= 0.01;
      }
      hp.setXYZ(i, hx, hy, hz);
    }
    headGeo.computeVertexNormals();
    const head = new THREE.Mesh(headGeo, faceMat);
    head.position.y = 0.205;
    head.castShadow = true;
    head.receiveShadow = true;
    this.headGroup.add(head);

    // Sculpted nose bridge, tip & subtle wings
    const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.058, 0.036), skinMat);
    noseBridge.position.set(0, 0.205, 0.145);
    noseBridge.rotation.x = -0.22;
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), skinMat);
    noseTip.scale.set(1.15, 0.85, 1.0);
    noseTip.position.set(0, 0.178, 0.158);
    this.headGroup.add(noseBridge, noseTip);

    // Sculpted ears
    const earGeo = new THREE.SphereGeometry(0.028, 10, 8);
    earGeo.scale(0.38, 1.15, 0.72);
    const earL = new THREE.Mesh(earGeo, skinMat);
    earL.position.set(-0.132, 0.2, -0.005);
    earL.rotation.z = 0.12;
    const earR = earL.clone();
    earR.position.x = 0.132;
    earR.rotation.z = -0.12;
    this.headGroup.add(earL, earR);

    // Glossy recessed iris/sclera/catchlight eyeballs with crisp planar +Z UVs
    const eyeGeo = new THREE.SphereGeometry(0.019, 16, 12);
    applyPlanarFrontUVs(eyeGeo, 0.019);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.042, 0.223, 0.114);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.042;

    // Subtle upper eyelids giving Arman a calm, focused, heroic expression
    const lidGeo = new THREE.SphereGeometry(0.0215, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.44);
    const lidL = new THREE.Mesh(lidGeo, skinMat);
    lidL.position.set(-0.042, 0.225, 0.115);
    lidL.rotation.x = 0.22;
    const lidR = lidL.clone();
    lidR.position.x = 0.042;
    this.headGroup.add(eyeL, eyeR, lidL, lidR);

    // Realistic Layered Hair Crown swept back cleanly above forehead & eyebrows
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.147, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.48),
      hairMat,
    );
    hairCrown.position.set(0, 0.242, -0.02);
    hairCrown.scale.set(1.01, 1.1, 1.07);
    hairCrown.rotation.x = 0.28;
    hairCrown.castShadow = true;
    this.headGroup.add(hairCrown);

    // Back hair volume flowing softly to nape
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.136, 18, 14), hairMat);
    hairBack.position.set(0, 0.188, -0.072);
    hairBack.scale.set(0.96, 1.08, 0.85);
    this.headGroup.add(hairBack);

    // Soft sculpted wavy hair tufts sweeping smoothly back along upper crown & temples
    const tuftGeo = new THREE.SphereGeometry(0.044, 12, 10);
    const tuftConfigs: Array<[number, number, number, number, number, number, number, number, number]> = [
      [-0.072, 0.312, 0.036, 0.9, 0.58, 1.45, 0.15, -0.22, 0.2],
      [0.0, 0.326, 0.038, 1.15, 0.62, 1.45, 0.12, 0.0, 0.0],
      [0.072, 0.312, 0.036, 0.9, 0.58, 1.45, 0.15, 0.22, -0.2],
      [-0.125, 0.222, -0.015, 0.42, 1.25, 0.82, 0.12, 0.18, 0.12],
      [0.125, 0.222, -0.015, 0.42, 1.25, 0.82, 0.12, -0.18, -0.12],
    ];
    for (const [lx, ly, lz, sx, sy, sz, rx, ry, rz] of tuftConfigs) {
      const tuft = new THREE.Mesh(tuftGeo, hairMat);
      tuft.position.set(lx, ly, lz);
      tuft.scale.set(sx, sy, sz);
      tuft.rotation.set(rx, ry, rz);
      this.headGroup.add(tuft);
    }

    // Heroic Bronze Warrior Circlet with Turquoise Cabochon
    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.143, 0.011, 8, 28), mats.gold);
    circlet.rotation.x = Math.PI / 2 - 0.12;
    circlet.position.set(0, 0.268, 0.008);
    circlet.scale.set(1.0, 1.07, 1);
    const circletGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.017, 0), mats.turquoiseGlow);
    circletGem.position.set(0, 0.264, 0.156);
    circletGem.scale.set(1, 1.15, 0.52);
    this.headGroup.add(circlet, circletGem);

    // Draped Velvet Collar Scarf wrapping shoulders
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.058, 10, 20), this.cloakMat);
    collar.rotation.x = Math.PI / 2 + 0.12;
    collar.position.set(0, 1.47, -0.01);
    collar.scale.set(1.16, 0.88, 1);
    collar.castShadow = true;
    this.proceduralRoot.add(collar);

    // --- Subdivided Billowing Crimson Velvet Cloak (real-time vertex wave sim!) ---
    this.cloakPivot.position.set(0, 1.45, -0.215);
    this.proceduralRoot.add(this.cloakPivot);

    this.cloakGeo = new THREE.PlaneGeometry(0.76, 1.24, 10, 14);
    // Shift vertices so top edge attaches at y = 0 and cape flares wider toward bottom
    const cp = this.cloakGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      const cy = cp.getY(i) - 0.62; // range 0 down to -1.24
      const t = THREE.MathUtils.clamp(-cy / 1.24, 0, 1);
      const cx = cp.getX(i) * (0.72 + t * 0.42);
      const cz = -Math.pow(t, 1.4) * 0.09 + Math.sin((cx / 0.4) * Math.PI) * 0.03 * t;
      cp.setXYZ(i, cx, cy, cz);
    }
    this.cloakGeo.computeVertexNormals();
    this.cloakBasePos = new Float32Array(cp.array);

    const cloakMesh = new THREE.Mesh(this.cloakGeo, this.cloakMat);
    cloakMesh.castShadow = true;
    cloakMesh.receiveShadow = true;
    this.cloakPivot.add(cloakMesh);

    // --- Layered Armored Pauldrons with Gold Trim ---
    const pauldronGeo = new THREE.SphereGeometry(0.118, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const pauldronTrimGeo = new THREE.TorusGeometry(0.115, 0.012, 6, 18);
    for (const side of [-1, 1]) {
      const pGrp = new THREE.Group();
      pGrp.position.set(side * 0.285, 1.41, 0);
      pGrp.rotation.z = -side * 0.36;
      const pMesh = new THREE.Mesh(pauldronGeo, leatherMat);
      pMesh.castShadow = true;
      const pTrim = new THREE.Mesh(pauldronTrimGeo, mats.gold);
      pTrim.rotation.x = Math.PI / 2;
      pTrim.position.y = 0.01;
      pGrp.add(pMesh, pTrim);
      this.proceduralRoot.add(pGrp);
    }

    // --- Left Arm + Ornate Embossed Persian Sipar Round Shield ---
    this.leftArm.position.set(-0.305, 1.38, 0);
    this.proceduralRoot.add(this.leftArm);

    const lUpper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.056, 0.31, 12),
      this.tunicMat,
    );
    lUpper.position.y = -0.155;
    lUpper.castShadow = true;
    this.leftArm.add(lUpper);

    this.leftForearm.position.set(0, -0.3, 0);
    this.leftArm.add(this.leftForearm);

    const lBracer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.044, 0.27, 12),
      leatherMat,
    );
    lBracer.position.set(0, -0.13, 0.03);
    lBracer.rotation.x = -0.22;
    lBracer.castShadow = true;
    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
    lHand.position.set(0, -0.275, 0.058);
    this.leftForearm.add(lBracer, lHand);

    // Ornate Sipar round Persian shield
    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(-0.085, -0.12, 0.14);
    shieldGroup.rotation.y = -Math.PI * 0.35;
    const shieldDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.038, 22), mats.bronze);
    shieldDisc.rotation.x = Math.PI / 2;
    shieldDisc.castShadow = true;
    const shieldInner = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 6, 22), mats.gold);
    shieldInner.position.z = 0.022;
    const shieldBoss = new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 10), mats.gold);
    shieldBoss.position.z = 0.025;
    shieldBoss.scale.set(1, 1, 0.58);
    const shieldGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), mats.turquoiseGlow);
    shieldGem.position.z = 0.068;
    const shieldRim = new THREE.Mesh(new THREE.TorusGeometry(0.272, 0.02, 8, 24), mats.gold);
    shieldGroup.add(shieldDisc, shieldInner, shieldBoss, shieldGem, shieldRim);
    this.leftForearm.add(shieldGroup);

    // --- Right Arm + Detailed Damascus Steel Persian Shamshir ---
    this.rightArm.position.set(0.305, 1.38, 0);
    this.proceduralRoot.add(this.rightArm);

    const rUpper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.056, 0.31, 12),
      this.tunicMat,
    );
    rUpper.position.y = -0.155;
    rUpper.castShadow = true;
    this.rightArm.add(rUpper);

    this.rightForearm.position.set(0, -0.3, 0);
    this.rightArm.add(this.rightForearm);

    const rBracer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.044, 0.27, 12),
      leatherMat,
    );
    rBracer.position.set(0, -0.13, 0.03);
    rBracer.rotation.x = -0.22;
    rBracer.castShadow = true;
    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
    rHand.position.set(0, -0.275, 0.058);
    this.rightForearm.add(rBracer, rHand);

    this.swordMesh = new THREE.Group();
    this.swordMesh.position.set(0, -0.265, 0.075);
    this.swordMesh.rotation.x = Math.PI * 0.42;

    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.018, 0.22, 10), darkLeatherMat);
    hilt.position.y = -0.02;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.028, 0.044), mats.gold);
    guard.position.y = 0.092;
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), mats.gold);
    pommel.position.y = -0.14;
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.14, 7), this.cloakMat);
    tassel.position.set(0, -0.22, 0);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.024, 0.1);
    bladeShape.lineTo(0.028, 0.1);
    bladeShape.quadraticCurveTo(0.052, 0.52, 0.165, 0.98);
    bladeShape.quadraticCurveTo(0.068, 0.74, -0.024, 0.1);
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.003,
      bevelSegments: 2,
    });
    bladeGeo.translate(0, 0, -0.007);
    const blade = new THREE.Mesh(bladeGeo, damascusMat);
    blade.castShadow = true;
    this.swordMesh.add(hilt, guard, pommel, tassel, blade);
    this.rightForearm.add(this.swordMesh);

    // Golden energy slash arc (visible during attacks)
    this.swordTrailMat = new THREE.MeshBasicMaterial({
      color: 0xffd56e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.swordTrail = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 1.9, 24, 1, -Math.PI * 0.45, Math.PI * 0.9),
      this.swordTrailMat,
    );
    this.swordTrail.rotation.x = -Math.PI / 2;
    this.swordTrail.position.set(0, 1.12, 0.5);
    this.swordTrail.visible = false;
    this.bodyPivot.add(this.swordTrail);

    // --- Sculpted Muscular Legs, Greaves & Turned Leather Boots ---
    const thighPts = [
      new THREE.Vector2(0.066, -0.41),
      new THREE.Vector2(0.088, -0.22),
      new THREE.Vector2(0.095, -0.04),
    ];
    const thighGeo = new THREE.LatheGeometry(thighPts, 12);
    const bootPts = [
      new THREE.Vector2(0.056, -0.78),
      new THREE.Vector2(0.068, -0.58),
      new THREE.Vector2(0.076, -0.40),
    ];
    const bootGeo = new THREE.LatheGeometry(bootPts, 12);

    const makeLeg = (xOffset: number, grp: THREE.Group) => {
      grp.position.set(xOffset, 0.84, 0);
      const thigh = new THREE.Mesh(thighGeo, this.tunicMat);
      thigh.castShadow = true;
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), leatherMat);
      knee.position.set(0, -0.40, 0.02);
      const boot = new THREE.Mesh(bootGeo, leatherMat);
      boot.castShadow = true;
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.012, 6, 14), mats.gold);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.41;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.085, 0.25), darkLeatherMat);
      foot.position.set(0, -0.78, 0.065);
      foot.castShadow = true;
      grp.add(thigh, knee, boot, cuff, foot);
      this.proceduralRoot.add(grp);
    };
    makeLeg(-0.118, this.leftLeg);
    makeLeg(0.118, this.rightLeg);
  }

  /**
   * Optional MetaHuman / external GLB character loader hook.
   * Pass `?model=https://.../arman.glb` or call directly to replace the sculpted hero
   * with a user-supplied rigged GLTF/GLB model while keeping all gameplay systems intact.
   */
  public async loadExternalCharacterGlb(url: string): Promise<boolean> {
    if (!url || typeof url !== 'string') return false;
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      if (this.externalRoot) {
        this.bodyPivot.remove(this.externalRoot);
        this.mixer?.stopAllAction();
      }
      const model = gltf.scene;
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });

      // Normalize height to ~1.82m and ground feet at y=0
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.y > 0.01) {
        const s = 1.82 / size.y;
        model.scale.setScalar(s);
        const box2 = new THREE.Box3().setFromObject(model);
        model.position.y -= box2.min.y;
      }

      this.externalRoot = model;
      this.bodyPivot.add(model);
      this.proceduralRoot.visible = false;

      if (gltf.animations && gltf.animations.length > 0) {
        this.mixer = new THREE.AnimationMixer(model);
        this.glbActions.clear();
        for (const clip of gltf.animations) {
          const action = this.mixer.clipAction(clip);
          this.glbActions.set(clip.name.toLowerCase(), action);
        }
        const first = gltf.animations[0];
        this.activeGlbAction = this.glbActions.get(first.name.toLowerCase()) ?? null;
        this.activeGlbAction?.play();
      }
      return true;
    } catch {
      return false;
    }
  }

  triggerDamageFlash(): void {
    this.flashTimer = 0.14;
  }

  triggerJumpSquash(): void {
    this.squashX = 0.86;
    this.squashY = 1.18;
  }

  triggerLandSquash(): void {
    this.squashX = 1.2;
    this.squashY = 0.8;
  }

  setState(next: PlayerAnimState): void {
    if (this.animState !== next) {
      this.animState = next;
      this.stateTime = 0;

      // Cross-fade optional external GLB animation clip if available
      if (this.mixer && this.glbActions.size > 0) {
        const keyMap: Record<string, string[]> = {
          idle: ['idle', 'stand'],
          walk: ['walk'],
          run: ['run', 'jog'],
          sprint: ['sprint', 'run'],
          jump: ['jump'],
          fall: ['fall', 'jump'],
          attack_light: ['attack', 'slash', 'sword'],
          attack_heavy: ['heavy', 'attack', 'slash'],
          block: ['block', 'guard'],
          dodge: ['dodge', 'roll'],
          death: ['death', 'die'],
        };
        const candidates = keyMap[next] ?? [next];
        let matched: THREE.AnimationAction | null = null;
        for (const cand of candidates) {
          for (const [name, act] of this.glbActions.entries()) {
            if (name.includes(cand)) {
              matched = act;
              break;
            }
          }
          if (matched) break;
        }
        if (matched && matched !== this.activeGlbAction) {
          this.activeGlbAction?.fadeOut(0.18);
          matched.reset().fadeIn(0.18).play();
          this.activeGlbAction = matched;
        }
      }
    }
  }

  update(
    dt: number,
    elapsed: number,
    horizontalSpeed: number,
    lightActive: boolean,
    heightAboveGround: number,
  ): void {
    this.stateTime += dt;

    // External MetaHuman mixer tick
    if (this.mixer) {
      this.mixer.update(dt);
    }

    // Damage hit flash
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      this.tunicMat.emissive.setHex(0x882218);
      this.tunicMat.emissiveIntensity = 1.1;
    } else {
      this.tunicMat.emissive.setHex(0x000000);
      this.tunicMat.emissiveIntensity = 0;
    }

    // Pendant glow responds to Ancient Light ability
    const targetGlow = lightActive ? 3.5 : 0.85 + Math.sin(elapsed * 2.2) * 0.22;
    this.pendantMat.emissiveIntensity = THREE.MathUtils.damp(
      this.pendantMat.emissiveIntensity,
      targetGlow,
      8,
      dt,
    );
    this.pendantLight.intensity = THREE.MathUtils.damp(
      this.pendantLight.intensity,
      lightActive ? 4.8 : 1.0,
      8,
      dt,
    );

    // Squash & stretch recovery
    this.squashX = THREE.MathUtils.damp(this.squashX, 1, 14, dt);
    this.squashY = THREE.MathUtils.damp(this.squashY, 1, 14, dt);
    this.bodyPivot.scale.set(this.squashX, this.squashY, this.squashX);

    // Grounded contact shadow fade with jump altitude
    const shadowScale = THREE.MathUtils.clamp(1 - heightAboveGround * 0.14, 0.45, 1.0);
    this.shadowDisc.scale.setScalar(shadowScale);
    this.shadowDisc.position.y = -heightAboveGround + 0.02;

    if (this.externalRoot) {
      return;
    }

    // Compute yaw turn velocity for billowing cape sway
    const yawDelta = THREE.MathUtils.clamp(this.root.rotation.y - this.lastYaw, -0.3, 0.3);
    this.lastYaw = this.root.rotation.y;

    // Reset base transforms smoothly
    let bodyPitch = 0;
    let bodyBob = 0;
    let torsoYaw = 0;
    let lLegX = 0;
    let rLegX = 0;
    let lArmX = 0;
    let lArmZ = 0.08;
    let rArmX = 0;
    let rArmZ = -0.1;
    let rForeX = -0.15;
    let cloakPitch = 0.12 + Math.min(0.7, horizontalSpeed * 0.072);

    this.swordTrail.visible = false;

    const st = this.animState;
    if (st === 'idle') {
      bodyBob = Math.sin(elapsed * 2.1) * 0.015;
      lArmX = Math.sin(elapsed * 1.9) * 0.035;
      rArmX = -Math.sin(elapsed * 1.9) * 0.035;
      this.headGroup.rotation.y = Math.sin(elapsed * 0.8) * 0.08;
      this.headGroup.rotation.x = Math.sin(elapsed * 1.2) * 0.03;
      cloakPitch = 0.1 + Math.sin(elapsed * 1.5) * 0.035;
    } else if (st === 'walk' || st === 'run' || st === 'sprint') {
      const freq = st === 'sprint' ? 2.1 : st === 'run' ? 1.85 : 1.5;
      this.gaitPhase += dt * Math.max(2.5, horizontalSpeed) * freq;
      const stride = st === 'sprint' ? 0.92 : st === 'run' ? 0.72 : 0.45;
      lLegX = Math.sin(this.gaitPhase) * stride;
      rLegX = -Math.sin(this.gaitPhase) * stride;
      lArmX = -Math.sin(this.gaitPhase) * stride * 0.55;
      rArmX = Math.sin(this.gaitPhase) * stride * 0.6;
      bodyBob = Math.abs(Math.cos(this.gaitPhase)) * (st === 'sprint' ? 0.072 : 0.042);
      bodyPitch = st === 'sprint' ? 0.2 : st === 'run' ? 0.11 : 0.04;
      torsoYaw = Math.sin(this.gaitPhase) * 0.09;
      this.headGroup.rotation.y = THREE.MathUtils.damp(this.headGroup.rotation.y, 0, 8, dt);
      cloakPitch = 0.28 + (st === 'sprint' ? 0.55 : st === 'run' ? 0.34 : 0.15);
    } else if (st === 'jump') {
      lLegX = -0.35;
      rLegX = 0.42;
      lArmX = -0.5;
      rArmX = -0.65;
      cloakPitch = 0.55;
    } else if (st === 'fall') {
      lLegX = 0.25;
      rLegX = -0.25;
      lArmZ = 0.62;
      rArmZ = -0.62;
      cloakPitch = 0.82;
    } else if (st === 'block') {
      lArmX = -1.15;
      lArmZ = -0.45;
      rArmX = -0.35;
      torsoYaw = -0.28;
      bodyPitch = 0.08;
    } else if (st === 'attack_light') {
      const p = Math.min(1, this.stateTime / 0.36);
      if (p < 0.28) {
        const w = p / 0.28;
        torsoYaw = -0.55 * w;
        rArmX = -1.3 * w;
        rArmZ = -0.85 * w;
      } else if (p < 0.62) {
        const s = (p - 0.28) / 0.34;
        torsoYaw = THREE.MathUtils.lerp(-0.55, 0.72, s);
        rArmX = THREE.MathUtils.lerp(-1.3, -0.55, s);
        rArmZ = THREE.MathUtils.lerp(-0.85, 0.55, s);
        rForeX = -0.55;
        this.swordTrail.visible = true;
        this.swordTrail.rotation.z = THREE.MathUtils.lerp(-0.7, 0.8, s);
        this.swordTrailMat.opacity = (1 - Math.abs(s - 0.5) * 2) * 0.66;
        this.swordTrailMat.color.setHex(0xffd978);
      } else {
        const r = (p - 0.62) / 0.38;
        torsoYaw = THREE.MathUtils.lerp(0.72, 0, r);
        rArmX = THREE.MathUtils.lerp(-0.55, 0, r);
      }
      bodyPitch = 0.14;
    } else if (st === 'attack_heavy') {
      const p = Math.min(1, this.stateTime / 0.62);
      if (p < 0.38) {
        const w = p / 0.38;
        rArmX = -2.35 * w;
        rArmZ = -0.25 * w;
        bodyPitch = -0.18 * w;
        torsoYaw = -0.35 * w;
      } else if (p < 0.68) {
        const s = (p - 0.38) / 0.3;
        rArmX = THREE.MathUtils.lerp(-2.35, 0.15, s);
        bodyPitch = THREE.MathUtils.lerp(-0.18, 0.32, s);
        torsoYaw = THREE.MathUtils.lerp(-0.35, 0.5, s);
        this.swordTrail.visible = true;
        this.swordTrail.rotation.z = THREE.MathUtils.lerp(-0.4, 0.4, s);
        this.swordTrailMat.opacity = (1 - s * 0.4) * 0.88;
        this.swordTrailMat.color.setHex(0x49d1cf);
      } else {
        const r = (p - 0.68) / 0.32;
        bodyPitch = THREE.MathUtils.lerp(0.32, 0, r);
        torsoYaw = THREE.MathUtils.lerp(0.5, 0, r);
      }
    } else if (st === 'dodge') {
      bodyPitch = 0.55;
      lLegX = -0.5;
      rLegX = 0.5;
      cloakPitch = 0.92;
    } else if (st === 'interact') {
      rArmX = -1.15;
      lArmX = -0.55;
      bodyPitch = 0.18;
    } else if (st === 'hurt') {
      bodyPitch = -0.28;
      rArmX = -0.45;
      lArmX = -0.45;
    } else if (st === 'death') {
      const p = Math.min(1, this.stateTime / 0.65);
      bodyPitch = -Math.PI * 0.48 * p;
      bodyBob = -0.78 * p;
    }

    // Smoothly damp limbs
    const k = 16;
    this.bodyPivot.position.y = THREE.MathUtils.damp(this.bodyPivot.position.y, bodyBob, k, dt);
    this.bodyPivot.rotation.x = THREE.MathUtils.damp(this.bodyPivot.rotation.x, bodyPitch, k, dt);
    this.bodyPivot.rotation.y = THREE.MathUtils.damp(this.bodyPivot.rotation.y, torsoYaw, k, dt);

    this.leftLeg.rotation.x = THREE.MathUtils.damp(this.leftLeg.rotation.x, lLegX, k, dt);
    this.rightLeg.rotation.x = THREE.MathUtils.damp(this.rightLeg.rotation.x, rLegX, k, dt);

    this.leftArm.rotation.x = THREE.MathUtils.damp(this.leftArm.rotation.x, lArmX, k, dt);
    this.leftArm.rotation.z = THREE.MathUtils.damp(this.leftArm.rotation.z, lArmZ, k, dt);

    this.rightArm.rotation.x = THREE.MathUtils.damp(this.rightArm.rotation.x, rArmX, k, dt);
    this.rightArm.rotation.z = THREE.MathUtils.damp(this.rightArm.rotation.z, rArmZ, k, dt);
    this.rightForearm.rotation.x = THREE.MathUtils.damp(this.rightForearm.rotation.x, rForeX, k, dt);

    this.cloakPivot.rotation.x = THREE.MathUtils.damp(this.cloakPivot.rotation.x, cloakPitch, 10, dt);

    // Real-time cloth wave simulation across subdivided cloak vertices
    const cp = this.cloakGeo.attributes.position as THREE.BufferAttribute;
    const speedFactor = 1 + Math.min(2.6, horizontalSpeed * 0.28);
    const sway = -yawDelta * 2.2;
    for (let i = 0; i < cp.count; i++) {
      const bx = this.cloakBasePos[i * 3];
      const by = this.cloakBasePos[i * 3 + 1];
      const bz = this.cloakBasePos[i * 3 + 2];
      const t = THREE.MathUtils.clamp(-by / 1.24, 0, 1);
      const wave =
        Math.sin(elapsed * 3.8 * speedFactor + by * 4.5 + bx * 3.2) * (0.045 * speedFactor) * t +
        Math.cos(elapsed * 2.3 + bx * 5.0) * 0.018 * t;
      cp.setXYZ(i, bx + sway * t * 0.25, by, bz - Math.abs(wave) * 0.4 + wave);
    }
    cp.needsUpdate = true;
  }

  dispose(): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }
    const seen = new Set<THREE.BufferGeometry>();
    this.root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.geometry && !seen.has(m.geometry)) {
        seen.add(m.geometry);
        m.geometry.dispose();
      }
    });
    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    this.tunicMat.dispose();
    this.cloakMat.dispose();
    this.pendantMat.dispose();
    this.swordTrailMat.dispose();
  }
}
