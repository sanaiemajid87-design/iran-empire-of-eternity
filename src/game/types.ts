export type GamePhase =
  | 'title'
  | 'cinematic'
  | 'playing'
  | 'paused'
  | 'gameover';

export type EndOutcome = 'none' | 'level_clear' | 'victory' | 'defeat';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type LevelId = 1 | 2 | 3;

export type EnemyType = 'watcher' | 'hunter' | 'sentinel';

export type EnemyState =
  | 'patrol'
  | 'investigate'
  | 'chase'
  | 'search'
  | 'windup'
  | 'attack'
  | 'recover'
  | 'stunned'
  | 'dead';

export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'land'
  | 'attack_light'
  | 'attack_heavy'
  | 'block'
  | 'dodge'
  | 'interact'
  | 'hurt'
  | 'death';

export type CollectibleKind =
  | 'seal'
  | 'manuscript'
  | 'fragment'
  | 'artifact'
  | 'key';

export interface Vec2 {
  x: number;
  z: number;
}

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  minY?: number;
}

export interface PlatformBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
}

export interface CollectibleDef {
  id: string;
  kind: CollectibleKind;
  titleFa: string;
  loreFa: string;
  x: number;
  y: number;
  z: number;
  hiddenByLight?: boolean;
}

export interface PuzzleDef {
  id: string;
  type: 'mirror' | 'symbol_dial' | 'inscription' | 'flame_altar';
  titleFa: string;
  x: number;
  z: number;
  initialAngleDeg?: number;
  targetAngleDeg?: number;
  symbolIndex?: number;
  targetSymbol?: number;
  requiresLight?: boolean;
  loreFa?: string;
}

export interface EnemySpawnDef {
  id: string;
  type: EnemyType;
  x: number;
  z: number;
  waypoints: Vec2[];
  visionRange: number;
  visionAngleDeg: number;
}

export interface GameSettings {
  quality: GraphicsQuality;
  resolutionScale: number;
  shadowQuality: 'off' | 'low' | 'high';
  mouseSensitivity: number;
  musicVolume: number;
  sfxVolume: number;
}

export interface AchievementDef {
  id: string;
  titleFa: string;
  descFa: string;
}

export interface SaveData {
  version: number;
  currentLevel: LevelId;
  unlockedLevels: LevelId[];
  completedLevels: LevelId[];
  collectedIds: string[];
  achievements: string[];
  bestTimesSec: Partial<Record<LevelId, number>>;
  totalEnemiesDefeated: number;
  settings: GameSettings;
  hasStarted: boolean;
}

export interface InventoryItem {
  id: string;
  kind: CollectibleKind;
  titleFa: string;
  loreFa: string;
  levelId: LevelId;
}

export interface CinematicCue {
  id: string;
  speakerFa?: string;
  textFa: string;
  durationSec: number;
  camPos: [number, number, number];
  camLook: [number, number, number];
}

export interface EndRunSnapshot {
  outcome: EndOutcome;
  levelId: LevelId;
  levelTitleFa: string;
  clearTimeSec: number;
  sealsFound: number;
  sealsTotal: number;
  collectiblesFound: number;
  collectiblesTotal: number;
  enemiesDefeated: number;
  damageTaken: number;
  bestTimeSec: number | null;
}

export interface BossHudState {
  active: boolean;
  nameFa: string;
  hp: number;
  maxHp: number;
  phase: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  outcome: EndOutcome;
  levelId: LevelId;
  levelTitleFa: string;
  hp: number;
  maxHp: number;
  ghostHp: number;
  energy: number;
  maxEnergy: number;
  stamina: number;
  maxStamina: number;
  sealsFound: number;
  sealsTotal: number;
  collectiblesFound: number;
  collectiblesTotal: number;
  gateUnlocked: boolean;
  lightActive: boolean;
  lightCooldownRatio: number;
  attackCooldownRatio: number;
  heavyCooldownRatio: number;
  dodgeCooldownRatio: number;
  isBlocking: boolean;
  objectiveFa: string;
  promptKey: string | null;
  promptLabelFa: string | null;
  subtitleFa: string | null;
  subtitleSpeakerFa: string | null;
  toastFa: string | null;
  damageFlash: number;
  muted: boolean;
  pointerLocked: boolean;
  enemiesRemaining: number;
  enemiesDefeated: number;
  elapsedSec: number;
  puzzlesSolved: number;
  puzzlesTotal: number;
  boss: BossHudState;
  inventory: InventoryItem[];
  minimapPlayer: { x: number; z: number; yaw: number };
  minimapMarkers: Array<{
    x: number;
    z: number;
    kind: 'seal' | 'enemy' | 'gate' | 'puzzle' | 'item';
    active: boolean;
  }>;
  levelRadius: number;
  playerState: PlayerAnimState;
}
