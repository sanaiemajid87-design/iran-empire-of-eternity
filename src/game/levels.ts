import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import type {
  AABB,
  CinematicCue,
  CollectibleDef,
  EnemySpawnDef,
  LevelId,
  PlatformBox,
  PuzzleDef,
} from './types';

export interface LevelMeta {
  id: LevelId;
  titleFa: string;
  subtitleEn: string;
  summaryFa: string;
  radius: number;
  accentHex: string;
}

export const LEVEL_METAS: LevelMeta[] = [
  {
    id: 1,
    titleFa: 'تالار فراموش‌شده',
    subtitleEn: 'THE FORGOTTEN HALL',
    summaryFa: 'کاخ زیرزمینی با ستون‌های سنگی، مشعل‌های باستانی و سه مُهر طلایی.',
    radius: 34,
    accentHex: '#e4b54f',
  },
  {
    id: 2,
    titleFa: 'باغ آینه',
    subtitleEn: 'THE MIRROR GARDEN',
    summaryFa: 'باغ چهارباغ ایرانی با استخرهای فیروزه‌ای، آبشار و معمای بازتاب نور.',
    radius: 36,
    accentHex: '#49d1cf',
  },
  {
    id: 3,
    titleFa: 'شهر تاریکی جاودان',
    subtitleEn: 'CITY OF ETERNAL DARKNESS',
    summaryFa: 'دژ ابسیدین، پل معلق بر فراز رود نورانی، نبرد با دیده‌بان کهن و نخستین شعله.',
    radius: 38,
    accentHex: '#f59e0b',
  },
];

export interface BuiltLevel {
  id: LevelId;
  meta: LevelMeta;
  group: THREE.Group;
  colliders: AABB[];
  platforms: PlatformBox[];
  collectibles: CollectibleDef[];
  puzzles: PuzzleDef[];
  enemies: EnemySpawnDef[];
  spawn: { x: number; y: number; z: number; yaw: number };
  gatePos: { x: number; z: number };
  effectiveWallRadius: number;
  prismCenter?: THREE.Vector3;
  prismCrystal?: THREE.Mesh;
  prismCrystalMat?: THREE.MeshStandardMaterial;
  cinematic: CinematicCue[];
  hiddenRunes: THREE.Mesh[];
  animatedFlames: THREE.Mesh[];
  animatedWater: THREE.Mesh[];
  torchLights: THREE.PointLight[];
  disposableMaterials: THREE.Material[];
  disposableTextures: THREE.Texture[];
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  keyColor: number;
  keyIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  envIntensity: number;
  dustColor: number;
}

/** Atmospheric gradient sky dome so outdoor/citadel horizons feel deep and cinematic. */
function addSkyDome(
  group: THREE.Group,
  disposableMaterials: THREE.Material[],
  topColor: number,
  midColor: number,
  bottomColor: number,
  radius = 120,
  starIntensity = 0,
): void {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(topColor) },
      uMid: { value: new THREE.Color(midColor) },
      uBot: { value: new THREE.Color(bottomColor) },
      uStars: { value: starIntensity },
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
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      uniform float uStars;
      varying vec3 vWorldPos;
      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uBot, uMid, smoothstep(0.32, 0.52, h));
        col = mix(col, uTop, smoothstep(0.52, 0.88, h));
        if (uStars > 0.0 && dir.y > 0.08) {
          float s = hash(floor(dir * 210.0));
          if (s > 0.9965) {
            col += vec3(0.9, 0.95, 1.0) * uStars * smoothstep(0.08, 0.35, dir.y);
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  disposableMaterials.push(mat);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), mat);
  group.add(dome);
}

