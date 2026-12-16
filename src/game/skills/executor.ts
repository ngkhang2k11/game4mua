import { hasCollisionAt, makeCenterHitbox, moveWithCollision } from '../collision';
import {
  applyDamageToMonster,
  getPlayerAttackDamage,
  type CombatCallbacks,
  type CombatFxPool,
} from '../combat';
import { normalizeVector } from '../math';
import type {
  CameraState,
  MonsterEntity,
  PlayerState,
  Rect,
  WorldQueryProvider,
} from '../types';
import type { SkillDefinition, SkillSeasonId } from './types';
import { getEffectiveSkillDefinition } from './upgrades';

export interface ActiveSkillProjectile {
  active: boolean;
  skillId: string;
  season: SkillSeasonId;
  shapeId: string;
  primaryColor: string;
  secondaryColor: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  pierceLeft: number;
  knockbackForce: number;
  slowPct: number;
  slowDuration: number;
  lifestealRatio: number;
  hitIds: Set<string>;
}

export interface ActiveSkillZone {
  active: boolean;
  skillId: string;
  season: SkillSeasonId;
  shapeId: string;
  primaryColor: string;
  secondaryColor: string;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  tickInterval: number;
  tickAccumulator: number;
  damagePerTick: number;
  knockbackForce: number;
  slowPct: number;
  slowDuration: number;
  stunDuration: number;
  healRatio: number;
  lifestealRatio: number;
}

export interface ActiveSkillWave {
  active: boolean;
  kind: 'nova' | 'cone' | 'beam' | 'blink';
  season: SkillSeasonId;
  shapeId: string;
  primaryColor: string;
  secondaryColor: string;
  x: number;
  y: number;
  endX: number;
  endY: number;
  angle: number;
  spread: number;
  radius: number;
  timer: number;
  duration: number;
}

export interface ActiveSkillChain {
  active: boolean;
  season: SkillSeasonId;
  shapeId: string;
  primaryColor: string;
  secondaryColor: string;
  points: { x: number; y: number }[];
  timer: number;
  duration: number;
}

export interface ActiveOrbitSet {
  active: boolean;
  skillId: string;
  season: SkillSeasonId;
  shapeId: string;
  primaryColor: string;
  secondaryColor: string;
  orbitCount: number;
  radius: number;
  angle: number;
  angularSpeed: number;
  life: number;
  maxLife: number;
  damage: number;
  knockbackForce: number;
  slowPct: number;
  slowDuration: number;
  lifestealRatio: number;
  hitTimers: Map<string, number>;
}

export interface ActiveDashTrail {
  active: boolean;
  season: SkillSeasonId;
  shapeId: string;
  primaryColor: string;
  secondaryColor: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  timer: number;
  duration: number;
}

export interface ActiveRecallPortal {
  active: boolean;
  skillId: string;
  season: SkillSeasonId;
  shapeId: string;
  primaryColor: string;
  secondaryColor: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export interface ActiveIceWall {
  active: boolean;
  skillId: string;
  season: SkillSeasonId;
  shapeId: string;
  primaryColor: string;
  secondaryColor: string;
  x: number;
  y: number;
  width: number;
  height: number;
  life: number;
  maxLife: number;
  slowPct: number;
  slowDuration: number;
}

export interface PartyMemberTarget {
  playerId: string;
  x: number;
  y: number;
}

export interface SkillExecutionOptions {
  partyMembers?: PartyMemberTarget[];
  skillLevel?: number;
}

export interface SkillExecutionResult {
  hitCount: number;
  hitstop: number;
  cooldownOverride?: number;
  portalPhase?: 'placed' | 'recalled';
  teleportedPartyIds?: string[];
}

const PROJ_CAP = 48;
const ZONE_CAP = 12;
const WAVE_CAP = 16;
const CHAIN_CAP = 8;
const ORBIT_CAP = 4;
const DASH_CAP = 8;
const PORTAL_CAP = 4;
const WALL_CAP = 16;

function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
}

function normalizeAngleDelta(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function applyLifestealHeal(
  player: PlayerState,
  dealtDamage: number,
  lifestealRatio: number,
  combatFx: CombatFxPool | null
): void {
  if (lifestealRatio <= 0 || dealtDamage <= 0) return;
  const heal = Math.max(1, Math.round(dealtDamage * lifestealRatio));
  const before = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + heal);
  const gained = Math.round(player.hp - before);
  if (gained > 0 && combatFx) {
    combatFx.spawnText(player.x, player.y - 26, `+${gained} HP`, '#7cf29c');
  }
}

/**
 * Pure skill runtime & combat execution engine.
 * Keeps pools pre-allocated (zero-GC during 60fps gameplay) and works headlessly in unit tests.
 */
export class SkillRuntimePool {
  readonly projectiles: ActiveSkillProjectile[];
  readonly zones: ActiveSkillZone[];
  readonly waves: ActiveSkillWave[];
  readonly chains: ActiveSkillChain[];
  readonly orbits: ActiveOrbitSet[];
  readonly dashes: ActiveDashTrail[];
  readonly recallPortals: ActiveRecallPortal[];
  readonly walls: ActiveIceWall[];

  private projCursor = 0;
  private zoneCursor = 0;
  private waveCursor = 0;
  private chainCursor = 0;
  private orbitCursor = 0;
  private dashCursor = 0;
  private portalCursor = 0;
  private wallCursor = 0;

