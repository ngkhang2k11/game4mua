import { SoundManager } from './audio';
import {
  createCamera,
  resizeCamera,
  snapCameraToTarget,
  updateCameraFollow,
  updateTitleTourCamera,
} from './camera';
import { ChunkManager } from './chunkManager';
import {
  CombatFxPool,
  damagePlayer,
  executePlayerNormalAttack,
  facingToAngle,
  getPlayerAttackDamage,
} from './combat';
import {
  BIOME_LABELS,
  DEFAULT_WORLD_SEED,
  PLAYER_MAX_HP,
  WORLD_META,
} from './constants';
import { InputManager } from './input';
import { MinimapRenderer } from './minimap';
import { updateMonsters } from './monsters/ai';
import { createMonsterSpriteAtlas } from './monsters/sprites';
import { ParticlePool } from './particles';
import { createPlayer, resolveFacingDirection, updatePlayer } from './player';
import {
  getPointsForNextLevel,
  LEVELING_CONFIG,
  syncPlayerEvolutionStats,
} from './progression';
import { GameRenderer } from './renderer';
import { createSpriteAtlas } from './sprites';
import {
  LocalStorageProgressAdapter,
  type PlayerProgressRecord,
  type ProgressStorageAdapter,
} from './storage';
import { getSkillById } from './skills/catalog';
import {
  createCooldownMap,
  isSkillReady,
  resetAllCooldowns,
  startSkillCooldown,
  tickCooldowns,
} from './skills/cooldowns';
import { SkillRuntimePool } from './skills/executor';
import {
  canUseSkill,
  createInitialLoadout,
  equipSkillInLoadout,
  getMaxSkillSlots,
  normalizeEquippedLoadout,
  unequipSkillFromLoadout,
  type LoadoutMutationResult,
} from './skills/loadout';
import {
  createInitialUnlockedSkills,
  normalizeUnlockedSkills,
  pickRandomLockedSkill,
  unlockRandomSkillsForLevelUp,
} from './skills/unlocks';
import {
  canUpgradeAnyUnlockedSkill,
  getEffectiveSkillDefinition,
  getSkillLevel,
  normalizeSkillLevels,
  upgradeExistingSkill,
  type UpgradeSkillResult,
} from './skills/upgrades';
import type { SkillCooldownMap } from './skills/types';
import { MONSTER_SPECIES, MONSTER_TIERS } from './monsters/catalog';
import {
  EYE_OF_STORM_APPROACH_TILE_X,
  EYE_OF_STORM_APPROACH_TILE_Y,
  getEyeOfStormCompassDirection,
  isEyeOfStormBossId,
  isInsideEyeOfStormZone,
} from './worlds/eyeOfStorm';
import {
  createRandomGateSalt,
  findNearestInteractableGate,
  findTriggeredGate,
} from './worlds/gates';
import type {
  CameraState,
  CardinalDirection,
  GameState,
  HudSnapshot,
  PlayerGender,
  PlayerState,
  SeasonWorldId,
} from './types';

export interface EngineListeners {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onToggleCollection?: () => void;
  onLevelUpChoiceRequested?: () => void;
  onCloseLevelUpChoice?: () => void;
}

interface SavedWorldPose {
  x: number;
  y: number;
  facing: CardinalDirection;
}

export class GameEngine {
  readonly chunks: ChunkManager;
  readonly player: PlayerState;
  readonly camera: CameraState;
  readonly input: InputManager;
  readonly sound: SoundManager;

  private readonly particles: ParticlePool;
  private readonly combatFx: CombatFxPool;
  private readonly skillRuntime: SkillRuntimePool;
  private readonly renderer: GameRenderer;
  private readonly minimap: MinimapRenderer;
  private readonly storage: ProgressStorageAdapter;
  private readonly savedPoses = new Map<SeasonWorldId, SavedWorldPose>();

  private mainCanvas: HTMLCanvasElement;
  private mainCtx: CanvasRenderingContext2D;
  private minimapCtx: CanvasRenderingContext2D | null = null;

  private cssWidth = 1280;
  private cssHeight = 720;
  private gameState: GameState = 'title';
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedSec = 0;
  private hitstopTimer = 0;
  private pendingGameOverTimer = 0;
  private levelUpBannerTimer = 0;
  private levelUpBannerLevel: number | null = null;
  private levelUpBannerStage = '';
  private levelUpBannerSkill: string | null = null;
  private gateCooldownTimer = 0;
  private gateTransitionTimer = 0;
  private gateTransitionLabel: string | null = null;
  private syncVersion = 0;
  private pendingAimAngle: number | null = null;
  private listeners: EngineListeners;
  private lastSnapshotKey = '';

  private hasStormAuthority: boolean;
  private stormRevealed = false;
  private unlockedSkills: string[];
  private equippedSkills: (string | null)[];
  private skillLevels: Record<string, number>;
  private pendingSkillChoices = 0;
  private skillCooldowns: SkillCooldownMap = createCooldownMap();
  private collectionOpen = false;
  private levelUpChoiceOpen = false;
  private runGateSalt: number;
  private wasInEyeOfStorm = false;
  private eyeBannerTimer = 0;