/** Soft volumetric god-ray light shaft slanting from ceiling skylights or moonlit sky. */
function addLightShaft(
  group: THREE.Group,
  disposableMaterials: THREE.Material[],
  x: number,
  y: number,
  z: number,
  topR: number,
  botR: number,
  height: number,
  color: number,
  opacity: number,
  tiltX = 0.22,
  tiltZ = -0.14,
): void {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float vert = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
        float edge = pow(abs(dot(vNormal, vViewDir)), 1.45);
        gl_FragColor = vec4(uColor, vert * edge * uOpacity);
      }
    `,
  });
  disposableMaterials.push(mat);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, height, 18, 1, true), mat);
  shaft.position.set(x, y, z);
  shaft.rotation.set(tiltX, 0, tiltZ);
  group.add(shaft);
}

/** Clones a PBR material while proportionally repeating albedo, normal, and roughness maps. */
function cloneTiledMaterial(
  base: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  rx: number,
  ry: number,
  disposableMaterials: THREE.Material[],
  disposableTextures: THREE.Texture[],
): THREE.Material {
  const mat = base.clone();
  const cloneMap = (t: THREE.Texture | null): THREE.Texture | null => {
    if (!t) return null;
    const c = t.clone();
    c.wrapS = THREE.RepeatWrapping;
    c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    disposableTextures.push(c);
    return c;
  };
  mat.map = cloneMap(base.map);
  if ('normalMap' in mat) mat.normalMap = cloneMap(base.normalMap);
  if ('roughnessMap' in mat) mat.roughnessMap = cloneMap(base.roughnessMap);
  disposableMaterials.push(mat);
  return mat;
}

function addPersianColumn(
  group: THREE.Group,
  colliders: AABB[],
  x: number,
  z: number,
  height: number,
  mats: MaterialLibrary,
  darkStyle = false,
): void {
  const mat = darkStyle ? mats.darkBasalt : mats.sandstone;
  const trim = darkStyle ? mats.turquoiseGlow : mats.gold;
  const col = new THREE.Group();
  col.position.set(x, 0, z);

  // Bell-shaped Persepolis base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.18, 0.72, 10), mats.sandstoneDark);
  base.position.y = 0.36;
  base.castShadow = true;
  base.receiveShadow = true;

  const plinthRing = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.08, 6, 12), mats.bronze);
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.y = 0.72;

  // Fluted shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, height - 1.8, 12), mat);
  shaft.position.y = 0.72 + (height - 1.8) * 0.5;
  shaft.castShadow = true;
  shaft.receiveShadow = true;

  // Decorative collar band
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.07, 6, 12), trim);
  band.rotation.x = Math.PI / 2;
  band.position.y = height - 1.25;

  // Double-volute capital
  const cap = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.75, 1.35), mats.persianTile);
  cap.position.y = height - 0.7;
  cap.castShadow = true;

  const abacus = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.34, 2.4), mats.sandstoneDark);
  abacus.position.y = height - 0.17;

  // Subtle dark contact AO ring grounding monumental columns
  const aoDisc = new THREE.Mesh(new THREE.CircleGeometry(1.85, 20), mats.contactShadow);
  aoDisc.rotation.x = -Math.PI / 2;
  aoDisc.position.y = 0.025;
  col.add(aoDisc, base, plinthRing, shaft, band, cap, abacus);
  group.add(col);

  colliders.push({
    minX: x - 0.95,
    maxX: x + 0.95,
    minZ: z - 0.95,
    maxZ: z + 0.95,
    maxY: height,
  });
}

function addBrazier(
  group: THREE.Group,
  colliders: AABB[],
  disposableMaterials: THREE.Material[],
  x: number,
  y: number,
  z: number,
  mats: MaterialLibrary,
  animatedFlames: THREE.Mesh[],
  torchLights: THREE.PointLight[],
  addLight: boolean,
  flameColor = 0xffa63d,
): void {
  const b = new THREE.Group();
  b.position.set(x, y, z);

  // Heavy wrought-iron tripod stand + bronze/gold hammered bowl
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.14, 10), mats.iron);
  basePlate.position.y = 0.07;
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 1.0, 10), mats.iron);
  stand.position.y = 0.56;
  stand.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.032, 6, 14), mats.bronze);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.98;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.25, 0.38, 12), mats.gold);
  bowl.position.y = 1.18;
  bowl.castShadow = true;

  // Glowing ember coal bed inside bowl
  const emberMat = new THREE.MeshBasicMaterial({
    color: flameColor,
    transparent: true,
    opacity: 0.92,
  });
  // Volumetric GLSL flame shader planes (organic flickering fire with zero hard cone edges!)
  const flameShaderMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: Math.random() * 10 },
      uColorOuter: { value: new THREE.Color(flameColor) },
      uColorCore: {
        value: new THREE.Color(
          flameColor === 0x5be3df || flameColor === 0x3ce0dc ? 0xe8ffff : 0xfff4bd,
        ),
      },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float h = uv.y;
        p.x += sin(uTime * 6.5 + h * 5.0) * 0.09 * h;
        p.z += cos(uTime * 5.2 + h * 4.5) * 0.05 * h;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorOuter;
      uniform vec3 uColorCore;
      varying vec2 vUv;
      void main() {
        vec2 uv = vUv;
        float cx = (uv.x - 0.5) * 2.0;
        float t = uv.y;
        float wobble = sin(t * 10.0 - uTime * 9.0) * 0.14 * t + cos(t * 16.0 - uTime * 13.0) * 0.07 * t;
        float width = mix(0.68, 0.06, pow(t, 0.85));
        float dist = abs(cx + wobble) / max(0.05, width);
        float shape = smoothstep(1.0, 0.12, dist) * smoothstep(0.0, 0.14, t) * smoothstep(1.0, 0.62, t);
        float flicker = 0.85 + 0.15 * sin(uTime * 11.0 + t * 8.0);
        float coreMask = smoothstep(0.75, 0.1, dist) * smoothstep(0.0, 0.18, t) * smoothstep(0.68, 0.22, t);
        vec3 col = mix(uColorOuter, uColorCore, coreMask) * (1.25 * flicker);
        gl_FragColor = vec4(col, shape * 0.92);
      }
    `,
  });
  disposableMaterials.push(emberMat, flameShaderMat);

  const embers = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.08, 12), emberMat);
  embers.position.y = 1.35;

  const flameGeo = new THREE.PlaneGeometry(0.95, 1.48, 4, 8);
  flameGeo.translate(0, 0.68, 0);
  const f1 = new THREE.Mesh(flameGeo, flameShaderMat);
  f1.position.y = 1.3;
  const f2 = new THREE.Mesh(flameGeo, flameShaderMat);
  f2.position.y = 1.3;
  f2.rotation.y = Math.PI / 3;
  const f3 = new THREE.Mesh(flameGeo, flameShaderMat);
  f3.position.y = 1.3;
  f3.rotation.y = (Math.PI * 2) / 3;

  animatedFlames.push(f1);
  b.add(basePlate, stand, ring, bowl, embers, f1, f2, f3);
  group.add(b);

  colliders.push({
    minX: x - 0.52,
    maxX: x + 0.52,
    minZ: z - 0.52,
    maxZ: z + 0.52,
    minY: y,
    maxY: y + 1.8,
  });

  if (addLight) {
    const pt = new THREE.PointLight(flameColor, 26, 22, 1.5);
    pt.position.set(x, y + 2.35, z);
    group.add(pt);
    torchLights.push(pt);
  }
}

function addGateJambColliders(colliders: AABB[], gateX: number, gateZ: number): void {
  colliders.push(
    {
      minX: gateX - 4.2,
      maxX: gateX - 2.4,
      minZ: gateZ - 1.05,
      maxZ: gateZ + 1.05,
      maxY: 8.5,
    },
    {
      minX: gateX + 2.4,
      maxX: gateX + 4.2,
      minZ: gateZ - 1.05,
      maxZ: gateZ + 1.05,
      maxY: 8.5,
    },
  );
}

