import { moveWithCollision } from './collision';
import {
  PLAYER_BASE_DAMAGE,
  PLAYER_HITBOX_HEIGHT,
  PLAYER_HITBOX_WIDTH,
  PLAYER_MAX_HP,
  PLAYER_SPEED,
  PLAYER_SPRITE_HEIGHT,
  PLAYER_SPRITE_WIDTH,
} from './constants';
import { normalizeVector } from './math';
import type {
  CardinalDirection,
  PlayerGender,
  PlayerState,
  Vector2,
  WorldQueryProvider,
} from './types';

export function createPlayer(
  spawn: Vector2,
  gender: PlayerGender = 'male'
): PlayerState {
  return {
    gender,
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    speed: PLAYER_SPEED,
    facing: 'down',
    isMoving: false,
    walkPhase: 0,
    spriteWidth: PLAYER_SPRITE_WIDTH,
    spriteHeight: PLAYER_SPRITE_HEIGHT,
    hitboxWidth: PLAYER_HITBOX_WIDTH,
    hitboxHeight: PLAYER_HITBOX_HEIGHT,
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    baseDamage: PLAYER_BASE_DAMAGE,
    level: 1,
    levelPoints: 0,
    powerPoints: 0,
    kills: 0,
    defenseReduction: 0,
    evolutionStage: 0,
    evolutionLabel: 'Tân Binh',
    skillPowerBonus: 1,
    skillSlotCapacity: 4,
    levelUpEffectTimer: 0,
    invulnTimer: 0,
    hitFlashTimer: 0,
    attackCooldown: 0,
    attackBufferTimer: 0,
    shieldHp: 0,
    shieldTimer: 0,
    speedBuffPct: 0,
    speedBuffTimer: 0,
    combatTimer: 0,
    knockbackVx: 0,
    knockbackVy: 0,
  };
}

export function resolveFacingDirection(
  ix: number,
  iy: number,
  current: CardinalDirection
): CardinalDirection {
  if (ix === 0 && iy === 0) return current;
  if (Math.abs(ix) > Math.abs(iy)) {
    return ix < 0 ? 'left' : 'right';
  }
  if (Math.abs(iy) > Math.abs(ix)) {
    return iy < 0 ? 'up' : 'down';
  }
  if (current === 'left' && ix < 0) return 'left';
  if (current === 'right' && ix > 0) return 'right';
  return iy < 0 ? 'up' : 'down';
}

export function updatePlayer(
  player: PlayerState,
  inputX: number,
  inputY: number,
  dt: number,
  world: WorldQueryProvider
): void {
  if (player.invulnTimer > 0) {
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  }
  if (player.hitFlashTimer > 0) {
    player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
  }
  if (player.levelUpEffectTimer > 0) {
    player.levelUpEffectTimer = Math.max(0, player.levelUpEffectTimer - dt);
  }
  if (player.attackCooldown > 0) {
    player.attackCooldown = Math.max(0, player.attackCooldown - dt);
  }
  if (player.attackBufferTimer > 0) {
    player.attackBufferTimer = Math.max(0, player.attackBufferTimer - dt);
  }
  if (player.shieldTimer > 0) {
    player.shieldTimer = Math.max(0, player.shieldTimer - dt);
    if (player.shieldTimer <= 0) {
      player.shieldHp = 0;
    }
  }
  if (player.speedBuffTimer > 0) {
    player.speedBuffTimer = Math.max(0, player.speedBuffTimer - dt);
    if (player.speedBuffTimer <= 0) {
      player.speedBuffPct = 0;
    }
  }
  if (player.combatTimer > 0) {
    player.combatTimer = Math.max(0, player.combatTimer - dt);
  }

  // Apply knockback safely
  if (Math.hypot(player.knockbackVx, player.knockbackVy) > 2) {
    const kb = moveWithCollision(
      player.x,
      player.y,
      player.hitboxWidth,
      player.hitboxHeight,
      player.knockbackVx * dt,
      player.knockbackVy * dt,
      world,
      false
    );
    player.x = kb.x;
    player.y = kb.y;
    const decay = Math.exp(-12 * dt);
    player.knockbackVx *= decay;
    player.knockbackVy *= decay;
  } else {
    player.knockbackVx = 0;
    player.knockbackVy = 0;
  }

  const dir = normalizeVector(inputX, inputY);
  const moving = dir.x !== 0 || dir.y !== 0;

  const effectiveSpeed = player.speed * (1 + Math.max(0, player.speedBuffPct));
  player.vx = dir.x * effectiveSpeed;
  player.vy = dir.y * effectiveSpeed;
  player.isMoving = moving;

  if (!moving) {
    player.walkPhase = 0;
    return;
  }

  player.facing = resolveFacingDirection(dir.x, dir.y, player.facing);

  const prevX = player.x;
  const prevY = player.y;

  const nextPos = moveWithCollision(
    player.x,
    player.y,
    player.hitboxWidth,
    player.hitboxHeight,
    player.vx * dt,
    player.vy * dt,
    world,
    false
  );

  player.x = nextPos.x;
  player.y = nextPos.y;

  const movedDist = Math.hypot(player.x - prevX, player.y - prevY);
  if (movedDist > 0.01) {
    player.walkPhase = (player.walkPhase + movedDist * 0.16) % (Math.PI * 2);
  } else {
    player.walkPhase = 0;
  }
}
