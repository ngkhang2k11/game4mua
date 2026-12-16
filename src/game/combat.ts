import { hasCollisionAt } from './collision';
import {
  PLAYER_ATTACK_COOLDOWN,
  PLAYER_ATTACK_RANGE,
  PLAYER_INVULN_DURATION,
} from './constants';
import { normalizeVector } from './math';
import {
  applyPowerPointsGain,
  computeCharacterStatsForLevel,
  computeMonsterPowerReward,
  syncPlayerEvolutionStats,
} from './progression';
import type {
  AttackSlashEffect,
  CameraState,
  CardinalDirection,
  FloatingDamageText,
  MonsterEntity,
  PlayerState,
  ProjectileEntity,
  WorldQueryProvider,
} from './types';

export interface CombatCallbacks {
  onHitConnect?: (
    killed: boolean,
    powerGained: number,
    killedMonster?: MonsterEntity
  ) => void;
  onLevelUp?: (newLevel: number, levelsGained: number) => void;
  onPlayerHurt?: (died: boolean) => void;
  onHitParticles?: (x: number, y: number, color: string, count: number) => void;
}

export function facingToAngle(facing: CardinalDirection): number {
  switch (facing) {
    case 'right':
      return 0;
    case 'down':
      return Math.PI * 0.5;
    case 'left':
      return Math.PI;
    case 'up':
      return -Math.PI * 0.5;
  }
}

export function getPlayerAttackDamage(player: PlayerState): number {
  const levelStats = computeCharacterStatsForLevel(player.level);
  const powerBonus = Math.floor(Math.pow(player.powerPoints, 0.35) * 0.35);
  return player.baseDamage + levelStats.attackBonus + powerBonus;
}

export function damagePlayer(
  player: PlayerState,
  rawDamage: number,
  sourceX: number,
  sourceY: number,
  camera: CameraState | null,
  fx: CombatFxPool | null,
  callbacks: CombatCallbacks = {}
): boolean {
  if (player.invulnTimer > 0 || player.hp <= 0) {
    return false;
  }

  const mitigatedDamage = Math.max(
    1,
    Math.round(rawDamage * (1 - player.defenseReduction))
  );

  player.combatTimer = 5.0;

  let hpDamage = mitigatedDamage;
  if (player.shieldHp > 0 && player.shieldTimer > 0) {
    const absorbed = Math.min(player.shieldHp, hpDamage);
    player.shieldHp -= absorbed;
    hpDamage -= absorbed;
    if (player.shieldHp <= 0) {
      player.shieldTimer = 0;
    }
    if (fx && absorbed > 0) {
      fx.spawnText(player.x, player.y - 30, `CHẮN -${absorbed}`, '#8de2ff');
    }
  }

  player.hp = Math.max(0, player.hp - hpDamage);
  player.invulnTimer = PLAYER_INVULN_DURATION;
  player.hitFlashTimer = 0.14;

  const away = normalizeVector(player.x - sourceX, player.y - sourceY);
  const kx = away.x === 0 && away.y === 0 ? 0 : away.x;
  const ky = away.x === 0 && away.y === 0 ? 1 : away.y;
  player.knockbackVx = kx * 185;
  player.knockbackVy = ky * 185;

  if (camera) {
    camera.shakeTrauma = Math.min(1, camera.shakeTrauma + 0.42);
  }
  if (fx && hpDamage > 0) {
    fx.spawnText(player.x, player.y - 24, `-${hpDamage}`, '#ff5c6c');
  }
  callbacks.onHitParticles?.(player.x, player.y - 8, '#ff5c6c', 10);
  callbacks.onPlayerHurt?.(player.hp <= 0);

  return true;
}

