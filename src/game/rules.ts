import type { AABB, EnemyType, GraphicsQuality, LevelId, PlatformBox, SaveData, Vec2 } from './types';

export const DEFAULT_SAVE_DATA: SaveData = {
  version: 1,
  currentLevel: 1,
  unlockedLevels: [1],
  completedLevels: [],
  collectedIds: [],
  achievements: [],
  bestTimesSec: {},
  totalEnemiesDefeated: 0,
  hasStarted: false,
  settings: {
    quality: 'medium',
    resolutionScale: 1.0,
    shadowQuality: 'low',
    mouseSensitivity: 1.0,
    musicVolume: 0.45,
    sfxVolume: 0.72,
  },
};

export interface CirclePos {
  x: number;
  z: number;
}

/**
 * Resolves horizontal collision between a cylinder actor (x, z, radius) and solid AABBs.
 * Only blocks when the actor's vertical span intersects the obstacle's Y span.
 */
export function resolveHorizontalCollisions(
  x: number,
  y: number,
  z: number,
  radius: number,
  actorHeight: number,
  colliders: readonly AABB[],
  worldRadius: number,
): CirclePos {
  let rx = x;
  let rz = z;

  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
    const minY = box.minY ?? -2;
    if (y >= box.maxY - 0.12 || y + actorHeight <= minY) continue;

    const closestX = Math.max(box.minX, Math.min(rx, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(rz, box.maxZ));
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      } else {
        // Actor center is inside box; push out along shortest axis
        const penLeft = Math.abs(rx - box.minX);
        const penRight = Math.abs(box.maxX - rx);
        const penFront = Math.abs(rz - box.minZ);
        const penBack = Math.abs(box.maxZ - rz);
        const minPen = Math.min(penLeft, penRight, penFront, penBack);
        if (minPen === penLeft) rx = box.minX - radius;
        else if (minPen === penRight) rx = box.maxX + radius;
        else if (minPen === penFront) rz = box.minZ - radius;
        else rz = box.maxZ + radius;
      }
    }
  }

  // Clamp to circular world perimeter
  const rDist = Math.hypot(rx, rz);
  if (rDist > worldRadius - radius) {
    const scale = (worldRadius - radius) / Math.max(rDist, 1e-5);
    rx *= scale;
    rz *= scale;
  }

  return { x: rx, z: rz };
}

/**
 * Returns the highest walkable floor/platform surface directly beneath the actor.
 */
export function sampleGroundHeight(
  x: number,
  z: number,
  currentY: number,
  platforms: readonly PlatformBox[],
  baseFloorY = 0,
  stepUpTolerance = 0.72,
): number {
  let highest = baseFloorY;
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) {
      if (p.topY <= currentY + stepUpTolerance && p.topY > highest) {
        highest = p.topY;
      }
    }
  }
  return highest;
}

/**
 * Normalizes an angle in radians to [-PI, PI].
 */
