import type { CardinalDirection } from '../types';
import { getSkillById } from './catalog';
import {
  createCooldownMap,
  getRemainingCooldown,
  isSkillReady,
  startSkillCooldown,
  tickCooldowns,
} from './cooldowns';
import {
  canUseSkill,
  createInitialLoadout,
  equipSkillInLoadout,
  getMaxSkillSlots,
  MAX_EQUIPPED_NORMAL,
  normalizeEquippedLoadout,
  unequipSkillFromLoadout,
  type LoadoutMutationResult,
} from './loadout';
import type { SkillCooldownMap, SkillSeasonId } from './types';

export type EyeOfStormEventPhase = 'dormant' | 'revealed';
export type PlayerFaction = 'coop' | 'storm_antagonist';
export type PublicAppearanceKind = 'standard' | 'storm_awakened';

/**
 * Authoritative player record held exclusively on the server.
 * Never serialized directly to other players' clients.
 */
interface ServerPlayerRecord {
  playerId: string;
  displayName: string;
  x: number;
  y: number;
  facing: CardinalDirection;
  hp: number;
  maxHp: number;
  inCombat: boolean;
  isStormBearer: boolean;
  equippedSkills: (string | null)[];
  cooldowns: SkillCooldownMap;
}

/**
 * Private payload sent ONLY to the owning player's authenticated connection.
 */
export interface PrivateSelfSkillSnapshot {
  playerId: string;
  hasStormAuthority: boolean;
  maxSkillSlots: number;
  equippedSkills: (string | null)[];
  cooldowns: Record<string, number>;
  inCombat: boolean;
  faction: PlayerFaction;
  bossEventPhase: EyeOfStormEventPhase;
}

/**
 * Sanitized player view safe to broadcast to all other players.
 * Before the Eye of the Storm boss event starts, Storm Bearers are
 * completely indistinguishable from normal players.
 */
export interface PublicPlayerSnapshot {
  playerId: string;
  displayName: string;
  x: number;
  y: number;
  facing: CardinalDirection;
  hp: number;
  maxHp: number;
  faction: PlayerFaction;
  appearance: PublicAppearanceKind;
  revealedStormBearer: boolean;
  visibleMaxSkillSlots: number;
  visibleEquippedSkillIds: (string | null)[];
}

export interface PublicMatchSnapshot {
  bossEventPhase: EyeOfStormEventPhase;
  revealedStormBearerId: string | null;
  players: PublicPlayerSnapshot[];
}

export interface PublicSkillCastBroadcast {
  casterId: string;
  maskedAsNormal: boolean;
  season: SkillSeasonId | 'neutral';
  skillId: string | null;
  shapeId: string;
  primaryColor: string;
  secondaryColor: string;
  glyphId: string | null;
}

export interface ServerSkillCastResult {
  ok: boolean;
  reason?:
    | 'unknown_player'
    | 'unknown_skill'
    | 'not_equipped'
    | 'unauthorized_storm'
    | 'on_cooldown';
  remainingCooldown?: number;
  publicBroadcast?: PublicSkillCastBroadcast;
}

/**
 * Server-authoritative multiplayer & Storm Bearer secrecy coordinator.
 * Pure TypeScript with zero browser/DOM dependencies so it can run on Node/Express/WS
 * or inside deterministic unit tests.
 */
export class StormAuthorityServer {
  private readonly players = new Map<string, ServerPlayerRecord>();
  private secretStormBearerId: string | null = null;
  private bossEventPhase: EyeOfStormEventPhase = 'dormant';

  registerPlayer(params: {
    playerId: string;
    displayName: string;
    x?: number;
    y?: number;
    hp?: number;
    maxHp?: number;
    isStormBearer?: boolean;
  }): void {
    const isStorm = Boolean(params.isStormBearer);
    if (isStorm) {
      // Only one Storm Bearer exists per match; clear previous holder if reassigned
      for (const existing of this.players.values()) {
        if (existing.isStormBearer) {
          existing.isStormBearer = false;
          existing.equippedSkills = normalizeEquippedLoadout(
            existing.equippedSkills,
            false
          );
        }
      }
      this.secretStormBearerId = params.playerId;
    }

    this.players.set(params.playerId, {
      playerId: params.playerId,
      displayName: params.displayName,
      x: params.x ?? 0,
      y: params.y ?? 0,
      facing: 'down',
      hp: params.hp ?? 100,
      maxHp: params.maxHp ?? 100,
      inCombat: false,
      isStormBearer: isStorm,
      equippedSkills: createInitialLoadout(isStorm),
      cooldowns: createCooldownMap(),
    });
  }

