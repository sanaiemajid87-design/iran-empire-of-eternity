import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SoundEngine } from './audio';
import { ThirdPersonCamera } from './camera';
import { InputController } from './controls';
import { EffectsSystem } from './effects';
import { createEnemyEntity, disposeEnemy, updateEnemyAI, type EnemyEntity } from './enemies';
import { buildLevel, disposeBuiltLevel, LEVEL_METAS, type BuiltLevel } from './levels';
import { createMaterialLibrary, type MaterialLibrary } from './materials';
import { ArmanCharacter } from './player';
import {
  createCollectibleMesh,
  createPuzzleObject,
  createSanctuaryGate,
  disposeCollectible,
  disposeGate,
  disposePuzzle,
  interactWithPuzzle,
  setFlameAltarReady,
  type CollectibleObject,
  type GateObject,
  type PuzzleObject,
} from './puzzles';
import {
  angleDiffRad,
  calculateCombatDamage,
  canIgniteFirstFlame,
  clampToLevel3Walkable,
  getQualityPreset,
  isGateReadyToUnlock,
  resolveHorizontalCollisions,
  sampleGroundHeight,
} from './rules';
import { markLevelCompleted, persistSaveData } from './save';
import { createProceduralTextures, type TextureBundle } from './textures';
import type {
  AABB,
  EndOutcome,
  EndRunSnapshot,
  GamePhase,
  GameSettings,
  HudSnapshot,
  InventoryItem,
  LevelId,
  PlayerAnimState,
  SaveData,
} from './types';

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onRunEnded: (snapshot: EndRunSnapshot, updatedSave: SaveData) => void;
  onSaveChanged: (save: SaveData) => void;
}