  constructor() {
    this.projectiles = Array.from({ length: PROJ_CAP }, () => ({
      active: false,
      skillId: '',
      season: 'spring' as SkillSeasonId,
      shapeId: '',
      primaryColor: '#ffffff',
      secondaryColor: '#ffffff',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 6,
      damage: 0,
      life: 0,
      maxLife: 1,
      pierceLeft: 0,
      knockbackForce: 0,
      slowPct: 0,
      slowDuration: 0,
      lifestealRatio: 0,
      hitIds: new Set<string>(),
    }));

    this.zones = Array.from({ length: ZONE_CAP }, () => ({
      active: false,
      skillId: '',
      season: 'spring' as SkillSeasonId,
      shapeId: '',
      primaryColor: '#ffffff',
      secondaryColor: '#ffffff',
      x: 0,
      y: 0,
      radius: 48,
      life: 0,
      maxLife: 1,
      tickInterval: 0.5,
      tickAccumulator: 0,
      damagePerTick: 0,
      knockbackForce: 0,
      slowPct: 0,
      slowDuration: 0,
      stunDuration: 0,
      healRatio: 0,
      lifestealRatio: 0,
    }));

    this.waves = Array.from({ length: WAVE_CAP }, () => ({
      active: false,
      kind: 'nova',
      season: 'spring' as SkillSeasonId,
      shapeId: '',
      primaryColor: '#ffffff',
      secondaryColor: '#ffffff',
      x: 0,
      y: 0,
      endX: 0,
      endY: 0,
      angle: 0,
      spread: 1,
      radius: 60,
      timer: 0,
      duration: 0.3,
    }));

    this.chains = Array.from({ length: CHAIN_CAP }, () => ({
      active: false,
      season: 'spring' as SkillSeasonId,
      shapeId: '',
      primaryColor: '#ffffff',
      secondaryColor: '#ffffff',
      points: [],
      timer: 0,
      duration: 0.28,
    }));

    this.orbits = Array.from({ length: ORBIT_CAP }, () => ({
      active: false,
      skillId: '',
      season: 'spring' as SkillSeasonId,
      shapeId: '',
      primaryColor: '#ffffff',
      secondaryColor: '#ffffff',
      orbitCount: 4,
      radius: 52,
      angle: 0,
      angularSpeed: 4.5,
      life: 0,
      maxLife: 4,
      damage: 10,
      knockbackForce: 80,
      slowPct: 0,
      slowDuration: 0,
      lifestealRatio: 0,
      hitTimers: new Map<string, number>(),
    }));

    this.dashes = Array.from({ length: DASH_CAP }, () => ({
      active: false,
      season: 'spring' as SkillSeasonId,
      shapeId: '',
      primaryColor: '#ffffff',
      secondaryColor: '#ffffff',
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
      timer: 0,
      duration: 0.28,
    }));

    this.recallPortals = Array.from({ length: PORTAL_CAP }, () => ({
      active: false,
      skillId: '',
      season: 'autumn' as SkillSeasonId,
      shapeId: '',
      primaryColor: '#f28c38',
      secondaryColor: '#ffe08a',
      x: 0,
      y: 0,
      life: 0,
      maxLife: 18,
    }));

    this.walls = Array.from({ length: WALL_CAP }, () => ({
      active: false,
      skillId: '',
      season: 'winter' as SkillSeasonId,
      shapeId: '',
      primaryColor: '#7fd4ff',
      secondaryColor: '#ffffff',
      x: 0,
      y: 0,
      width: 28,
      height: 28,
      life: 0,
      maxLife: 6,
      slowPct: 0.6,
      slowDuration: 2,
    }));
  }

  clear(): void {
    for (const p of this.projectiles) p.active = false;
    for (const z of this.zones) z.active = false;
    for (const w of this.waves) w.active = false;
    for (const c of this.chains) c.active = false;
    for (const o of this.orbits) o.active = false;
    for (const d of this.dashes) d.active = false;
    for (const rp of this.recallPortals) rp.active = false;
    for (const wall of this.walls) wall.active = false;
  }

  queryDynamicObstacles(rect: Rect, out: Rect[]): void {
    for (let i = 0; i < WALL_CAP; i++) {
      const w = this.walls[i];
      if (!w.active) continue;
      const wx = w.x - w.width * 0.5;
      const wy = w.y - w.height * 0.5;
      if (
        wx < rect.x + rect.width &&
        wx + w.width > rect.x &&
        wy < rect.y + rect.height &&
        wy + w.height > rect.y
      ) {
        out.push({ x: wx, y: wy, width: w.width, height: w.height });
      }
    }
  }

  hasActiveRecallPortal(skillId: string): boolean {
    return this.recallPortals.some((p) => p.active && p.skillId === skillId);
  }

  private computeSkillDamage(player: PlayerState, skill: SkillDefinition): number {
    const baseAtk = getPlayerAttackDamage(player);
    return Math.max(
      1,
      Math.round(baseAtk * skill.effect.damageScale * player.skillPowerBonus)
    );
  }

