export type GameState = 'title' | 'playing' | 'paused' | 'gameover';

export type CardinalDirection = 'down' | 'up' | 'left' | 'right';

export type PlayerGender = 'male' | 'female';

export type SeasonWorldId = 'spring' | 'summer' | 'autumn' | 'winter';

export type BiomeKind = 'plains' | 'forest' | 'water' | 'special';

export type MonsterTierId =
  | 'low'
  | 'low_mid'
  | 'mid'
  | 'mid_high'
  | 'high'
  | 'very_high'
  | 'extreme'
  | 'overlord';

export type MonsterBehaviorType =
  | 'stalker'
  | 'skirmisher'
  | 'charger'
  | 'guardian';

export type MonsterSpeciesId =
  | 'blossom_slime'
  | 'petal_wisp'
  | 'moss_boar'
  | 'sand_crab'
  | 'sun_beetle'
  | 'oasis_golem'
  | 'acorn_imp'
  | 'spore_shroom'
  | 'bark_treant'
  | 'frost_wolf'
  | 'ice_wisp'
  | 'yeti_brute'
  | 'storm_overlord';

export type MonsterAiState =
  | 'idle'
  | 'patrol'
  | 'chase'
  | 'sprint'
  | 'flee'
  | 'windup'
  | 'attack'
  | 'skill_windup'
  | 'skill_cast'
  | 'teleport_out'
  | 'teleport_in'
  | 'heal'
  | 'recover'
  | 'return';

export type MonsterSkillKind = 'none' | 'barrage' | 'nova' | 'shockwave' | 'rally';

export interface MonsterTierSpec {
  id: MonsterTierId;
  rank: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  roman: string;
  label: string;
  color: string;
  maxHp: number;
  damage: number;
  speed: number;
  detectRange: number;
  powerReward: number;
  scaleMultiplier: number;
  knockbackResist: number;
  cooldownScale: number;
}

export interface MonsterSpeciesSpec {
  id: MonsterSpeciesId;
  name: string;
  worldId: SeasonWorldId;
  behavior: MonsterBehaviorType;
  attackRange: number;
  windupDuration: number;
  attackCooldown: number;
  preferredMinRange: number;
  spriteSize: number;
  hitboxSize: number;
  projectileColor?: string;
}

export interface MonsterEntity {
  id: string;
  species: MonsterSpeciesId;
  tier: MonsterTierId;
  tierRank: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  worldId: SeasonWorldId;
  behavior: MonsterBehaviorType;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  facing: CardinalDirection;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  detectRange: number;
  leashRange: number;
  attackRange: number;
  powerReward: number;
  spriteSize: number;
  hitboxWidth: number;
  hitboxHeight: number;
  knockbackResist: number;
  aiState: MonsterAiState;
  stateTimer: number;
  attackCooldownTimer: number;
  skillCooldownTimer: number;
  teleportCooldownTimer: number;
  healCooldownTimer: number;
  sprintCooldownTimer: number;
  healCount: number;
  healTickAccumulator: number;
  activeSkillKind: MonsterSkillKind;
  teleportTargetX: number;
  teleportTargetY: number;
  isSprinting: boolean;
  patrolTargetX: number;
  patrolTargetY: number;
  chargeDirX: number;
  chargeDirY: number;
  hitFlashTimer: number;
  slowTimer: number;
  slowPct: number;
  stunTimer: number;
  knockbackVx: number;
  knockbackVy: number;
  walkPhase: number;
  koTimer: number;
  dead: boolean;
  rewardClaimed: boolean;
}

export interface ProjectileEntity {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
}

export interface FloatingDamageText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
}

export interface AttackSlashEffect {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  radius: number;
  timer: number;
  duration: number;
}

export interface Vector2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type TileType =
  | 'spring_grass'
  | 'spring_meadow'
  | 'summer_grass'
  | 'sun_stone'
  | 'autumn_grass'
  | 'leaf_bed'
  | 'winter_snow'
  | 'packed_snow'
  | 'stone_path'
  | 'dirt_path'
  | 'sand'
  | 'water'
  | 'ice'
  | 'bridge'
  | 'cliff_wall';

