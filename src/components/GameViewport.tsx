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
import type { HudSnapshot, SeasonWorldId } from '../game/types';
import { GameHud } from './GameHud';
import { GameOverModal } from './GameOverModal';
import { PauseModal } from './PauseModal';
import { TitleScreen } from './TitleScreen';

function parseWorldParam(raw: string | null): SeasonWorldId {
  if (raw && (WORLD_ORDER as readonly string[]).includes(raw)) {
    return raw as SeasonWorldId;
  }
  return 'spring';
}

const INITIAL_HUD: HudSnapshot = {
  gameState: 'title',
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
  kills: 0,
  muted: false,
};

export function GameViewport() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const worldParam = params.get('world');
    const initialWorld = worldParam ? parseWorldParam(worldParam) : undefined;
    const parsedSeed = Number(params.get('seed'));
    const seed =
      Number.isFinite(parsedSeed) && parsedSeed !== 0
        ? Math.trunc(parsedSeed)
        : undefined;

    const engine = new GameEngine(
      canvas,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
      },
      {
        initialState: autostart ? 'playing' : 'title',
        initialWorld,
        seed,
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
          if (hud.gameState === 'playing' && e.button === 0) {
            engineRef.current?.requestAttack(e.clientX, e.clientY);
          }
        }}
        className="pixel-canvas block h-full w-full outline-none"
      />

      {hud.gameState === 'title' && (
        <TitleScreen
          selectedWorld={hud.worldId}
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
          onSwitchWorld={(worldId) => engineRef.current?.switchWorld(worldId)}
          onTouchVector={(x, y) => engineRef.current?.input.setTouchVector(x, y)}
        />
      )}

      {hud.gameState === 'paused' && (
        <PauseModal
          worldId={hud.worldId}
          seed={hud.seed}
          onResume={() => engineRef.current?.resumeGame()}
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
