import { hasCollisionAt, makeCenterHitbox, moveWithCollision } from '../collision';
import { clamp, normalizeVector } from '../math';
import { resolveFacingDirection } from '../player';
import type {
  MonsterEntity,
  MonsterSkillKind,
  PlayerState,
  WorldQueryProvider,
} from '../types';
import { isEliteMonsterTier, MONSTER_SPECIES, MONSTER_TIERS } from './catalog';

const MAX_CONCURRENT_ATTACKERS = 3;
const PATROL_RADIUS = 88;

export interface MonsterAiCallbacks {
  onMeleeStrike: (
    monster: MonsterEntity,
    radius: number,
    damageMultiplier?: number
  ) => void;
  onFireProjectile: (
    x: number,
    y: number,
    vx: number,
    vy: number,
    damage: number,
    color: string,
    radius?: number
  ) => void;
  onMonsterHeal?: (monster: MonsterEntity, healAmount: number) => void;
  onMonsterTeleport?: (
    x: number,
    y: number,
    phase: 'out' | 'in',
    color: string
  ) => void;
  onMonsterSkill?: (monster: MonsterEntity, skill: MonsterSkillKind) => void;
  onMonsterRemoved: (monster: MonsterEntity) => void;
}

/**
 * Moves a monster toward (dirX, dirY) * speed * dt while resolving collisions
 * and sliding tangentially around trees/rocks/water when blocked head-on.
 */
function steerMove(
  m: MonsterEntity,
  dirX: number,
  dirY: number,
  speed: number,
  dt: number,
  world: WorldQueryProvider
): number {
  const slowFactor = m.slowTimer > 0 ? Math.max(0.25, 1 - m.slowPct) : 1;
  const effectiveSpeed = speed * slowFactor;
  const prevX = m.x;
  const prevY = m.y;
  const dx = dirX * effectiveSpeed * dt;
  const dy = dirY * effectiveSpeed * dt;

  const next = moveWithCollision(
    m.x,
    m.y,
    m.hitboxWidth,
    m.hitboxHeight,
    dx,
    dy,
    world
  );
  m.x = next.x;
  m.y = next.y;

  let moved = Math.hypot(m.x - prevX, m.y - prevY);

  const expected = speed * dt;
  if (
    expected > 0.25 &&
    moved < expected * 0.25 &&
    (m.aiState === 'chase' ||
      m.aiState === 'sprint' ||
      m.aiState === 'flee' ||
      m.aiState === 'return')
  ) {
    const sign = (m.id.charCodeAt(m.id.length - 1) & 1) === 0 ? 1 : -1;
    const tangX = -dirY * sign;
    const tangY = dirX * sign;
    const alt = moveWithCollision(
      m.x,
      m.y,
      m.hitboxWidth,
      m.hitboxHeight,
      tangX * speed * 0.85 * dt,
      tangY * speed * 0.85 * dt,
      world
    );
    m.x = alt.x;
    m.y = alt.y;
    moved = Math.hypot(m.x - prevX, m.y - prevY);
  }

  return moved;
}

function findSafeTeleportPosition(
  m: MonsterEntity,
  player: PlayerState,
  world: WorldQueryProvider,
  retreatMode: boolean
): { x: number; y: number } | null {
  const baseAngle = Math.atan2(m.y - player.y, m.x - player.x);
  const candidateOffsets = retreatMode
    ? [0, 0.55, -0.55, 1.1, -1.1, 1.8, -1.8, Math.PI]
    : [Math.PI, Math.PI + 0.65, Math.PI - 0.65, 1.4, -1.4, 0.7, -0.7, 0];
  const radii = retreatMode ? [128, 104, 148] : [76, 98, 62];

  for (let rIdx = 0; rIdx < radii.length; rIdx++) {
    const dist = radii[rIdx];
    for (let aIdx = 0; aIdx < candidateOffsets.length; aIdx++) {
      const ang = baseAngle + candidateOffsets[aIdx];
      const cx = player.x + Math.cos(ang) * dist;
      const cy = player.y + Math.sin(ang) * dist;

      if (Math.hypot(cx - m.homeX, cy - m.homeY) > m.leashRange * 0.94) {
        continue;
      }

      const box = makeCenterHitbox(cx, cy, m.hitboxWidth, m.hitboxHeight);
      if (!hasCollisionAt(box, world)) {
        return { x: cx, y: cy };
      }
    }
  }

  return null;
}