  constructor(
    mainCanvas: HTMLCanvasElement,
    listeners: EngineListeners,
    options: {
      initialState?: GameState;
      initialWorld?: SeasonWorldId;
      initialGender?: PlayerGender;
      initialTile?: { x: number; y: number };
      seed?: number;
      storage?: ProgressStorageAdapter;
      stormBearer?: boolean;
    } = {}
  ) {
    this.mainCanvas = mainCanvas;
    this.mainCtx = mainCanvas.getContext('2d')!;
    this.listeners = listeners;
    this.sound = new SoundManager();
    this.storage = options.storage ?? new LocalStorageProgressAdapter();
    this.hasStormAuthority = Boolean(options.stormBearer);

    const saved = this.storage.load();
    const initialWorld = options.initialWorld ?? saved?.worldId ?? 'spring';
    const initialGender: PlayerGender =
      options.initialGender ?? saved?.gender ?? 'male';
    const seed = options.seed ?? saved?.seed ?? DEFAULT_WORLD_SEED;
    this.runGateSalt = saved?.runGateSalt ?? createRandomGateSalt();

    this.chunks = new ChunkManager(initialWorld, seed);
    this.chunks.setGateSalt(this.runGateSalt);
    const spawn = this.chunks.getSpawnPoint();
    this.player = createPlayer(spawn, initialGender);

    if (saved) {
      this.syncVersion = saved.syncVersion;
      this.player.level = saved.level;
      this.player.levelPoints = saved.levelPoints;
      this.player.powerPoints = saved.totalPowerPoints;
      this.player.kills = saved.kills;
      syncPlayerEvolutionStats(this.player, true, this.hasStormAuthority);
      this.chunks.restoreDefeatedByWorld(saved.defeatedByWorld);

      for (const [w, pose] of Object.entries(saved.posesByWorld)) {
        if (pose) {
          this.savedPoses.set(w as SeasonWorldId, pose);
        }
      }
      const restoredPose = this.savedPoses.get(initialWorld);
      if (restoredPose) {
        this.player.x = restoredPose.x;
        this.player.y = restoredPose.y;
        this.player.facing = restoredPose.facing;
      }
    } else {
      syncPlayerEvolutionStats(this.player, true, this.hasStormAuthority);
    }

    this.unlockedSkills = saved
      ? normalizeUnlockedSkills({
          rawUnlocked: saved.unlockedSkills,
          level: this.player.level,
          hasStormAuthority: this.hasStormAuthority,
          fallbackEquipped: saved.equippedSkills,
        })
      : createInitialUnlockedSkills(this.hasStormAuthority);

    this.equippedSkills = saved?.equippedSkills
      ? normalizeEquippedLoadout(
          saved.equippedSkills,
          this.hasStormAuthority,
          this.unlockedSkills
        )
      : createInitialLoadout(this.hasStormAuthority, this.unlockedSkills);

    this.skillLevels = normalizeSkillLevels(saved?.skillLevels, this.unlockedSkills);
    this.pendingSkillChoices = saved?.pendingSkillChoices ?? 0;
    if (this.pendingSkillChoices > 0 && !this.hasAnyAvailableSkillChoice()) {
      this.pendingSkillChoices = 0;
    }

    if (options.initialTile) {
      this.player.x = (options.initialTile.x + 0.5) * this.chunks.tileSize;
      this.player.y = (options.initialTile.y + 0.5) * this.chunks.tileSize;
      this.player.facing = 'right';
    }

    this.chunks.updateAroundPosition(this.player.x, this.player.y);

    const startTileX = Math.floor(this.player.x / this.chunks.tileSize);
    const startTileY = Math.floor(this.player.y / this.chunks.tileSize);
    if (isInsideEyeOfStormZone(startTileX, startTileY)) {
      this.wasInEyeOfStorm = true;
      if (this.hasStormAuthority) {
        this.stormRevealed = true;
      }
    }

    this.camera = createCamera(this.cssWidth, this.cssHeight);
    snapCameraToTarget(this.camera, this.player.x, this.player.y);

    const atlas = createSpriteAtlas();
    const monsterAtlas = createMonsterSpriteAtlas();
    this.particles = new ParticlePool();
    this.combatFx = new CombatFxPool();
    this.skillRuntime = new SkillRuntimePool();
    this.chunks.setDynamicObstaclesProvider((rect, out) =>
      this.skillRuntime.queryDynamicObstacles(rect, out)
    );
    this.renderer = new GameRenderer(atlas, monsterAtlas);
    this.minimap = new MinimapRenderer(160, 120);

    this.input = new InputManager({
      onStartPressed: () => {
        if (this.gameState === 'title') {
          this.startGame();
        }
      },
      onAttackPressed: () => {
        if (this.gameState === 'playing' && !this.collectionOpen && !this.levelUpChoiceOpen) {
          this.requestAttack();
        }
      },
      onSkillSlot: (slotIndex) => {
        if (this.gameState === 'playing' && !this.collectionOpen && !this.levelUpChoiceOpen) {
          this.castSkillSlot(slotIndex);
        }
      },
      onToggleCollection: () => {
        if (this.gameState === 'playing' && !this.levelUpChoiceOpen) {
          this.listeners.onToggleCollection?.();
        }
      },
      onPauseToggle: () => {
        if (this.levelUpChoiceOpen) {
          this.listeners.onCloseLevelUpChoice?.();
          return;
        }
        if (this.collectionOpen) {
          this.listeners.onToggleCollection?.();
          return;
        }
        if (this.gameState === 'playing') {
          this.pauseGame();
        } else if (this.gameState === 'paused') {
          this.resumeGame();
        }
      },
      onMuteToggle: () => {
        this.toggleMute();
      },
      onInteractPressed: () => {
        if (this.gameState === 'playing' && !this.collectionOpen && !this.levelUpChoiceOpen) {
          this.tryEnterNearbyGate();
        }
      },
    });

    this.setGameState(options.initialState ?? 'title');
  }

  attachMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCtx = canvas ? canvas.getContext('2d') : null;
    if (canvas) {
      this.minimap.invalidate();
    }
  }

  resize(cssWidth: number, cssHeight: number): void {
    const w = Math.max(1, Math.floor(cssWidth));
    const h = Math.max(1, Math.floor(cssHeight));
    this.cssWidth = w;
    this.cssHeight = h;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.mainCanvas.width = Math.floor(w * dpr);
    this.mainCanvas.height = Math.floor(h * dpr);
    this.mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    resizeCamera(this.camera, w, h);
    if (this.gameState === 'playing') {
      snapCameraToTarget(this.camera, this.player.x, this.player.y);
    }
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  destroy(): void {
    if (this.gameState === 'playing' || this.gameState === 'paused') {
      this.saveProgress();
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.chunks.unloadAll();
    this.input.destroy();
  }

  saveProgress(): PlayerProgressRecord {
    const currentWorld = this.chunks.getWorldId();
    const posesByWorld: PlayerProgressRecord['posesByWorld'] = {};
    for (const [w, pose] of this.savedPoses.entries()) {
      posesByWorld[w] = pose;
    }
    posesByWorld[currentWorld] = {
      x: Math.round(this.player.x),
      y: Math.round(this.player.y),
      facing: this.player.facing,
    };

    this.syncVersion += 1;
    const record: PlayerProgressRecord = {
      schemaVersion: 1,
      syncVersion: this.syncVersion,
      updatedAt: Date.now(),
      worldId: currentWorld,
      seed: this.chunks.getSeed(),
      gender: this.player.gender,
      runGateSalt: this.runGateSalt,
      level: this.player.level,
      levelPoints: this.player.levelPoints,
      totalPowerPoints: this.player.powerPoints,
      kills: this.player.kills,
      defeatedByWorld: this.chunks.exportDefeatedByWorld(),
      posesByWorld,
      unlockedSkills: [...this.unlockedSkills],
      equippedSkills: [...this.equippedSkills],
      skillLevels: { ...this.skillLevels },
      pendingSkillChoices: this.pendingSkillChoices,
    };
    this.storage.save(record);
    return record;
  }

  private hasAnyAvailableSkillChoice(): boolean {
    return (
      pickRandomLockedSkill(this.unlockedSkills, this.hasStormAuthority) !== null ||
      canUpgradeAnyUnlockedSkill(this.unlockedSkills, this.skillLevels)
    );
  }

  setCollectionOpen(open: boolean): void {
    this.collectionOpen = open;
    if (open) {
      this.input.clearAll();
    }
    this.emitHudSnapshot(true);
  }

  setLevelUpChoiceOpen(open: boolean): void {
    this.levelUpChoiceOpen = open && this.pendingSkillChoices > 0;
    if (this.levelUpChoiceOpen) {
      this.input.clearAll();
    }
    this.emitHudSnapshot(true);
  }

  isInCombat(): boolean {
    if (this.player.combatTimer > 0) return true;
    for (let i = 0; i < this.chunks.monsters.length; i++) {
      const m = this.chunks.monsters[i];
      if (m.dead) continue;
      if (
        m.aiState === 'chase' ||
        m.aiState === 'sprint' ||
        m.aiState === 'flee' ||
        m.aiState === 'windup' ||
        m.aiState === 'attack' ||
        m.aiState === 'skill_windup' ||
        m.aiState === 'skill_cast' ||
        m.aiState === 'teleport_out' ||
        m.aiState === 'teleport_in'
      ) {
        if (Math.hypot(m.x - this.player.x, m.y - this.player.y) <= 240) {
          return true;
        }
      }
    }
    return false;
  }

  equipSkill(skillId: string, slotIndex: number): LoadoutMutationResult {
    const res = equipSkillInLoadout({
      equipped: this.equippedSkills,
      skillId,
      slotIndex,
      hasStormAuthority: this.hasStormAuthority,
      inCombat: this.isInCombat(),
      unlockedSkills: this.unlockedSkills,
    });
    if (res.ok) {
      this.equippedSkills = res.equipped;
      this.saveProgress();
      this.emitHudSnapshot(true);
    }
    return res;
  }

  unequipSkill(slotIndex: number): LoadoutMutationResult {
    const res = unequipSkillFromLoadout({
      equipped: this.equippedSkills,
      slotIndex,
      hasStormAuthority: this.hasStormAuthority,
      inCombat: this.isInCombat(),
      unlockedSkills: this.unlockedSkills,
    });
    if (res.ok) {
      this.equippedSkills = res.equipped;
      this.saveProgress();
      this.emitHudSnapshot(true);
    }
    return res;
  }

  private handleLevelUp(newLevel: number, levelsGained: number): void {
    this.sound.playLevelUp();
    this.pendingSkillChoices += Math.max(1, Math.floor(levelsGained));
    if (!this.hasAnyAvailableSkillChoice()) {
      this.pendingSkillChoices = 0;
    }

    this.levelUpBannerTimer = 3.2;
    this.levelUpBannerLevel = newLevel;
    this.levelUpBannerStage = this.player.evolutionLabel;
    this.levelUpBannerSkill =
      this.pendingSkillChoices > 0
        ? 'Chọn kỹ năng ngẫu nhiên hoặc nâng cấp!'
        : null;

    if (this.pendingSkillChoices > 0) {
      this.levelUpChoiceOpen = true;
      this.input.clearAll();
      this.listeners.onLevelUpChoiceRequested?.();
    }

    this.saveProgress();
    this.emitHudSnapshot(true);
  }

  claimRandomSkillChoice(): { ok: boolean; skillId?: string; skillName?: string } {
    if (this.pendingSkillChoices <= 0) return { ok: false };
    const unlockRes = unlockRandomSkillsForLevelUp({
      unlockedSkills: this.unlockedSkills,
      equippedSkills: this.equippedSkills,
      levelsGained: 1,
      hasStormAuthority: this.hasStormAuthority,
    });
    const picked = unlockRes.newlyUnlocked[0];
    if (!picked) return { ok: false };

    this.unlockedSkills = unlockRes.unlockedSkills;
    this.equippedSkills = unlockRes.equippedSkills;
    this.skillLevels = normalizeSkillLevels(this.skillLevels, this.unlockedSkills);
    this.pendingSkillChoices = Math.max(0, this.pendingSkillChoices - 1);
    if (this.pendingSkillChoices === 0 || !this.hasAnyAvailableSkillChoice()) {
      this.pendingSkillChoices = 0;
      this.levelUpChoiceOpen = false;
    }

    this.levelUpBannerTimer = 2.8;
    this.levelUpBannerSkill = `Mở mới: ${picked.name}`;
    this.particles.spawnBurst(
      this.player.x,
      this.player.y - 10,
      picked.visual.primaryColor,
      16
    );
    this.combatFx.spawnText(
      this.player.x,
      this.player.y - 32,
      `+${picked.name}`,
      picked.visual.primaryColor
    );
    this.sound.playSkillCast(picked.season);
    this.saveProgress();
    this.emitHudSnapshot(true);
    return { ok: true, skillId: picked.id, skillName: picked.name };
  }

  claimSkillUpgradeChoice(skillId: string): UpgradeSkillResult {
    if (this.pendingSkillChoices <= 0) {
      return {
        ok: false,
        reason: 'not_unlocked',
        skillId,
        previousRank: 0,
        newRank: 0,
        skillLevels: { ...this.skillLevels },
      };
    }

    const res = upgradeExistingSkill({
      skillId,
      unlockedSkills: this.unlockedSkills,
      skillLevels: this.skillLevels,
    });
    if (!res.ok) return res;

    this.skillLevels = res.skillLevels;
    this.pendingSkillChoices = Math.max(0, this.pendingSkillChoices - 1);
    if (this.pendingSkillChoices === 0 || !this.hasAnyAvailableSkillChoice()) {
      this.pendingSkillChoices = 0;
      this.levelUpChoiceOpen = false;
    }

    const skill = getSkillById(skillId);
    if (skill) {
      this.levelUpBannerTimer = 2.8;
      this.levelUpBannerSkill = `Nâng cấp: ${skill.name} (Cấp ${res.newRank})`;
      this.particles.spawnBurst(
        this.player.x,
        this.player.y - 10,
        skill.visual.secondaryColor,
        16
      );
      this.combatFx.spawnText(
        this.player.x,
        this.player.y - 32,
        `${skill.name} C${res.newRank}`,
        '#ffd859'
      );
      this.sound.playLevelUp();
    }

    this.saveProgress();
    this.emitHudSnapshot(true);
    return res;
  }

  /**
   * Future boss event hook: reveals the Storm Bearer when the Eye of the Storm Boss Event starts.
   */
  triggerEyeOfStormEvent(): void {
    if (this.hasStormAuthority) {
      this.stormRevealed = true;
      this.emitHudSnapshot(true);
    }
  }

  castSkillSlot(slotIndex: number): boolean {
    if (this.gameState !== 'playing' || this.player.hp <= 0) return false;
    const capacity = getMaxSkillSlots(this.hasStormAuthority);
    if (slotIndex < 0 || slotIndex >= capacity) return false;

    const skillId = this.equippedSkills[slotIndex];
    if (!skillId) return false;

    const skill = getSkillById(skillId);
    if (!skill || !canUseSkill(skill, this.hasStormAuthority)) return false;
    if (!isSkillReady(this.skillCooldowns, skill.id)) return false;

    this.sound.playSkillCast(skill.season);

    const rank = getSkillLevel(this.skillLevels, skill.id);
    const effectiveSkill = getEffectiveSkillDefinition(skill, rank);
    const aimAngle = facingToAngle(this.player.facing);
    const res = this.skillRuntime.executeSkill(
      skill,
      this.player,
      aimAngle,
      this.chunks.monsters,
      this.chunks,
      this.camera,
      this.combatFx,
      {
        onHitParticles: (x, y, color, count) =>
          this.particles.spawnBurst(x, y, color, count),
        onHitConnect: (killed, _gained, killedMonster) => {
          if (killed) {
            this.sound.playKill();
            if (killedMonster) {
              this.chunks.markMonsterDefeated(
                killedMonster,
                !isEyeOfStormBossId(killedMonster.id)
              );
            }
            this.saveProgress();
          } else {
            this.sound.playHit();
          }
        },
        onLevelUp: (newLevel, levelsGained) => {
          this.handleLevelUp(newLevel, levelsGained);
        },
      },
      { skillLevel: rank }
    );

    startSkillCooldown(
      this.skillCooldowns,
      skill,
      res.cooldownOverride,
      effectiveSkill.cooldown
    );
    if (res.hitstop > 0) {
      this.hitstopTimer = res.hitstop;
    }
    this.emitHudSnapshot(true);
    return true;
  }

  toggleMute(): void {
    this.sound.toggleMute();
    this.emitHudSnapshot(true);
  }

  requestAttack(clientX?: number, clientY?: number): void {
    if (this.gameState !== 'playing' || this.player.hp <= 0) return;

    if (clientX !== undefined && clientY !== undefined) {
      const rect = this.mainCanvas.getBoundingClientRect();
      const worldX = (clientX - rect.left) / this.camera.zoom + this.camera.x;
      const worldY = (clientY - rect.top) / this.camera.zoom + this.camera.y;
      const dx = worldX - this.player.x;
      const dy = worldY - (this.player.y - 6);
      if (Math.hypot(dx, dy) > 4) {
        this.pendingAimAngle = Math.atan2(dy, dx);
        this.player.facing = resolveFacingDirection(dx, dy, this.player.facing);
      }
    } else {
      this.pendingAimAngle = null;
    }

    this.player.attackBufferTimer = 0.14;
  }

  tryEnterNearbyGate(): boolean {
    if (this.gameState !== 'playing' || this.gateCooldownTimer > 0) return false;
    const gate = findNearestInteractableGate(
      this.chunks.getWorldId(),
      this.player.x,
      this.player.y,
      this.chunks.getSeed(),
      this.runGateSalt
    );
    if (!gate) return false;
    this.enterSeasonalGate(gate.targetWorld);
    return true;
  }

  enterSeasonalGate(targetWorld: SeasonWorldId): void {
    const currentWorld = this.chunks.getWorldId();
    if (currentWorld === targetWorld) return;

    this.chunks.switchWorld(targetWorld, this.chunks.getSeed());
    const spawn = this.chunks.getSpawnPoint();
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.player.facing = 'down';
    this.player.isMoving = false;
    this.player.walkPhase = 0;

    this.gateCooldownTimer = 0.9;
    this.gateTransitionTimer = 2.2;
    this.gateTransitionLabel = WORLD_META[targetWorld].name;

    this.chunks.updateAroundPosition(this.player.x, this.player.y);
    this.particles.clear();
    this.particles.spawnBurst(
      this.player.x,
      this.player.y - 6,
      WORLD_META[targetWorld].accent,
      18
    );
    this.combatFx.clear();
    this.skillRuntime.clear();
    this.minimap.invalidate();
    snapCameraToTarget(this.camera, this.player.x, this.player.y);
    this.sound.playSkillCast(targetWorld);
    this.saveProgress();
    this.emitHudSnapshot(true);
  }

  switchWorld(nextWorldId: SeasonWorldId): void {
    const currentWorld = this.chunks.getWorldId();
    if (currentWorld === nextWorldId) return;

    this.savedPoses.set(currentWorld, {
      x: this.player.x,
      y: this.player.y,
      facing: this.player.facing,
    });

    this.chunks.switchWorld(nextWorldId, this.chunks.getSeed());
    const saved = this.savedPoses.get(nextWorldId);
    const targetPose = saved ?? {
      ...this.chunks.getSpawnPoint(),
      facing: 'down' as CardinalDirection,
    };

    this.player.x = targetPose.x;
    this.player.y = targetPose.y;
    this.player.facing = targetPose.facing;
    this.player.isMoving = false;
    this.player.walkPhase = 0;

    this.chunks.updateAroundPosition(this.player.x, this.player.y);
    this.particles.clear();
    this.combatFx.clear();
    this.skillRuntime.clear();
    this.minimap.invalidate();
    snapCameraToTarget(this.camera, this.player.x, this.player.y);
    this.saveProgress();
    this.emitHudSnapshot(true);
  }

  setGender(gender: PlayerGender): void {
    if (this.player.gender === gender) return;
    this.player.gender = gender;
    this.saveProgress();
    this.emitHudSnapshot(true);
  }

  startGame(): void {
    this.input.clearAll();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.chunks.updateAroundPosition(this.player.x, this.player.y);
    snapCameraToTarget(this.camera, this.player.x, this.player.y);
    this.setGameState('playing');
    this.mainCanvas.focus();
  }

  pauseGame(): void {
    if (this.gameState !== 'playing') return;
    this.input.clearAll();
    this.saveProgress();
    this.setGameState('paused');
  }

  resumeGame(): void {
    if (this.gameState !== 'paused') return;
    this.input.clearAll();
    this.setGameState('playing');
    this.mainCanvas.focus();
  }

  /**
   * Respawns player at current world's safe spawn with full HP while keeping earned level and Power Points.
   */
  respawnKeepProgress(): void {
    const spawn = this.chunks.getSpawnPoint();
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.player.facing = 'down';
    this.player.isMoving = false;
    this.player.walkPhase = 0;
    syncPlayerEvolutionStats(this.player, true, this.hasStormAuthority);
    this.player.invulnTimer = 1.0;
    this.player.hitFlashTimer = 0;
    this.player.attackCooldown = 0;
    this.player.attackBufferTimer = 0;
    this.player.shieldHp = 0;
    this.player.shieldTimer = 0;
    this.player.speedBuffPct = 0;
    this.player.speedBuffTimer = 0;
    this.player.combatTimer = 0;
    this.player.knockbackVx = 0;
    this.player.knockbackVy = 0;

    this.pendingGameOverTimer = 0;
    this.hitstopTimer = 0;
    this.combatFx.clear();
    this.skillRuntime.clear();
    resetAllCooldowns(this.skillCooldowns);
    this.particles.clear();
    this.chunks.updateAroundPosition(this.player.x, this.player.y);
    snapCameraToTarget(this.camera, this.player.x, this.player.y);
    this.minimap.invalidate();
    this.input.clearAll();
    this.saveProgress();
    this.setGameState('playing');
    this.mainCanvas.focus();
  }

  /**
   * Resets all saved character progression back to Level 1 / 0 Power Points.
   */
  restartRun(): void {
    this.storage.clear();
    this.syncVersion = 0;
    this.savedPoses.clear();
    this.runGateSalt = createRandomGateSalt();
    this.chunks.setGateSalt(this.runGateSalt);
    this.chunks.clearDefeatedHistory();
    this.chunks.switchWorld(this.chunks.getWorldId(), this.chunks.getSeed());
    const spawn = this.chunks.getSpawnPoint();

    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.player.facing = 'down';
    this.player.isMoving = false;
    this.player.walkPhase = 0;
    this.player.level = 1;
    this.player.levelPoints = 0;
    this.player.powerPoints = 0;
    this.player.kills = 0;
    this.player.maxHp = PLAYER_MAX_HP;
    syncPlayerEvolutionStats(this.player, true, this.hasStormAuthority);
    this.unlockedSkills = createInitialUnlockedSkills(this.hasStormAuthority);
    this.equippedSkills = createInitialLoadout(
      this.hasStormAuthority,
      this.unlockedSkills
    );
    this.skillLevels = {};
    this.pendingSkillChoices = 0;
    this.levelUpChoiceOpen = false;
    resetAllCooldowns(this.skillCooldowns);
    this.player.levelUpEffectTimer = 0;
    this.player.invulnTimer = 0;
    this.player.hitFlashTimer = 0;
    this.player.attackCooldown = 0;
    this.player.attackBufferTimer = 0;
    this.player.shieldHp = 0;
    this.player.shieldTimer = 0;
    this.player.speedBuffPct = 0;
    this.player.speedBuffTimer = 0;
    this.player.combatTimer = 0;
    this.player.knockbackVx = 0;
    this.player.knockbackVy = 0;

    this.pendingGameOverTimer = 0;
    this.levelUpBannerTimer = 0;
    this.levelUpBannerLevel = null;
    this.levelUpBannerStage = '';
    this.levelUpBannerSkill = null;
    this.gateCooldownTimer = 0;
    this.gateTransitionTimer = 0;
    this.gateTransitionLabel = null;
    this.hitstopTimer = 0;
    this.combatFx.clear();
    this.skillRuntime.clear();
    this.particles.clear();
    this.chunks.updateAroundPosition(this.player.x, this.player.y);
    snapCameraToTarget(this.camera, this.player.x, this.player.y);
    this.minimap.invalidate();
    this.input.clearAll();
    this.setGameState('playing');
    this.mainCanvas.focus();
  }

  resetPlayerPosition(): void {
    const spawn = this.chunks.getSpawnPoint();
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.player.facing = 'down';
    this.player.isMoving = false;
    this.player.walkPhase = 0;
    this.wasInEyeOfStorm = false;
    this.eyeBannerTimer = 0;
    this.chunks.updateAroundPosition(this.player.x, this.player.y);
    snapCameraToTarget(this.camera, this.player.x, this.player.y);
    this.minimap.invalidate();
    this.input.clearAll();
    this.saveProgress();
    this.setGameState('playing');
    this.emitHudSnapshot(true);
  }

  teleportToTile(tx: number, ty: number): void {
    this.player.x = (tx + 0.5) * this.chunks.tileSize;
    this.player.y = (ty + 0.5) * this.chunks.tileSize;
    this.player.facing = 'right';
    this.player.isMoving = false;
    this.player.walkPhase = 0;
    this.player.knockbackVx = 0;
    this.player.knockbackVy = 0;

    this.chunks.updateAroundPosition(this.player.x, this.player.y);
    this.particles.clear();
    this.combatFx.clear();
    this.skillRuntime.clear();
    this.minimap.invalidate();
    snapCameraToTarget(this.camera, this.player.x, this.player.y);

    const tileX = Math.floor(this.player.x / this.chunks.tileSize);
    const tileY = Math.floor(this.player.y / this.chunks.tileSize);
    const inEye = isInsideEyeOfStormZone(tileX, tileY);
    if (inEye && !this.wasInEyeOfStorm) {
      this.eyeBannerTimer = 3.6;
      this.triggerEyeOfStormEvent();
      this.sound.playSkillCast('storm');
      this.particles.spawnBurst(this.player.x, this.player.y - 8, '#c985ff', 22);
    }
    this.wasInEyeOfStorm = inEye;

    this.input.clearAll();
    this.saveProgress();
    this.setGameState('playing');
    this.mainCanvas.focus();
    this.emitHudSnapshot(true);
  }

  approachEyeOfStorm(): void {
    this.teleportToTile(EYE_OF_STORM_APPROACH_TILE_X, EYE_OF_STORM_APPROACH_TILE_Y);
  }

  returnToTitle(): void {
    this.input.clearAll();
    if (this.player.hp <= 0) {
      this.respawnKeepProgress();
    }
    this.setGameState('title');
  }

  private setGameState(next: GameState): void {
    this.gameState = next;
    document.body.dataset.state = next;
    this.emitHudSnapshot(true);
  }

  private update(dt: number): void {
    if (this.gameState === 'paused' || this.gameState === 'gameover') {
      return;
    }

    this.elapsedSec += dt;

    if (this.gameState === 'title') {
      updateTitleTourCamera(this.camera, this.elapsedSec);
      this.chunks.updateAroundPosition(
        this.camera.x + this.camera.viewWidth * 0.5,
        this.camera.y + this.camera.viewHeight * 0.5
      );
      this.particles.update(dt, this.camera, this.chunks.getWorldId());
      return;
    }

    if (this.collectionOpen || this.levelUpChoiceOpen) {
      return;
    }

    tickCooldowns(this.skillCooldowns, dt);

    // Delayed defeat transition beat
    if (this.pendingGameOverTimer > 0) {
      this.pendingGameOverTimer -= dt;
      this.particles.update(dt, this.camera, this.chunks.getWorldId());
      updateCameraFollow(this.camera, this.player, dt);
      if (this.pendingGameOverTimer <= 0) {
        this.setGameState('gameover');
      }
      return;
    }

    // Hitstop pauses gameplay simulation briefly while camera/particles keep ticking
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      updateCameraFollow(this.camera, this.player, dt);
      this.particles.update(dt, this.camera, this.chunks.getWorldId());
      return;
    }

    if (this.levelUpBannerTimer > 0) {
      this.levelUpBannerTimer = Math.max(0, this.levelUpBannerTimer - dt);
      if (this.levelUpBannerTimer <= 0) {
        this.levelUpBannerLevel = null;
        this.levelUpBannerStage = '';
        this.levelUpBannerSkill = null;
      }
    }

    if (this.gateCooldownTimer > 0) {
      this.gateCooldownTimer = Math.max(0, this.gateCooldownTimer - dt);
    }
    if (this.gateTransitionTimer > 0) {
      this.gateTransitionTimer = Math.max(0, this.gateTransitionTimer - dt);
      if (this.gateTransitionTimer <= 0) {
        this.gateTransitionLabel = null;
      }
    }

    if (this.eyeBannerTimer > 0) {
      this.eyeBannerTimer = Math.max(0, this.eyeBannerTimer - dt);
    }

    const axis = this.input.getMoveAxis();
    updatePlayer(this.player, axis.x, axis.y, dt, this.chunks);

    const curTileX = Math.floor(this.player.x / this.chunks.tileSize);
    const curTileY = Math.floor(this.player.y / this.chunks.tileSize);
    const nowInEye = isInsideEyeOfStormZone(curTileX, curTileY);
    if (nowInEye && !this.wasInEyeOfStorm) {
      this.eyeBannerTimer = 3.6;
      this.triggerEyeOfStormEvent();
      this.sound.playSkillCast('storm');
      this.particles.spawnBurst(this.player.x, this.player.y - 8, '#c985ff', 20);
    }
    this.wasInEyeOfStorm = nowInEye;

    if (this.gateCooldownTimer <= 0) {
      const triggeredGate = findTriggeredGate(
        this.chunks.getWorldId(),
        this.player.x,
        this.player.y,
        this.chunks.getSeed(),
        this.runGateSalt
      );
      if (triggeredGate) {
        this.enterSeasonalGate(triggeredGate.targetWorld);
        return;
      }
    }

    // Buffered normal attack execution
    if (this.player.attackBufferTimer > 0 && this.player.attackCooldown <= 0) {
      const aimAngle =
        this.pendingAimAngle !== null
          ? this.pendingAimAngle
          : facingToAngle(this.player.facing);
      this.pendingAimAngle = null;
      this.sound.playSlash();

      const res = executePlayerNormalAttack(
        this.player,
        this.chunks.monsters,
        aimAngle,
        this.camera,
        this.combatFx,
        {
          onHitParticles: (x, y, color, count) =>
            this.particles.spawnBurst(x, y, color, count),
          onHitConnect: (killed, _gained, killedMonster) => {
            if (killed) {
              this.sound.playKill();
              if (killedMonster) {
                this.chunks.markMonsterDefeated(
                  killedMonster,
                  !isEyeOfStormBossId(killedMonster.id)
                );
              }
              this.saveProgress();
            } else {
              this.sound.playHit();
            }
          },
          onLevelUp: (newLevel, levelsGained) => {
            this.handleLevelUp(newLevel, levelsGained);
          },
        }
      );
      if (res.hitstop > 0) {
        this.hitstopTimer = res.hitstop;
      }
    }

    this.chunks.updateAroundPosition(this.player.x, this.player.y);
    const respawned = this.chunks.updateMonsterRespawns(
      dt,
      this.player.x,
      this.player.y
    );
    for (let i = 0; i < respawned.length; i++) {
      const rm = respawned[i];
      this.particles.spawnBurst(rm.x, rm.y - 6, '#d9cbb0', 6);
    }

    // Update monster AI & attacks
    updateMonsters(this.chunks.monsters, this.player, this.chunks, dt, {
      onMeleeStrike: (monster, radius, damageMultiplier = 1) => {
        const dist = Math.hypot(
          this.player.x - monster.x,
          this.player.y - monster.y
        );
        if (dist <= radius + this.player.hitboxWidth * 0.5) {
          damagePlayer(
            this.player,
            Math.round(monster.damage * damageMultiplier),
            monster.x,
            monster.y,
            this.camera,
            this.combatFx,
            {
              onHitParticles: (x, y, color, count) =>
                this.particles.spawnBurst(x, y, color, count),
              onPlayerHurt: (died) => {
                this.sound.playHurt();
                if (died) {
                  this.pendingGameOverTimer = 0.45;
                }
              },
            }
          );
        }
      },
      onFireProjectile: (x, y, vx, vy, damage, color, radius = 5) => {
        this.combatFx.spawnProjectile(x, y, vx, vy, damage, color, radius);
      },
      onMonsterHeal: (monster, healAmount) => {
        this.combatFx.spawnText(
          monster.x,
          monster.y - monster.spriteSize - 6,
          `+${healAmount} HP`,
          '#6ef295'
        );
        this.particles.spawnBurst(monster.x, monster.y - 8, '#6ef295', 8);
        this.sound.playHeal();
      },
      onMonsterTeleport: (x, y, phase, color) => {
        this.particles.spawnBurst(x, y - 6, color, phase === 'out' ? 10 : 14);
        this.sound.playTeleport();
      },
      onMonsterSkill: (monster, skill) => {
        if (skill === 'rally') {
          this.particles.spawnBurst(monster.x, monster.y - 6, '#c985ff', 22);
          this.combatFx.spawnText(
            monster.x,
            monster.y - monster.spriteSize - 8,
            'HIỆU LỆNH MẮT BÃO',
            '#ffd859'
          );
          this.camera.shakeTrauma = Math.min(1, this.camera.shakeTrauma + 0.3);
        } else if (skill === 'shockwave') {
          const rankBoost = Math.max(0, monster.tierRank - 5);
          this.particles.spawnBurst(
            monster.x,
            monster.y,
            '#ff6e59',
            16 + rankBoost * 4
          );
          this.camera.shakeTrauma = Math.min(1, this.camera.shakeTrauma + 0.28);
        } else {
          this.particles.spawnBurst(monster.x, monster.y - 6, '#ffd470', 10);
        }
        this.sound.playSkill();
      },
      onMonsterRemoved: (monster) => {
        this.chunks.markMonsterDefeated(monster, !isEyeOfStormBossId(monster.id));
      },
    });

    this.skillRuntime.update(
      dt,
      this.player,
      this.chunks.monsters,
      this.chunks,
      this.combatFx,
      {
        onHitParticles: (x, y, color, count) =>
          this.particles.spawnBurst(x, y, color, count),
        onHitConnect: (killed, _gained, killedMonster) => {
          if (killed) {
            this.sound.playKill();
            if (killedMonster) {
              this.chunks.markMonsterDefeated(
                killedMonster,
                !isEyeOfStormBossId(killedMonster.id)
              );
            }
            this.saveProgress();
          } else {
            this.sound.playHit();
          }
        },
        onLevelUp: (newLevel, levelsGained) => {
          this.handleLevelUp(newLevel, levelsGained);
        },
      }
    );

    this.combatFx.update(dt, this.player, this.chunks, this.camera, {
      onHitParticles: (x, y, color, count) =>
        this.particles.spawnBurst(x, y, color, count),
      onPlayerHurt: (died) => {
        this.sound.playHurt();
        if (died) {
          this.pendingGameOverTimer = 0.45;
        }
      },
    });

    updateCameraFollow(this.camera, this.player, dt);
    this.particles.update(dt, this.camera, this.chunks.getWorldId());
    this.emitHudSnapshot(false);
  }

  private render(): void {
    this.renderer.render(
      this.mainCtx,
      this.cssWidth,
      this.cssHeight,
      this.chunks,
      this.camera,
      this.player,
      this.particles,
      this.combatFx,
      this.elapsedSec,
      this.skillRuntime,
      this.stormRevealed
    );

    if (this.minimapCtx && this.gameState !== 'title') {
      this.minimap.render(
        this.minimapCtx,
        this.chunks,
        this.player,
        this.camera,
        this.elapsedSec
      );
    }
  }

  private emitHudSnapshot(force: boolean): void {
    const worldId = this.chunks.getWorldId();
    const tileX = Math.floor(this.player.x / this.chunks.tileSize);
    const tileY = Math.floor(this.player.y / this.chunks.tileSize);
    const chunkX = Math.floor(tileX / this.chunks.chunkTiles);
    const chunkY = Math.floor(tileY / this.chunks.chunkTiles);
    const loadedChunks = this.chunks.getLoadedChunkCount();
    const biome = this.chunks.getBiomeAtTile(tileX, tileY);
    const seed = this.chunks.getSeed();
    const hp = Math.round(this.player.hp);
    const atk = getPlayerAttackDamage(this.player);
    const muted = this.sound.isMuted();
    const isMaxLevel = this.player.level >= LEVELING_CONFIG.maxLevel;
    const nextLevelPoints = isMaxLevel
      ? 0
      : getPointsForNextLevel(this.player.level);
    const defensePct = Math.round(this.player.defenseReduction * 100);

    const maxSkillSlots = getMaxSkillSlots(this.hasStormAuthority);
    const inCombat = this.isInCombat();
    const shieldHp = Math.round(this.player.shieldHp);
    const nearbyGate =
      this.gameState === 'playing'
        ? findNearestInteractableGate(
            worldId,
            this.player.x,
            this.player.y,
            seed,
            this.runGateSalt
          )
        : null;
    const cdKey = this.equippedSkills
      .map((id) =>
        id ? `${id}:${Math.ceil((this.skillCooldowns[id] ?? 0) * 10)}` : '-'
      )
      .join(',');
    const unlockKey = this.unlockedSkills.join(',');
    const levelKey = this.unlockedSkills
      .map((id) => `${id}:${getSkillLevel(this.skillLevels, id)}`)
      .join(',');

    const inEyeOfStorm = isInsideEyeOfStormZone(tileX, tileY);
    const compass = getEyeOfStormCompassDirection(tileX, tileY);
    const overlord = inEyeOfStorm
      ? this.chunks.monsters.find((m) => !m.dead && m.species === 'storm_overlord')
      : undefined;
    const eyeOfStormBoss =
      inEyeOfStorm && overlord
        ? {
            name: MONSTER_SPECIES[overlord.species].name,
            title: 'Chúa Tể Các Boss Cấp Cao',
            hp: Math.max(0, Math.round(overlord.hp)),
            maxHp: overlord.maxHp,
            tierLabel: `${MONSTER_TIERS[overlord.tier].label} (${MONSTER_TIERS[overlord.tier].roman})`,
          }
        : null;
    const eyeBannerActive = inEyeOfStorm && this.eyeBannerTimer > 0;

    const key = `${this.gameState}|${this.player.gender}|${worldId}|${biome}|${tileX}|${tileY}|${chunkX}|${chunkY}|${loadedChunks}|${hp}|${this.player.maxHp}|${this.player.level}|${this.player.levelPoints}|${this.player.powerPoints}|${this.player.kills}|${atk}|${this.levelUpBannerLevel ?? 0}|${this.levelUpBannerSkill ?? ''}|${muted}|${this.player.facing}|${this.player.isMoving}|${inCombat}|${shieldHp}|${this.stormRevealed}|${nearbyGate?.targetWorld ?? ''}|${this.gateTransitionLabel ?? ''}|${this.pendingSkillChoices}|${unlockKey}|${levelKey}|${cdKey}|${inEyeOfStorm}|${compass.distanceTiles}|${compass.arrow}|${eyeOfStormBoss?.hp ?? -1}|${eyeBannerActive}`;

    if (!force && key === this.lastSnapshotKey) return;
    this.lastSnapshotKey = key;

    const cooldownSnapshot: Record<string, number> = {};
    for (const [id, rem] of Object.entries(this.skillCooldowns)) {
      cooldownSnapshot[id] = Number(rem.toFixed(1));
    }

    this.listeners.onHudUpdate({
      gameState: this.gameState,
      gender: this.player.gender,
      worldId,
      worldLabel: WORLD_META[worldId].name,
      biomeLabel: inEyeOfStorm ? 'Mắt Bão' : BIOME_LABELS[biome],
      tileX,
      tileY,
      chunkX,
      chunkY,
      loadedChunks,
      seed,
      facing: this.player.facing,
      isMoving: this.player.isMoving,
      hp,
      maxHp: this.player.maxHp,
      level: this.player.level,
      levelPoints: this.player.levelPoints,
      nextLevelPoints: nextLevelPoints,
      isMaxLevel,
      powerPoints: this.player.powerPoints,
      attackDamage: atk,
      defensePct,
      evolutionStage: this.player.evolutionStage,
      evolutionLabel: this.player.evolutionLabel,
      levelUpBannerLevel: this.levelUpBannerLevel,
      levelUpBannerStage: this.levelUpBannerStage,
      levelUpBannerSkill: this.levelUpBannerSkill,
      kills: this.player.kills,
      muted,
      hasStormAuthority: this.hasStormAuthority,
      stormRevealed: this.stormRevealed,
      inCombat,
      maxSkillSlots,
      unlockedSkills: [...this.unlockedSkills],
      equippedSkills: [...this.equippedSkills],
      skillLevels: { ...this.skillLevels },
      pendingSkillChoices: this.pendingSkillChoices,
      skillCooldowns: cooldownSnapshot,
      shieldHp,
      nearbyGate: nearbyGate
        ? {
            targetWorld: nearbyGate.targetWorld,
            label: nearbyGate.label,
            targetWorldName: nearbyGate.targetWorldName,
            accent: nearbyGate.accent,
          }
        : null,
      gateTransitionLabel: eyeBannerActive
        ? 'Mắt Bão (10k, 10k) · Thống Lĩnh Thức Tỉnh'
        : this.gateTransitionLabel,
      inEyeOfStorm,
      eyeOfStormDistanceTiles: compass.distanceTiles,
      eyeOfStormDirection: compass.arrow,
      eyeOfStormBoss,
    });
  }
}
