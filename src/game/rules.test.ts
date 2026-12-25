import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCombatDamage,
  canIgniteFirstFlame,
  canSeeTarget,
  clampToLevel3Walkable,
  computeAvoidanceSteer,
  formatTimeMMSS,
  isAngleAligned,
  isClickGesture,
  isGateReadyToUnlock,
  resolveHorizontalCollisions,
  sampleGroundHeight,
  sanitizeSaveData,
} from './rules';

test('resolveHorizontalCollisions pushes actor outside solid column AABB', () => {
  const col = [{ minX: -1, maxX: 1, minZ: -1, maxZ: 1, maxY: 8 }];
  const res = resolveHorizontalCollisions(0.8, 0, 0, 0.55, 1.8, col, 40);
  assert.ok(res.x >= 1.54, `expected pushed outside +X, got ${res.x}`);
});

test('resolveHorizontalCollisions clamps actor to world radius', () => {
  const res = resolveHorizontalCollisions(50, 0, 0, 0.5, 1.8, [], 30);
  assert.ok(Math.hypot(res.x, res.z) <= 29.501);
});

test('sampleGroundHeight returns raised bridge platform when within step tolerance', () => {
  const platforms = [{ minX: -4, maxX: 4, minZ: -10, maxZ: 10, topY: 1.4 }];
  assert.equal(sampleGroundHeight(0, 0, 1.0, platforms, 0, 0.7), 1.4);
  assert.equal(sampleGroundHeight(10, 0, 1.0, platforms, 0, 0.7), 0);
});

test('canSeeTarget respects vision cone, range, and hearing radius', () => {
  // Facing +Z (yaw = 0)
  assert.equal(canSeeTarget(0, 0, 0, 0, 8, 12, 90), true);
  assert.equal(canSeeTarget(0, 0, 0, 0, -8, 12, 90), false);
  assert.equal(canSeeTarget(0, 0, 0, 0, -2, 12, 90, 3.5), true); // heard behind
  assert.equal(canSeeTarget(0, 0, 0, 0, 18, 12, 90), false); // out of range
});

test('calculateCombatDamage handles block, heavy stun, and sentinel armor', () => {
  const blocked = calculateCombatDamage({
    baseDamage: 20,
    isHeavy: false,
    isDefenderBlocking: true,
    attackerFacingDotDefender: 0.9,
  });
  assert.equal(blocked.blocked, true);
  assert.ok(blocked.finalDamage <= 4);

  const heavy = calculateCombatDamage({
    baseDamage: 20,
    isHeavy: true,
    isDefenderBlocking: false,
    attackerFacingDotDefender: 0.9,
    defenderType: 'watcher',
    isLightAuraActive: true,
  });
  assert.equal(heavy.stunned, true);
  assert.ok(heavy.finalDamage > 35);

  const sentinelHit = calculateCombatDamage({
    baseDamage: 20,
    isHeavy: true,
    isDefenderBlocking: false,
    attackerFacingDotDefender: 0.9,
    defenderType: 'sentinel',
  });
  assert.equal(sentinelHit.stunned, false);
});

test('isAngleAligned wraps cleanly around 0/360 degrees', () => {
  assert.equal(isAngleAligned(355, 5, 15), true);
  assert.equal(isAngleAligned(180, 0, 15), false);
  assert.equal(isAngleAligned(90, 102, 15), true);
});

test('computeAvoidanceSteer deflects sideways around obstacle', () => {
  const cols = [{ minX: -1, maxX: 1, minZ: 1.5, maxZ: 3.5, maxY: 6 }];
  const steer = computeAvoidanceSteer(0, 0, 0, 10, cols, 2.5);
  assert.ok(Math.abs(steer.x) > 0.3, `expected sideways steer, got x=${steer.x}`);
});

test('isGateReadyToUnlock enforces both seals and puzzles', () => {
  assert.equal(isGateReadyToUnlock(2, 3, 2, 2), false);
  assert.equal(isGateReadyToUnlock(3, 3, 1, 2), false);
  assert.equal(isGateReadyToUnlock(3, 3, 2, 2), true);
});

test('sanitizeSaveData always guarantees level 1 unlocked and clamps invalid settings', () => {
  const clean = sanitizeSaveData({
    currentLevel: 99,
    unlockedLevels: [2],
    settings: { quality: 'ultra_fake', mouseSensitivity: 99, musicVolume: -3, sfxVolume: 5 },
  });
  assert.equal(clean.currentLevel, 1);
  assert.deepEqual(clean.unlockedLevels, [1, 2]);
  assert.equal(clean.settings.quality, 'medium');
  assert.equal(clean.settings.mouseSensitivity, 2.5);
  assert.equal(clean.settings.musicVolume, 0);
  assert.equal(clean.settings.sfxVolume, 1);
});

test('formatTimeMMSS pads minutes and seconds', () => {
  assert.equal(formatTimeMMSS(65), '01:05');
  assert.equal(formatTimeMMSS(-4), '00:00');
});

test('isClickGesture distinguishes short attack clicks from camera drags', () => {
  assert.equal(isClickGesture(0, 0), true);
  assert.equal(isClickGesture(3, 4), true);
  assert.equal(isClickGesture(20, 0), false);
  assert.equal(isClickGesture(6, 6), false);
});

test('canIgniteFirstFlame requires all seals and defeated boss', () => {
  assert.equal(canIgniteFirstFlame(2, 3, true), false);
  assert.equal(canIgniteFirstFlame(3, 3, false), false);
  assert.equal(canIgniteFirstFlame(3, 3, true), true);
});

test('clampToLevel3Walkable keeps actors off the underground river', () => {
  // On bridge stays put
  const onBridge = clampToLevel3Walkable(0, 5, 0.58);
  assert.equal(onBridge.x, 0);
  assert.equal(onBridge.z, 5);

  // Off bridge sideways over open river clamps directly back onto bridge rail
  const offBridge = clampToLevel3Walkable(5.5, 9.5, 0.58);
  assert.ok(offBridge.x <= 3.25, `expected clamped to bridge rail, got x=${offBridge.x}`);

  // In open river closer to the north edge of the south deck clamps back onto the deck edge
  const offDeckNorth = clampToLevel3Walkable(7.5, 9.5, 0.58);
  assert.ok(offDeckNorth.z >= 12.99, `expected clamped to south deck edge, got z=${offDeckNorth.z}`);

  // Off south deck gets clamped inside deck
  const offSouth = clampToLevel3Walkable(18, 22, 0.58);
  assert.ok(offSouth.x <= 9.05, `expected clamped to south deck, got x=${offSouth.x}`);

  // Off circular sanctuary arena gets pulled onto arena perimeter
  const offArena = clampToLevel3Walkable(0, -38, 0.58);
  assert.ok(Math.hypot(offArena.x, offArena.z + 13) <= 18.85);
});