function addPedestalCollider(colliders: AABB[], x: number, z: number, radius = 0.95): void {
  colliders.push({
    minX: x - radius,
    maxX: x + radius,
    minZ: z - radius,
    maxZ: z + radius,
    maxY: 2.8,
  });
}

function addPersianCypress(
  group: THREE.Group,
  x: number,
  z: number,
  scale: number,
  mats: MaterialLibrary,
  colliders?: AABB[],
): void {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  tree.scale.setScalar(scale);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.0, 9), mats.darkWood);
  trunk.position.y = 1.0;
  trunk.castShadow = true;

  // Organic layered botanical foliage clusters (no bare low-poly cones!)
  const clusterSpecs: Array<[number, number, number, number, number, number]> = [
    [0, 2.35, 0, 1.15, 1.25, 1.15],
    [-0.45, 2.95, 0.35, 0.85, 1.0, 0.85],
    [0.48, 3.05, -0.28, 0.82, 0.95, 0.82],
    [0, 3.75, 0, 0.92, 1.35, 0.92],
    [0.25, 4.45, 0.22, 0.68, 1.05, 0.68],
    [-0.22, 4.55, -0.18, 0.64, 0.98, 0.64],
    [0, 5.45, 0, 0.62, 1.15, 0.62],
    [0, 6.25, 0, 0.36, 0.78, 0.36],
  ];
  const puffGeo = new THREE.DodecahedronGeometry(1.0, 1);
  tree.add(trunk);
  for (const [cx, cy, cz, sx, sy, sz] of clusterSpecs) {
    const puff = new THREE.Mesh(puffGeo, mats.cypressFoliage);
    puff.position.set(cx, cy, cz);
    puff.scale.set(sx, sy, sz);
    puff.castShadow = true;
    puff.receiveShadow = true;
    tree.add(puff);
  }
  group.add(tree);

  if (colliders) {
    const r = 0.52 * scale;
    colliders.push({
      minX: x - r,
      maxX: x + r,
      minZ: z - r,
      maxZ: z + r,
      maxY: 5.5 * scale,
    });
  }
}

function addHiddenRuneDecal(
  group: THREE.Group,
  disposableMaterials: THREE.Material[],
  x: number,
  y: number,
  z: number,
  size: number,
  mats: MaterialLibrary,
  hiddenRunes: THREE.Mesh[],
): void {
  const mat = mats.inscriptionGlow.clone();
  disposableMaterials.push(mat);
  const rune = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  rune.rotation.x = -Math.PI / 2;
  rune.position.set(x, y + 0.035, z);
  group.add(rune);
  hiddenRunes.push(rune);
}

