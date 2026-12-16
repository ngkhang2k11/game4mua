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
import type {
  CameraState,
  CardinalDirection,
  GameState,
  HudSnapshot,
  PlayerState,
  SeasonWorldId,
} from './types';

export interface EngineListeners {
  onHudUpdate: (snapshot: HudSnapshot) => void;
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
  private syncVersion = 0;
  private pendingAimAngle: number | null = null;
  private listeners: EngineListeners;
  private lastSnapshotKey = '';

  constructor(
    mainCanvas: HTMLCanvasElement,
    listeners: EngineListeners,
    options: {
      initialState?: GameState;
      initialWorld?: SeasonWorldId;
      seed?: number;
      storage?: ProgressStorageAdapter;
    } = {}
  ) {
    this.mainCanvas = mainCanvas;
    this.mainCtx = mainCanvas.getContext('2d')!;
    this.listeners = listeners;
    this.sound = new SoundManager();
    this.storage = options.storage ?? new LocalStorageProgressAdapter();

    const saved = this.storage.load();
    const initialWorld = options.initialWorld ?? saved?.worldId ?? 'spring';
    const seed = options.seed ?? saved?.seed ?? DEFAULT_WORLD_SEED;

    this.chunks = new ChunkManager(initialWorld, seed);
    const spawn = this.chunks.getSpawnPoint();
    this.player = createPlayer(spawn);

    if (saved) {
      this.syncVersion = saved.syncVersion;
      this.player.level = saved.level;
      this.player.levelPoints = saved.levelPoints;
      this.player.powerPoints = saved.totalPowerPoints;
      this.player.kills = saved.kills;
      syncPlayerEvolutionStats(this.player, true);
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
    }

    this.chunks.updateAroundPosition(this.player.x, this.player.y);

    this.camera = createCamera(this.cssWidth, this.cssHeight);
    snapCameraToTarget(this.camera, this.player.x, this.player.y);

    const atlas = createSpriteAtlas();
    const monsterAtlas = createMonsterSpriteAtlas();
    this.particles = new ParticlePool();
    this.combatFx = new CombatFxPool();
    this.renderer = new GameRenderer(atlas, monsterAtlas);
    this.minimap = new MinimapRenderer(160, 120);

    this.input = new InputManager({
      onStartPressed: () => {
        if (this.gameState === 'title') {
          this.startGame();
        }
      },
      onAttackPressed: () => {
        if (this.gameState === 'playing') {
          this.requestAttack();
        }
      },
      onPauseToggle: () => {
        if (this.gameState === 'playing') {
          this.pauseGame();
        } else if (this.gameState === 'paused') {
          this.resumeGame();
        }
      },
      onMuteToggle: () => {
        this.toggleMute();
      },
      onWorldSelect: (worldId) => {
        this.switchWorld(worldId);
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
      level: this.player.level,
      levelPoints: this.player.levelPoints,
      totalPowerPoints: this.player.powerPoints,
      kills: this.player.kills,
      defeatedByWorld: this.chunks.exportDefeatedByWorld(),
      posesByWorld,
    };
    this.storage.save(record);
    return record;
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
    this.minimap.invalidate();
    snapCameraToTarget(this.camera, this.player.x, this.player.y);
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
    syncPlayerEvolutionStats(this.player, true);
    this.player.invulnTimer = 1.0;
    this.player.hitFlashTimer = 0;
    this.player.attackCooldown = 0;
    this.player.attackBufferTimer = 0;
    this.player.knockbackVx = 0;
    this.player.knockbackVy = 0;

    this.pendingGameOverTimer = 0;
    this.hitstopTimer = 0;
    this.combatFx.clear();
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
    syncPlayerEvolutionStats(this.player, true);
    this.player.levelUpEffectTimer = 0;
    this.player.invulnTimer = 0;
    this.player.hitFlashTimer = 0;
    this.player.attackCooldown = 0;
    this.player.attackBufferTimer = 0;
    this.player.knockbackVx = 0;
    this.player.knockbackVy = 0;

    this.pendingGameOverTimer = 0;
    this.levelUpBannerTimer = 0;
    this.levelUpBannerLevel = null;
    this.levelUpBannerStage = '';
    this.hitstopTimer = 0;
    this.combatFx.clear();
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
    this.chunks.updateAroundPosition(this.player.x, this.player.y);
    snapCameraToTarget(this.camera, this.player.x, this.player.y);
    this.minimap.invalidate();
    this.input.clearAll();
    this.saveProgress();
    this.setGameState('playing');
    this.emitHudSnapshot(true);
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
      }
    }

    const axis = this.input.getMoveAxis();
    updatePlayer(this.player, axis.x, axis.y, dt, this.chunks);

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
                this.chunks.markMonsterDefeated(killedMonster);
              }
              this.saveProgress();
            } else {
              this.sound.playHit();
            }
          },
          onLevelUp: (newLevel) => {
            this.sound.playLevelUp();
            this.levelUpBannerTimer = 2.6;
            this.levelUpBannerLevel = newLevel;
            this.levelUpBannerStage = this.player.evolutionLabel;
          },
        }
      );
      if (res.hitstop > 0) {
        this.hitstopTimer = res.hitstop;
      }
    }

    this.chunks.updateAroundPosition(this.player.x, this.player.y);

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
        if (skill === 'shockwave') {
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
        this.chunks.markMonsterDefeated(monster);
      },
    });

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
      this.elapsedSec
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

    const key = `${this.gameState}|${worldId}|${biome}|${tileX}|${tileY}|${chunkX}|${chunkY}|${loadedChunks}|${hp}|${this.player.maxHp}|${this.player.level}|${this.player.levelPoints}|${this.player.powerPoints}|${this.player.kills}|${atk}|${this.levelUpBannerLevel ?? 0}|${muted}|${this.player.facing}|${this.player.isMoving}`;

    if (!force && key === this.lastSnapshotKey) return;
    this.lastSnapshotKey = key;

    this.listeners.onHudUpdate({
      gameState: this.gameState,
      worldId,
      worldLabel: WORLD_META[worldId].name,
      biomeLabel: BIOME_LABELS[biome],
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
      nextLevelPoints,
      isMaxLevel,
      powerPoints: this.player.powerPoints,
      attackDamage: atk,
      defensePct,
      evolutionStage: this.player.evolutionStage,
      evolutionLabel: this.player.evolutionLabel,
      levelUpBannerLevel: this.levelUpBannerLevel,
      levelUpBannerStage: this.levelUpBannerStage,
      kills: this.player.kills,
      muted,
    });
  }
}