export function applyDamageToMonster(
  player: PlayerState,
  m: MonsterEntity,
  damage: number,
  pushDirX: number,
  pushDirY: number,
  knockbackForce: number,
  fx: CombatFxPool | null,
  callbacks: CombatCallbacks = {},
  options: {
    textColor?: string;
    particleColor?: string;
    slowPct?: number;
    slowDuration?: number;
    stunDuration?: number;
  } = {}
): { killed: boolean; levelsGained: number; actualDamage: number } {
  if (m.dead || m.rewardClaimed) {
    return { killed: false, levelsGained: 0, actualDamage: 0 };
  }

  const safeDamage = Math.max(1, Math.round(damage));
  const actualDamage = Math.min(m.hp, safeDamage);
  m.hp = Math.max(0, m.hp - safeDamage);
  m.hitFlashTimer = 0.09;
  player.combatTimer = 5.0;

  if (options.slowPct && options.slowDuration) {
    m.slowPct = Math.max(m.slowPct, options.slowPct);
    m.slowTimer = Math.max(m.slowTimer, options.slowDuration);
  }
  if (options.stunDuration && m.tierRank < 7) {
    const stunScale = m.tierRank >= 5 ? 0.5 : 1;
    m.stunTimer = Math.max(m.stunTimer, options.stunDuration * stunScale);
  }

  if (knockbackForce !== 0) {
    const poiseFactor =
      m.tierRank >= 5 &&
      (m.aiState === 'skill_windup' ||
        m.aiState === 'heal' ||
        m.aiState === 'teleport_out' ||
        m.aiState === 'teleport_in')
        ? 0.15
        : 1 - m.knockbackResist;
    m.knockbackVx = pushDirX * knockbackForce * poiseFactor;
    m.knockbackVy = pushDirY * knockbackForce * poiseFactor;
  }

  if (fx) {
    fx.spawnText(
      m.x,
      m.y - m.spriteSize * 0.8,
      `-${safeDamage}`,
      options.textColor ?? '#ffe896'
    );
  }
  callbacks.onHitParticles?.(
    m.x,
    m.y - 8,
    options.particleColor ?? '#fff2b8',
    8
  );

  if (m.hp <= 0 && !m.rewardClaimed) {
    m.dead = true;
    m.rewardClaimed = true;
    m.koTimer = 0.34;

    const effectiveReward = computeMonsterPowerReward(
      m.powerReward,
      m.tier,
      player.level
    );
    const award = applyPowerPointsGain(
      {
        level: player.level,
        levelPoints: player.levelPoints,
        totalPowerPoints: player.powerPoints,
      },
      effectiveReward
    );

    player.level = award.next.level;
    player.levelPoints = award.next.levelPoints;
    player.powerPoints = award.next.totalPowerPoints;
    player.kills += 1;

    if (fx) {
      fx.spawnText(
        m.x,
        m.y - m.spriteSize - 8,
        `+${effectiveReward} SM`,
        '#7cf29c'
      );
    }
    callbacks.onHitParticles?.(m.x, m.y - 10, '#7cf29c', 14);
    callbacks.onHitConnect?.(true, effectiveReward, m);

    if (award.levelsGained > 0) {
      syncPlayerEvolutionStats(player, true, player.skillSlotCapacity >= 6);
      player.levelUpEffectTimer = 1.35;
      if (fx) {
        fx.spawnText(
          player.x,
          player.y - 36,
          `THĂNG CẤP ${player.level}!`,
          '#ffd859'
        );
      }
      callbacks.onHitParticles?.(player.x, player.y - 12, '#ffd859', 22);
      callbacks.onLevelUp?.(player.level, award.levelsGained);
    }

    return {
      killed: true,
      levelsGained: award.levelsGained,
      actualDamage,
    };
  }

  if (m.hp > 0) {
    if (m.aiState === 'idle' || m.aiState === 'patrol' || m.aiState === 'return') {
      m.aiState = 'chase';
    }
    callbacks.onHitConnect?.(false, 0);
  }

  return { killed: false, levelsGained: 0, actualDamage };
}