  executeSkill(
    rawSkill: SkillDefinition,
    player: PlayerState,
    aimAngle: number,
    monsters: MonsterEntity[],
    world: WorldQueryProvider,
    camera: CameraState | null,
    combatFx: CombatFxPool | null,
    callbacks: CombatCallbacks = {},
    options: SkillExecutionOptions = {}
  ): SkillExecutionResult {
    const skill = getEffectiveSkillDefinition(rawSkill, options.skillLevel ?? 1);
    const dmg = this.computeSkillDamage(player, skill);
    const dirX = Math.cos(aimAngle);
    const dirY = Math.sin(aimAngle);
    let hitCount = 0;
    let totalDamageDealt = 0;
    let anyKilled = false;
    let cooldownOverride: number | undefined;
    let portalPhase: 'placed' | 'recalled' | undefined;
    let teleportedPartyIds: string[] | undefined;

    const recordHit = (res: { killed: boolean; actualDamage: number }) => {
      if (res.actualDamage > 0) {
        hitCount++;
        totalDamageDealt += res.actualDamage;
      }
      if (res.killed) anyKilled = true;
    };

    switch (skill.delivery) {
      case 'projectile_burst': {
        const count = Math.max(1, skill.effect.projectileCount ?? 3);
        const spread = skill.effect.angleSpread ?? 0.6;
        const speed = skill.effect.projectileSpeed ?? 260;
        const maxLife = Math.max(0.35, skill.effect.range / speed);

        for (let i = 0; i < count; i++) {
          const t = count === 1 ? 0 : i / (count - 1) - 0.5;
          const ang = aimAngle + t * spread;
          const p = this.projectiles[this.projCursor];
          this.projCursor = (this.projCursor + 1) % PROJ_CAP;
          p.active = true;
          p.skillId = skill.id;
          p.season = skill.season;
          p.shapeId = skill.visual.shapeId;
          p.primaryColor = skill.visual.primaryColor;
          p.secondaryColor = skill.visual.secondaryColor;
          p.x = player.x + Math.cos(ang) * 12;
          p.y = player.y - 6 + Math.sin(ang) * 12;
          p.vx = Math.cos(ang) * speed;
          p.vy = Math.sin(ang) * speed;
          p.radius = 7;
          p.damage = dmg;
          p.life = maxLife;
          p.maxLife = maxLife;
          p.pierceLeft = skill.effect.pierceCount ?? 0;
          p.knockbackForce = skill.effect.knockbackForce ?? 70;
          p.slowPct = skill.effect.slowPct ?? 0;
          p.slowDuration = skill.effect.slowDuration ?? 0;
          p.lifestealRatio = skill.effect.lifestealRatio ?? 0;
          p.hitIds.clear();
        }
        callbacks.onHitParticles?.(
          player.x + dirX * 14,
          player.y - 6 + dirY * 14,
          skill.visual.primaryColor,
          8
        );
        break;
      }

      case 'cone_sweep': {
        const spread = skill.effect.angleSpread ?? 1.2;
        const range = skill.effect.range;
        this.spawnWave({
          kind: 'cone',
          season: skill.season,
          shapeId: skill.visual.shapeId,
          primaryColor: skill.visual.primaryColor,
          secondaryColor: skill.visual.secondaryColor,
          x: player.x,
          y: player.y - 6,
          endX: player.x + dirX * range,
          endY: player.y - 6 + dirY * range,
          angle: aimAngle,
          spread,
          radius: range,
          duration: 0.26,
        });

        for (let i = 0; i < monsters.length; i++) {
          const m = monsters[i];
          if (m.dead) continue;
          const dx = m.x - player.x;
          const dy = m.y - player.y;
          const dist = Math.hypot(dx, dy);
          if (dist > range + m.hitboxWidth * 0.5) continue;
          const angToM = Math.atan2(dy, dx);
          if (dist > 14 && normalizeAngleDelta(angToM, aimAngle) > spread * 0.55) {
            continue;
          }
          const push = normalizeVector(dx, dy);
          const res = applyDamageToMonster(
            player,
            m,
            dmg,
            push.x || dirX,
            push.y || dirY,
            skill.effect.knockbackForce ?? 130,
            combatFx,
            callbacks,
            {
              textColor: skill.visual.primaryColor,
              particleColor: skill.visual.primaryColor,
              slowPct: skill.effect.slowPct,
              slowDuration: skill.effect.slowDuration,
              stunDuration: skill.effect.stunDuration,
            }
          );
          recordHit(res);
        }
        applyLifestealHeal(
          player,
          totalDamageDealt,
          skill.effect.lifestealRatio ?? 0,
          combatFx
        );
        break;
      }

      case 'beam_line': {
        const range = skill.effect.range;
        const beamRadius = skill.effect.radius ?? 22;
        const endX = player.x + dirX * range;
        const endY = player.y - 6 + dirY * range;

        this.spawnWave({
          kind: 'beam',
          season: skill.season,
          shapeId: skill.visual.shapeId,
          primaryColor: skill.visual.primaryColor,
          secondaryColor: skill.visual.secondaryColor,
          x: player.x,
          y: player.y - 6,
          endX,
          endY,
          angle: aimAngle,
          spread: beamRadius,
          radius: range,
          duration: 0.3,
        });

        for (let i = 0; i < monsters.length; i++) {
          const m = monsters[i];
          if (m.dead) continue;
          const distToBeam = pointToSegmentDist(
            m.x,
            m.y - 4,
            player.x,
            player.y - 6,
            endX,
            endY
          );
          if (distToBeam <= beamRadius + m.hitboxWidth * 0.5) {
            const res = applyDamageToMonster(
              player,
              m,
              dmg,
              dirX,
              dirY,
              skill.effect.knockbackForce ?? 150,
              combatFx,
              callbacks,
              {
                textColor: skill.visual.primaryColor,
                particleColor: skill.visual.secondaryColor,
                slowPct: skill.effect.slowPct,
                slowDuration: skill.effect.slowDuration,
                stunDuration: skill.effect.stunDuration,
              }
            );
            recordHit(res);
          }
        }
        applyLifestealHeal(
          player,
          totalDamageDealt,
          skill.effect.lifestealRatio ?? 0,
          combatFx
        );
        break;
      }

      case 'nova_aoe': {
        const radius = skill.effect.radius ?? skill.effect.range;
        this.spawnWave({
          kind: 'nova',
          season: skill.season,
          shapeId: skill.visual.shapeId,
          primaryColor: skill.visual.primaryColor,
          secondaryColor: skill.visual.secondaryColor,
          x: player.x,
          y: player.y - 4,
          endX: player.x,
          endY: player.y - 4,
          angle: aimAngle,
          spread: Math.PI * 2,
          radius,
          duration: 0.34,
        });

        for (let i = 0; i < monsters.length; i++) {
          const m = monsters[i];
          if (m.dead) continue;
          const dx = m.x - player.x;
          const dy = m.y - player.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= radius + m.hitboxWidth * 0.5) {
            const push = normalizeVector(dx, dy);
            const res = applyDamageToMonster(
              player,
              m,
              dmg,
              push.x || 1,
              push.y || 0,
              skill.effect.knockbackForce ?? 200,
              combatFx,
              callbacks,
              {
                textColor: skill.visual.primaryColor,
                particleColor: skill.visual.primaryColor,
                slowPct: skill.effect.slowPct,
                slowDuration: skill.effect.slowDuration,
                stunDuration: skill.effect.stunDuration,
              }
            );
            recordHit(res);
          }
        }
        applyLifestealHeal(
          player,
          totalDamageDealt,
          skill.effect.lifestealRatio ?? 0,
          combatFx
        );
        callbacks.onHitParticles?.(
          player.x,
          player.y - 6,
          skill.visual.primaryColor,
          18
        );
        break;
      }

      case 'dash_strike': {
        const startX = player.x;
        const startY = player.y;
        const dist = skill.effect.dashDistance ?? skill.effect.range;
        const steps = 6;
        const stepDist = dist / steps;
        for (let s = 0; s < steps; s++) {
          const next = moveWithCollision(
            player.x,
            player.y,
            player.hitboxWidth,
            player.hitboxHeight,
            dirX * stepDist,
            dirY * stepDist,
            world,
            false
          );
          player.x = next.x;
          player.y = next.y;
        }
        player.invulnTimer = Math.max(player.invulnTimer, 0.25);

        if ((skill.effect.healRatio ?? 0) > 0) {
          const healAmt = Math.max(
            3,
            Math.round(player.maxHp * (skill.effect.healRatio ?? 0))
          );
          const before = player.hp;
          player.hp = Math.min(player.maxHp, player.hp + healAmt);
          const gained = Math.round(player.hp - before);
          if (gained > 0 && combatFx) {
            combatFx.spawnText(player.x, player.y - 26, `+${gained} HP`, '#7cf29c');
          }
        }
        if ((skill.effect.speedBoostPct ?? 0) > 0) {
          const dur = skill.effect.duration ?? 2.8;
          player.speedBuffPct = Math.max(
            player.speedBuffPct,
            skill.effect.speedBoostPct ?? 0
          );
          player.speedBuffTimer = Math.max(player.speedBuffTimer, dur);
        }

        const d = this.dashes[this.dashCursor];
        this.dashCursor = (this.dashCursor + 1) % DASH_CAP;
        d.active = true;
        d.season = skill.season;
        d.shapeId = skill.visual.shapeId;
        d.primaryColor = skill.visual.primaryColor;
        d.secondaryColor = skill.visual.secondaryColor;
        d.x1 = startX;
        d.y1 = startY - 6;
        d.x2 = player.x;
        d.y2 = player.y - 6;
        d.duration = 0.28;
        d.timer = 0.28;

        const hitRadius = skill.effect.radius ?? 28;
        for (let i = 0; i < monsters.length; i++) {
          const m = monsters[i];
          if (m.dead) continue;
          const distToPath = pointToSegmentDist(
            m.x,
            m.y,
            startX,
            startY,
            player.x,
            player.y
          );
          if (distToPath <= hitRadius + m.hitboxWidth * 0.5) {
            const res = applyDamageToMonster(
              player,
              m,
              dmg,
              dirX,
              dirY,
              skill.effect.knockbackForce ?? 160,
              combatFx,
              callbacks,
              {
                textColor: skill.visual.primaryColor,
                particleColor: skill.visual.primaryColor,
                slowPct: skill.effect.slowPct,
                slowDuration: skill.effect.slowDuration,
                stunDuration: skill.effect.stunDuration,
              }
            );
            recordHit(res);
          }
        }
        applyLifestealHeal(
          player,
          totalDamageDealt,
          skill.effect.lifestealRatio ?? 0,
          combatFx
        );
        callbacks.onHitParticles?.(
          player.x,
          player.y - 6,
          skill.visual.primaryColor,
          12
        );
        break;
      }

      case 'blink_strike': {
        const maxDist = skill.effect.dashDistance ?? skill.effect.range;
        const startX = player.x;
        const startY = player.y;
        let destX = startX;
        let destY = startY;

        for (let frac = 1.0; frac >= 0.2; frac -= 0.15) {
          const cx = startX + dirX * maxDist * frac;
          const cy = startY + dirY * maxDist * frac;
          const box = makeCenterHitbox(
            cx,
            cy,
            player.hitboxWidth,
            player.hitboxHeight
          );
          if (!hasCollisionAt(box, world, false)) {
            destX = cx;
            destY = cy;
            break;
          }
        }

        player.x = destX;
        player.y = destY;
        player.invulnTimer = Math.max(player.invulnTimer, 0.28);

        if ((skill.effect.speedBoostPct ?? 0) > 0) {
          const dur = skill.effect.duration ?? 2.5;
          player.speedBuffPct = Math.max(
            player.speedBuffPct,
            skill.effect.speedBoostPct ?? 0
          );
          player.speedBuffTimer = Math.max(player.speedBuffTimer, dur);
        }

        const d = this.dashes[this.dashCursor];
        this.dashCursor = (this.dashCursor + 1) % DASH_CAP;
        d.active = true;
        d.season = skill.season;
        d.shapeId = skill.visual.shapeId;
        d.primaryColor = skill.visual.primaryColor;
        d.secondaryColor = skill.visual.secondaryColor;
        d.x1 = startX;
        d.y1 = startY - 6;
        d.x2 = destX;
        d.y2 = destY - 6;
        d.duration = 0.26;
        d.timer = 0.26;

        const radius = skill.effect.radius ?? 56;
        this.spawnWave({
          kind: 'blink',
          season: skill.season,
          shapeId: skill.visual.shapeId,
          primaryColor: skill.visual.primaryColor,
          secondaryColor: skill.visual.secondaryColor,
          x: destX,
          y: destY - 4,
          endX: destX,
          endY: destY - 4,
          angle: aimAngle,
          spread: Math.PI * 2,
          radius,
          duration: 0.32,
        });

        for (let i = 0; i < monsters.length; i++) {
          const m = monsters[i];
          if (m.dead) continue;
          const dx = m.x - destX;
          const dy = m.y - destY;
          const dist = Math.hypot(dx, dy);
          if (dist <= radius + m.hitboxWidth * 0.5) {
            const push = normalizeVector(dx, dy);
            const res = applyDamageToMonster(
              player,
              m,
              dmg,
              push.x || dirX,
              push.y || dirY,
              skill.effect.knockbackForce ?? 110,
              combatFx,
              callbacks,
              {
                textColor: skill.visual.primaryColor,
                particleColor: skill.visual.secondaryColor,
                slowPct: skill.effect.slowPct,
                slowDuration: skill.effect.slowDuration,
                stunDuration: skill.effect.stunDuration,
              }
            );
            recordHit(res);
          }
        }
        applyLifestealHeal(
          player,
          totalDamageDealt,
          skill.effect.lifestealRatio ?? 0,
          combatFx
        );
        callbacks.onHitParticles?.(destX, destY - 8, skill.visual.secondaryColor, 16);
        break;
      }

      case 'portal_anchor': {
        const existingPortal = this.recallPortals.find(
          (rp) => rp.active && rp.skillId === skill.id
        );

        if (!existingPortal) {
          // Step 1: Place Gate A (Anchor) at player's current position for later recall
          const rp = this.recallPortals[this.portalCursor];
          this.portalCursor = (this.portalCursor + 1) % PORTAL_CAP;
          const maxLife = skill.effect.portalDuration ?? 18.0;
          rp.active = true;
          rp.skillId = skill.id;
          rp.season = skill.season;
          rp.shapeId = skill.visual.shapeId;
          rp.primaryColor = skill.visual.primaryColor;
          rp.secondaryColor = skill.visual.secondaryColor;
          rp.x = player.x;
          rp.y = player.y;
          rp.life = maxLife;
          rp.maxLife = maxLife;

          if ((skill.effect.speedBoostPct ?? 0) > 0) {
            const dur = skill.effect.duration ?? 2.5;
            player.speedBuffPct = Math.max(
              player.speedBuffPct,
              skill.effect.speedBoostPct ?? 0
            );
            player.speedBuffTimer = Math.max(player.speedBuffTimer, dur);
          }

          this.spawnWave({
            kind: 'blink',
            season: skill.season,
            shapeId: skill.visual.shapeId,
            primaryColor: skill.visual.primaryColor,
            secondaryColor: skill.visual.secondaryColor,
            x: player.x,
            y: player.y - 4,
            endX: player.x,
            endY: player.y - 4,
            angle: 0,
            spread: Math.PI * 2,
            radius: 34,
            duration: 0.35,
          });
          if (combatFx) {
            combatFx.spawnText(
              player.x,
              player.y - 28,
              'ĐẶT CỔNG 1',
              skill.visual.primaryColor
            );
          }
          callbacks.onHitParticles?.(player.x, player.y - 6, skill.visual.primaryColor, 14);
          cooldownOverride = 0.55;
          portalPhase = 'placed';
        } else {
          // Step 2: Summon Gate B at current position -> warp self & nearby allies back to Gate A
          const fromX = player.x;
          const fromY = player.y;
          let toX = existingPortal.x;
          let toY = existingPortal.y;

          const destBox = makeCenterHitbox(
            toX,
            toY,
            player.hitboxWidth,
            player.hitboxHeight
          );
          if (hasCollisionAt(destBox, world, false)) {
            toX = fromX;
            toY = fromY;
          }

          player.x = toX;
          player.y = toY;
          player.invulnTimer = Math.max(player.invulnTimer, 0.35);

          // Group teleport hook for multiplayer allies near Gate B
          const partyRadius = skill.effect.partyTeleportRadius ?? 110;
          if (options.partyMembers && options.partyMembers.length > 0) {
            teleportedPartyIds = [];
            for (let i = 0; i < options.partyMembers.length; i++) {
              const ally = options.partyMembers[i];
              if (Math.hypot(ally.x - fromX, ally.y - fromY) <= partyRadius) {
                const offsetAng = (i * Math.PI * 2) / Math.max(1, options.partyMembers.length);
                ally.x = toX + Math.cos(offsetAng) * 16;
                ally.y = toY + Math.sin(offsetAng) * 16;
                teleportedPartyIds.push(ally.playerId);
              }
            }
          }

          const d = this.dashes[this.dashCursor];
          this.dashCursor = (this.dashCursor + 1) % DASH_CAP;
          d.active = true;
          d.season = skill.season;
          d.shapeId = skill.visual.shapeId;
          d.primaryColor = skill.visual.primaryColor;
          d.secondaryColor = skill.visual.secondaryColor;
          d.x1 = fromX;
          d.y1 = fromY - 6;
          d.x2 = toX;
          d.y2 = toY - 6;
          d.duration = 0.38;
          d.timer = 0.38;

          const burstRadius = skill.effect.radius ?? 84;
          for (const center of [
            { x: fromX, y: fromY },
            { x: toX, y: toY },
          ]) {
            this.spawnWave({
              kind: 'blink',
              season: skill.season,
              shapeId: skill.visual.shapeId,
              primaryColor: skill.visual.primaryColor,
              secondaryColor: skill.visual.secondaryColor,
              x: center.x,
              y: center.y - 4,
              endX: center.x,
              endY: center.y - 4,
              angle: 0,
              spread: Math.PI * 2,
              radius: burstRadius,
              duration: 0.36,
            });
          }

          if (dmg > 0) {
            for (let i = 0; i < monsters.length; i++) {
              const m = monsters[i];
              if (m.dead) continue;
              const dFrom = Math.hypot(m.x - fromX, m.y - fromY);
              const dTo = Math.hypot(m.x - toX, m.y - toY);
              if (
                dFrom <= burstRadius + m.hitboxWidth * 0.5 ||
                dTo <= burstRadius + m.hitboxWidth * 0.5
              ) {
                const ref = dTo <= dFrom ? { x: toX, y: toY } : { x: fromX, y: fromY };
                const push = normalizeVector(m.x - ref.x, m.y - ref.y);
                const res = applyDamageToMonster(
                  player,
                  m,
                  dmg,
                  push.x || dirX,
                  push.y || dirY,
                  skill.effect.knockbackForce ?? 110,
                  combatFx,
                  callbacks,
                  {
                    textColor: skill.visual.primaryColor,
                    particleColor: skill.visual.secondaryColor,
                    slowPct: skill.effect.slowPct,
                    slowDuration: skill.effect.slowDuration,
                    stunDuration: skill.effect.stunDuration,
                  }
                );
                recordHit(res);
              }
            }
            applyLifestealHeal(
              player,
              totalDamageDealt,
              skill.effect.lifestealRatio ?? 0,
              combatFx
            );
          }

          if (combatFx) {
            combatFx.spawnText(
              toX,
              toY - 28,
              'DỊCH CHUYỂN CỔNG',
              skill.visual.secondaryColor
            );
          }
          callbacks.onHitParticles?.(fromX, fromY - 6, skill.visual.primaryColor, 14);
          callbacks.onHitParticles?.(toX, toY - 6, skill.visual.secondaryColor, 18);
          existingPortal.active = false;
          cooldownOverride = skill.cooldown;
          portalPhase = 'recalled';
        }
        break;
      }

      case 'ice_wall': {
        const segments = Math.max(1, skill.effect.wallSegments ?? 3);
        const segSize = skill.effect.wallSegmentSize ?? 28;
        const placeDist = skill.effect.range;
        const centerX = player.x + dirX * placeDist;
        const centerY = player.y + dirY * placeDist;
        const perpX = -dirY;
        const perpY = dirX;
        const maxLife = skill.effect.duration ?? 6.5;

        for (let i = 0; i < segments; i++) {
          const offset = (i - (segments - 1) * 0.5) * (segSize - 2);
          const wx = centerX + perpX * offset;
          const wy = centerY + perpY * offset;

          const wall = this.walls[this.wallCursor];
          this.wallCursor = (this.wallCursor + 1) % WALL_CAP;
          wall.active = true;
          wall.skillId = skill.id;
          wall.season = skill.season;
          wall.shapeId = skill.visual.shapeId;
          wall.primaryColor = skill.visual.primaryColor;
          wall.secondaryColor = skill.visual.secondaryColor;
          wall.x = wx;
          wall.y = wy;
          wall.width = segSize;
          wall.height = segSize;
          wall.life = maxLife;
          wall.maxLife = maxLife;
          wall.slowPct = skill.effect.slowPct ?? 0.6;
          wall.slowDuration = skill.effect.slowDuration ?? 2.4;

          callbacks.onHitParticles?.(wx, wy - 6, skill.visual.primaryColor, 6);
        }

        const impactRadius = skill.effect.radius ?? 48;
        this.spawnWave({
          kind: 'nova',
          season: skill.season,
          shapeId: skill.visual.shapeId,
          primaryColor: skill.visual.primaryColor,
          secondaryColor: skill.visual.secondaryColor,
          x: centerX,
          y: centerY - 4,
          endX: centerX,
          endY: centerY - 4,
          angle: aimAngle,
          spread: Math.PI * 2,
          radius: impactRadius,
          duration: 0.34,
        });

        for (let i = 0; i < monsters.length; i++) {
          const m = monsters[i];
          if (m.dead) continue;
          const dx = m.x - centerX;
          const dy = m.y - centerY;
          const dist = Math.hypot(dx, dy);
          if (dist <= impactRadius + m.hitboxWidth * 0.5) {
            const push = normalizeVector(dx, dy);
            const res = applyDamageToMonster(
              player,
              m,
              dmg,
              push.x || dirX,
              push.y || dirY,
              skill.effect.knockbackForce ?? 125,
              combatFx,
              callbacks,
              {
                textColor: skill.visual.primaryColor,
                particleColor: skill.visual.secondaryColor,
                slowPct: skill.effect.slowPct,
                slowDuration: skill.effect.slowDuration,
                stunDuration: skill.effect.stunDuration,
              }
            );
            recordHit(res);
          }
        }
        break;
      }

      case 'ground_zone': {
        const placeDist = skill.effect.range;
        const zx = player.x + dirX * placeDist;
        const zy = player.y + dirY * placeDist;
        const z = this.zones[this.zoneCursor];
        this.zoneCursor = (this.zoneCursor + 1) % ZONE_CAP;

        z.active = true;
        z.skillId = skill.id;
        z.season = skill.season;
        z.shapeId = skill.visual.shapeId;
        z.primaryColor = skill.visual.primaryColor;
        z.secondaryColor = skill.visual.secondaryColor;
        z.x = zx;
        z.y = zy;
        z.radius = skill.effect.radius ?? 56;
        z.maxLife = skill.effect.duration ?? 4.0;
        z.life = z.maxLife;
        z.tickInterval = skill.effect.tickInterval ?? 0.5;
        z.tickAccumulator = 0.02;
        z.damagePerTick = dmg;
        z.knockbackForce = skill.effect.knockbackForce ?? 0;
        z.slowPct = skill.effect.slowPct ?? 0;
        z.slowDuration = skill.effect.slowDuration ?? 0;
        z.stunDuration = skill.effect.stunDuration ?? 0;
        z.healRatio = skill.effect.healRatio ?? 0;
        z.lifestealRatio = skill.effect.lifestealRatio ?? 0;
        callbacks.onHitParticles?.(zx, zy - 4, skill.visual.primaryColor, 12);
        break;
      }

      case 'chain_arc': {
        const maxChain = skill.effect.chainCount ?? 3;
        const range = skill.effect.range;
        const points: { x: number; y: number }[] = [
          { x: player.x, y: player.y - 8 },
        ];
        const hitSet = new Set<string>();
        let curX = player.x;
        let curY = player.y;

        for (let step = 0; step < maxChain; step++) {
          let best: MonsterEntity | null = null;
          let bestDist = step === 0 ? range : 140;

          for (let i = 0; i < monsters.length; i++) {
            const m = monsters[i];
            if (m.dead || hitSet.has(m.id)) continue;
            const d = Math.hypot(m.x - curX, m.y - curY);
            if (d <= bestDist) {
              bestDist = d;
              best = m;
            }
          }

          if (!best) break;
          hitSet.add(best.id);
          points.push({ x: best.x, y: best.y - 8 });

          const push = normalizeVector(best.x - curX, best.y - curY);
          const res = applyDamageToMonster(
            player,
            best,
            dmg,
            push.x || dirX,
            push.y || dirY,
            skill.effect.knockbackForce ?? 45,
            combatFx,
            callbacks,
            {
              textColor: skill.visual.primaryColor,
              particleColor: skill.visual.secondaryColor,
              slowPct: skill.effect.slowPct,
              slowDuration: skill.effect.slowDuration,
              stunDuration: skill.effect.stunDuration,
            }
          );
          recordHit(res);
          curX = best.x;
          curY = best.y;
        }

        if (points.length === 1) {
          points.push({
            x: player.x + dirX * Math.min(range, 110),
            y: player.y - 8 + dirY * Math.min(range, 110),
          });
        }

        const c = this.chains[this.chainCursor];
        this.chainCursor = (this.chainCursor + 1) % CHAIN_CAP;
        c.active = true;
        c.season = skill.season;
        c.shapeId = skill.visual.shapeId;
        c.primaryColor = skill.visual.primaryColor;
        c.secondaryColor = skill.visual.secondaryColor;
        c.points = points;
        c.duration = 0.28;
        c.timer = 0.28;

        applyLifestealHeal(
          player,
          totalDamageDealt,
          skill.effect.lifestealRatio ?? 0,
          combatFx
        );
        break;
      }

      case 'orbit_blades': {
        const o = this.orbits[this.orbitCursor];
        this.orbitCursor = (this.orbitCursor + 1) % ORBIT_CAP;
        o.active = true;
        o.skillId = skill.id;
        o.season = skill.season;
        o.shapeId = skill.visual.shapeId;
        o.primaryColor = skill.visual.primaryColor;
        o.secondaryColor = skill.visual.secondaryColor;
        o.orbitCount = skill.effect.orbitCount ?? 4;
        o.radius = skill.effect.range;
        o.angle = aimAngle;
        o.angularSpeed = skill.season === 'storm' ? 6.4 : 4.6;
        o.maxLife = skill.effect.duration ?? 4.5;
        o.life = o.maxLife;
        o.damage = dmg;
        o.knockbackForce = skill.effect.knockbackForce ?? 80;
        o.slowPct = skill.effect.slowPct ?? 0;
        o.slowDuration = skill.effect.slowDuration ?? 0;
        o.lifestealRatio = skill.effect.lifestealRatio ?? 0;
        o.hitTimers.clear();

        if ((skill.effect.speedBoostPct ?? 0) > 0) {
          player.speedBuffPct = Math.max(
            player.speedBuffPct,
            skill.effect.speedBoostPct ?? 0
          );
          player.speedBuffTimer = Math.max(player.speedBuffTimer, o.maxLife);
        }

        callbacks.onHitParticles?.(
          player.x,
          player.y - 8,
          skill.visual.primaryColor,
          12
        );
        break;
      }

      case 'shield_aura': {
        const dur = skill.effect.duration ?? 4.5;
        if ((skill.effect.healRatio ?? 0) > 0) {
          const healAmt = Math.max(
            4,
            Math.round(player.maxHp * (skill.effect.healRatio ?? 0))
          );
          const before = player.hp;
          player.hp = Math.min(player.maxHp, player.hp + healAmt);
          const gained = Math.round(player.hp - before);
          if (combatFx && gained > 0) {
            combatFx.spawnText(player.x, player.y - 28, `+${gained} HP`, '#7cf29c');
          }
        }
        if ((skill.effect.shieldAmount ?? 0) > 0) {
          player.shieldHp = Math.max(
            player.shieldHp,
            Math.round((skill.effect.shieldAmount ?? 0) * player.skillPowerBonus)
          );
          player.shieldTimer = Math.max(player.shieldTimer, dur);
          if (combatFx) {
            combatFx.spawnText(
              player.x,
              player.y - 36,
              `+${player.shieldHp} GIÁP`,
              skill.visual.primaryColor
            );
          }
        }
        if ((skill.effect.speedBoostPct ?? 0) > 0) {
          player.speedBuffPct = Math.max(
            player.speedBuffPct,
            skill.effect.speedBoostPct ?? 0
          );
          player.speedBuffTimer = Math.max(player.speedBuffTimer, dur);
        }

        const blastRadius = skill.effect.radius ?? 48;
        if (skill.effect.damageScale > 0) {
          for (let i = 0; i < monsters.length; i++) {
            const m = monsters[i];
            if (m.dead) continue;
            const dx = m.x - player.x;
            const dy = m.y - player.y;
            if (Math.hypot(dx, dy) <= blastRadius + m.hitboxWidth * 0.5) {
              const push = normalizeVector(dx, dy);
              const res = applyDamageToMonster(
                player,
                m,
                dmg,
                push.x || 1,
                push.y || 0,
                skill.effect.knockbackForce ?? 140,
                combatFx,
                callbacks,
                {
                  textColor: skill.visual.primaryColor,
                  particleColor: skill.visual.secondaryColor,
                  slowPct: skill.effect.slowPct,
                  slowDuration: skill.effect.slowDuration,
                }
              );
              recordHit(res);
            }
          }
        }

        this.spawnWave({
          kind: 'nova',
          season: skill.season,
          shapeId: skill.visual.shapeId,
          primaryColor: skill.visual.primaryColor,
          secondaryColor: skill.visual.secondaryColor,
          x: player.x,
          y: player.y - 6,
          endX: player.x,
          endY: player.y - 6,
          angle: 0,
          spread: Math.PI * 2,
          radius: blastRadius,
          duration: 0.36,
        });
        callbacks.onHitParticles?.(
          player.x,
          player.y - 8,
          skill.visual.primaryColor,
          14
        );
        break;
      }
    }