  assignStormBearer(playerId: string): boolean {
    if (!this.players.has(playerId)) return false;
    for (const p of this.players.values()) {
      const nextStorm = p.playerId === playerId;
      p.isStormBearer = nextStorm;
      p.equippedSkills = normalizeEquippedLoadout(p.equippedSkills, nextStorm);
    }
    this.secretStormBearerId = playerId;
    return true;
  }

  setPlayerCombatState(playerId: string, inCombat: boolean): void {
    const player = this.players.get(playerId);
    if (player) {
      player.inCombat = inCombat;
    }
  }

  updateServerCooldowns(dt: number): void {
    for (const player of this.players.values()) {
      tickCooldowns(player.cooldowns, dt);
    }
  }

  equipSkill(
    playerId: string,
    skillId: string,
    slotIndex: number
  ): LoadoutMutationResult {
    const player = this.players.get(playerId);
    if (!player) {
      return { ok: false, reason: 'unknown_skill', equipped: [] };
    }
    const res = equipSkillInLoadout({
      equipped: player.equippedSkills,
      skillId,
      slotIndex,
      hasStormAuthority: player.isStormBearer,
      inCombat: player.inCombat,
    });
    if (res.ok) {
      player.equippedSkills = res.equipped;
    }
    return res;
  }

  unequipSkill(playerId: string, slotIndex: number): LoadoutMutationResult {
    const player = this.players.get(playerId);
    if (!player) {
      return { ok: false, reason: 'invalid_slot', equipped: [] };
    }
    const res = unequipSkillFromLoadout({
      equipped: player.equippedSkills,
      slotIndex,
      hasStormAuthority: player.isStormBearer,
      inCombat: player.inCombat,
    });
    if (res.ok) {
      player.equippedSkills = res.equipped;
    }
    return res;
  }

  requestCastSkill(playerId: string, skillId: string): ServerSkillCastResult {
    const player = this.players.get(playerId);
    if (!player) {
      return { ok: false, reason: 'unknown_player' };
    }

    const skill = getSkillById(skillId);
    if (!skill) {
      return { ok: false, reason: 'unknown_skill' };
    }

    if (!canUseSkill(skill, player.isStormBearer)) {
      return { ok: false, reason: 'unauthorized_storm' };
    }

    if (!player.equippedSkills.includes(skillId)) {
      return { ok: false, reason: 'not_equipped' };
    }

    if (!isSkillReady(player.cooldowns, skillId)) {
      return {
        ok: false,
        reason: 'on_cooldown',
        remainingCooldown: getRemainingCooldown(player.cooldowns, skillId),
      };
    }

    startSkillCooldown(player.cooldowns, skill);

    // Before the Eye of the Storm Boss Event starts, public broadcasts MUST NOT
    // expose Storm icons, colors, effects, or skill IDs to other clients.
    const hideStormSignature =
      skill.requiresStormAuthority && this.bossEventPhase !== 'revealed';

    const publicBroadcast: PublicSkillCastBroadcast = hideStormSignature
      ? {
          casterId: playerId,
          maskedAsNormal: true,
          season: 'neutral',
          skillId: null,
          shapeId: 'standard_gust',
          primaryColor: '#d9cbb0',
          secondaryColor: '#f5ebd6',
          glyphId: null,
        }
      : {
          casterId: playerId,
          maskedAsNormal: false,
          season: skill.season,
          skillId: skill.id,
          shapeId: skill.visual.shapeId,
          primaryColor: skill.visual.primaryColor,
          secondaryColor: skill.visual.secondaryColor,
          glyphId: skill.visual.glyphId,
        };

    return {
      ok: true,
      publicBroadcast,
    };
  }