export function wrapAngleRad(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Shortest angular difference from `from` to `to` in radians.
 */
export function angleDiffRad(from: number, to: number): number {
  return wrapAngleRad(to - from);
}

/**
 * Checks whether target (tx, tz) is within an enemy's vision cone and range.
 */
export function canSeeTarget(
  originX: number,
  originZ: number,
  facingYaw: number,
  targetX: number,
  targetZ: number,
  visionRange: number,
  visionAngleDeg: number,
  hearingRange = 3.6,
): boolean {
  const dx = targetX - originX;
  const dz = targetZ - originZ;
  const distSq = dx * dx + dz * dz;
  if (distSq <= hearingRange * hearingRange) return true;
  if (distSq > visionRange * visionRange) return false;

  const angleToTarget = Math.atan2(dx, dz);
  const diff = Math.abs(angleDiffRad(facingYaw, angleToTarget));
  const halfConeRad = ((visionAngleDeg * Math.PI) / 180) * 0.5;
  return diff <= halfConeRad;
}

export interface DamageResult {
  finalDamage: number;
  blocked: boolean;
  stunned: boolean;
  knockbackSpeed: number;
}

/**
 * Calculates combat damage considering attack weight, blocking, and defender archetype.
 */
export function calculateCombatDamage(params: {
  baseDamage: number;
  isHeavy: boolean;
  isDefenderBlocking: boolean;
  attackerFacingDotDefender: number; // > 0 means attacker is in front of defender
  defenderType?: EnemyType;
  isLightAuraActive?: boolean;
}): DamageResult {
  const {
    baseDamage,
    isHeavy,
    isDefenderBlocking,
    attackerFacingDotDefender,
    defenderType,
    isLightAuraActive = false,
  } = params;

  const auraMult = isLightAuraActive ? 1.3 : 1.0;
  const frontBlocked = isDefenderBlocking && attackerFacingDotDefender > 0.2;

  if (frontBlocked) {
    const bleed = isHeavy ? 0.35 : 0.12;
    return {
      finalDamage: Math.max(1, Math.round(baseDamage * bleed * auraMult)),
      blocked: true,
      stunned: false,
      knockbackSpeed: isHeavy ? 3.5 : 1.5,
    };
  }

  const heavyMult = isHeavy ? 1.65 : 1.0;
  const armorMult = defenderType === 'sentinel' ? 0.85 : 1.0;
  return {
    finalDamage: Math.max(1, Math.round(baseDamage * heavyMult * auraMult * armorMult)),
    blocked: false,
    stunned: isHeavy && defenderType !== 'sentinel',
    knockbackSpeed: isHeavy ? (defenderType === 'sentinel' ? 2.5 : 7.0) : 3.2,
  };
}

/**
 * Normalizes a degree value to [0, 360).
 */
export function normalizeDeg(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

/**
 * Checks if a rotating mirror or dial matches its target angle within tolerance.
 */
export function isAngleAligned(
  currentDeg: number,
  targetDeg: number,
  toleranceDeg = 18,
): boolean {
  const a = normalizeDeg(currentDeg);
  const b = normalizeDeg(targetDeg);
  const diff = Math.abs(a - b);
  const shortest = Math.min(diff, 360 - diff);
  return shortest <= toleranceDeg;
}

/**
 * Computes steering direction around solid AABB obstacles (obstacle avoidance)
 * so enemies navigate around columns and walls instead of clipping straight through.
 */
export function computeAvoidanceSteer(
  ex: number,
  ez: number,
  tx: number,
  tz: number,
  colliders: readonly AABB[],
  probeDist = 2.6,
): Vec2 {
  const dx = tx - ex;
  const dz = tz - ez;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return { x: 0, z: 0 };

  let dirX = dx / len;
  let dirZ = dz / len;

  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
    if (box.maxY < 0.8) continue;
    const cx = (box.minX + box.maxX) * 0.5;
    const cz = (box.minZ + box.maxZ) * 0.5;
    const halfW = (box.maxX - box.minX) * 0.5 + 0.9;
    const halfD = (box.maxZ - box.minZ) * 0.5 + 0.9;

    const toBoxX = cx - ex;
    const toBoxZ = cz - ez;
    const boxDist = Math.hypot(toBoxX, toBoxZ);
    const maxCheck = probeDist + Math.max(halfW, halfD);
    if (boxDist > maxCheck) continue;

    // Check if the probe point enters this padded box
    const px = ex + dirX * Math.min(probeDist, len);
    const pz = ez + dirZ * Math.min(probeDist, len);
    if (
      px > box.minX - 0.85 &&
      px < box.maxX + 0.85 &&
      pz > box.minZ - 0.85 &&
      pz < box.maxZ + 0.85
    ) {
      // Choose tangent perpendicular to direct vector away from obstacle center
      const perpX = -dirZ;
      const perpZ = dirX;
      const side = (ex - cx) * perpX + (ez - cz) * perpZ >= 0 ? 1 : -1;
      dirX = dirX * 0.35 + perpX * side * 0.95;
      dirZ = dirZ * 0.35 + perpZ * side * 0.95;
      const norm = Math.hypot(dirX, dirZ) || 1;
      dirX /= norm;
      dirZ /= norm;
    }
  }

  return { x: dirX, z: dirZ };
}

/**
 * Returns graphics preset parameters based on selected quality level.
 */
export function getQualityPreset(quality: GraphicsQuality): {
  pixelRatioCap: number;
  shadowMapSize: number;
  shadowsEnabled: boolean;
  dustCount: number;
} {
  if (quality === 'low') {
    return { pixelRatioCap: 0.85, shadowMapSize: 512, shadowsEnabled: false, dustCount: 140 };
  }
  if (quality === 'high') {
    return { pixelRatioCap: 2.0, shadowMapSize: 2048, shadowsEnabled: true, dustCount: 520 };
  }
  return { pixelRatioCap: 1.25, shadowMapSize: 1024, shadowsEnabled: true, dustCount: 300 };
}

/**
 * Checks whether all seals in a level have been collected and all required puzzles solved.
 */
export function isGateReadyToUnlock(
  sealsFound: number,
  sealsRequired: number,
  puzzlesSolved: number,
  puzzlesRequired: number,
): boolean {
  return sealsFound >= sealsRequired && puzzlesSolved >= puzzlesRequired;
}

/**
 * Validates and sanitizes parsed LocalStorage save data.
 */
export function sanitizeSaveData(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_SAVE_DATA);
  }
  const obj = raw as Partial<SaveData>;
  const validLevels = new Set<LevelId>([1, 2, 3]);
  const currentLevel: LevelId =
    obj.currentLevel && validLevels.has(obj.currentLevel) ? obj.currentLevel : 1;
  const unlockedLevels: LevelId[] = Array.isArray(obj.unlockedLevels)
    ? Array.from(new Set([1, ...obj.unlockedLevels.filter((l): l is LevelId => validLevels.has(l))]))
    : [1];
  const completedLevels: LevelId[] = Array.isArray(obj.completedLevels)
    ? Array.from(new Set(obj.completedLevels.filter((l): l is LevelId => validLevels.has(l))))
    : [];
  const collectedIds = Array.isArray(obj.collectedIds)
    ? Array.from(new Set(obj.collectedIds.filter((s): s is string => typeof s === 'string')))
    : [];
  const achievements = Array.isArray(obj.achievements)
    ? Array.from(new Set(obj.achievements.filter((s): s is string => typeof s === 'string')))
    : [];

  const s = obj.settings ?? DEFAULT_SAVE_DATA.settings;
  const quality: GraphicsQuality =
    s.quality === 'low' || s.quality === 'medium' || s.quality === 'high' ? s.quality : 'medium';

  return {
    version: 1,
    currentLevel,
    unlockedLevels,
    completedLevels,
    collectedIds,
    achievements,
    bestTimesSec:
      obj.bestTimesSec && typeof obj.bestTimesSec === 'object' ? { ...obj.bestTimesSec } : {},
    totalEnemiesDefeated:
      typeof obj.totalEnemiesDefeated === 'number' && Number.isFinite(obj.totalEnemiesDefeated)
        ? Math.max(0, Math.floor(obj.totalEnemiesDefeated))
        : 0,
    hasStarted: Boolean(obj.hasStarted),
    settings: {
      quality,
      resolutionScale:
        typeof s.resolutionScale === 'number'
          ? Math.max(0.6, Math.min(1.5, s.resolutionScale))
          : 1.0,
      shadowQuality:
        s.shadowQuality === 'off' || s.shadowQuality === 'low' || s.shadowQuality === 'high'
          ? s.shadowQuality
          : 'low',
      mouseSensitivity:
        typeof s.mouseSensitivity === 'number'
          ? Math.max(0.3, Math.min(2.5, s.mouseSensitivity))
          : 1.0,
      musicVolume:
        typeof s.musicVolume === 'number' ? Math.max(0, Math.min(1, s.musicVolume)) : 0.45,
      sfxVolume: typeof s.sfxVolume === 'number' ? Math.max(0, Math.min(1, s.sfxVolume)) : 0.72,
    },
  };
}