function triggerEliteSkillCast(
  m: MonsterEntity,
  specColor: string,
  allMonsters: readonly MonsterEntity[],
  callbacks: MonsterAiCallbacks
): void {
  const rankBoost = Math.max(0, m.tierRank - 5); // 0=high, 1=very_high, 2=extreme, 3=overlord
  const skill = m.activeSkillKind;

  if (skill === 'rally') {
    const shockRadius = 96;
    callbacks.onMeleeStrike(m, shockRadius, 1.25);
    for (let j = 0; j < allMonsters.length; j++) {
      const ally = allMonsters[j];
      if (ally === m || ally.dead || ally.tierRank < 5) continue;
      if (Math.hypot(ally.x - m.x, ally.y - m.y) <= 420) {
        const healAmt = Math.max(100, Math.round(ally.maxHp * 0.05));
        ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
        ally.skillCooldownTimer = Math.max(0, ally.skillCooldownTimer - 1.5);
        ally.hitFlashTimer = 0.14;
      }
    }
    callbacks.onMonsterSkill?.(m, 'rally');
    return;
  }

  if (skill === 'shockwave') {
    const shockRadius = 74 + rankBoost * 12;
    callbacks.onMeleeStrike(m, shockRadius, 1.35);
    callbacks.onMonsterSkill?.(m, 'shockwave');
    return;
  }

  if (skill === 'barrage') {
    const count = 5 + rankBoost * 2; // 5, 7, 9, 11 projectiles
    const spread = 1.15;
    const baseAng = Math.atan2(m.chargeDirY, m.chargeDirX);
    const pSpeed = 225 + rankBoost * 22;
    const dmg = Math.round(m.damage * 0.85);

    for (let k = 0; k < count; k++) {
      const t = count === 1 ? 0 : k / (count - 1) - 0.5;
      const ang = baseAng + t * spread;
      callbacks.onFireProjectile(
        m.x,
        m.y - 6,
        Math.cos(ang) * pSpeed,
        Math.sin(ang) * pSpeed,
        dmg,
        specColor,
        6
      );
    }
    callbacks.onMonsterSkill?.(m, 'barrage');
    return;
  }

  if (skill === 'nova') {
    const count = 8 + rankBoost * 2; // 8, 10, 12, 14 projectiles
    const pSpeed = 190 + rankBoost * 18;
    const dmg = Math.round(m.damage * 0.82);

    for (let k = 0; k < count; k++) {
      const ang = (k / count) * Math.PI * 2;
      callbacks.onFireProjectile(
        m.x,
        m.y - 6,
        Math.cos(ang) * pSpeed,
        Math.sin(ang) * pSpeed,
        dmg,
        specColor,
        6
      );
    }
    callbacks.onMonsterSkill?.(m, 'nova');
  }
}