export type PropKind =
  | 'spring_tree'
  | 'sakura_shrine'
  | 'summer_tree'
  | 'palm_tree'
  | 'sun_totem'
  | 'autumn_tree'
  | 'red_maple'
  | 'stump'
  | 'winter_pine'
  | 'frost_pine'
  | 'ice_crystal'
  | 'boulder'
  | 'snow_rock'
  | 'ruin_pillar'
  | 'wooden_crate'
  | 'fence_h'
  | 'lantern'
  | 'flower_patch'
  | 'bush';

export interface PropEntity {
  id: string;
  kind: PropKind;
  x: number;
  y: number;
  width: number;
  height: number;
  sortY: number;
  collider: Rect | null;
}

export interface WorldChunk {
  cx: number;
  cy: number;
  key: string;
  tiles: TileType[];
  waterTileIndices: number[];
  props: PropEntity[];
  terrainCanvas: HTMLCanvasElement | null;
}

export interface WorldQueryProvider {
  readonly tileSize: number;
  readonly chunkTiles: number;
  readonly chunkPx: number;
  getTileAt(tx: number, ty: number): TileType | undefined;
  queryPropsInRect(rect: Rect, out: PropEntity[], seenIds?: Set<string>): PropEntity[];
  queryDynamicObstacles?(rect: Rect, out: Rect[]): void;
}

export interface PlayerState {
  gender: PlayerGender;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  facing: CardinalDirection;
  isMoving: boolean;
  walkPhase: number;
  spriteWidth: number;
  spriteHeight: number;
  hitboxWidth: number;
  hitboxHeight: number;
  hp: number;
  maxHp: number;
  baseDamage: number;
  level: number;
  levelPoints: number;
  powerPoints: number;
  kills: number;
  defenseReduction: number;
  evolutionStage: number;
  evolutionLabel: string;
  skillPowerBonus: number;
  skillSlotCapacity: number;
  levelUpEffectTimer: number;
  invulnTimer: number;
  hitFlashTimer: number;
  attackCooldown: number;
  attackBufferTimer: number;
  shieldHp: number;
  shieldTimer: number;
  speedBuffPct: number;
  speedBuffTimer: number;
  combatTimer: number;
  knockbackVx: number;
  knockbackVy: number;
}

export interface CameraState {
  x: number;
  y: number;
  viewWidth: number;
  viewHeight: number;
  zoom: number;
  shakeTrauma: number;
}

export interface VisibleTileRange {
  startCol: number;
  endCol: number;
  startRow: number;
  endRow: number;
}

export interface RenderStats {
  chunksDrawn: number;
  propsDrawn: number;
  monstersDrawn: number;
  loadedChunks: number;
}

export interface HudSnapshot {
  gameState: GameState;
  gender: PlayerGender;
  worldId: SeasonWorldId;
  worldLabel: string;
  biomeLabel: string;
  tileX: number;
  tileY: number;
  chunkX: number;
  chunkY: number;
  loadedChunks: number;
  seed: number;
  facing: CardinalDirection;
  isMoving: boolean;
  hp: number;
  maxHp: number;
  level: number;
  levelPoints: number;
  nextLevelPoints: number;
  isMaxLevel: boolean;
  powerPoints: number;
  attackDamage: number;
  defensePct: number;
  evolutionStage: number;
  evolutionLabel: string;
  levelUpBannerLevel: number | null;
  levelUpBannerStage: string;
  levelUpBannerSkill: string | null;
  kills: number;
  muted: boolean;
  hasStormAuthority: boolean;
  stormRevealed: boolean;
  inCombat: boolean;
  maxSkillSlots: number;
  unlockedSkills: string[];
  equippedSkills: (string | null)[];
  skillLevels: Record<string, number>;
  pendingSkillChoices: number;
  skillCooldowns: Record<string, number>;
  shieldHp: number;
  nearbyGate: {
    targetWorld: SeasonWorldId;
    label: string;
    targetWorldName: string;
    accent: string;
  } | null;
  gateTransitionLabel: string | null;
  inEyeOfStorm: boolean;
  eyeOfStormDistanceTiles: number;
  eyeOfStormDirection: string;
  eyeOfStormBoss: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    tierLabel: string;
  } | null;
}