export function executePlayerNormalAttack(
  player: PlayerState,
  monsters: MonsterEntity[],
  aimAngle: number,
  camera: CameraState | null,
  fx: CombatFxPool | null,
  callbacks: CombatCallbacks = {}
): { hitCount: number; hitstop: number; levelsGained: number } {
  player.attackCooldown = PLAYER_ATTACK_COOLDOWN;
  player.attackBufferTimer = 0;

  if (fx) {
    fx.triggerSlash(
      player.x,
      player.y - 6,
      aimAngle,
      PLAYER_ATTACK_RANGE
    );
  }

  const dmg = getPlayerAttackDamage(player);
  const aimX = Math.cos(aimAngle);
  const aimY = Math.sin(aimAngle);

  let hitCount = 0;
  let anyKilled = false;
  let totalLevelsGained = 0;

  for (let i = 0; i < monsters.length; i++) {
    const m = monsters[i];
    if (m.dead) continue;

    const dx = m.x - player.x;
    const dy = m.y - player.y;
    const dist = Math.hypot(dx, dy);
    const effectiveRange = PLAYER_ATTACK_RANGE + m.hitboxWidth * 0.5;

    if (dist > effectiveRange) continue;

    if (dist > 18) {
      const nx = dx / dist;
      const ny = dy / dist;
      const dot = nx * aimX + ny * aimY;
      if (dot < 0.28) continue;
    }

    hitCount++;
    player.combatTimer = 5.0;
    m.hp = Math.max(0, m.hp - dmg);
    m.hitFlashTimer = 0.09;

    const push = normalizeVector(dx, dy);
    const poiseFactor =
      m.tierRank >= 5 &&
      (m.aiState === 'skill_windup' ||
        m.aiState === 'heal' ||
        m.aiState === 'teleport_out' ||
        m.aiState === 'teleport_in')
        ? 0.15
        : 1 - m.knockbackResist;
    m.knockbackVx = (push.x || aimX) * 165 * poiseFactor;
    m.knockbackVy = (push.y || aimY) * 165 * poiseFactor;

    if (fx) {
      fx.spawnText(m.x, m.y - m.spriteSize * 0.8, `-${dmg}`, '#ffe896');
    }
    callbacks.onHitParticles?.(m.x, m.y - 8, '#fff2b8', 8);

    if (m.hp <= 0 && !m.rewardClaimed) {
      m.dead = true;
      m.rewardClaimed = true;
      m.koTimer = 0.34;
      anyKilled = true;

      const effectiveReward = computeMonsterPowerReward(
        m.powerReward,
        m.tier,
        player.level
      );
      const award = applyPowerPointsGain(
        {
          level: player.level,
          levelPoints: player.levelPoints,
          totalPowerPoints: player.powerPoints,
        },
        effectiveReward
      );

      player.level = award.next.level;
      player.levelPoints = award.next.levelPoints;
      player.powerPoints = award.next.totalPowerPoints;
      player.kills += 1;

      if (fx) {
        fx.spawnText(
          m.x,
          m.y - m.spriteSize - 8,
          `+${effectiveReward} SM`,
          '#7cf29c'
        );
      }
      callbacks.onHitParticles?.(m.x, m.y - 10, '#7cf29c', 14);
      callbacks.onHitConnect?.(true, effectiveReward, m);

      if (award.levelsGained > 0) {
        totalLevelsGained += award.levelsGained;
        syncPlayerEvolutionStats(player, true, player.skillSlotCapacity >= 6);
        player.levelUpEffectTimer = 1.35;
        if (fx) {
          fx.spawnText(
            player.x,
            player.y - 36,
            `THĂNG CẤP ${player.level}!`,
            '#ffd859'
          );
        }
        callbacks.onHitParticles?.(player.x, player.y - 12, '#ffd859', 22);
        callbacks.onLevelUp?.(player.level, award.levelsGained);
      }
    } else if (m.hp > 0) {
      if (m.aiState === 'idle' || m.aiState === 'patrol' || m.aiState === 'return') {
        m.aiState = 'chase';
      }
      callbacks.onHitConnect?.(false, 0);
    }
  }

  if (hitCount > 0 && camera) {
    camera.shakeTrauma = Math.min(1, camera.shakeTrauma + (anyKilled ? 0.32 : 0.18));
  }

  return {
    hitCount,
    hitstop: hitCount > 0 ? (anyKilled ? 0.055 : 0.035) : 0,
    levelsGained: totalLevelsGained,
  };
}