/**
 * Formats seconds as MM:SS for Persian HUD and summary modals.
 */
export function formatTimeMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Returns true if mouse movement between mousedown and mouseup is small enough
 * to count as an attack click rather than a camera-rotation drag.
 */
export function isClickGesture(dx: number, dy: number, thresholdPx = 7): boolean {
  return Math.hypot(dx, dy) <= thresholdPx;
}

/**
 * Enforces that the Level 3 First Flame altar cannot be ignited prematurely
 * before collecting all Golden Seals and defeating the Ancient Sentinel boss.
 */
export function canIgniteFirstFlame(
  sealsFound: number,
  sealsTotal: number,
  bossDefeated: boolean,
): boolean {
  return sealsFound >= sealsTotal && bossDefeated;
}

/**
 * Keeps actors (Arman and enemies) strictly on the walkable stone surfaces of Level 3:
 * - South arrival deck: x in [-10, 10], z in [13, 27]
 * - Suspended bridge:   x in [-3.85, 3.85], z in [-3, 14.5]
 * - Circular sanctuary: center (0, -13), radius 19.6
 * Never allows walking over the glowing underground river.
 */
export function clampToLevel3Walkable(x: number, z: number, radius = 0.58): CirclePos {
  const southMinX = -9.6 + radius;
  const southMaxX = 9.6 - radius;
  const southMinZ = 13.0;
  const southMaxZ = 26.6 - radius;

  const bridgeHalfW = 3.8 - Math.min(radius, 0.9);
  const bridgeMinZ = -3.2;
  const bridgeMaxZ = 14.8;

  const arenaCz = -13;
  const arenaMaxR = 19.4 - radius;

  const inSouth =
    x >= southMinX && x <= southMaxX && z >= southMinZ && z <= southMaxZ;
  const inBridge =
    x >= -bridgeHalfW && x <= bridgeHalfW && z >= bridgeMinZ && z <= bridgeMaxZ;
  const arenaDist = Math.hypot(x, z - arenaCz);
  const inArena = arenaDist <= arenaMaxR;

  if (inSouth || inBridge || inArena) {
    return { x, z };
  }

  // Project onto the nearest valid point among the three connected stone zones
  const candSouthX = Math.max(southMinX, Math.min(x, southMaxX));
  const candSouthZ = Math.max(southMinZ, Math.min(z, southMaxZ));
  const dSouth = Math.hypot(x - candSouthX, z - candSouthZ);

  const candBridgeX = Math.max(-bridgeHalfW, Math.min(x, bridgeHalfW));
  const candBridgeZ = Math.max(bridgeMinZ, Math.min(z, bridgeMaxZ));
  const dBridge = Math.hypot(x - candBridgeX, z - candBridgeZ);

  let candArenaX = x;
  let candArenaZ = z;
  if (arenaDist > arenaMaxR) {
    const s = arenaMaxR / Math.max(arenaDist, 1e-5);
    candArenaX = x * s;
    candArenaZ = arenaCz + (z - arenaCz) * s;
  }
  const dArena = Math.hypot(x - candArenaX, z - candArenaZ);

  if (dBridge <= dSouth && dBridge <= dArena) {
    return { x: candBridgeX, z: candBridgeZ };
  }
  if (dSouth <= dArena) {
    return { x: candSouthX, z: candSouthZ };
  }
  return { x: candArenaX, z: candArenaZ };
}