function buildLevel1(mats: MaterialLibrary): BuiltLevel {
  const meta = LEVEL_METAS[0];
  const group = new THREE.Group();
  const colliders: AABB[] = [];
  const platforms: PlatformBox[] = [];
  const hiddenRunes: THREE.Mesh[] = [];
  const animatedFlames: THREE.Mesh[] = [];
  const animatedWater: THREE.Mesh[] = [];
  const torchLights: THREE.PointLight[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  // Main sandstone hall floor with razor-sharp high-frequency tiled stone PBR maps
  const floorMat = cloneTiledMaterial(mats.sandstone, 10, 10, disposableMaterials, disposableTextures);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(meta.radius + 6, 40), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Central inlaid Persian Girih mosaic carpet aisle with crisp proportional PBR UVs
  const carpetMatNS = cloneTiledMaterial(mats.persianTile, 2, 11, disposableMaterials, disposableTextures);
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 48), carpetMatNS);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, 0.02, -4);
  carpet.receiveShadow = true;
  group.add(carpet);

  // Side cross aisle with proportional PBR UVs
  const carpetMatEW = cloneTiledMaterial(mats.persianTile, 9, 2, disposableMaterials, disposableTextures);
  const crossCarpet = new THREE.Mesh(new THREE.PlaneGeometry(42, 7.2), carpetMatEW);
  crossCarpet.rotation.x = -Math.PI / 2;
  crossCarpet.position.set(0, 0.018, -6);
  crossCarpet.receiveShadow = true;
  group.add(crossCarpet);

  // Dramatic vaulted ceiling skylight beams & atmospheric dust shafts
  addLightShaft(group, disposableMaterials, 0, 8.2, 4, 2.2, 5.6, 17, 0xffc876, 0.12, 0.16, -0.1);
  addLightShaft(group, disposableMaterials, 0, 8.2, -13, 2.6, 6.4, 17, 0xffbe66, 0.13, 0.14, 0.12);
  addLightShaft(group, disposableMaterials, -12, 8.0, -4, 1.6, 4.0, 16, 0xffcf88, 0.08, 0.18, 0.16);
  addLightShaft(group, disposableMaterials, 12, 8.0, -4, 1.6, 4.0, 16, 0xffcf88, 0.08, 0.18, -0.16);

  // Monumental overhead stone architrave beams spanning the colonnade
  const beamGeo = new THREE.BoxGeometry(2.0, 1.35, 34);
  const beamL = new THREE.Mesh(beamGeo, mats.sandstoneDark);
  beamL.position.set(-7.5, 11.2, -2.5);
  const beamR = beamL.clone();
  beamR.position.x = 7.5;
  group.add(beamL, beamR);

  for (const bz of [11, 2, -7, -16]) {
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(36, 1.0, 1.4), mats.sandstoneDark);
    crossBeam.position.set(0, 11.9, bz);
    group.add(crossBeam);
  }

  // Raised sanctuary dais near the North Gate (-Z)
  const dais = new THREE.Mesh(new THREE.BoxGeometry(16, 0.65, 11), mats.sandstoneDark);
  dais.position.set(0, 0.325, -24.5);
  dais.receiveShadow = true;
  group.add(dais);
  platforms.push({ minX: -8, maxX: 8, minZ: -30, maxZ: -19, topY: 0.65 });

  // Broad step ramp leading onto the dais
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(10, 0.32, 2.2), mats.sandstone);
  step1.position.set(0, 0.16, -18.2);
  step1.receiveShadow = true;
  group.add(step1);
  platforms.push({ minX: -5, maxX: 5, minZ: -19.5, maxZ: -17.0, topY: 0.32 });

  // Grand double row of monumental Persepolis columns
  const colPositions: Array<[number, number]> = [
    [-7.5, 11], [7.5, 11],
    [-7.5, 2], [7.5, 2],
    [-7.5, -7], [7.5, -7],
    [-7.5, -16], [7.5, -16],
    [-17, 6], [17, 6],
    [-17, -6], [17, -6],
    [-17, -18], [17, -18],
  ];
  for (const [cx, cz] of colPositions) {
    addPersianColumn(group, colliders, cx, cz, 10.5, mats, false);
  }

  // Perimeter carved sandstone enclosure ring (16 segments forming octagonal underground palace)
  const wallCount = 12;
  const wallRad = meta.radius;
  const wallSegW = (2 * Math.PI * wallRad) / wallCount + 1.2;
  const wallGeo = new THREE.BoxGeometry(wallSegW, 12.5, 2.4);
  for (let i = 0; i < wallCount; i++) {
    const a = (i / wallCount) * Math.PI * 2;
    const wx = Math.cos(a) * wallRad;
    const wz = Math.sin(a) * wallRad;
    const w = new THREE.Mesh(wallGeo, mats.sandstoneDark);
    w.position.set(wx, 6.25, wz);
    w.rotation.y = -a + Math.PI / 2;
    w.receiveShadow = true;
    group.add(w);
  }

  // Fire braziers lighting the central hall (limited point lights for performance)
  addBrazier(group, colliders, disposableMaterials, -4.8, 0, 14, mats, animatedFlames, torchLights, true);
  addBrazier(group, colliders, disposableMaterials, 4.8, 0, 14, mats, animatedFlames, torchLights, true);
  addBrazier(group, colliders, disposableMaterials, -4.8, 0, -2, mats, animatedFlames, torchLights, true);
  addBrazier(group, colliders, disposableMaterials, 4.8, 0, -2, mats, animatedFlames, torchLights, true);
  addBrazier(group, colliders, disposableMaterials, -4.8, 0.65, -21, mats, animatedFlames, torchLights, false);
  addBrazier(group, colliders, disposableMaterials, 4.8, 0.65, -21, mats, animatedFlames, torchLights, false);

  addGateJambColliders(colliders, 0, -28.0);
  addPedestalCollider(colliders, 11.2, 6.5, 0.92);
  addPedestalCollider(colliders, -11.2, 6.5, 0.92);

  // Hidden Ancient Light floor runes revealing pathways & secret artifacts
  addHiddenRuneDecal(group, disposableMaterials, 0, 0, 6, 4.6, mats, hiddenRunes);
  addHiddenRuneDecal(group, disposableMaterials, -13, 0, -6, 4.2, mats, hiddenRunes);
  addHiddenRuneDecal(group, disposableMaterials, 13, 0, -6, 4.2, mats, hiddenRunes);
  addHiddenRuneDecal(group, disposableMaterials, 0, 0.65, -23.5, 5.2, mats, hiddenRunes);

  const collectibles: CollectibleDef[] = [
    {
      id: 'l1_seal_1',
      kind: 'seal',
      titleFa: 'مُهر خورشید شرق',
      loreFa: 'نشان فرمانروایان تالار فراموش‌شده؛ گرمای آفتاب را در سنگ نگه می‌دارد.',
      x: 13.2,
      y: 1.5,
      z: -6.0,
    },
    {
      id: 'l1_seal_2',
      kind: 'seal',
      titleFa: 'مُهر ماه غرب',
      loreFa: 'درخشش نقره‌ای آن دروازه‌های کهن را به لرزه درمی‌آورد.',
      x: -13.2,
      y: 1.5,
      z: -6.0,
    },
    {
      id: 'l1_seal_3',
      kind: 'seal',
      titleFa: 'مُهر ستاره نهان',
      loreFa: 'مُهری که تنها در پرتو نور گردنبند آشکار می‌شود.',
      x: 0,
      y: 1.5,
      z: -11.5,
      hiddenByLight: true,
    },
    {
      id: 'l1_scroll_1',
      kind: 'manuscript',
      titleFa: 'طومار آغاز',
      loreFa: '«سه مُهر برای گشودن راه، و یک نور برای دیدن حقیقت پنهان در سایه.»',
      x: -22,
      y: 1.35,
      z: 6,
    },
    {
      id: 'l1_artifact_1',
      kind: 'artifact',
      titleFa: 'نگین فیروزه کهن',
      loreFa: 'قطره‌ای از آب‌های جاودانه باغ آینه در دل سنگ.',
      x: 22,
      y: 1.35,
      z: 6,
    },
  ];

  const puzzles: PuzzleDef[] = [
    {
      id: 'l1_dial_1',
      type: 'symbol_dial',
      titleFa: 'صفحه نقش شرق',
      x: 11.2,
      z: 6.5,
      initialAngleDeg: 90,
      symbolIndex: 1,
      targetSymbol: 0,
    },
    {
      id: 'l1_inscription_1',
      type: 'inscription',
      titleFa: 'کتیبه پنهان تالار',
      x: -11.2,
      z: 6.5,
      requiresLight: true,
      loreFa: 'کتیبه می‌خواند: «آرمان، آخرین نگهبان شعله، این نقش برای بازگشت تو نگاشته شد.»',
    },
  ];

  const enemies: EnemySpawnDef[] = [
    {
      id: 'l1_w1',
      type: 'watcher',
      x: 0,
      z: -3.5,
      waypoints: [{ x: -5, z: -3.5 }, { x: 5, z: -3.5 }],
      visionRange: 13,
      visionAngleDeg: 95,
    },
    {
      id: 'l1_w2',
      type: 'watcher',
      x: -13,
      z: -11,
      waypoints: [{ x: -13, z: -12 }, { x: -13, z: 0 }],
      visionRange: 12,
      visionAngleDeg: 90,
    },
    {
      id: 'l1_w3',
      type: 'watcher',
      x: 13,
      z: -11,
      waypoints: [{ x: 13, z: -12 }, { x: 13, z: 0 }],
      visionRange: 12,
      visionAngleDeg: 90,
    },
  ];

  const cinematic: CinematicCue[] = [
    {
      id: 'l1_c1',
      textFa: 'در دل کویر، زیر تپه‌های خاموش، آرمان دروازه تالار فراموش‌شده را گشود...',
      durationSec: 4.0,
      camPos: [0, 7.5, 22],
      camLook: [0, 3.0, -14],
    },
    {
      id: 'l1_c2',
      speakerFa: 'آرمان',
      textFa: 'این نقش‌ها... گردنبندم با نزدیک شدن به این سنگ‌ها بیدار می‌شود!',
      durationSec: 3.6,
      camPos: [3.2, 2.5, 20.5],
      camLook: [0, 1.4, 16.5],
    },
  ];

  return {
    id: 1,
    meta,
    group,
    colliders,
    platforms,
    collectibles,
    puzzles,
    enemies,
    spawn: { x: 0, y: 0, z: 16.5, yaw: Math.PI },
    gatePos: { x: 0, z: -28.0 },
    effectiveWallRadius: 31.8,
    cinematic,
    hiddenRunes,
    animatedFlames,
    animatedWater,
    torchLights,
    disposableMaterials,
    disposableTextures,
    skyColor: 0x0b0806,
    fogColor: 0x120d09,
    fogDensity: 0.021,
    keyColor: 0xffbc68,
    keyIntensity: 2.8,
    hemiSky: 0x526e8c,
    hemiGround: 0x2a1b10,
    hemiIntensity: 0.42,
    envIntensity: 0.42,
    dustColor: 0xf6cf7e,
  };
}