    if (hitCount > 0 && camera) {
      camera.shakeTrauma = Math.min(
        1,
        camera.shakeTrauma + (anyKilled ? 0.34 : 0.2)
      );
    }

    return {
      hitCount,
      hitstop: hitCount > 0 ? (anyKilled ? 0.05 : 0.025) : 0,
      cooldownOverride,
      portalPhase,
      teleportedPartyIds,
    };
  }

  private spawnWave(wave: Omit<ActiveSkillWave, 'active' | 'timer'>): void {
    const w = this.waves[this.waveCursor];
    this.waveCursor = (this.waveCursor + 1) % WAVE_CAP;
    w.active = true;
    w.kind = wave.kind;
    w.season = wave.season;
    w.shapeId = wave.shapeId;
    w.primaryColor = wave.primaryColor;
    w.secondaryColor = wave.secondaryColor;
    w.x = wave.x;
    w.y = wave.y;
    w.endX = wave.endX;
    w.endY = wave.endY;
    w.angle = wave.angle;
    w.spread = wave.spread;
    w.radius = wave.radius;
    w.duration = wave.duration;
    w.timer = wave.duration;
  }

  update(
    dt: number,
    player: PlayerState,
    monsters: MonsterEntity[],
    world: WorldQueryProvider,
    combatFx: CombatFxPool | null,
    callbacks: CombatCallbacks = {}
  ): void {
    for (let i = 0; i < PORTAL_CAP; i++) {
      const rp = this.recallPortals[i];
      if (!rp.active) continue;
      rp.life -= dt;
      if (rp.life <= 0) rp.active = false;
    }

    for (let i = 0; i < WALL_CAP; i++) {
      const wall = this.walls[i];
      if (!wall.active) continue;
      wall.life -= dt;
      if (wall.life <= 0) {
        wall.active = false;
        continue;
      }
      // Chill enemies pressing against active Ice/Storm walls
      for (let mIdx = 0; mIdx < monsters.length; mIdx++) {
        const m = monsters[mIdx];
        if (m.dead) continue;
        if (
          Math.abs(m.x - wall.x) <= wall.width * 0.5 + m.hitboxWidth * 0.65 &&
          Math.abs(m.y - wall.y) <= wall.height * 0.5 + m.hitboxHeight * 0.65
        ) {
          if (wall.slowPct > m.slowPct || m.slowTimer < 0.25) {
            m.slowPct = Math.max(m.slowPct, wall.slowPct);
            m.slowTimer = Math.max(m.slowTimer, 0.45);
          }
        }
      }
    }

    for (let i = 0; i < PROJ_CAP; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      if (
        hasCollisionAt({ x: p.x - 3, y: p.y - 3, width: 6, height: 6 }, world, false)
      ) {
        p.active = false;
        callbacks.onHitParticles?.(p.x, p.y, p.primaryColor, 5);
        continue;
      }

      for (let mIdx = 0; mIdx < monsters.length; mIdx++) {
        const m = monsters[mIdx];
        if (m.dead || p.hitIds.has(m.id)) continue;
        if (Math.hypot(p.x - m.x, p.y - (m.y - 4)) <= p.radius + m.hitboxWidth * 0.5) {
          p.hitIds.add(m.id);
          const dir = normalizeVector(p.vx, p.vy);
          const res = applyDamageToMonster(
            player,
            m,
            p.damage,
            dir.x,
            dir.y,
            p.knockbackForce,
            combatFx,
            callbacks,
            {
              textColor: p.primaryColor,
              particleColor: p.secondaryColor,
              slowPct: p.slowPct,
              slowDuration: p.slowDuration,
            }
          );
          applyLifestealHeal(player, res.actualDamage, p.lifestealRatio, combatFx);
          if (p.pierceLeft > 0) {
            p.pierceLeft -= 1;
          } else {
            p.active = false;
            break;
          }
        }
      }
    }

    for (let i = 0; i < ZONE_CAP; i++) {
      const z = this.zones[i];
      if (!z.active) continue;
      z.life -= dt;
      if (z.life <= 0) {
        z.active = false;
        continue;
      }
      z.tickAccumulator -= dt;
      if (z.tickAccumulator <= 0) {
        z.tickAccumulator += z.tickInterval;

        if (z.healRatio > 0 && Math.hypot(player.x - z.x, player.y - z.y) <= z.radius) {
          const healAmt = Math.max(2, Math.round(player.maxHp * z.healRatio));
          const before = player.hp;
          player.hp = Math.min(player.maxHp, player.hp + healAmt);
          const gained = Math.round(player.hp - before);
          if (gained > 0 && combatFx) {
            combatFx.spawnText(player.x, player.y - 26, `+${gained}`, '#7cf29c');
          }
        }

        let zoneDamageDealt = 0;
        for (let mIdx = 0; mIdx < monsters.length; mIdx++) {
          const m = monsters[mIdx];
          if (m.dead) continue;
          const dx = m.x - z.x;
          const dy = m.y - z.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= z.radius + m.hitboxWidth * 0.4) {
            const push = normalizeVector(dx, dy);
            const res = applyDamageToMonster(
              player,
              m,
              z.damagePerTick,
              push.x,
              push.y,
              z.knockbackForce,
              combatFx,
              callbacks,
              {
                textColor: z.primaryColor,
                particleColor: z.secondaryColor,
                slowPct: z.slowPct,
                slowDuration: z.slowDuration,
                stunDuration: z.stunDuration,
              }
            );
            zoneDamageDealt += res.actualDamage;
          }
        }
        applyLifestealHeal(player, zoneDamageDealt, z.lifestealRatio, combatFx);
      }
    }

    for (let i = 0; i < ORBIT_CAP; i++) {
      const o = this.orbits[i];
      if (!o.active) continue;
      o.life -= dt;
      if (o.life <= 0) {
        o.active = false;
        continue;
      }
      o.angle = (o.angle + o.angularSpeed * dt) % (Math.PI * 2);

      for (const [id, rem] of o.hitTimers.entries()) {
        if (rem - dt <= 0) o.hitTimers.delete(id);
        else o.hitTimers.set(id, rem - dt);
      }

      for (let b = 0; b < o.orbitCount; b++) {
        const ang = o.angle + (b / o.orbitCount) * Math.PI * 2;
        const bx = player.x + Math.cos(ang) * o.radius;
        const by = player.y - 6 + Math.sin(ang) * o.radius;

        for (let mIdx = 0; mIdx < monsters.length; mIdx++) {
          const m = monsters[mIdx];
          if (m.dead || o.hitTimers.has(m.id)) continue;
          if (Math.hypot(bx - m.x, by - (m.y - 4)) <= 14 + m.hitboxWidth * 0.5) {
            o.hitTimers.set(m.id, 0.35);
            const push = normalizeVector(m.x - player.x, m.y - player.y);
            const res = applyDamageToMonster(
              player,
              m,
              o.damage,
              push.x,
              push.y,
              o.knockbackForce,
              combatFx,
              callbacks,
              {
                textColor: o.primaryColor,
                particleColor: o.secondaryColor,
                slowPct: o.slowPct,
                slowDuration: o.slowDuration,
              }
            );
            applyLifestealHeal(player, res.actualDamage, o.lifestealRatio, combatFx);
          }
        }
      }
    }

    for (let i = 0; i < WAVE_CAP; i++) {
      const w = this.waves[i];
      if (!w.active) continue;
      w.timer -= dt;
      if (w.timer <= 0) w.active = false;
    }
    for (let i = 0; i < CHAIN_CAP; i++) {
      const c = this.chains[i];
      if (!c.active) continue;
      c.timer -= dt;
      if (c.timer <= 0) c.active = false;
    }
    for (let i = 0; i < DASH_CAP; i++) {
      const d = this.dashes[i];
      if (!d.active) continue;
      d.timer -= dt;
      if (d.timer <= 0) d.active = false;
    }
  }
}
