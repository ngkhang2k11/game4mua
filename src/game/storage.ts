import type { CardinalDirection, PlayerGender, SeasonWorldId } from './types';
import { WORLD_ORDER } from './constants';

export const PROGRESS_STORAGE_KEY = 'four_seasons_world_progress_v1';

export interface SavedWorldPoseRecord {
  x: number;
  y: number;
  facing: CardinalDirection;
}

/**
 * Versioned progression record decoupled from UI and ready for future multiplayer server sync.
 */
export interface PlayerProgressRecord {
  schemaVersion: 1;
  syncVersion: number;
  updatedAt: number;
  worldId: SeasonWorldId;
  seed: number;
  gender?: PlayerGender;
  runGateSalt?: number;
  level: number;
  levelPoints: number;
  totalPowerPoints: number;
  kills: number;
  defeatedByWorld: Partial<Record<SeasonWorldId, string[]>>;
  posesByWorld: Partial<Record<SeasonWorldId, SavedWorldPoseRecord>>;
  unlockedSkills?: string[];
  equippedSkills?: (string | null)[];
  skillLevels?: Record<string, number>;
  pendingSkillChoices?: number;
}

export interface ProgressStorageAdapter {
  load(): PlayerProgressRecord | null;
  save(record: PlayerProgressRecord): void;
  clear(): void;
}

function isValidWorldId(value: unknown): value is SeasonWorldId {
  return (
    typeof value === 'string' &&
    (WORLD_ORDER as readonly string[]).includes(value)
  );
}

function isValidFacing(value: unknown): value is CardinalDirection {
  return (
    value === 'down' || value === 'up' || value === 'left' || value === 'right'
  );
}

function isValidGender(value: unknown): value is PlayerGender {
  return value === 'male' || value === 'female';
}

export function serializeProgressRecord(record: PlayerProgressRecord): string {
  return JSON.stringify(record);
}

export function deserializeProgressRecord(
  raw: string | null
): PlayerProgressRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerProgressRecord>;
    if (!parsed || parsed.schemaVersion !== 1) return null;
    if (!isValidWorldId(parsed.worldId)) return null;
    if (
      typeof parsed.level !== 'number' ||
      !Number.isFinite(parsed.level) ||
      parsed.level < 1
    ) {
      return null;
    }

    const defeatedByWorld: Partial<Record<SeasonWorldId, string[]>> = {};
    if (parsed.defeatedByWorld && typeof parsed.defeatedByWorld === 'object') {
      for (const w of WORLD_ORDER) {
        const list = parsed.defeatedByWorld[w];
        if (Array.isArray(list)) {
          defeatedByWorld[w] = list.filter((id): id is string => typeof id === 'string');
        }
      }
    }

    const posesByWorld: Partial<Record<SeasonWorldId, SavedWorldPoseRecord>> = {};
    if (parsed.posesByWorld && typeof parsed.posesByWorld === 'object') {
      for (const w of WORLD_ORDER) {
        const pose = parsed.posesByWorld[w];
        if (
          pose &&
          typeof pose.x === 'number' &&
          Number.isFinite(pose.x) &&
          typeof pose.y === 'number' &&
          Number.isFinite(pose.y) &&
          isValidFacing(pose.facing)
        ) {
          posesByWorld[w] = { x: pose.x, y: pose.y, facing: pose.facing };
        }
      }
    }

    return {
      schemaVersion: 1,
      syncVersion:
        typeof parsed.syncVersion === 'number' && Number.isFinite(parsed.syncVersion)
          ? Math.max(0, Math.trunc(parsed.syncVersion))
          : 0,
      updatedAt:
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : Date.now(),
      worldId: parsed.worldId,
      seed:
        typeof parsed.seed === 'number' && Number.isFinite(parsed.seed)
          ? Math.trunc(parsed.seed)
          : 202604,
      ...(isValidGender(parsed.gender) ? { gender: parsed.gender } : {}),
      ...(typeof parsed.runGateSalt === 'number' &&
      Number.isFinite(parsed.runGateSalt)
        ? { runGateSalt: Math.trunc(parsed.runGateSalt) }
        : {}),
      level: Math.max(1, Math.trunc(parsed.level)),
      levelPoints:
        typeof parsed.levelPoints === 'number' && Number.isFinite(parsed.levelPoints)
          ? Math.max(0, Math.round(parsed.levelPoints))
          : 0,
      totalPowerPoints:
        typeof parsed.totalPowerPoints === 'number' &&
        Number.isFinite(parsed.totalPowerPoints)
          ? Math.max(0, Math.round(parsed.totalPowerPoints))
          : 0,
      kills:
        typeof parsed.kills === 'number' && Number.isFinite(parsed.kills)
          ? Math.max(0, Math.trunc(parsed.kills))
          : 0,
      defeatedByWorld,
      posesByWorld,
      ...(Array.isArray(parsed.unlockedSkills)
        ? {
            unlockedSkills: parsed.unlockedSkills.filter(
              (id): id is string => typeof id === 'string'
            ),
          }
        : {}),
      ...(Array.isArray(parsed.equippedSkills)
        ? {
            equippedSkills: parsed.equippedSkills.map((id) =>
              typeof id === 'string' ? id : null
            ),
          }
        : {}),
      ...(parsed.skillLevels && typeof parsed.skillLevels === 'object'
        ? {
            skillLevels: Object.fromEntries(
              Object.entries(parsed.skillLevels).filter(
                ([k, v]) =>
                  typeof k === 'string' && typeof v === 'number' && Number.isFinite(v)
              )
            ),
          }
        : {}),
      ...(typeof parsed.pendingSkillChoices === 'number' &&
      Number.isFinite(parsed.pendingSkillChoices)
        ? {
            pendingSkillChoices: Math.max(0, Math.trunc(parsed.pendingSkillChoices)),
          }
        : {}),
    };
  } catch {
    return null;
  }
}

export class LocalStorageProgressAdapter implements ProgressStorageAdapter {
  private readonly storageKey: string;

  constructor(storageKey = PROGRESS_STORAGE_KEY) {
    this.storageKey = storageKey;
  }

  load(): PlayerProgressRecord | null {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      return deserializeProgressRecord(window.localStorage.getItem(this.storageKey));
    } catch {
      return null;
    }
  }

  save(record: PlayerProgressRecord): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(
        this.storageKey,
        serializeProgressRecord(record)
      );
    } catch {
      // Ignore quota / private-mode storage errors silently
    }
  }

  clear(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.removeItem(this.storageKey);
    } catch {
      // Ignore storage access errors
    }
  }
}

/**
 * Memory-backed adapter for deterministic unit tests and headless environments.
 */
export class InMemoryProgressAdapter implements ProgressStorageAdapter {
  private raw: string | null = null;

  load(): PlayerProgressRecord | null {
    return deserializeProgressRecord(this.raw);
  }

  save(record: PlayerProgressRecord): void {
    this.raw = serializeProgressRecord(record);
  }

  clear(): void {
    this.raw = null;
  }
}