function buildLevel2(mats: MaterialLibrary): BuiltLevel {
  const meta = LEVEL_METAS[1];
  const group = new THREE.Group();
  const colliders: AABB[] = [];
  const platforms: PlatformBox[] = [];
  const hiddenRunes: THREE.Mesh[] = [];
  const animatedFlames: THREE.Mesh[] = [];
  const animatedWater: THREE.Mesh[] = [];
  const torchLights: THREE.PointLight[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  // Lush outdoor garden terrain extending into horizon fog
  const terrain = new THREE.Mesh(new THREE.CircleGeometry(meta.radius + 32, 48), mats.grass);
  terrain.rotation.x = -Math.PI / 2;
  terrain.receiveShadow = true;
  group.add(terrain);

  // Twilight Persian Sky Dome with crisp golden horizon & subtle stars
  addSkyDome(group, disposableMaterials, 0x0c1e34, 0x2c566e, 0x9b6d4c, 128, 0.55);

  // Volumetric golden-hour sunbeams slanting across Mirror Plaza
  addLightShaft(group, disposableMaterials, 0, 11, -2, 2.8, 7.5, 23, 0xffe2a8, 0.09, 0.2, -0.18);
  addLightShaft(group, disposableMaterials, -12, 10, -14, 1.8, 5.2, 21, 0x8beae8, 0.06, 0.14, 0.2);
  addLightShaft(group, disposableMaterials, 12, 10, -14, 1.8, 5.2, 21, 0x8beae8, 0.06, 0.14, -0.2);

  // Stone courtyard cross paths (Charbagh Persian geometry with proportional PBR maps)
  const paverMatNS = cloneTiledMaterial(mats.gardenPaver, 2, 14, disposableMaterials, disposableTextures);
  const pathNS = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 62), paverMatNS);
  pathNS.rotation.x = -Math.PI / 2;
  pathNS.position.set(0, 0.03, 0);
  pathNS.receiveShadow = true;

  const paverMatEW = cloneTiledMaterial(mats.gardenPaver, 14, 2, disposableMaterials, disposableTextures);
  const pathEW = new THREE.Mesh(new THREE.PlaneGeometry(62, 8.2), paverMatEW);
  pathEW.rotation.x = -Math.PI / 2;
  pathEW.position.set(0, 0.032, 0);
  pathEW.receiveShadow = true;
  group.add(pathNS, pathEW);

  // Central octagonal marble mirror plaza
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.0, 0.28, 8), mats.gardenPaver);
  plaza.position.set(0, 0.14, -2);
  plaza.receiveShadow = true;
  group.add(plaza);
  platforms.push({ minX: -7.5, maxX: 7.5, minZ: -9.5, maxZ: 5.5, topY: 0.28 });

  // Four turquoise reflecting pools in the Charbagh quadrants (solid stone rims block walking into pools)
  const poolCoords: Array<[number, number]> = [
    [-12.5, 11], [12.5, 11], [-12.5, -14], [12.5, -14],
  ];
  for (const [px, pz] of poolCoords) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.45, 10.6), mats.sandstone);
    rim.position.set(px, 0.12, pz);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 9.6), mats.water);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(px, 0.36, pz);
    group.add(rim, pool);
    animatedWater.push(pool);
    colliders.push({
      minX: px - 5.75,
      maxX: px + 5.75,
      minZ: pz - 5.25,
      maxZ: pz + 5.25,
      maxY: 1.0,
    });
  }

  // Central gilded Prism Fountain Altar (unique material instance so mirror beams visibly energize it)
  const prismBase = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.0, 1.1, 8), mats.persianTile);
  prismBase.position.set(0, 0.8, -2);
  const prismCrystalMat = mats.turquoiseGlow.clone();
  disposableMaterials.push(prismCrystalMat);
  const prismCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), prismCrystalMat);
  prismCrystal.position.set(0, 2.75, -2);
  const prismRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.08, 8, 20), mats.gold);
  prismRing.position.set(0, 2.75, -2);
  group.add(prismBase, prismCrystal, prismRing);
  colliders.push({ minX: -1.6, maxX: 1.6, minZ: -3.6, maxZ: -0.4, maxY: 4.5 });

  // Decorative waterfall backdrop pavilion behind the north gate
  const waterfallSlab = new THREE.Mesh(new THREE.BoxGeometry(18, 12, 2.4), mats.sandstoneDark);
  waterfallSlab.position.set(0, 6, -34.5);
  const fallLeft = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 10.8), mats.water);
  fallLeft.position.set(-6.5, 5.4, -33.2);
  const fallRight = fallLeft.clone();
  fallRight.position.x = 6.5;
  group.add(waterfallSlab, fallLeft, fallRight);
  animatedWater.push(fallLeft, fallRight);
  colliders.push({ minX: -9.2, maxX: 9.2, minZ: -35.9, maxZ: -33.0, maxY: 12 });

  // Sculpted cypress groves creating a lush natural outdoor perimeter
  const ringTrees = 24;
  for (let i = 0; i < ringTrees; i++) {
    const a = (i / ringTrees) * Math.PI * 2;
    if (Math.abs(Math.sin(a) + 1) < 0.16 && Math.abs(Math.cos(a)) < 0.25) continue; // Keep gate clear
    const r = meta.radius - 1.5 + (i % 2) * 3.8;
    addPersianCypress(group, Math.cos(a) * r, Math.sin(a) * r, 0.9 + (i % 3) * 0.28, mats);
  }
  // Inner accent cypresses near corners (solid trunks)
  addPersianCypress(group, -21, 5, 1.0, mats, colliders);
  addPersianCypress(group, 21, 5, 1.15, mats, colliders);
  addPersianCypress(group, -21, -22, 1.2, mats, colliders);
  addPersianCypress(group, 21, -22, 0.95, mats, colliders);

  // Garden lanterns
  addBrazier(group, colliders, disposableMaterials, -4.8, 0, 12, mats, animatedFlames, torchLights, true, 0x5be3df);
  addBrazier(group, colliders, disposableMaterials, 4.8, 0, 12, mats, animatedFlames, torchLights, true, 0x5be3df);
  addBrazier(group, colliders, disposableMaterials, -5.0, 0, -22, mats, animatedFlames, torchLights, true, 0xffd06a);
  addBrazier(group, colliders, disposableMaterials, 5.0, 0, -22, mats, animatedFlames, torchLights, true, 0xffd06a);

  addGateJambColliders(colliders, 0, -29.0);
  addPedestalCollider(colliders, -9.5, -2, 0.92);
  addPedestalCollider(colliders, 9.5, -2, 0.92);
  addPedestalCollider(colliders, 0, 7.5, 0.92);

  addHiddenRuneDecal(group, disposableMaterials, 0, 0.28, 3.2, 4.4, mats, hiddenRunes);
  addHiddenRuneDecal(group, disposableMaterials, 0, 0.03, -18, 4.2, mats, hiddenRunes);

  const collectibles: CollectibleDef[] = [
    {
      id: 'l2_seal_1',
      kind: 'seal',
      titleFa: 'مُهر زلالی',
      loreFa: 'درخشش آن آب‌های باغ آینه را صاف و زلال نگاه می‌دارد.',
      x: -22,
      y: 1.5,
      z: -2,
    },
    {
      id: 'l2_seal_2',
      kind: 'seal',
      titleFa: 'مُهر نسیم',
      loreFa: 'صدای سروهای کهن باغ در آن طنین می‌اندازد.',
      x: 22,
      y: 1.5,
      z: -2,
    },
    {
      id: 'l2_seal_3',
      kind: 'seal',
      titleFa: 'مُهر انعکاس',
      loreFa: 'تنها در پرتو نور گردنبند نمایان می‌گردد.',
      x: 0,
      y: 1.5,
      z: -15,
      hiddenByLight: true,
    },
    {
      id: 'l2_scroll_1',
      kind: 'manuscript',
      titleFa: 'دست‌نوشته آینه‌ساز',
      loreFa: '«هر آینه که به قلب منشور بنگرد، راه شهر تاریکی را خواهد گشود.»',
      x: -14,
      y: 1.3,
      z: 21,
    },
  ];

  // 3 mirrors around central prism plaza that must point toward (0, -2)
  const puzzles: PuzzleDef[] = [
    {
      id: 'l2_mirror_w',
      type: 'mirror',
      titleFa: 'آینه غربی',
      x: -9.5,
      z: -2,
      initialAngleDeg: 0,
      targetAngleDeg: 90,
    },
    {
      id: 'l2_mirror_e',
      type: 'mirror',
      titleFa: 'آینه شرقی',
      x: 9.5,
      z: -2,
      initialAngleDeg: 180,
      targetAngleDeg: 270,
    },
    {
      id: 'l2_mirror_s',
      type: 'mirror',
      titleFa: 'آینه جنوبی',
      x: 0,
      z: 7.5,
      initialAngleDeg: 90,
      targetAngleDeg: 180,
    },
  ];

  const enemies: EnemySpawnDef[] = [
    {
      id: 'l2_h1',
      type: 'hunter',
      x: -16,
      z: -2,
      waypoints: [{ x: -19, z: 3 }, { x: -19, z: -7 }],
      visionRange: 14,
      visionAngleDeg: 105,
    },
    {
      id: 'l2_h2',
      type: 'hunter',
      x: 16,
      z: -2,
      waypoints: [{ x: 19, z: -7 }, { x: 19, z: 3 }],
      visionRange: 14,
      visionAngleDeg: 105,
    },
    {
      id: 'l2_w1',
      type: 'watcher',
      x: 0,
      z: -19,
      waypoints: [{ x: -6, z: -19 }, { x: 6, z: -19 }],
      visionRange: 13,
      visionAngleDeg: 90,
    },
  ];

  return {
    id: 2,
    meta,
    group,
    colliders,
    platforms,
    collectibles,
    puzzles,
    enemies,
    spawn: { x: 0, y: 0, z: 20.5, yaw: Math.PI },
    gatePos: { x: 0, z: -29.0 },
    effectiveWallRadius: 33.8,
    prismCenter: new THREE.Vector3(0, 2.0, -2),
    prismCrystal,
    prismCrystalMat,
    cinematic: [
      {
        id: 'l2_c1',
        textFa: 'پس از عبور از دروازه، باغ آینه در گرگ‌ومیش فیروزه‌ای نمایان شد...',
        durationSec: 4.0,
        camPos: [14, 8.5, 18],
        camLook: [0, 2.2, -6],
      },
    ],
    hiddenRunes,
    animatedFlames,
    animatedWater,
    torchLights,
    disposableMaterials,
    disposableTextures,
    skyColor: 0x1c364d,
    fogColor: 0x355368,
    fogDensity: 0.013,
    keyColor: 0xffd292,
    keyIntensity: 3.1,
    hemiSky: 0x7cb8d4,
    hemiGround: 0x243622,
    hemiIntensity: 0.64,
    envIntensity: 0.58,
    dustColor: 0xdff8f5,
  };
}