export function updateMonsters(
  monsters: MonsterEntity[],
  player: PlayerState,
  world: WorldQueryProvider,
  dt: number,
  callbacks: MonsterAiCallbacks
): void {
  let activeAttackTokens = 0;
  for (let i = 0; i < monsters.length; i++) {
    const st = monsters[i].aiState;
    if (
      !monsters[i].dead &&
      (st === 'windup' ||
        st === 'attack' ||
        st === 'skill_windup' ||
        st === 'skill_cast')
    ) {
      activeAttackTokens++;
    }
  }

  for (let i = monsters.length - 1; i >= 0; i--) {
    const m = monsters[i];

    if (m.hitFlashTimer > 0) m.hitFlashTimer = Math.max(0, m.hitFlashTimer - dt);
    if (m.slowTimer > 0) {
      m.slowTimer = Math.max(0, m.slowTimer - dt);
      if (m.slowTimer <= 0) m.slowPct = 0;
    }
    if (m.stunTimer > 0) {
      m.stunTimer = Math.max(0, m.stunTimer - dt);
    }
    if (m.attackCooldownTimer > 0) {
      m.attackCooldownTimer = Math.max(0, m.attackCooldownTimer - dt);
    }
    if (m.skillCooldownTimer > 0) {
      m.skillCooldownTimer = Math.max(0, m.skillCooldownTimer - dt);
    }
    if (m.teleportCooldownTimer > 0) {
      m.teleportCooldownTimer = Math.max(0, m.teleportCooldownTimer - dt);
    }
    if (m.healCooldownTimer > 0) {
      m.healCooldownTimer = Math.max(0, m.healCooldownTimer - dt);
    }
    if (m.sprintCooldownTimer > 0) {
      m.sprintCooldownTimer = Math.max(0, m.sprintCooldownTimer - dt);
    }

    if (Math.hypot(m.knockbackVx, m.knockbackVy) > 2) {
      const kbNext = moveWithCollision(
        m.x,
        m.y,
        m.hitboxWidth,
        m.hitboxHeight,
        m.knockbackVx * dt,
        m.knockbackVy * dt,
        world
      );
      m.x = kbNext.x;
      m.y = kbNext.y;
      const decay = Math.exp(-10 * dt);
      m.knockbackVx *= decay;
      m.knockbackVy *= decay;
    } else {
      m.knockbackVx = 0;
      m.knockbackVy = 0;
    }

    if (m.dead) {
      m.koTimer -= dt;
      if (m.koTimer <= 0) {
        callbacks.onMonsterRemoved(m);
        monsters.splice(i, 1);
      }
      continue;
    }

    if (m.stunTimer > 0) {
      m.vx = 0;
      m.vy = 0;
      m.walkPhase = 0;
      continue;
    }

    const spec = MONSTER_SPECIES[m.species];
    const tierSpec = MONSTER_TIERS[m.tier];
    const isElite = isEliteMonsterTier(m.tier);
    const skillColor = spec.projectileColor ?? tierSpec.color;

    const toPlayerX = player.x - m.x;
    const toPlayerY = player.y - m.y;
    const distToPlayer = Math.hypot(toPlayerX, toPlayerY);
    const distFromHome = Math.hypot(m.x - m.homeX, m.y - m.homeY);

    m.isSprinting = m.aiState === 'sprint' || m.aiState === 'flee';

    // Leash check: allow active casts/teleports to conclude cleanly
    if (
      m.aiState !== 'return' &&
      m.aiState !== 'windup' &&
      m.aiState !== 'attack' &&
      m.aiState !== 'skill_windup' &&
      m.aiState !== 'skill_cast' &&
      m.aiState !== 'teleport_out' &&
      m.aiState !== 'teleport_in' &&
      distFromHome > m.leashRange
    ) {
      m.aiState = 'return';
      m.stateTimer = 0;
      m.isSprinting = false;
    }

    switch (m.aiState) {
      case 'idle': {
        m.vx = 0;
        m.vy = 0;
        m.walkPhase = 0;
        m.stateTimer -= dt;

        if (distToPlayer <= m.detectRange && distFromHome <= m.leashRange * 0.9) {
          m.aiState = 'chase';
          break;
        }

        if (m.stateTimer <= 0) {
          const angle = Math.random() * Math.PI * 2;
          const dist = 24 + Math.random() * (PATROL_RADIUS - 24);
          m.patrolTargetX = m.homeX + Math.cos(angle) * dist;
          m.patrolTargetY = m.homeY + Math.sin(angle) * dist;
          m.aiState = 'patrol';
          m.stateTimer = 1.6 + Math.random() * 1.4;
        }
        break;
      }

      case 'patrol': {
        if (distToPlayer <= m.detectRange && distFromHome <= m.leashRange * 0.9) {
          m.aiState = 'chase';
          break;
        }

        m.stateTimer -= dt;
        const dx = m.patrolTargetX - m.x;
        const dy = m.patrolTargetY - m.y;
        const dist = Math.hypot(dx, dy);

        if (dist < 6 || m.stateTimer <= 0) {
          m.aiState = 'idle';
          m.stateTimer = 1.0 + Math.random() * 1.4;
          break;
        }

        const dir = normalizeVector(dx, dy);
        m.facing = resolveFacingDirection(dir.x, dir.y, m.facing);
        const moved = steerMove(m, dir.x, dir.y, m.speed * 0.52, dt, world);
        m.walkPhase = (m.walkPhase + moved * 0.16) % (Math.PI * 2);

        if (moved < 0.05) {
          m.aiState = 'idle';
          m.stateTimer = 0.8;
        }
        break;
      }

      case 'chase': {
        if (distToPlayer > m.detectRange * 1.6 || distFromHome > m.leashRange) {
          m.aiState = 'return';
          break;
        }

        const dir = normalizeVector(toPlayerX, toPlayerY);
        m.facing = resolveFacingDirection(dir.x, dir.y, m.facing);

        // Elite (High / Very High / Extreme) tactical decisions: heal, flee, teleport, skills, sprint
        if (isElite) {
          const hpRatio = m.hp / m.maxHp;
          const maxHeals = m.tierRank === 5 ? 2 : m.tierRank === 6 ? 3 : 4;

          // 1. Heal when wounded (reposition via teleport or sprint-flee if crowded)
          if (
            hpRatio < 0.55 &&
            m.healCooldownTimer <= 0 &&
            m.healCount < maxHeals
          ) {
            if (distToPlayer < 72 && m.teleportCooldownTimer <= 0) {
              const safePos = findSafeTeleportPosition(m, player, world, true);
              if (safePos) {
                m.teleportTargetX = safePos.x;
                m.teleportTargetY = safePos.y;
                m.aiState = 'teleport_out';
                m.stateTimer = 0.26;
                m.teleportCooldownTimer =
                  m.tierRank === 5 ? 7.5 : m.tierRank === 6 ? 6.0 : 4.8;
                callbacks.onMonsterTeleport?.(m.x, m.y, 'out', tierSpec.color);
                break;
              }
            }
            if (distToPlayer < 64 && m.sprintCooldownTimer <= 0) {
              m.aiState = 'flee';
              m.stateTimer = 1.0;
              m.sprintCooldownTimer = 5.2;
              m.isSprinting = true;
              break;
            }
            m.aiState = 'heal';
            m.stateTimer = 1.35;
            m.healTickAccumulator = 0.45;
            m.healCooldownTimer =
              m.tierRank === 5 ? 11.0 : m.tierRank === 6 ? 9.5 : 8.0;
            m.healCount += 1;
            m.walkPhase = 0;
            break;
          }

          // 2. Tactical flee/reposition when low HP and pressured in melee
          if (hpRatio < 0.4 && distToPlayer < 76 && m.sprintCooldownTimer <= 0) {
            m.aiState = 'flee';
            m.stateTimer = 1.05;
            m.sprintCooldownTimer = 5.2;
            m.isSprinting = true;
            break;
          }

          // 3. Teleport flank/gap-close
          if (
            m.teleportCooldownTimer <= 0 &&
            (distToPlayer > 128 || (distToPlayer > 76 && m.tierRank >= 6))
          ) {
            const target = findSafeTeleportPosition(m, player, world, false);
            if (target) {
              m.teleportTargetX = target.x;
              m.teleportTargetY = target.y;
              m.aiState = 'teleport_out';
              m.stateTimer = 0.26;
              m.teleportCooldownTimer =
                m.tierRank === 5 ? 7.5 : m.tierRank === 6 ? 6.0 : 4.8;
              callbacks.onMonsterTeleport?.(m.x, m.y, 'out', tierSpec.color);
              break;
            }
          }

          // 4. Special skill windup (barrage, nova, shockwave, overlord rally)
          if (
            m.skillCooldownTimer <= 0 &&
            distToPlayer <= Math.max(m.attackRange + 36, 178) &&
            activeAttackTokens < MAX_CONCURRENT_ATTACKERS + 1
          ) {
            activeAttackTokens++;
            if (
              m.tierRank >= 8 &&
              monsters.some(
                (ally) =>
                  ally !== m &&
                  !ally.dead &&
                  ally.tierRank >= 5 &&
                  Math.hypot(ally.x - m.x, ally.y - m.y) <= 420 &&
                  (ally.hp < ally.maxHp * 0.95 || ally.skillCooldownTimer > 1.2)
              )
            ) {
              m.activeSkillKind = 'rally';
            } else if (distToPlayer <= 72) {
              m.activeSkillKind =
                m.behavior === 'skirmisher'
                  ? 'nova'
                  : m.behavior === 'stalker' && (m.healCount + Math.floor(m.hp)) % 2 === 0
                  ? 'nova'
                  : 'shockwave';
            } else {
              m.activeSkillKind = 'barrage';
            }
            m.aiState = 'skill_windup';
            m.stateTimer = m.tierRank >= 7 ? 0.44 : m.tierRank === 6 ? 0.5 : 0.56;
            m.skillCooldownTimer =
              m.tierRank === 5 ? 4.4 : m.tierRank === 6 ? 3.8 : 3.1;
            m.chargeDirX = dir.x;
            m.chargeDirY = dir.y;
            m.walkPhase = 0;
            break;
          }

          // 5. Sprint burst to prevent kiting
          if (
            m.sprintCooldownTimer <= 0 &&
            distToPlayer > Math.max(m.attackRange * 1.15, 76)
          ) {
            m.aiState = 'sprint';
            m.stateTimer = 1.3;
            m.sprintCooldownTimer = m.tierRank === 5 ? 5.0 : 4.0;
            m.isSprinting = true;
            break;
          }
        }

        // Standard attack check
        const inAttackBand =
          m.behavior === 'skirmisher'
            ? distToPlayer <= m.attackRange &&
              distToPlayer >= spec.preferredMinRange * 0.65
            : distToPlayer <= m.attackRange;

        if (
          inAttackBand &&
          m.attackCooldownTimer <= 0 &&
          activeAttackTokens < MAX_CONCURRENT_ATTACKERS
        ) {
          activeAttackTokens++;
          m.aiState = 'windup';
          m.stateTimer = spec.windupDuration * tierSpec.cooldownScale;
          m.chargeDirX = dir.x;
          m.chargeDirY = dir.y;
          m.walkPhase = 0;
          break;
        }

        let moveX = dir.x;
        let moveY = dir.y;
        let moveSpeed = m.speed;

        if (m.behavior === 'skirmisher') {
          if (distToPlayer < spec.preferredMinRange) {
            moveX = -dir.x;
            moveY = -dir.y;
            moveSpeed = m.speed * 0.9;
          } else if (distToPlayer <= m.attackRange * 0.9) {
            const sign = (m.id.charCodeAt(0) & 1) === 0 ? 1 : -1;
            moveX = -dir.y * sign;
            moveY = dir.x * sign;
            moveSpeed = m.speed * 0.65;
          }
        }

        const moved = steerMove(m, moveX, moveY, moveSpeed, dt, world);
        m.walkPhase = (m.walkPhase + moved * 0.16) % (Math.PI * 2);
        break;
      }

      case 'sprint': {
        m.stateTimer -= dt;
        const dir = normalizeVector(toPlayerX, toPlayerY);
        m.facing = resolveFacingDirection(dir.x, dir.y, m.facing);

        if (distToPlayer <= m.attackRange * 0.95) {
          m.isSprinting = false;
          if (m.skillCooldownTimer <= 0) {
            m.activeSkillKind = 'shockwave';
            m.aiState = 'skill_windup';
            m.stateTimer = 0.45;
            m.skillCooldownTimer = m.tierRank === 7 ? 3.1 : 4.0;
          } else {
            m.aiState = 'windup';
            m.stateTimer = spec.windupDuration * tierSpec.cooldownScale;
          }
          m.chargeDirX = dir.x;
          m.chargeDirY = dir.y;
          break;
        }

        const moved = steerMove(m, dir.x, dir.y, m.speed * 1.65, dt, world);
        m.walkPhase = (m.walkPhase + moved * 0.22) % (Math.PI * 2);

        if (m.stateTimer <= 0 || distToPlayer > m.detectRange * 1.6) {
          m.isSprinting = false;
          m.aiState = 'chase';
        }
        break;
      }

      case 'flee': {
        m.stateTimer -= dt;
        const away = normalizeVector(-toPlayerX, -toPlayerY);
        const dirX = away.x === 0 && away.y === 0 ? 1 : away.x;
        const dirY = away.x === 0 && away.y === 0 ? 0 : away.y;
        m.facing = resolveFacingDirection(dirX, dirY, m.facing);

        const moved = steerMove(m, dirX, dirY, m.speed * 1.55, dt, world);
        m.walkPhase = (m.walkPhase + moved * 0.22) % (Math.PI * 2);

        const maxHeals = m.tierRank === 5 ? 2 : m.tierRank === 6 ? 3 : 4;
        if (m.stateTimer <= 0 || distToPlayer >= 135) {
          m.isSprinting = false;
          if (
            m.hp / m.maxHp < 0.55 &&
            m.healCooldownTimer <= 0 &&
            m.healCount < maxHeals
          ) {
            m.aiState = 'heal';
            m.stateTimer = 1.35;
            m.healTickAccumulator = 0.45;
            m.healCooldownTimer =
              m.tierRank === 5 ? 11.0 : m.tierRank === 6 ? 9.5 : 8.0;
            m.healCount += 1;
          } else if (m.skillCooldownTimer <= 0) {
            const aim = normalizeVector(toPlayerX, toPlayerY);
            m.activeSkillKind = 'barrage';
            m.aiState = 'skill_windup';
            m.stateTimer = 0.48;
            m.skillCooldownTimer = 4.0;
            m.chargeDirX = aim.x;
            m.chargeDirY = aim.y;
          } else {
            m.aiState = 'chase';
          }
        }
        break;
      }

      case 'teleport_out': {
        m.walkPhase = 0;
        m.stateTimer -= dt;
        if (m.stateTimer <= 0) {
          m.x = m.teleportTargetX;
          m.y = m.teleportTargetY;
          m.aiState = 'teleport_in';
          m.stateTimer = 0.22;
          const aim = normalizeVector(player.x - m.x, player.y - m.y);
          m.facing = resolveFacingDirection(aim.x, aim.y, m.facing);
          m.chargeDirX = aim.x;
          m.chargeDirY = aim.y;
          callbacks.onMonsterTeleport?.(m.x, m.y, 'in', tierSpec.color);
        }
        break;
      }

      case 'teleport_in': {
        m.walkPhase = 0;
        m.stateTimer -= dt;
        if (m.stateTimer <= 0) {
          m.attackCooldownTimer = Math.min(m.attackCooldownTimer, 0.18);
          if (m.tierRank >= 6 && m.skillCooldownTimer <= 0 && distToPlayer < 160) {
            m.activeSkillKind = distToPlayer < 74 ? 'nova' : 'barrage';
            m.aiState = 'skill_windup';
            m.stateTimer = 0.42;
            m.skillCooldownTimer = m.tierRank === 7 ? 3.1 : 3.8;
          } else {
            m.aiState = 'chase';
          }
        }
        break;
      }

      case 'heal': {
        m.walkPhase = 0;
        m.stateTimer -= dt;
        m.healTickAccumulator -= dt;

        if (m.healTickAccumulator <= 0) {
          m.healTickAccumulator += 0.45;
          const pct = m.tierRank === 7 ? 0.09 : m.tierRank === 6 ? 0.075 : 0.065;
          const healAmt = Math.max(10, Math.round(m.maxHp * pct));
          const before = m.hp;
          m.hp = Math.min(m.maxHp, m.hp + healAmt);
          const actual = m.hp - before;
          if (actual > 0) {
            callbacks.onMonsterHeal?.(m, actual);
          }
        }

        if (m.stateTimer <= 0 || m.hp >= m.maxHp) {
          m.aiState = 'chase';
        }
        break;
      }

      case 'windup': {
        m.walkPhase = 0;
        m.stateTimer -= dt;
        if (m.behavior !== 'charger' && distToPlayer > 1) {
          const dir = normalizeVector(toPlayerX, toPlayerY);
          m.chargeDirX = dir.x;
          m.chargeDirY = dir.y;
          m.facing = resolveFacingDirection(dir.x, dir.y, m.facing);
        }

        if (m.stateTimer <= 0) {
          m.aiState = 'attack';
          if (m.behavior === 'charger') {
            m.stateTimer = 0.28;
          } else {
            m.stateTimer = 0.12;
            if (m.behavior === 'skirmisher') {
              const pSpeed = 195 + Math.max(0, m.tierRank - 3) * 14;
              callbacks.onFireProjectile(
                m.x,
                m.y - 6,
                m.chargeDirX * pSpeed,
                m.chargeDirY * pSpeed,
                m.damage,
                skillColor
              );
            } else {
              const strikeRadius = m.behavior === 'guardian' ? 44 : 36;
              callbacks.onMeleeStrike(m, strikeRadius, 1.0);
            }
          }
        }
        break;
      }

      case 'attack': {
        m.stateTimer -= dt;
        if (m.behavior === 'charger') {
          const moved = steerMove(
            m,
            m.chargeDirX,
            m.chargeDirY,
            m.speed * 2.8,
            dt,
            world
          );
          m.walkPhase = (m.walkPhase + moved * 0.2) % (Math.PI * 2);
          if (distToPlayer <= m.hitboxWidth * 0.5 + 15) {
            callbacks.onMeleeStrike(m, 28, 1.0);
          }
        }

        if (m.stateTimer <= 0) {
          m.aiState = 'recover';
          m.stateTimer = 0.24 * tierSpec.cooldownScale;
          m.attackCooldownTimer = spec.attackCooldown * tierSpec.cooldownScale;
        }
        break;
      }

      case 'skill_windup': {
        m.walkPhase = 0;
        m.stateTimer -= dt;
        if (m.activeSkillKind === 'barrage' && distToPlayer > 1) {
          const dir = normalizeVector(toPlayerX, toPlayerY);
          m.chargeDirX = dir.x;
          m.chargeDirY = dir.y;
          m.facing = resolveFacingDirection(dir.x, dir.y, m.facing);
        }

        if (m.stateTimer <= 0) {
          triggerEliteSkillCast(m, skillColor, monsters, callbacks);
          m.aiState = 'skill_cast';
          m.stateTimer = 0.22;
        }
        break;
      }

      case 'skill_cast': {
        m.stateTimer -= dt;
        if (m.stateTimer <= 0) {
          m.activeSkillKind = 'none';
          m.aiState = 'recover';
          m.stateTimer = 0.24;
        }
        break;
      }

      case 'recover': {
        m.walkPhase = 0;
        m.stateTimer -= dt;
        if (m.stateTimer <= 0) {
          m.aiState = 'chase';
        }
        break;
      }

      case 'return': {
        const dx = m.homeX - m.x;
        const dy = m.homeY - m.y;
        const dist = Math.hypot(dx, dy);

        if (dist < 18) {
          m.hp = clamp(m.hp + m.maxHp * 0.25, 1, m.maxHp);
          m.healCount = 0;
          m.aiState = 'idle';
          m.stateTimer = 1.0;
          break;
        }

        const dir = normalizeVector(dx, dy);
        m.facing = resolveFacingDirection(dir.x, dir.y, m.facing);
        const moved = steerMove(m, dir.x, dir.y, m.speed * 0.95, dt, world);
        m.walkPhase = (m.walkPhase + moved * 0.16) % (Math.PI * 2);

        m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.08 * dt);
        break;
      }
    }
  }
}
