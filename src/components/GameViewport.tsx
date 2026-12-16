import { useEffect, useRef, useState } from 'react';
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
import type { HudSnapshot, PlayerGender, SeasonWorldId } from '../game/types';
import { GameHud } from './GameHud';
import { GameOverModal } from './GameOverModal';
import { LevelUpChoiceModal } from './LevelUpChoiceModal';
import { PauseModal } from './PauseModal';
import { SkillCollectionModal } from './SkillCollectionModal';
import { TitleScreen } from './TitleScreen';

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

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [levelUpChoiceOpen, setLevelUpChoiceOpen] = useState(false);
  const autoPromptedOnEnterRef = useRef(false);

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
            engineRef.current?.requestAttack(e.clientX, e.clientY);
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
          onAttack={() => engineRef.current?.requestAttack()}
          onCastSkill={(slotIdx) => engineRef.current?.castSkillSlot(slotIdx)}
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
    </div>
  );
}