const PROJECTILE_POOL_SIZE = 48;
const TEXT_POOL_SIZE = 32;

/**
 * Zero-GC pooled combat projectiles, slash sweep, and floating damage text.
 */
export class CombatFxPool {
  readonly projectiles: ProjectileEntity[];
  readonly texts: FloatingDamageText[];
  readonly slash: AttackSlashEffect = {
    active: false,
    x: 0,
    y: 0,
    angle: 0,
    radius: PLAYER_ATTACK_RANGE,
    timer: 0,
    duration: 0.16,
  };

  private projCursor = 0;
  private textCursor = 0;

  constructor() {
    this.projectiles = Array.from({ length: PROJECTILE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 5,
      damage: 0,
      life: 0,
      color: '#ffffff',
    }));

    this.texts = Array.from({ length: TEXT_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -28,
      life: 0,
      maxLife: 0.75,
      text: '',
      color: '#ffffff',
    }));
  }

  clear(): void {
    for (let i = 0; i < PROJECTILE_POOL_SIZE; i++) {
      this.projectiles[i].active = false;
    }
    for (let i = 0; i < TEXT_POOL_SIZE; i++) {
      this.texts[i].active = false;
    }
    this.slash.active = false;
  }

  triggerSlash(x: number, y: number, angle: number, radius: number): void {
    this.slash.active = true;
    this.slash.x = x;
    this.slash.y = y;
    this.slash.angle = angle;
    this.slash.radius = radius;
    this.slash.timer = this.slash.duration;
  }

  spawnProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    damage: number,
    color: string,
    radius = 5
  ): void {
    const p = this.projectiles[this.projCursor];
    this.projCursor = (this.projCursor + 1) % PROJECTILE_POOL_SIZE;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.radius = radius;
    p.damage = damage;
    p.life = 2.4;
    p.color = color;
  }

  spawnText(x: number, y: number, text: string, color: string): void {
    const t = this.texts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % TEXT_POOL_SIZE;
    t.active = true;
    t.x = x;
    t.y = y;
    t.vy = -28;
    t.maxLife = 0.75;
    t.life = t.maxLife;
    t.text = text;
    t.color = color;
  }

  update(
    dt: number,
    player: PlayerState,
    world: WorldQueryProvider,
    camera: CameraState | null,
    callbacks: CombatCallbacks
  ): void {
    if (this.slash.active) {
      this.slash.timer -= dt;
      this.slash.x = player.x;
      this.slash.y = player.y - 6;
      if (this.slash.timer <= 0) {
        this.slash.active = false;
      }
    }

    for (let i = 0; i < TEXT_POOL_SIZE; i++) {
      const t = this.texts[i];
      if (!t.active) continue;
      t.life -= dt;
      t.y += t.vy * dt;
      if (t.life <= 0) t.active = false;
    }

    for (let i = 0; i < PROJECTILE_POOL_SIZE; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      // Check solid obstacle impact
      if (
        hasCollisionAt(
          { x: p.x - 3, y: p.y - 3, width: 6, height: 6 },
          world
        )
      ) {
        p.active = false;
        callbacks.onHitParticles?.(p.x, p.y, p.color, 4);
        continue;
      }

      // Check player hit
      if (Math.hypot(p.x - player.x, p.y - (player.y - 4)) <= p.radius + 9) {
        p.active = false;
        damagePlayer(player, p.damage, p.x, p.y, camera, this, callbacks);
      }
    }
  }
}