  /**
   * Triggers when the Eye of the Storm Boss Event begins.
   * Only at this moment does the server publicly reveal the Storm Bearer
   * and flip their faction to compete against all remaining players.
   */
  startEyeOfTheStormBossEvent(): {
    bossEventPhase: EyeOfStormEventPhase;
    revealedStormBearerId: string | null;
  } {
    this.bossEventPhase = 'revealed';
    return {
      bossEventPhase: this.bossEventPhase,
      revealedStormBearerId: this.secretStormBearerId,
    };
  }

  getBossEventPhase(): EyeOfStormEventPhase {
    return this.bossEventPhase;
  }

  getPlayerFaction(playerId: string): PlayerFaction {
    if (
      this.bossEventPhase === 'revealed' &&
      this.secretStormBearerId !== null &&
      playerId === this.secretStormBearerId
    ) {
      return 'storm_antagonist';
    }
    return 'coop';
  }

  arePlayersHostile(playerAId: string, playerBId: string): boolean {
    if (playerAId === playerBId) return false;
    if (this.bossEventPhase !== 'revealed') return false;
    const factionA = this.getPlayerFaction(playerAId);
    const factionB = this.getPlayerFaction(playerBId);
    return factionA !== factionB;
  }

  /**
   * Private snapshot sent ONLY over the target player's own socket.
   */
  getPrivateSelfSnapshot(playerId: string): PrivateSelfSkillSnapshot | null {
    const player = this.players.get(playerId);
    if (!player) return null;

    return {
      playerId: player.playerId,
      hasStormAuthority: player.isStormBearer,
      maxSkillSlots: getMaxSkillSlots(player.isStormBearer),
      equippedSkills: [...player.equippedSkills],
      cooldowns: { ...player.cooldowns },
      inCombat: player.inCombat,
      faction: this.getPlayerFaction(playerId),
      bossEventPhase: this.bossEventPhase,
    };
  }

  /**
   * Public match snapshot safe to broadcast to any client (`viewerPlayerId`).
   * Guarantees zero secret Storm Bearer leakage before the boss event starts.
   */
  getPublicMatchSnapshotForClient(viewerPlayerId: string): PublicMatchSnapshot {
    const revealed = this.bossEventPhase === 'revealed';
    const players: PublicPlayerSnapshot[] = [];

    for (const p of this.players.values()) {
      const isRevealedBearer =
        revealed && this.secretStormBearerId === p.playerId;

      if (!revealed) {
        // Strict pre-event anonymity:
        // - Always 4 visible slots (never expose 6 slots)
        // - Strip any Storm skill IDs from visible loadout
        // - Identical appearance ('standard') and faction ('coop')
        // - Never expose isStormBearer or storm colors/icons
        const sanitizedSkills = p.equippedSkills
          .slice(0, MAX_EQUIPPED_NORMAL)
          .map((id) => {
            if (!id) return null;
            const skill = getSkillById(id);
            if (!skill || skill.requiresStormAuthority) return null;
            return id;
          });

        players.push({
          playerId: p.playerId,
          displayName: p.displayName,
          x: p.x,
          y: p.y,
          facing: p.facing,
          hp: p.hp,
          maxHp: p.maxHp,
          faction: 'coop',
          appearance: 'standard',
          revealedStormBearer: false,
          visibleMaxSkillSlots: MAX_EQUIPPED_NORMAL,
          visibleEquippedSkillIds: sanitizedSkills,
        });
      } else {
        players.push({
          playerId: p.playerId,
          displayName: p.displayName,
          x: p.x,
          y: p.y,
          facing: p.facing,
          hp: p.hp,
          maxHp: p.maxHp,
          faction: isRevealedBearer ? 'storm_antagonist' : 'coop',
          appearance: isRevealedBearer ? 'storm_awakened' : 'standard',
          revealedStormBearer: isRevealedBearer,
          visibleMaxSkillSlots: getMaxSkillSlots(isRevealedBearer),
          visibleEquippedSkillIds: [...p.equippedSkills],
        });
      }
    }

    // viewerPlayerId is accepted for per-client routing/audit; public payload never leaks secrets to any viewer
    void viewerPlayerId;

    return {
      bossEventPhase: this.bossEventPhase,
      revealedStormBearerId: revealed ? this.secretStormBearerId : null,
      players,
    };
  }
}
