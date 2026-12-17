import { useEffect, useRef, useState, useCallback } from 'react';
import {
  BIOME_LABELS,
  DEFAULT_WORLD_SEED,
  PLAYER_BASE_DAMAGE,
  PLAYER_MAX_HP,
  WORLD_META,
  WORLD_ORDER,
} from '../game/constants';
import { GameEngine } from '../game/engine';
import { getPointsForNextLevel } from '../game/progression';
import {
  EYE_OF_STORM_APPROACH_TILE_X,
  EYE_OF_STORM_APPROACH_TILE_Y,
} from '../game/worlds/eyeOfStorm';
import type { HudSnapshot, PlayerGender, SeasonWorldId, CardinalDirection } from '../game/types';
import { GameHud } from './GameHud';
import { GameOverModal } from './GameOverModal';
import { LevelUpChoiceModal } from './LevelUpChoiceModal';
import { PauseModal } from './PauseModal';
import { SkillCollectionModal } from './SkillCollectionModal';
import { TitleScreen } from './TitleScreen';
import { getMultiplayerClient, type RemotePlayer } from '../game/multiplayer';

function parseWorldParam(raw: string | null): SeasonWorldId {
  if (raw && (WORLD_ORDER as readonly string[]).includes(raw)) {
    return raw as SeasonWorldId;
  }
  return 'spring';
}

function parseGenderParam(raw: string | null): PlayerGender | undefined {
  if (raw === 'male' || raw === 'female') return raw;
  return undefined;
}

const INITIAL_HUD: HudSnapshot = {
  gameState: 'title',
  gender: 'male',
  worldId: 'spring',
  worldLabel: WORLD_META.spring.name,
  biomeLabel: BIOME_LABELS.plains,
  tileX: 0,
  tileY: 0,
  chunkX: 0,
  chunkY: 0,
  loadedChunks: 25,
  seed: DEFAULT_WORLD_SEED,
  facing: 'down',
  isMoving: false,
  hp: PLAYER_MAX_HP,
  maxHp: PLAYER_MAX_HP,
  level: 1,
  levelPoints: 0,
  nextLevelPoints: getPointsForNextLevel(1),
  isMaxLevel: false,
  powerPoints: 0,
  attackDamage: PLAYER_BASE_DAMAGE,
  defensePct: 0,
  evolutionStage: 0,
  evolutionLabel: 'Tân Binh',
  levelUpBannerLevel: null,
  levelUpBannerStage: '',
  levelUpBannerSkill: null,
  kills: 0,
  muted: false,
  hasStormAuthority: false,
  stormRevealed: false,
  inCombat: false,
  maxSkillSlots: 4,
  unlockedSkills: [],
  equippedSkills: [null, null, null, null],
  skillLevels: {},
  pendingSkillChoices: 0,
  skillCooldowns: {},
  shieldHp: 0,
  nearbyGate: null,
  gateTransitionLabel: null,
  inEyeOfStorm: false,
  eyeOfStormDistanceTiles: 14142,
  eyeOfStormDirection: '↘',
  eyeOfStormBoss: null,
};

