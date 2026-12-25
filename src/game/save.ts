import { DEFAULT_SAVE_DATA, sanitizeSaveData } from './rules';
import type { AchievementDef, GameSettings, LevelId, SaveData } from './types';

const STORAGE_KEY = 'raz_e_naghsh_save_v1';

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_seal',
    titleFa: 'نخستین مُهر',
    descFa: 'نخستین مُهر طلایی باستانی را یافتید.',
  },
  {
    id: 'light_bearer',
    titleFa: 'حامل نور کهن',
    descFa: 'طلسم نور باستانی را بیدار کردید.',
  },
  {
    id: 'hall_cleared',
    titleFa: 'فاتح تالار فراموش‌شده',
    descFa: 'مرحله نخست را با موفقیت به پایان رساندید.',
  },
  {
    id: 'garden_cleared',
    titleFa: 'نگهبان باغ آینه',
    descFa: 'معمای آینه‌ها را در باغ باستانی گشودید.',
  },
  {
    id: 'legacy_restored',
    titleFa: 'احیاگر میراث گمشده',
    descFa: 'نخستین شعله را در شهر تاریکی جاودان روشن کردید.',
  },
];

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE_DATA);
    const parsed = JSON.parse(raw);
    return sanitizeSaveData(parsed);
  } catch {
    return structuredClone(DEFAULT_SAVE_DATA);
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function resetSaveData(): SaveData {
  const fresh = structuredClone(DEFAULT_SAVE_DATA);
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  return fresh;
}

export function updateSavedSettings(data: SaveData, partial: Partial<GameSettings>): SaveData {
  const next: SaveData = {
    ...data,
    settings: {
      ...data.settings,
      ...partial,
    },
  };
  persistSaveData(next);
  return next;
}

export function markLevelCompleted(
  data: SaveData,
  levelId: LevelId,
  clearTimeSec: number,
  collectedIds: string[],
  enemiesDefeatedDelta: number,
): SaveData {
  const unlocked = new Set<LevelId>(data.unlockedLevels);
  unlocked.add(levelId);
  if (levelId === 1) unlocked.add(2);
  if (levelId === 2) unlocked.add(3);

  const completed = new Set<LevelId>(data.completedLevels);
  completed.add(levelId);

  const achievements = new Set<string>(data.achievements);
  if (levelId === 1) achievements.add('hall_cleared');
  if (levelId === 2) achievements.add('garden_cleared');
  if (levelId === 3) achievements.add('legacy_restored');

  const bestTimes = { ...data.bestTimesSec };
  const prevBest = bestTimes[levelId];
  if (prevBest === undefined || clearTimeSec < prevBest) {
    bestTimes[levelId] = Math.round(clearTimeSec);
  }

  const next: SaveData = {
    ...data,
    currentLevel: levelId < 3 ? ((levelId + 1) as LevelId) : 3,
    unlockedLevels: Array.from(unlocked).sort() as LevelId[],
    completedLevels: Array.from(completed).sort() as LevelId[],
    collectedIds: Array.from(new Set([...data.collectedIds, ...collectedIds])),
    achievements: Array.from(achievements),
    bestTimesSec: bestTimes,
    totalEnemiesDefeated: data.totalEnemiesDefeated + enemiesDefeatedDelta,
    hasStarted: true,
  };
  persistSaveData(next);
  return next;
}