function buildLevel3(mats: MaterialLibrary): BuiltLevel {
  const meta = LEVEL_METAS[2];
  const group = new THREE.Group();
  const colliders: AABB[] = [];
  const platforms: PlatformBox[] = [];
  const hiddenRunes: THREE.Mesh[] = [];
  const animatedFlames: THREE.Mesh[] = [];
  const animatedWater: THREE.Mesh[] = [];
  const torchLights: THREE.PointLight[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  // Moonlit Obsidian Citadel Sky Dome with deep starfield
  addSkyDome(group, disposableMaterials, 0x03060d, 0x0a1c32, 0x112b3f, 132, 0.85);

  // Dramatic cool cyan moonbeams piercing the dark sanctuary
  addLightShaft(group, disposableMaterials, 0, 12, -13, 3.2, 8.4, 25, 0x62c6f0, 0.1, 0.18, -0.1);
  addLightShaft(group, disposableMaterials, 0, 12, 4, 2.0, 5.2, 23, 0x4ad4d0, 0.06, 0.15, 0.12);

  // Glowing underground river basin beneath the sanctuary bridge
  const river = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), mats.water);
  river.rotation.x = -Math.PI / 2;
  river.position.y = -1.6;
  group.add(river);
  animatedWater.push(river);

  // Southern arrival platform
  const southDeck = new THREE.Mesh(new THREE.BoxGeometry(20, 2.0, 14), mats.darkBasalt);
  southDeck.position.set(0, -1.0, 20);
  southDeck.receiveShadow = true;
  group.add(southDeck);

  // Monumental suspended bridge crossing the glowing underground river
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.4, 24), mats.darkBasalt);
  bridge.position.set(0, -0.7, 5);
  bridge.receiveShadow = true;
  group.add(bridge);

  // Carved basalt bridge balustrades with golden finial posts along both sides
  const railGeo = new THREE.BoxGeometry(0.48, 0.55, 18.5);
  const capGeo = new THREE.BoxGeometry(0.62, 0.14, 18.6);
  const postGeo = new THREE.BoxGeometry(0.68, 1.05, 0.68);
  const finialGeo = new THREE.OctahedronGeometry(0.24, 0);
  for (const side of [-1, 1]) {
    const rx = side * 4.0;
    const rail = new THREE.Mesh(railGeo, mats.darkBasalt);
    rail.position.set(rx, 0.28, 4.25);
    const cap = new THREE.Mesh(capGeo, mats.gold);
    cap.position.set(rx, 0.62, 4.25);
    group.add(rail, cap);
    for (const pz of [-4.6, -0.2, 4.2, 8.6, 13.0]) {
      const post = new THREE.Mesh(postGeo, mats.sandstoneDark);
      post.position.set(rx, 0.52, pz);
      const fin = new THREE.Mesh(finialGeo, mats.goldGlow);
      fin.position.set(rx, 1.24, pz);
      group.add(post, fin);
    }
  }

  // Main Sanctuary Circular Boss Arena
  const arena = new THREE.Mesh(new THREE.CylinderGeometry(20, 22, 2.2, 16), mats.darkBasalt);
  arena.position.set(0, -1.1, -13);
  arena.receiveShadow = true;
  group.add(arena);

  // Inlaid golden Shamseh mosaic inside sanctuary arena
  const arenaTile = new THREE.Mesh(new THREE.CircleGeometry(14, 24), mats.persianTile);
  arenaTile.rotation.x = -Math.PI / 2;
  arenaTile.position.set(0, 0.03, -13);
  arenaTile.receiveShadow = true;
  group.add(arenaTile);

  // Walkable containment across south deck, bridge, and arena is enforced precisely
  // by clampToLevel3Walkable() in rules.ts for both player and enemies.

  // Towering obsidian colonnade framing the City of Eternal Darkness
  const arenaCols: Array<[number, number]> = [
    [-14.5, -3], [14.5, -3],
    [-16.5, -13], [16.5, -13],
    [-14.5, -23], [14.5, -23],
  ];
  for (const [cx, cz] of arenaCols) {
    addPersianColumn(group, colliders, cx, cz, 13.5, mats, true);
  }

  // Distant monumental stepped ziggurat spires rising in the background mist
  const spireCoords: Array<[number, number, number]> = [
    [-28, -28, 22], [28, -28, 24], [-32, 4, 18], [32, 4, 18], [0, -40, 28],
  ];
  for (const [sx, sz, sh] of spireCoords) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(10, sh, 10), mats.darkBasalt);
    base.position.set(sx, sh * 0.5 - 3, sz);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(5.5, 9, 4), mats.gold);
    crown.position.set(sx, sh + 1.5, sz);
    crown.rotation.y = Math.PI / 4;
    group.add(base, crown);
  }

  addBrazier(group, colliders, disposableMaterials, -5.0, 0, 15.6, mats, animatedFlames, torchLights, true, 0x3ce0dc);
  addBrazier(group, colliders, disposableMaterials, 5.0, 0, 15.6, mats, animatedFlames, torchLights, true, 0x3ce0dc);
  addBrazier(group, colliders, disposableMaterials, -9.5, 0, -13, mats, animatedFlames, torchLights, true, 0xffaa3b);
  addBrazier(group, colliders, disposableMaterials, 9.5, 0, -13, mats, animatedFlames, torchLights, true, 0xffaa3b);
  addBrazier(group, colliders, disposableMaterials, -4.5, 0, -25, mats, animatedFlames, torchLights, false, 0xffaa3b);
  addBrazier(group, colliders, disposableMaterials, 4.5, 0, -25, mats, animatedFlames, torchLights, false, 0xffaa3b);

  addGateJambColliders(colliders, 0, -30.0);
  addPedestalCollider(colliders, 0, -24.5, 1.05);

  addHiddenRuneDecal(group, disposableMaterials, 0, 0.04, -13, 8.5, mats, hiddenRunes);

  const collectibles: CollectibleDef[] = [
    {
      id: 'l3_seal_1',
      kind: 'seal',
      titleFa: 'مُهر جاودانگی شرق',
      loreFa: 'نور نخستین شعله را در قلب تاریکی زنده نگه می‌دارد.',
      x: 11.5,
      y: 1.5,
      z: -13,
    },
    {
      id: 'l3_seal_2',
      kind: 'seal',
      titleFa: 'مُهر جاودانگی غرب',
      loreFa: 'واپسین مُهر پیش از بیداری شهر.',
      x: -11.5,
      y: 1.5,
      z: -13,
    },
    {
      id: 'l3_seal_3',
      kind: 'seal',
      titleFa: 'مُهر حقیقت',
      loreFa: 'تنها برای کسی که از نور خود نمی‌ترسد آشکار می‌شود.',
      x: 0,
      y: 1.5,
      z: 2,
      hiddenByLight: true,
    },
  ];

  const puzzles: PuzzleDef[] = [
    {
      id: 'l3_first_flame',
      type: 'flame_altar',
      titleFa: 'محراب نخستین شعله',
      x: 0,
      z: -24.5,
      loreFa: 'میراث گمشده بیدار شد — تو همان نوری هستی که هزار سال در انتظارش بودیم.',
    },
  ];

  const enemies: EnemySpawnDef[] = [
    {
      id: 'l3_boss',
      type: 'sentinel',
      x: 0,
      z: -15.5,
      waypoints: [{ x: 0, z: -15.5 }, { x: 4, z: -13 }, { x: -4, z: -13 }],
      visionRange: 22,
      visionAngleDeg: 180,
    },
    {
      id: 'l3_h1',
      type: 'hunter',
      x: -8.5,
      z: -7,
      waypoints: [{ x: -9, z: -6 }, { x: -9, z: -18 }],
      visionRange: 14,
      visionAngleDeg: 110,
    },
    {
      id: 'l3_h2',
      type: 'hunter',
      x: 8.5,
      z: -7,
      waypoints: [{ x: 9, z: -6 }, { x: 9, z: -18 }],
      visionRange: 14,
      visionAngleDeg: 110,
    },
  ];

  return {
    id: 3,
    meta,
    group,
    colliders,
    platforms,
    collectibles,
    puzzles,
    enemies,
    spawn: { x: 0, y: 0, z: 21.0, yaw: Math.PI },
    gatePos: { x: 0, z: -30.0 },
    effectiveWallRadius: 36.0,
    cinematic: [
      {
        id: 'l3_c1',
        textFa: 'شهر تاریکی جاودان؛ واپسین دژ اسرار ایران باستان در پیش روست.',
        durationSec: 4.0,
        camPos: [0, 9.5, 28],
        camLook: [0, 2.5, -16],
      },
    ],
    hiddenRunes,
    animatedFlames,
    animatedWater,
    torchLights,
    disposableMaterials,
    disposableTextures,
    skyColor: 0x060b14,
    fogColor: 0x0a1322,
    fogDensity: 0.017,
    keyColor: 0x6eb8e8,
    keyIntensity: 2.5,
    hemiSky: 0x2c5480,
    hemiGround: 0x140f0c,
    hemiIntensity: 0.34,
    envIntensity: 0.44,
    dustColor: 0x7ef2ed,
  };
}

export function buildLevel(id: LevelId, mats: MaterialLibrary): BuiltLevel {
  if (id === 2) return buildLevel2(mats);
  if (id === 3) return buildLevel3(mats);
  return buildLevel1(mats);
}

export function disposeBuiltLevel(level: BuiltLevel): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  level.group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry && !seenGeos.has(mesh.geometry)) {
      seenGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
  });
  for (const mat of level.disposableMaterials) {
    mat.dispose();
  }
  for (const tex of level.disposableTextures) {
    tex.dispose();
  }
}