export function GameViewport() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const multiplayerRef = useRef(getMultiplayerClient());
  const remotePlayersRef = useRef<Map<string, RemotePlayer>>(new Map());
  const isMultiplayerRef = useRef(false);
  const isHostRef = useRef(false);
  const playerIdRef = useRef<string | null>(null);
  const lastPlayerUpdateRef = useRef(0);
  const cleanupRefs = useRef<(() => void)[]>([]);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [levelUpChoiceOpen, setLevelUpChoiceOpen] = useState(false);
  const autoPromptedOnEnterRef = useRef(false);

  // Initialize multiplayer if in multiplayer mode
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isMultiplayer = params.get('multiplayer') === '1';
    isMultiplayerRef.current = isMultiplayer;

    if (!isMultiplayer) return;

    const client = multiplayerRef.current;
    const roomCode = params.get('roomCode');
    const playerId = params.get('playerId');

    if (!roomCode || !playerId) {
      console.error('Missing multiplayer parameters');
      return;
    }

    playerIdRef.current = playerId;

    // Set up multiplayer event handlers
    const unsubscribePlayerUpdate = client.on('player_update', (msg) => {
      if (msg.playerId && msg.playerId !== playerId) {
        const player: RemotePlayer = {
          id: msg.playerId,
          name: msg.name || 'Unknown',
          color: msg.color || '#ffffff',
          x: msg.x || 0,
          y: msg.y || 0,
          vx: msg.vx || 0,
          vy: msg.vy || 0,
          facing: msg.facing || 'down',
          isMoving: msg.isMoving || false,
          hp: msg.hp || 100,
          maxHp: msg.maxHp || 100,
          level: msg.level || 1,
          gender: msg.gender || 'male',
          walkPhase: 0,
        };
        remotePlayersRef.current.set(msg.playerId, player);
      }
    });

    const unsubscribePlayerJoined = client.on('player_joined', (msg) => {
      if (msg.playerId && msg.playerId !== playerId) {
        const player: RemotePlayer = {
          id: msg.playerId,
          name: msg.name || 'Unknown',
          color: msg.color || '#ffffff',
          x: msg.x || 0,
          y: msg.y || 0,
          vx: msg.vx || 0,
          vy: msg.vy || 0,
          facing: msg.facing || 'down',
          isMoving: msg.isMoving || false,
          hp: msg.hp || 100,
          maxHp: msg.maxHp || 100,
          level: msg.level || 1,
          gender: msg.gender || 'male',
          walkPhase: 0,
        };
        remotePlayersRef.current.set(msg.playerId, player);
      }
    });

    const unsubscribePlayerLeft = client.on('player_left', (msg) => {
      if (msg.playerId) {
        remotePlayersRef.current.delete(msg.playerId);
      }
    });

    const unsubscribeGameStarted = client.on('game_started', (msg) => {
      isHostRef.current = msg.players?.some(p => p.id === playerId) || false;
      remotePlayersRef.current.clear();
      msg.players?.forEach(p => {
        if (p.id !== playerId) {
          remotePlayersRef.current.set(p.id, {
            ...p,
            walkPhase: 0,
          });
        }
      });
    });

    const unsubscribeMonsterSync = client.on('monster_sync', (msg) => {
      // Host sends monster positions, clients receive
      if (msg.monsters && engineRef.current) {
        // Update monsters from host sync
        // This would need engine support for remote monster updates
      }
    });

    const unsubscribePlayerAttack = client.on('player_attack', (msg) => {
      // Render remote player attack visual
    });

    const unsubscribePlayerSkill = client.on('player_skill', (msg) => {
      // Render remote player skill visual
    });

    const unsubscribeMonsterHit = client.on('monster_hit', (msg) => {
      // Show monster hit effect
    });

    const unsubscribeMonsterDeath = client.on('monster_death', (msg) => {
      // Show monster death effect
    });

    const unsubscribePlayerDamage = client.on('player_damage', (msg) => {
      // Show player damage effect
    });

    const unsubscribePlayerDeath = client.on('player_death', (msg) => {
      // Show player death effect
    });

    const unsubscribeGameOver = client.on('game_over', (msg) => {
      // Handle game over
    });

    cleanupRefs.current = [
      unsubscribePlayerUpdate,
      unsubscribePlayerJoined,
      unsubscribePlayerLeft,
      unsubscribeGameStarted,
      unsubscribeMonsterSync,
      unsubscribePlayerAttack,
      unsubscribePlayerSkill,
      unsubscribeMonsterHit,
      unsubscribeMonsterDeath,
      unsubscribePlayerDamage,
      unsubscribePlayerDeath,
      unsubscribeGameOver,
    ];
  }, []);

  // Send player updates to server at 20Hz
  useEffect(() => {
    if (!isMultiplayerRef.current) return;

    const interval = setInterval(() => {
      const engine = engineRef.current;
      const client = multiplayerRef.current;
      const playerId = playerIdRef.current;

      if (!engine || !client || !playerId) return;
      if (client.state.gameState !== 'playing') return;

      const now = performance.now();
      if (now - lastPlayerUpdateRef.current < 50) return; // 20Hz
      lastPlayerUpdateRef.current = now;

      const player = engine.player;
      client.updatePlayer({
        x: player.x,
        y: player.y,
        vx: player.vx || 0,
        vy: player.vy || 0,
        facing: player.facing,
        isMoving: player.isMoving,
        hp: player.hp,
        maxHp: player.maxHp,
        level: player.level,
        gender: player.gender,
      });
    }, 50);

    return () => clearInterval(interval);
  }, []);

  // Host: sync monsters to clients at 10Hz
  useEffect(() => {
    if (!isMultiplayerRef.current || !isHostRef.current) return;

    const interval = setInterval(() => {
      const engine = engineRef.current;
      const client = multiplayerRef.current;

      if (!engine || !client) return;
      if (client.state.gameState !== 'playing') return;

      const monsters = engine.chunks.monsters
        .filter(m => !m.dead)
        .map(m => ({
          id: m.id,
          species: m.species,
          tier: m.tier,
          x: m.x,
          y: m.y,
          hp: m.hp,
          maxHp: m.maxHp,
          facing: m.facing,
          aiState: m.aiState,
          vx: m.vx,
          vy: m.vy,
        }));

      if (monsters.length > 0) {
        client.syncMonsters(monsters as any);
      }
    }, 100);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const stormBearer = params.get('stormBearer') === '1';
    const worldParam = params.get('world');
    const initialWorld = worldParam ? parseWorldParam(worldParam) : undefined;
    const initialGender = parseGenderParam(params.get('gender'));
    const parsedSeed = Number(params.get('seed'));
    const seed =
      Number.isFinite(parsedSeed) && parsedSeed !== 0
        ? Math.trunc(parsedSeed)
        : undefined;
    const rawTx = params.get('tx');
    const rawTy = params.get('ty');
    const parsedTx = rawTx !== null ? Number(rawTx) : NaN;
    const parsedTy = rawTy !== null ? Number(rawTy) : NaN;
    const initialTile =
      params.get('eye') === '1'
        ? { x: EYE_OF_STORM_APPROACH_TILE_X, y: EYE_OF_STORM_APPROACH_TILE_Y }
        : Number.isFinite(parsedTx) && Number.isFinite(parsedTy)
        ? { x: Math.trunc(parsedTx), y: Math.trunc(parsedTy) }
        : undefined;

    const engine = new GameEngine(
      canvas,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onToggleCollection: () => {
          setCollectionOpen((prev) => !prev);
        },
        onLevelUpChoiceRequested: () => {
          setCollectionOpen(false);
          setLevelUpChoiceOpen(true);
        },
        onCloseLevelUpChoice: () => {
          setLevelUpChoiceOpen(false);
        },
      },
      {
        initialState: autostart ? 'playing' : 'title',
        initialWorld,
        initialGender,
        initialTile,
        seed,
        stormBearer,
      }
    );
    engineRef.current = engine;

    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      engine.resize(rect.width, rect.height);
    };

    handleResize();
    const observer = new ResizeObserver(handleResize);
    observer.observe(container);

    engine.start();

    return () => {
      observer.disconnect();
      engine.destroy();
      engineRef.current = null;
      cleanupRefs.current.forEach(fn => fn());
    };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.attachMinimapCanvas(
      hud.gameState === 'title' ? null : minimapCanvasRef.current
    );
  }, [hud.gameState]);

  useEffect(() => {
    engineRef.current?.setCollectionOpen(collectionOpen);
  }, [collectionOpen]);

  useEffect(() => {
    engineRef.current?.setLevelUpChoiceOpen(levelUpChoiceOpen);
  }, [levelUpChoiceOpen]);

  useEffect(() => {
    if (
      hud.gameState === 'playing' &&
      hud.pendingSkillChoices > 0 &&
      !autoPromptedOnEnterRef.current
    ) {
      autoPromptedOnEnterRef.current = true;
      setLevelUpChoiceOpen(true);
    } else if (hud.gameState !== 'playing' || hud.pendingSkillChoices <= 0) {
      autoPromptedOnEnterRef.current = false;
    }
  }, [hud.gameState, hud.pendingSkillChoices]);

  useEffect(() => {
    if (hud.gameState !== 'playing') {
      if (collectionOpen) setCollectionOpen(false);
      if (levelUpChoiceOpen) setLevelUpChoiceOpen(false);
    } else if (hud.pendingSkillChoices <= 0 && levelUpChoiceOpen) {
      setLevelUpChoiceOpen(false);
    }
  }, [hud.gameState, hud.pendingSkillChoices, collectionOpen, levelUpChoiceOpen]);

  // Handle multiplayer attack
  const handleAttack = useCallback((clientX?: number, clientY?: number) => {
    const engine = engineRef.current;
    if (!engine) return;

    engine.requestAttack(clientX, clientY);

    if (isMultiplayerRef.current && clientX !== undefined && clientY !== undefined) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect) {
        const worldX = (clientX - rect.left) / engine.camera.zoom + engine.camera.x;
        const worldY = (clientY - rect.top) / engine.camera.zoom + engine.camera.y;
        const dx = worldX - engine.player.x;
        const dy = worldY - (engine.player.y - 6);
        const angle = Math.atan2(dy, dx);
        multiplayerRef.current.attack(angle, engine.player.x, engine.player.y);
      }
    }
  }, []);

  // Handle multiplayer skill cast
  const handleCastSkill = useCallback((slotIdx: number) => {
    const engine = engineRef.current;
    if (!engine) return;

    const result = engine.castSkillSlot(slotIdx);

    if (isMultiplayerRef.current && result) {
      const skillId = engine.equippedSkills[slotIdx];
      if (skillId) {
        const angle = engine.player.facing === 'right' ? 0 :
                      engine.player.facing === 'left' ? Math.PI :
                      engine.player.facing === 'up' ? -Math.PI / 2 : Math.PI / 2;
        multiplayerRef.current.castSkill(skillId, angle, engine.player.x, engine.player.y);
      }
    }
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-[#14181f]"
    >
      <canvas
        ref={canvasRef}
        tabIndex={0}
        data-testid="game-canvas"
        aria-label="Bản đồ thế giới Four Seasons World"
        onPointerDown={(e) => {
          if (
            hud.gameState === 'playing' &&
            !collectionOpen &&
            !levelUpChoiceOpen &&
            e.button === 0
          ) {
            handleAttack(e.clientX, e.clientY);
          }
        }}
        className="pixel-canvas block h-full w-full outline-none"
      />

      {hud.gameState === 'title' && (
        <TitleScreen
          selectedGender={hud.gender}
          selectedWorld={hud.worldId}
          onSelectGender={(gender) => engineRef.current?.setGender(gender)}
          onSelectWorld={(worldId) => engineRef.current?.switchWorld(worldId)}
          onStart={() => engineRef.current?.startGame()}
        />
      )}

      {hud.gameState !== 'title' && (
        <GameHud
          hud={hud}
          minimapCanvasRef={minimapCanvasRef}
          onPause={() => engineRef.current?.pauseGame()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onAttack={handleAttack}
          onCastSkill={handleCastSkill}
          onOpenCollection={() => setCollectionOpen(true)}
          onOpenLevelUpChoice={() => {
            setCollectionOpen(false);
            setLevelUpChoiceOpen(true);
          }}
          onEnterGate={() => engineRef.current?.tryEnterNearbyGate()}
          onTouchVector={(x, y) => engineRef.current?.input.setTouchVector(x, y)}
        />
      )}

      {hud.gameState === 'playing' && collectionOpen && (
        <SkillCollectionModal
          hud={hud}
          onEquipSkill={(skillId, slotIdx) =>
            engineRef.current!.equipSkill(skillId, slotIdx)
          }
          onUnequipSkill={(slotIdx) =>
            engineRef.current!.unequipSkill(slotIdx)
          }
          onClose={() => {
            setCollectionOpen(false);
            canvasRef.current?.focus();
          }}
        />
      )}

      {hud.gameState === 'playing' &&
        levelUpChoiceOpen &&
        hud.pendingSkillChoices > 0 &&
        !collectionOpen && (
          <LevelUpChoiceModal
            hud={hud}
            onChooseRandom={() => engineRef.current?.claimRandomSkillChoice()}
            onUpgradeSkill={(skillId) =>
              engineRef.current?.claimSkillUpgradeChoice(skillId)
            }
            onClose={() => {
              setLevelUpChoiceOpen(false);
              canvasRef.current?.focus();
            }}
          />
        )}

      {hud.gameState === 'paused' && (
        <PauseModal
          worldId={hud.worldId}
          seed={hud.seed}
          onResume={() => engineRef.current?.resumeGame()}
          onApproachEyeOfStorm={() => engineRef.current?.approachEyeOfStorm()}
          onResetPosition={() => engineRef.current?.resetPlayerPosition()}
          onReturnToTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {hud.gameState === 'gameover' && (
        <GameOverModal
          hud={hud}
          onRespawn={() => engineRef.current?.respawnKeepProgress()}
          onResetProgress={() => engineRef.current?.restartRun()}
          onReturnToTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Multiplayer indicator */}
      {isMultiplayerRef.current && hud.gameState === 'playing' && (
        <div className="fixed top-4 right-4 z-20 flex items-center gap-2 px-3 py-1.5 bg-[#1e2430]/90 border border-[#4ecdc4]/50 rounded-lg backdrop-blur-sm">
          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
          <span className="text-xs font-mono text-[#4ecdc4]">
            {multiplayerRef.current.state.roomCode}
          </span>
          <span className="text-xs text-gray-400">
            {multiplayerRef.current.state.players.size + 1} người chơi
          </span>
        </div>
      )}
    </div>
  );
}