export class RazGameEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly camRig = new ThirdPersonCamera();
  private readonly keyLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly textures: TextureBundle;
  private readonly materials: MaterialLibrary;
  private readonly arman: ArmanCharacter;
  private readonly effects: EffectsSystem;
  private readonly audio = new SoundEngine();
  private readonly input: InputController;
  private readonly resizeObserver: ResizeObserver;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private readonly portraitMode: boolean;

  private saveData: SaveData;
  private phase: GamePhase = 'title';
  private outcome: EndOutcome = 'none';
  private level: BuiltLevel | null = null;
  private levelId: LevelId = 1;
  private gateObj: GateObject | null = null;
  private gateDoorCollider: AABB | null = null;
  private collectibles: CollectibleObject[] = [];
  private puzzles: PuzzleObject[] = [];
  private enemies: EnemyEntity[] = [];
  private inventory: InventoryItem[] = [];

  // Player simulation state
  private px = 0;
  private py = 0;
  private pz = 16;
  private pyaw = Math.PI;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private grounded = true;
  private coyoteTimer = 0;
  private currentAnimState: PlayerAnimState = 'idle';
  private hp = 100;
  private maxHp = 100;
  private ghostHp = 100;
  private energy = 100;
  private maxEnergy = 100;
  private stamina = 100;
  private maxStamina = 100;
  private damageFlash = 0;
  private damageTaken = 0;
  private stepDistAccum = 0;

  // Combat & ability timers
  private attackTimer = 0;
  private attackDuration = 0;
  private attackIsHeavy = false;
  private attackHitDealt = false;
  private attackCooldown = 0;
  private heavyCooldown = 0;
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = 0;
  private hurtTimer = 0;
  private interactAnimTimer = 0;
  private lightActiveTimer = 0;
  private lightCooldown = 0;
  private hitstopTimer = 0;
  private deathDelayTimer = -1;

  // Progression & narrative timers
  private elapsedTotal = 0;
  private runElapsed = 0;
  private cinematicIdx = 0;
  private cinematicTimer = 0;
  private enemiesDefeated = 0;
  private toastText: string | null = null;
  private toastTimer = 0;
  private hudEmitAccum = 0;
  private frameId = 0;
  private lastTimestamp = 0;
  private disposed = false;
  private pendingStartFromMenu = false;

  // Scratch vectors (zero GC in render loop)
  private readonly _tmpPos = new THREE.Vector3();

  constructor(container: HTMLElement, initialSave: SaveData, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.saveData = initialSave;
    this.levelId = initialSave.currentLevel;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    // WebGL context safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      58,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.15,
      190,
    );

    // Studio warm/cool lighting rig (1 shadow-casting key light + Hemisphere fill)
    this.hemiLight = new THREE.HemisphereLight(0x6b92b5, 0x3d2a18, 1.0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffd089, 2.3);
    this.keyLight.position.set(18, 32, 16);
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 95;
    this.keyLight.shadow.camera.left = -36;
    this.keyLight.shadow.camera.right = 36;
    this.keyLight.shadow.camera.top = 36;
    this.keyLight.shadow.camera.bottom = -36;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.textures = createProceduralTextures(this.renderer, this.isSoftwareGl);
    this.materials = createMaterialLibrary(this.textures, this.isSoftwareGl);
    this.arman = new ArmanCharacter(this.materials, this.textures, this.isSoftwareGl);
    this.scene.add(this.arman.root);

    // Optional user-supplied MetaHuman/GLB model override (?model=...)
    const params = new URLSearchParams(window.location.search);
    this.portraitMode = params.get('portrait') === '1';
    const customModelUrl = params.get('model');
    if (customModelUrl) {
      void this.arman.loadExternalCharacterGlb(customModelUrl);
    }

    // Hardware-GPU selective bloom post-processing pipeline
    if (!this.isSoftwareGl) {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.5, 0.86);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    const preset = getQualityPreset(initialSave.settings.quality);
    this.effects = new EffectsSystem(this.textures.particleMap, preset.dustCount);
    this.scene.add(this.effects.group);

    this.audio.setVolumes(initialSave.settings.musicVolume, initialSave.settings.sfxVolume);

    this.input = new InputController(this.renderer.domElement, {
      onCameraRotate: (dx, dy) => {
        this.camRig.rotate(dx, dy, this.saveData.settings.mouseSensitivity);
      },
      onZoom: (dy) => {
        this.camRig.adjustZoom(dy);
      },
      onActionKey: (code) => {
        this.handleImmediateKey(code);
      },
      onFirstUserGesture: () => {
        this.audio.unlock();
        if (this.phase === 'playing') {
          this.audio.startAmbient(this.levelId);
        }
      },
    });

    this.applyQualitySettings(initialSave.settings);
    this.loadLevel(this.levelId, false);
    this.syncBodyState();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    window.addEventListener('resize', this.handleResize);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.positionDefaultCamera();
    this.renderFrame();

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
    this.emitHud();
  }

  private syncBodyState(): void {
    document.body.dataset.state =
      this.phase === 'cinematic' ? 'playing' : this.phase;
  }

  public applyQualitySettings(settings: GameSettings): void {
    this.saveData = { ...this.saveData, settings };
    const preset = getQualityPreset(settings.quality);
    const scale = Math.max(0.6, Math.min(1.5, settings.resolutionScale));
    const pr = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap) * scale;
    this.renderer.setPixelRatio(Math.max(0.65, pr));

    const shadowsOn =
      !this.isSoftwareGl && preset.shadowsEnabled && settings.shadowQuality !== 'off';
    this.renderer.shadowMap.enabled = shadowsOn;
    this.keyLight.castShadow = shadowsOn;
    const mapSize = settings.shadowQuality === 'high' ? 2048 : 1024;
    if (this.keyLight.shadow.mapSize.x !== mapSize) {
      this.keyLight.shadow.mapSize.set(mapSize, mapSize);
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
    }
    this.audio.setVolumes(settings.musicVolume, settings.sfxVolume);
  }

  public updateSaveData(next: SaveData): void {
    this.saveData = next;
    this.applyQualitySettings(next.settings);
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.emitHud();
    return next;
  }

  public startNewGame(levelId: LevelId = 1, skipCinematic = false): void {
    this.audio.unlock();
    this.audio.stopAmbient();
    this.levelId = levelId;
    this.saveData = { ...this.saveData, currentLevel: levelId, hasStarted: true };
    persistSaveData(this.saveData);
    this.callbacks.onSaveChanged(this.saveData);

    this.loadLevel(levelId, true);
    this.outcome = 'none';
    this.deathDelayTimer = -1;
    this.input.clearAll();
    (document.activeElement as HTMLElement | null)?.blur?.();

    if (!skipCinematic && this.level && this.level.cinematic.length > 0 && levelId === 1) {
      this.phase = 'cinematic';
      this.cinematicIdx = 0;
      this.cinematicTimer = 0;
      const cue = this.level.cinematic[0];
      this.camera.position.set(cue.camPos[0], cue.camPos[1], cue.camPos[2]);
      this.camera.lookAt(cue.camLook[0], cue.camLook[1], cue.camLook[2]);
    } else {
      this.phase = 'playing';
      this.camRig.resetBehindTarget(this.px, this.py, this.pz, this.pyaw, this.camera);
    }
    this.pendingStartFromMenu = false;
    this.syncBodyState();
    this.renderFrame();
    this.audio.startAmbient(levelId);
    this.emitHud();
  }

  private renderFrame(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private positionDefaultCamera(): void {
    if (this.portraitMode) {
      // Front close-up framing Arman's face, hair, armor, and Shamshir for QA
      const fx = Math.sin(this.pyaw);
      const fz = Math.cos(this.pyaw);
      this.camera.position.set(this.px + fx * 1.15 + 0.16, this.py + 1.66, this.pz + fz * 1.15);
      this.camera.lookAt(this.px, this.py + 1.56, this.pz);
    } else {
      this.camRig.updateTitleTour(this.camera, 0, this.px, this.py, this.pz);
    }
  }

  public continueGame(): void {
    this.startNewGame(this.saveData.currentLevel, true);
  }

  public skipCinematic(): void {
    if (this.phase === 'cinematic') {
      this.phase = 'playing';
      this.camRig.resetBehindTarget(this.px, this.py, this.pz, this.pyaw, this.camera);
      this.syncBodyState();
      this.emitHud();
    }
  }

  public pause(): void {
    if (this.phase === 'playing' || this.phase === 'cinematic') {
      this.phase = 'paused';
      this.input.clearAll();
      document.exitPointerLock?.();
      this.syncBodyState();
      this.emitHud();
    }
  }

  public resume(): void {
    if (this.phase === 'paused') {
      this.phase = 'playing';
      this.input.clearAll();
      (document.activeElement as HTMLElement | null)?.blur?.();
      this.syncBodyState();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.audio.stopAmbient();
    document.exitPointerLock?.();
    this.input.clearAll();
    this.phase = 'title';
    this.outcome = 'none';
    this.deathDelayTimer = -1;
    this.loadLevel(1, false);
    this.syncBodyState();
    this.emitHud();
  }

  public restartLevel(): void {
    this.startNewGame(this.levelId, true);
  }

  public setTouchMove(x: number, y: number): void {
    this.input.touchMoveX = x;
    this.input.touchMoveY = y;
  }

  public setTouchSprint(active: boolean): void {
    this.input.touchSprint = active;
  }

  public setTouchBlock(active: boolean): void {
    this.input.touchBlock = active;
  }

  public triggerAction(code: string): void {
    this.audio.unlock();
    this.input.triggerVirtualAction(code);
  }

  public rotateCameraByTouch(dx: number, dy: number): void {
    this.camRig.rotate(dx, dy, this.saveData.settings.mouseSensitivity);
  }

  private handleImmediateKey(code: string): void {
    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        if (!this.pendingStartFromMenu) {
          this.pendingStartFromMenu = true;
          this.startNewGame(1, false);
        }
      }
      return;
    }

    if (this.phase === 'cinematic') {
      if (code === 'Space' || code === 'Enter' || code === 'Escape') {
        this.skipCinematic();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') this.pause();
      else if (this.phase === 'paused') this.resume();
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase !== 'playing') return;

    if (code === 'KeyR') {
      this.restartLevel();
    } else if (code === 'KeyF') {
      this.activateAncientLight();
    } else if (code === 'KeyE') {
      this.tryInteract();
    } else if (code === 'KeyJ') {
      this.tryAttack(false);
    } else if (code === 'KeyU' || code === 'KeyH') {
      this.tryAttack(true);
    } else if (code === 'KeyQ') {
      this.tryDodge();
    }
  }

  private disposeCurrentLevelObjects(): void {
    if (this.level) {
      this.scene.remove(this.level.group);
      disposeBuiltLevel(this.level);
      this.level = null;
    }
    if (this.gateObj) {
      this.scene.remove(this.gateObj.group);
      disposeGate(this.gateObj);
      this.gateObj = null;
    }
    this.gateDoorCollider = null;
    for (const c of this.collectibles) {
      this.scene.remove(c.mesh);
      disposeCollectible(c);
    }
    this.collectibles = [];
    for (const p of this.puzzles) {
      this.scene.remove(p.group);
      disposePuzzle(p);
    }
    this.puzzles = [];
    for (const e of this.enemies) {
      this.scene.remove(e.root);
      disposeEnemy(e);
    }
    this.enemies = [];
  }

  private loadLevel(id: LevelId, resetStats: boolean): void {
    this.disposeCurrentLevelObjects();

    const built = buildLevel(id, this.materials);
    this.level = built;
    this.levelId = id;
    this.scene.add(built.group);

    this.scene.background = new THREE.Color(built.skyColor);
    this.scene.fog = new THREE.FogExp2(built.fogColor, built.fogDensity);
    this.scene.environmentIntensity = built.envIntensity;
    this.keyLight.color.setHex(built.keyColor);
    this.keyLight.intensity = built.keyIntensity;
    this.hemiLight.color.setHex(built.hemiSky);
    this.hemiLight.groundColor.setHex(built.hemiGround);
    this.hemiLight.intensity = built.hemiIntensity;
    this.effects.setDustColor(built.dustColor);

    this.gateObj = createSanctuaryGate(built.gatePos.x, built.gatePos.z, this.materials, id === 3);
    this.scene.add(this.gateObj.group);

    // Dynamic door blocker while sanctuary gate is closed
    this.gateDoorCollider = {
      minX: built.gatePos.x - 2.4,
      maxX: built.gatePos.x + 2.4,
      minZ: built.gatePos.z - 0.65,
      maxZ: built.gatePos.z + 0.65,
      maxY: 7.5,
    };
    built.colliders.push(this.gateDoorCollider);

    for (const cDef of built.collectibles) {
      const obj = createCollectibleMesh(cDef, this.materials);
      this.collectibles.push(obj);
      this.scene.add(obj.mesh);
    }

    for (const pDef of built.puzzles) {
      const obj = createPuzzleObject(pDef, this.materials, built.prismCenter);
      if (pDef.type === 'flame_altar') {
        setFlameAltarReady(obj, false);
      }
      this.puzzles.push(obj);
      this.scene.add(obj.group);
    }

    for (const eDef of built.enemies) {
      const ent = createEnemyEntity(eDef, this.materials);
      this.enemies.push(ent);
      this.scene.add(ent.root);
    }

    this.px = built.spawn.x;
    this.py = built.spawn.y;
    this.pz = built.spawn.z;
    this.pyaw = built.spawn.yaw;
    this.pvx = 0;
    this.pvy = 0;
    this.pvz = 0;
    this.grounded = true;
    this.currentAnimState = 'idle';
    this.arman.root.position.set(this.px, this.py, this.pz);
    this.arman.root.rotation.y = this.pyaw;
    this.arman.setState('idle');

    if (resetStats) {
      this.hp = this.maxHp;
      this.ghostHp = this.maxHp;
      this.energy = this.maxEnergy;
      this.stamina = this.maxStamina;
      this.damageTaken = 0;
      this.damageFlash = 0;
      this.runElapsed = 0;
      this.enemiesDefeated = 0;
      this.inventory = [];
      this.lightActiveTimer = 0;
      this.lightCooldown = 0;
      this.attackTimer = 0;
      this.attackDuration = 0;
      this.attackIsHeavy = false;
      this.attackHitDealt = false;
      this.attackCooldown = 0;
      this.heavyCooldown = 0;
      this.dodgeTimer = 0;
      this.dodgeCooldown = 0;
      this.hurtTimer = 0;
      this.interactAnimTimer = 0;
      this.hitstopTimer = 0;
      this.showToast(`مرحله ${id}: ${built.meta.titleFa}`);
    }
    this.camRig.resetBehindTarget(this.px, this.py, this.pz, this.pyaw, this.camera);
  }

  private showToast(text: string): void {
    this.toastText = text;
    this.toastTimer = 3.2;
  }

  private activateAncientLight(): void {
    if (this.lightCooldown > 0 || this.energy < 25) {
      this.showToast('انرژی نور باستانی کافی نیست.');
      return;
    }
    this.energy = Math.max(0, this.energy - 25);
    this.lightActiveTimer = 7.5;
    this.lightCooldown = 2.0;
    this.audio.playAncientLight();
    this.effects.triggerAncientLightPulse(this.px, this.py, this.pz);
    this.camRig.addTrauma(0.24);
    this.showToast('نور باستانی بیدار شد! نقش‌های پنهان آشکار می‌شوند.');

    // Reveal hidden collectibles & inscriptions within radius
    for (const c of this.collectibles) {
      if (!c.collected && !c.revealed) {
        const d = Math.hypot(c.def.x - this.px, c.def.z - this.pz);
        if (d <= 22) {
          c.revealed = true;
          c.mesh.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) child.visible = true;
          });
          this.effects.spawnBurst(c.def.x, c.def.y, c.def.z, 0xffd76a, 18, 4.2, -2);
        }
      }
    }
    for (const p of this.puzzles) {
      if (!p.revealed) {
        const d = Math.hypot(p.def.x - this.px, p.def.z - this.pz);
        if (d <= 22) {
          p.revealed = true;
          if (p.runeMesh) {
            (p.runeMesh.material as THREE.MeshBasicMaterial).opacity = 0.92;
          }
          this.effects.spawnBurst(p.def.x, 1.8, p.def.z, 0xffd76a, 16, 3.8, -1.5);
        }
      }
    }

    if (!this.saveData.achievements.includes('light_bearer')) {
      this.saveData = {
        ...this.saveData,
        achievements: [...this.saveData.achievements, 'light_bearer'],
      };
      persistSaveData(this.saveData);
    }
  }

  private tryAttack(heavy: boolean): void {
    if (this.attackTimer > 0 || this.dodgeTimer > 0 || this.hurtTimer > 0) return;
    if (heavy && (this.heavyCooldown > 0 || this.stamina < 28)) return;
    if (!heavy && this.attackCooldown > 0) return;

    this.attackIsHeavy = heavy;
    this.attackDuration = heavy ? 0.62 : 0.36;
    this.attackTimer = this.attackDuration;
    this.attackHitDealt = false;
    if (heavy) {
      this.heavyCooldown = 0.9;
      this.stamina = Math.max(0, this.stamina - 28);
    } else {
      this.attackCooldown = 0.28;
    }
    this.audio.playSwing(heavy);
  }

  private tryDodge(): void {
    if (this.dodgeTimer > 0 || this.dodgeCooldown > 0 || this.stamina < 20) return;
    this.stamina = Math.max(0, this.stamina - 20);
    this.dodgeTimer = 0.34;
    this.dodgeCooldown = 0.72;
    this.dodgeDirX = Math.sin(this.pyaw);
    this.dodgeDirZ = Math.cos(this.pyaw);
    this.audio.playJump();
    this.effects.spawnBurst(this.px, this.py + 0.3, this.pz, 0xd8b584, 6, 3.0, -4);
  }

  private isBossDefeated(): boolean {
    const boss = this.enemies.find((e) => e.type === 'sentinel');
    return !boss || boss.state === 'dead';
  }

  private getSealsProgress(): { found: number; total: number } {
    let found = 0;
    let total = 0;
    for (const c of this.collectibles) {
      if (c.def.kind === 'seal') {
        total++;
        if (c.collected) found++;
      }
    }
    return { found, total };
  }

  private collectItem(c: CollectibleObject): void {
    if (c.collected) return;
    c.collected = true;
    c.mesh.visible = false;
    this.inventory.push({
      id: c.def.id,
      kind: c.def.kind,
      titleFa: c.def.titleFa,
      loreFa: c.def.loreFa,
      levelId: this.levelId,
    });
    this.audio.playPickup(c.def.kind === 'seal');
    this.effects.spawnBurst(c.def.x, c.def.y, c.def.z, 0xffd76a, 18, 4.5, -2);
    this.showToast(`${c.def.titleFa} به دست آمد!`);

    if (c.def.kind === 'seal' && !this.saveData.achievements.includes('first_seal')) {
      this.saveData = {
        ...this.saveData,
        achievements: [...this.saveData.achievements, 'first_seal'],
      };
      persistSaveData(this.saveData);
    }
    this.updateFlameAltarState();
    this.checkGateUnlock();
  }

  private updateFlameAltarState(): void {
    const { found, total } = this.getSealsProgress();
    const ready = canIgniteFirstFlame(found, total, this.isBossDefeated());
    for (const p of this.puzzles) {
      if (p.def.type === 'flame_altar') {
        setFlameAltarReady(p, ready);
      }
    }
  }

  private getNearestInteractable():
    | { kind: 'collectible'; obj: CollectibleObject; label: string }
    | { kind: 'puzzle'; obj: PuzzleObject; label: string }
    | { kind: 'gate'; label: string }
    | null {
    for (const c of this.collectibles) {
      if (c.collected || !c.revealed) continue;
      if (Math.hypot(c.def.x - this.px, c.def.z - this.pz) <= 2.9) {
        return { kind: 'collectible', obj: c, label: `برداشتن ${c.def.titleFa}` };
      }
    }
    for (const p of this.puzzles) {
      if (Math.hypot(p.def.x - this.px, p.def.z - this.pz) <= 3.4) {
        if (p.solved) {
          if (p.def.type === 'inscription') {
            return { kind: 'puzzle', obj: p, label: `بازخوانی ${p.def.titleFa}` };
          }
          continue;
        }
        if (p.def.type === 'flame_altar') {
          const { found, total } = this.getSealsProgress();
          const ready = canIgniteFirstFlame(found, total, this.isBossDefeated());
          return {
            kind: 'puzzle',
            obj: p,
            label: ready ? `برافروختن ${p.def.titleFa}` : `قفل است: ${p.def.titleFa}`,
          };
        }
        const verb =
          p.def.type === 'mirror'
            ? 'چرخاندن'
            : p.def.type === 'symbol_dial'
              ? 'چرخاندن'
              : 'خواندن';
        return { kind: 'puzzle', obj: p, label: `${verb} ${p.def.titleFa}` };
      }
    }
    if (
      this.gateObj &&
      this.gateObj.unlocked &&
      Math.hypot(this.gateObj.x - this.px, this.gateObj.z - this.pz) <= 5.2
    ) {
      return {
        kind: 'gate',
        label: this.levelId === 3 ? 'پایان سفر و احیای میراث' : 'عبور به مرحله بعد',
      };
    }
    return null;
  }

  private tryInteract(): void {
    const near = this.getNearestInteractable();
    if (!near) return;

    this.interactAnimTimer = 0.42;

    if (near.kind === 'collectible') {
      this.collectItem(near.obj);
      return;
    }

    if (near.kind === 'puzzle') {
      const p = near.obj;
      if (p.def.type === 'inscription' && p.solved) {
        this.showToast(p.def.loreFa ?? `${p.def.titleFa} فعال است.`);
        return;
      }
      if (p.def.type === 'flame_altar') {
        const { found, total } = this.getSealsProgress();
        const bossDead = this.isBossDefeated();
        if (!canIgniteFirstFlame(found, total, bossDead)) {
          if (found < total && !bossDead) {
            this.showToast(`ابتدا ${total - found} مُهر باقی‌مانده را بیابید و دیده‌بان کهن را شکست دهید.`);
          } else if (found < total) {
            this.showToast(`ابتدا تمام مُهرهای جاودانگی را جمع‌آوری کنید (${found}/${total}).`);
          } else {
            this.showToast('ابتدا دیده‌بان کهن را در تالار شکست دهید.');
          }
          return;
        }
      }
      const res = interactWithPuzzle(p);
      this.audio.playStoneMechanism();
      this.effects.spawnBurst(p.def.x, 1.8, p.def.z, res.solvedNow ? 0x49d1cf : 0xe4b54f, 14, 4, -2);
      this.showToast(res.messageFa);
      if (p.def.type === 'flame_altar' && res.solvedNow) {
        this.finishRun('victory');
        return;
      }
      this.checkGateUnlock();
      return;
    }

    if (near.kind === 'gate') {
      this.finishRun(this.levelId === 3 ? 'victory' : 'level_clear');
    }
  }

  private checkGateUnlock(): void {
    if (!this.gateObj || this.gateObj.unlocked) return;
    const { found: sealsFound, total: sealsReq } = this.getSealsProgress();
    const puzzlesSolved = this.puzzles.filter((p) => p.def.type !== 'flame_altar' && p.solved).length;
    const puzzlesReq = this.puzzles.filter((p) => p.def.type !== 'flame_altar').length;
    const bossReady = this.levelId !== 3 || this.isBossDefeated();

    if (bossReady && isGateReadyToUnlock(sealsFound, sealsReq, puzzlesSolved, puzzlesReq)) {
      this.gateObj.unlocked = true;
      if (this.gateDoorCollider) {
        this.gateDoorCollider.maxY = -10;
      }
      this.audio.playGateUnlock();
      this.camRig.addTrauma(0.32);
      this.showToast(
        this.levelId === 3
          ? 'قدرت نگهبان شکست و مُهرها بیدار شدند! نخستین شعله را در شمال برافروزید.'
          : 'دروازه باستانی گشوده شد! به سوی شمال بروید.',
      );
    }
  }

  private finishRun(outcome: EndOutcome): void {
    if (this.phase === 'gameover') return;
    this.phase = 'gameover';
    this.outcome = outcome;
    this.input.clearAll();
    document.exitPointerLock?.();

    const sealsFound = this.collectibles.filter((c) => c.def.kind === 'seal' && c.collected).length;
    const sealsTotal = this.collectibles.filter((c) => c.def.kind === 'seal').length;
    const collectiblesFound = this.collectibles.filter((c) => c.collected).length;
    const collectiblesTotal = this.collectibles.length;

    let updatedSave = this.saveData;
    if (outcome === 'level_clear' || outcome === 'victory') {
      this.audio.playVictory();
      updatedSave = markLevelCompleted(
        this.saveData,
        this.levelId,
        this.runElapsed,
        this.inventory.map((i) => i.id),
        this.enemiesDefeated,
      );
      this.saveData = updatedSave;
    } else {
      this.audio.playDefeat();
    }

    const snap: EndRunSnapshot = {
      outcome,
      levelId: this.levelId,
      levelTitleFa: LEVEL_METAS[this.levelId - 1].titleFa,
      clearTimeSec: this.runElapsed,
      sealsFound,
      sealsTotal,
      collectiblesFound,
      collectiblesTotal,
      enemiesDefeated: this.enemiesDefeated,
      damageTaken: Math.round(this.damageTaken),
      bestTimeSec: updatedSave.bestTimesSec[this.levelId] ?? null,
    };

    this.syncBodyState();
    this.callbacks.onSaveChanged(updatedSave);
    this.callbacks.onRunEnded(snap, updatedSave);
    this.emitHud();
  }

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsedTotal += dt;

    if (this.phase === 'title') {
      this.updateEnvironmentVisuals(dt);
      this.arman.update(dt, this.elapsedTotal, 0, false, 0);
      if (this.portraitMode) {
        this.positionDefaultCamera();
      } else {
        this.camRig.updateTitleTour(this.camera, this.elapsedTotal, this.px, this.py, this.pz);
      }
      this.effects.update(dt, this.elapsedTotal);
    } else if (this.phase === 'cinematic' && this.level) {
      this.updateEnvironmentVisuals(dt);
      this.arman.update(dt, this.elapsedTotal, 0, true, 0);
      this.effects.update(dt, this.elapsedTotal);
      const cue = this.level.cinematic[this.cinematicIdx];
      if (cue) {
        this.camRig.updateCinematic(this.camera, dt, cue.camPos, cue.camLook);
        this.cinematicTimer += dt;
        if (this.cinematicTimer >= cue.durationSec) {
          this.cinematicTimer = 0;
          this.cinematicIdx++;
          if (this.cinematicIdx >= this.level.cinematic.length) {
            this.skipCinematic();
          }
        }
      } else {
        this.skipCinematic();
      }
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt);
      if (this.portraitMode) {
        this.positionDefaultCamera();
      }
    }

    this.renderFrame();

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  }

  private updateEnvironmentVisuals(dt: number): void {
    if (!this.level) return;

    // Animate volumetric GLSL fire shaders & flickering warm torch lights
    for (let i = 0; i < this.level.animatedFlames.length; i++) {
      const f = this.level.animatedFlames[i];
      const mat = f.material as THREE.ShaderMaterial;
      if (mat.uniforms?.uTime) {
        mat.uniforms.uTime.value = this.elapsedTotal + i * 1.73;
      }
    }
    for (let i = 0; i < this.level.torchLights.length; i++) {
      const pt = this.level.torchLights[i];
      pt.intensity = 25 + Math.sin(this.elapsedTotal * 7.2 + i * 2.7) * 4.5 + Math.cos(this.elapsedTotal * 13 + i) * 1.8;
    }

    // Subtle rippling water shimmer on pools / waterfalls / Level 3 underground river
    this.textures.waterNormal.offset.x = (this.elapsedTotal * 0.045) % 1;
    this.textures.waterNormal.offset.y = (this.elapsedTotal * 0.032) % 1;

    // Subtle glowing rune fade responding to Ancient Light
    const runeTarget = this.lightActiveTimer > 0 ? 0.92 : 0.14 + Math.sin(this.elapsedTotal * 1.5) * 0.05;
    for (const r of this.level.hiddenRunes) {
      const mat = r.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.damp(mat.opacity, runeTarget, 4, dt);
    }

    // Floating collectibles
    for (let i = 0; i < this.collectibles.length; i++) {
      const c = this.collectibles[i];
      if (!c.collected) {
        c.mesh.rotation.y += dt * 1.2;
        c.mesh.position.y = c.baseY + Math.sin(this.elapsedTotal * 2.4 + i) * 0.14;
      }
    }

    // Gentle shimmer on water pools / waterfalls / Level 3 underground river
    if (this.level.animatedWater.length > 0) {
      this.materials.water.emissiveIntensity =
        (this.levelId === 3 ? 0.58 : 0.28) + Math.sin(this.elapsedTotal * 1.8) * 0.1;
      this.materials.water.opacity = 0.82 + Math.sin(this.elapsedTotal * 1.3) * 0.05;
    }

    // Smoothly rotate puzzle mirrors / dials & energize Level 2 central prism
    let solvedMirrors = 0;
    for (const p of this.puzzles) {
      const targetRad = THREE.MathUtils.degToRad(p.angleDeg);
      p.rotatingPart.rotation.y +=
        angleDiffRad(p.rotatingPart.rotation.y, targetRad) * Math.min(1, dt * 8);
      if (p.beamMesh) {
        const bm = p.beamMesh.material as THREE.MeshBasicMaterial;
        bm.color.setHex(p.solved ? 0x49d1cf : 0xffdf7a);
        bm.opacity = p.solved ? 0.65 : 0.34;
        if (p.solved) solvedMirrors++;
      }
      if (p.flameMesh && p.flameMesh.visible) {
        p.flameMesh.scale.y = 0.9 + Math.sin(this.elapsedTotal * 11) * 0.16;
        p.flameMesh.rotation.y += dt * 2.2;
      }
    }

    if (this.level.prismCrystal && this.level.prismCrystalMat) {
      this.level.prismCrystal.rotation.y += dt * (0.6 + solvedMirrors * 0.9);
      this.level.prismCrystal.position.y = 2.75 + Math.sin(this.elapsedTotal * 2.2) * 0.12;
      const targetGlow = 0.7 + solvedMirrors * 0.85;
      this.level.prismCrystalMat.emissiveIntensity = THREE.MathUtils.damp(
        this.level.prismCrystalMat.emissiveIntensity,
        targetGlow,
        5,
        dt,
      );
    }

    // Open sanctuary gate smoothly
    if (this.gateObj && this.gateObj.unlocked) {
      this.gateObj.openProgress = Math.min(1, this.gateObj.openProgress + dt * 0.7);
      this.gateObj.leftDoor.position.x = -1.2 - this.gateObj.openProgress * 2.1;
      this.gateObj.rightDoor.position.x = 1.2 + this.gateObj.openProgress * 2.1;
      this.gateObj.auraMat.opacity = 0.25 + Math.sin(this.elapsedTotal * 3) * 0.1;
    }
  }

  private updateGameplay(dt: number): void {
    if (!this.level) return;

    this.runElapsed += dt;
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.ghostHp = THREE.MathUtils.damp(this.ghostHp, this.hp, 3.2, dt);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }

    // Hitstop pauses sim physics briefly while keeping shake & effects lively
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.effects.update(dt, this.elapsedTotal);
      this.camRig.updateFollow(
        this.camera,
        dt,
        this.px,
        this.py,
        this.pz,
        this.level.colliders,
        false,
      );
      return;
    }

    if (this.deathDelayTimer >= 0) {
      this.deathDelayTimer -= dt;
      this.arman.setState('death');
      this.arman.update(dt, this.elapsedTotal, 0, false, 0);
      this.effects.update(dt, this.elapsedTotal);
      if (this.deathDelayTimer <= 0) {
        this.finishRun('defeat');
      }
      return;
    }

    // Cooldowns & regen
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.heavyCooldown = Math.max(0, this.heavyCooldown - dt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.lightCooldown = Math.max(0, this.lightCooldown - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.interactAnimTimer = Math.max(0, this.interactAnimTimer - dt);
    if (this.lightActiveTimer > 0) this.lightActiveTimer = Math.max(0, this.lightActiveTimer - dt);

    this.energy = Math.min(this.maxEnergy, this.energy + dt * 5.2);
    const blocking = this.input.isBlocking() && this.attackTimer <= 0 && this.dodgeTimer <= 0;
    const isSprinting = this.input.isSprinting() && this.stamina > 2 && !blocking;
    if (!isSprinting && this.dodgeTimer <= 0 && this.attackTimer <= 0) {
      this.stamina = Math.min(this.maxStamina, this.stamina + dt * 22);
    }

    // Left-click attack buffer
    if (this.input.consumePress('MouseLeft')) {
      this.tryAttack(false);
    }

    // Horizontal movement relative to camera yaw
    const move = this.input.getMoveInput();
    const moveMag = Math.hypot(move.x, move.y);
    const sinY = Math.sin(this.camRig.yaw);
    const cosY = Math.cos(this.camRig.yaw);

    // Camera forward = (sinY, cosY), camera right = (-cosY, sinY)
    let wishX = sinY * move.y - cosY * move.x;
    let wishZ = cosY * move.y + sinY * move.x;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 1e-4) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }

    let horizSpeed = 0;
    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      this.pvx = this.dodgeDirX * 13.5;
      this.pvz = this.dodgeDirZ * 13.5;
      horizSpeed = 13.5;
    } else if (this.attackTimer > 0) {
      this.attackTimer -= dt;
      this.pvx *= Math.exp(-10 * dt);
      this.pvz *= Math.exp(-10 * dt);

      const p = 1 - this.attackTimer / this.attackDuration;
      if (!this.attackHitDealt && p >= 0.36 && p <= 0.65) {
        this.attackHitDealt = true;
        this.resolvePlayerAttackHit(this.attackIsHeavy);
      }
    } else if (wishLen > 0.05) {
      const targetSpeed = blocking ? 3.2 : isSprinting ? 10.6 : 6.8;
      if (isSprinting) {
        this.stamina = Math.max(0, this.stamina - dt * 16);
      }
      this.pvx = THREE.MathUtils.damp(this.pvx, wishX * targetSpeed, 14, dt);
      this.pvz = THREE.MathUtils.damp(this.pvz, wishZ * targetSpeed, 14, dt);
      const desiredYaw = Math.atan2(wishX, wishZ);
      this.pyaw += angleDiffRad(this.pyaw, desiredYaw) * Math.min(1, dt * 12);
      horizSpeed = Math.hypot(this.pvx, this.pvz);
    } else {
      this.pvx = THREE.MathUtils.damp(this.pvx, 0, 14, dt);
      this.pvz = THREE.MathUtils.damp(this.pvz, 0, 14, dt);
      horizSpeed = Math.hypot(this.pvx, this.pvz);
    }

    // Jump & gravity with coyote time
    if (this.grounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.input.consumePress('Space') && this.coyoteTimer > 0) {
      this.pvy = 8.4;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.arman.triggerJumpSquash();
      this.audio.playJump();
    }
    if (this.input.consumeSpaceRelease() && this.pvy > 1.8) {
      this.pvy *= 0.45;
    }

    this.pvy -= 22.0 * dt;

    // Integrate & resolve collisions (including Level 3 river containment)
    const nextX = this.px + this.pvx * dt;
    const nextZ = this.pz + this.pvz * dt;
    const resolved = resolveHorizontalCollisions(
      nextX,
      this.py,
      nextZ,
      0.58,
      1.78,
      this.level.colliders,
      this.level.effectiveWallRadius,
    );
    if (this.levelId === 3) {
      const clamped = clampToLevel3Walkable(resolved.x, resolved.z, 0.58);
      this.px = clamped.x;
      this.pz = clamped.z;
    } else {
      this.px = resolved.x;
      this.pz = resolved.z;
    }

    const floorY = sampleGroundHeight(this.px, this.pz, this.py, this.level.platforms, 0, 0.72);
    const wasGrounded = this.grounded;
    this.py += this.pvy * dt;
    if (this.py <= floorY) {
      if (!wasGrounded && this.pvy < -4.5) {
        this.arman.triggerLandSquash();
        this.audio.playLand();
      }
      this.py = floorY;
      this.pvy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Footsteps synced to distance traveled
    if (this.grounded && horizSpeed > 1.8 && this.dodgeTimer <= 0) {
      this.stepDistAccum += horizSpeed * dt;
      const strideLen = isSprinting ? 2.4 : 2.1;
      if (this.stepDistAccum >= strideLen) {
        this.stepDistAccum = 0;
        this.audio.playFootstep(isSprinting);
      }
    }

    // Determine player animation state
    let anim: PlayerAnimState = 'idle';
    if (this.hurtTimer > 0) anim = 'hurt';
    else if (this.dodgeTimer > 0) anim = 'dodge';
    else if (this.attackTimer > 0) anim = this.attackIsHeavy ? 'attack_heavy' : 'attack_light';
    else if (this.interactAnimTimer > 0) anim = 'interact';
    else if (!this.grounded) anim = this.pvy > 0 ? 'jump' : 'fall';
    else if (blocking) anim = 'block';
    else if (moveMag > 0.1) anim = isSprinting ? 'sprint' : horizSpeed > 5.0 ? 'run' : 'walk';

    this.currentAnimState = anim;
    this.arman.root.position.set(this.px, this.py, this.pz);
    this.arman.root.rotation.y = this.pyaw;
    this.arman.setState(anim);
    this.arman.update(dt, this.elapsedTotal, horizSpeed, this.lightActiveTimer > 0, this.py - floorY);

    // Enemy AI & crowd attack token pool (max 2 simultaneous attackers)
    let activeAttackers = this.enemies.filter(
      (e) => e.state === 'windup' || e.state === 'attack',
    ).length;
    const enemyClamp = this.levelId === 3 ? clampToLevel3Walkable : undefined;

    for (const e of this.enemies) {
      const res = updateEnemyAI(
        e,
        dt,
        this.px,
        this.pz,
        this.level.colliders,
        this.level.effectiveWallRadius,
        this.camera.position,
        activeAttackers < 2,
        () => {
          activeAttackers++;
        },
        enemyClamp,
      );
      if (res.telegraphTriggered) {
        this.audio.playEnemyTelegraph();
      }
      if (res.hitPlayerDamage > 0 && this.dodgeTimer <= 0) {
        this.applyDamageToPlayer(res.hitPlayerDamage, res.hitPlayerHeavy, res.attackerX, res.attackerZ);
      }
    }

    // Auto-collect seals/relics directly walked over (never triggers unrelated puzzle/gate)
    for (const c of this.collectibles) {
      if (!c.collected && c.revealed && Math.hypot(c.def.x - this.px, c.def.z - this.pz) < 1.35) {
        this.collectItem(c);
      }
    }

    // Auto-advance when walking through unlocked gate
    if (
      this.gateObj &&
      this.gateObj.unlocked &&
      this.levelId < 3 &&
      Math.hypot(this.gateObj.x - this.px, this.gateObj.z - this.pz) < 2.3
    ) {
      this.finishRun('level_clear');
      return;
    }

    this.updateEnvironmentVisuals(dt);
    this.effects.update(dt, this.elapsedTotal);
    this.camRig.updateFollow(
      this.camera,
      dt,
      this.px,
      this.py,
      this.pz,
      this.level.colliders,
      isSprinting && moveMag > 0.1,
    );
    this.input.tickBuffers(dt);
  }

  private resolvePlayerAttackHit(heavy: boolean): void {
    const reach = heavy ? 3.55 : 2.95;
    const fwdX = Math.sin(this.pyaw);
    const fwdZ = Math.cos(this.pyaw);

    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const dx = e.x - this.px;
      const dz = e.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist > reach + e.radius) continue;

      const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.01, dist);
      if (dot < 0.2 && dist > 1.3) continue;

      const dmg = calculateCombatDamage({
        baseDamage: 24,
        isHeavy: heavy,
        isDefenderBlocking: false,
        attackerFacingDotDefender: 1,
        defenderType: e.type,
        isLightAuraActive: this.lightActiveTimer > 0,
      });

      e.hp -= dmg.finalDamage;
      e.flashTimer = 0.14;
      const nx = dx / Math.max(0.01, dist);
      const nz = dz / Math.max(0.01, dist);
      e.knockX = nx * dmg.knockbackSpeed;
      e.knockZ = nz * dmg.knockbackSpeed;
      e.state = dmg.stunned ? 'stunned' : e.state;
      if (dmg.stunned) e.stateTimer = 0;

      this.hitstopTimer = heavy ? 0.065 : 0.032;
      this.camRig.addTrauma(heavy ? 0.36 : 0.16);
      this.audio.playHit(heavy, false);
      this.effects.spawnBurst(e.x, 1.35, e.z, heavy ? 0x49d1cf : 0xffd76a, heavy ? 22 : 12, 5.5, -6);

      if (e.hp <= 0) {
        e.hp = 0;
        e.state = 'dead';
        e.koProgress = 0;
        this.enemiesDefeated++;
        this.energy = Math.min(this.maxEnergy, this.energy + 18);
        this.effects.spawnBurst(e.x, 1.2, e.z, 0x3ce0dc, 24, 6.0, -3);
        this.showToast(`${e.nameFa} شکست خورد!`);
        if (e.type === 'sentinel') {
          this.updateFlameAltarState();
          this.checkGateUnlock();
        }
      }
    }
  }

  private applyDamageToPlayer(amount: number, heavy: boolean, srcX: number, srcZ: number): void {
    const blocking = this.input.isBlocking();
    const toAttackerX = srcX - this.px;
    const toAttackerZ = srcZ - this.pz;
    const len = Math.hypot(toAttackerX, toAttackerZ) || 1;
    const dot = (toAttackerX / len) * Math.sin(this.pyaw) + (toAttackerZ / len) * Math.cos(this.pyaw);

    const dmg = calculateCombatDamage({
      baseDamage: amount,
      isHeavy: heavy,
      isDefenderBlocking: blocking,
      attackerFacingDotDefender: dot,
    });

    this.hp = Math.max(0, this.hp - dmg.finalDamage);
    this.damageTaken += dmg.finalDamage;
    this.damageFlash = dmg.blocked ? 0.2 : 0.72;
    this.arman.triggerDamageFlash();
    this.audio.playHit(heavy, dmg.blocked);

    if (!dmg.blocked) {
      this.hurtTimer = 0.24;
      this.audio.playHurt();
      this.hitstopTimer = heavy ? 0.055 : 0.028;
      this.camRig.addTrauma(heavy ? 0.45 : 0.26);
      this.effects.spawnBurst(this.px, this.py + 1.2, this.pz, 0xd64538, 12, 4.5, -6);
    } else {
      this.camRig.addTrauma(0.14);
      this.effects.spawnBurst(this.px, this.py + 1.2, this.pz, 0xffd76a, 10, 4.5, -6);
    }

    if (this.hp <= 0) {
      this.deathDelayTimer = 0.65;
      this.arman.setState('death');
    }
  }

  private emitHud(): void {
    const level = this.level;
    const sealsFound = this.collectibles.filter((c) => c.def.kind === 'seal' && c.collected).length;
    const sealsTotal = this.collectibles.filter((c) => c.def.kind === 'seal').length;
    const collectiblesFound = this.collectibles.filter((c) => c.collected).length;
    const puzzlesSolved = this.puzzles.filter((p) => p.def.type !== 'flame_altar' && p.solved).length;
    const puzzlesTotal = this.puzzles.filter((p) => p.def.type !== 'flame_altar').length;
    const near = this.phase === 'playing' ? this.getNearestInteractable() : null;

    const bossEnt = this.enemies.find((e) => e.type === 'sentinel' && e.state !== 'dead');
    const cue = this.phase === 'cinematic' && level ? level.cinematic[this.cinematicIdx] : null;

    let objectiveFa = '';
    if (this.levelId === 3) {
      if (sealsFound < sealsTotal) {
        objectiveFa = `یافتن مُهرهای جاودانگی (${sealsFound}/${sealsTotal})`;
      } else if (!this.isBossDefeated()) {
        objectiveFa = 'شکست دادن دیده‌بان کهن';
      } else {
        objectiveFa = 'محراب نخستین شعله را در شمال دژ روشن کنید';
      }
    } else if (this.gateObj?.unlocked) {
      objectiveFa = 'از دروازه طلایی شمال عبور کنید';
    } else if (sealsFound < sealsTotal) {
      objectiveFa = `یافتن مُهرهای طلایی (${sealsFound}/${sealsTotal}) و گشودن دروازه`;
    } else if (puzzlesSolved < puzzlesTotal) {
      objectiveFa = `حل معماهای باستانی (${puzzlesSolved}/${puzzlesTotal})`;
    } else {
      objectiveFa = 'بررسی دروازه شمال';
    }

    const markers: HudSnapshot['minimapMarkers'] = [];
    for (const c of this.collectibles) {
      if (!c.collected && c.revealed) {
        markers.push({
          x: c.def.x,
          z: c.def.z,
          kind: c.def.kind === 'seal' ? 'seal' : 'item',
          active: true,
        });
      }
    }
    for (const p of this.puzzles) {
      if (!p.solved) {
        markers.push({ x: p.def.x, z: p.def.z, kind: 'puzzle', active: p.revealed });
      }
    }
    for (const e of this.enemies) {
      if (e.state !== 'dead') {
        markers.push({ x: e.x, z: e.z, kind: 'enemy', active: true });
      }
    }
    if (this.gateObj) {
      markers.push({
        x: this.gateObj.x,
        z: this.gateObj.z,
        kind: 'gate',
        active: this.gateObj.unlocked,
      });
    }

    // Touch camera position ref just to avoid unused var warnings
    this._tmpPos.set(this.px, this.py, this.pz);

    this.callbacks.onHudUpdate({
      phase: this.phase,
      outcome: this.outcome,
      levelId: this.levelId,
      levelTitleFa: LEVEL_METAS[this.levelId - 1].titleFa,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      ghostHp: Math.round(this.ghostHp),
      energy: Math.round(this.energy),
      maxEnergy: this.maxEnergy,
      stamina: Math.round(this.stamina),
      maxStamina: this.maxStamina,
      sealsFound,
      sealsTotal,
      collectiblesFound,
      collectiblesTotal: this.collectibles.length,
      gateUnlocked: Boolean(this.gateObj?.unlocked),
      lightActive: this.lightActiveTimer > 0,
      lightCooldownRatio: Math.min(1, this.lightCooldown / 2.0),
      attackCooldownRatio: Math.min(1, this.attackCooldown / 0.28),
      heavyCooldownRatio: Math.min(1, this.heavyCooldown / 0.9),
      dodgeCooldownRatio: Math.min(1, this.dodgeCooldown / 0.72),
      isBlocking: this.input.isBlocking(),
      objectiveFa,
      promptKey: near ? 'E' : null,
      promptLabelFa: near ? near.label : null,
      subtitleFa: cue ? cue.textFa : null,
      subtitleSpeakerFa: cue?.speakerFa ?? null,
      toastFa: this.toastText,
      damageFlash: this.damageFlash,
      muted: this.audio.isMuted(),
      pointerLocked: this.input.isPointerLocked,
      enemiesRemaining: this.enemies.filter((e) => e.state !== 'dead').length,
      enemiesDefeated: this.enemiesDefeated,
      elapsedSec: this.runElapsed,
      puzzlesSolved,
      puzzlesTotal,
      boss: bossEnt
        ? {
            active: Math.hypot(bossEnt.x - this.px, bossEnt.z - this.pz) < 26,
            nameFa: bossEnt.nameFa,
            hp: Math.round(bossEnt.hp),
            maxHp: bossEnt.maxHp,
            phase: bossEnt.bossPhase,
          }
        : { active: false, nameFa: '', hp: 0, maxHp: 1, phase: 1 },
      inventory: [...this.inventory],
      minimapPlayer: { x: this.px, z: this.pz, yaw: this.pyaw },
      minimapMarkers: markers,
      levelRadius: level?.meta.radius ?? 34,
      playerState: this.phase === 'playing' ? this.currentAnimState : 'idle',
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver.disconnect();
    this.disposeCurrentLevelObjects();
    this.input.dispose();
    this.audio.dispose();
    this.arman.dispose();
    this.effects.dispose();
    this.materials.dispose();
    this.textures.dispose();
    if (this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
