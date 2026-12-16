import type {
  MonsterSpeciesId,
  MonsterSpeciesSpec,
  MonsterTierId,
  MonsterTierSpec,
  SeasonWorldId,
} from '../types';

export const MONSTER_TIER_ORDER: readonly MonsterTierId[] = [
  'low',
  'low_mid',
  'mid',
  'mid_high',
  'high',
  'very_high',
  'extreme',
];

export function isEliteMonsterTier(tierId: MonsterTierId): boolean {
  return MONSTER_TIERS[tierId].rank >= 5;
}

/**
 * 7-tier exponential / non-linear monster progression.
 * Tiers V (Cao) and above gain massive HP pools, poise, and elite combat abilities.
 */
export const MONSTER_TIERS: Record<MonsterTierId, MonsterTierSpec> = {
  low: {
    id: 'low',
    rank: 1,
    roman: 'I',
    label: 'Thấp',
    color: '#9fd977',
    maxHp: 45,
    damage: 6,
    speed: 58,
    detectRange: 135,
    powerReward: 10,
    scaleMultiplier: 0.96,
    knockbackResist: 0,
    cooldownScale: 1.05,
  },
  low_mid: {
    id: 'low_mid',
    rank: 2,
    roman: 'II',
    label: 'Trung bình thấp',
    color: '#6ec4db',
    maxHp: 180,
    damage: 16,
    speed: 72,
    detectRange: 168,
    powerReward: 40,
    scaleMultiplier: 1.04,
    knockbackResist: 0.22,
    cooldownScale: 0.94,
  },
  mid: {
    id: 'mid',
    rank: 3,
    roman: 'III',
    label: 'Trung bình',
    color: '#f2d252',
    maxHp: 800,
    damage: 45,
    speed: 88,
    detectRange: 205,
    powerReward: 180,
    scaleMultiplier: 1.14,
    knockbackResist: 0.45,
    cooldownScale: 0.84,
  },
  mid_high: {
    id: 'mid_high',
    rank: 4,
    roman: 'IV',
    label: 'Trung bình cao',
    color: '#f2983d',
    maxHp: 3800,
    damage: 125,
    speed: 105,
    detectRange: 248,
    powerReward: 850,
    scaleMultiplier: 1.24,
    knockbackResist: 0.65,
    cooldownScale: 0.75,
  },
  high: {
    id: 'high',
    rank: 5,
    roman: 'V',
    label: 'Cao',
    color: '#e65545',
    maxHp: 22000,
    damage: 360,
    speed: 124,
    detectRange: 295,
    powerReward: 4500,
    scaleMultiplier: 1.36,
    knockbackResist: 0.82,
    cooldownScale: 0.68,
  },
  very_high: {
    id: 'very_high',
    rank: 6,
    roman: 'VI',
    label: 'Rất cao',
    color: '#d957b8',
    maxHp: 150000,
    damage: 1100,
    speed: 144,
    detectRange: 348,
    powerReward: 26000,
    scaleMultiplier: 1.48,
    knockbackResist: 0.92,
    cooldownScale: 0.6,
  },
  extreme: {
    id: 'extreme',
    rank: 7,
    roman: 'VII',
    label: 'Cực cao',
    color: '#ff426e',
    maxHp: 1200000,
    damage: 3600,
    speed: 166,
    detectRange: 410,
    powerReward: 180000,
    scaleMultiplier: 1.62,
    knockbackResist: 0.97,
    cooldownScale: 0.52,
  },
  overlord: {
    id: 'overlord',
    rank: 8,
    roman: 'VIII',
    label: 'Thống Lĩnh',
    color: '#c985ff',
    maxHp: 5200000,
    damage: 5400,
    speed: 176,
    detectRange: 460,
    powerReward: 600000,
    scaleMultiplier: 1.88,
    knockbackResist: 0.99,
    cooldownScale: 0.46,
  },
};

export const MONSTER_SPECIES: Record<MonsterSpeciesId, MonsterSpeciesSpec> = {
  // Spring Ecosystem
  blossom_slime: {
    id: 'blossom_slime',
    name: 'Nhớt Hoa Đào',
    worldId: 'spring',
    behavior: 'stalker',
    attackRange: 28,
    windupDuration: 0.34,
    attackCooldown: 1.15,
    preferredMinRange: 18,
    spriteSize: 28,
    hitboxSize: 16,
  },
  petal_wisp: {
    id: 'petal_wisp',
    name: 'Linh Hoa Xuân',
    worldId: 'spring',
    behavior: 'skirmisher',
    attackRange: 150,
    windupDuration: 0.42,
    attackCooldown: 1.75,
    preferredMinRange: 88,
    spriteSize: 28,
    hitboxSize: 14,
    projectileColor: '#ff94c8',
  },
  moss_boar: {
    id: 'moss_boar',
    name: 'Lợn Rừng Rêu',
    worldId: 'spring',
    behavior: 'charger',
    attackRange: 115,
    windupDuration: 0.48,
    attackCooldown: 2.1,
    preferredMinRange: 36,
    spriteSize: 32,
    hitboxSize: 18,
  },

  // Summer Ecosystem
  sand_crab: {
    id: 'sand_crab',
    name: 'Cua Cát Nắng',
    worldId: 'summer',
    behavior: 'stalker',
    attackRange: 28,
    windupDuration: 0.32,
    attackCooldown: 1.1,
    preferredMinRange: 18,
    spriteSize: 28,
    hitboxSize: 16,
  },
  sun_beetle: {
    id: 'sun_beetle',
    name: 'Bọ Hùng Mặt Trời',
    worldId: 'summer',
    behavior: 'charger',
    attackRange: 120,
    windupDuration: 0.46,
    attackCooldown: 1.95,
    preferredMinRange: 36,
    spriteSize: 30,
    hitboxSize: 18,
  },
  oasis_golem: {
    id: 'oasis_golem',
    name: 'Hộ Vệ Đá Nắng',
    worldId: 'summer',
    behavior: 'guardian',
    attackRange: 38,
    windupDuration: 0.54,
    attackCooldown: 1.65,
    preferredMinRange: 22,
    spriteSize: 36,
    hitboxSize: 20,
  },

  // Autumn Ecosystem
  acorn_imp: {
    id: 'acorn_imp',
    name: 'Tiểu Yêu Hạt Dẻ',
    worldId: 'autumn',
    behavior: 'stalker',
    attackRange: 28,
    windupDuration: 0.32,
    attackCooldown: 1.05,
    preferredMinRange: 18,
    spriteSize: 28,
    hitboxSize: 16,
  },
  spore_shroom: {
    id: 'spore_shroom',
    name: 'Nấm Bào Tử Đỏ',
    worldId: 'autumn',
    behavior: 'skirmisher',
    attackRange: 145,
    windupDuration: 0.44,
    attackCooldown: 1.8,
    preferredMinRange: 84,
    spriteSize: 28,
    hitboxSize: 16,
    projectileColor: '#f5a142',
  },
  bark_treant: {
    id: 'bark_treant',
    name: 'Mộc Tinh Phong Đỏ',
    worldId: 'autumn',
    behavior: 'guardian',
    attackRange: 38,
    windupDuration: 0.55,
    attackCooldown: 1.7,
    preferredMinRange: 22,
    spriteSize: 36,
    hitboxSize: 20,
  },

  // Winter Ecosystem
  frost_wolf: {
    id: 'frost_wolf',
    name: 'Sói Băng Giá',
    worldId: 'winter',
    behavior: 'charger',
    attackRange: 125,
    windupDuration: 0.44,
    attackCooldown: 1.85,
    preferredMinRange: 38,
    spriteSize: 32,
    hitboxSize: 18,
  },
  ice_wisp: {
    id: 'ice_wisp',
    name: 'Hồn Tuyết Kết Tinh',
    worldId: 'winter',
    behavior: 'skirmisher',
    attackRange: 155,
    windupDuration: 0.42,
    attackCooldown: 1.75,
    preferredMinRange: 92,
    spriteSize: 28,
    hitboxSize: 14,
    projectileColor: '#8ae2ff',
  },
  yeti_brute: {
    id: 'yeti_brute',
    name: 'Khổng Lồ Tuyết',
    worldId: 'winter',
    behavior: 'guardian',
    attackRange: 40,
    windupDuration: 0.56,
    attackCooldown: 1.75,
    preferredMinRange: 24,
    spriteSize: 38,
    hitboxSize: 22,
  },

  // Eye of the Storm Supreme Overlord
  storm_overlord: {
    id: 'storm_overlord',
    name: 'Thống Lĩnh Mắt Bão',
    worldId: 'winter',
    behavior: 'guardian',
    attackRange: 64,
    windupDuration: 0.44,
    attackCooldown: 1.35,
    preferredMinRange: 28,
    spriteSize: 40,
    hitboxSize: 26,
    projectileColor: '#c985ff',
  },
};

export const WORLD_SPECIES_POOL: Record<SeasonWorldId, readonly MonsterSpeciesId[]> = {
  spring: ['blossom_slime', 'petal_wisp', 'moss_boar'],
  summer: ['sand_crab', 'sun_beetle', 'oasis_golem'],
  autumn: ['acorn_imp', 'spore_shroom', 'bark_treant'],
  winter: ['frost_wolf', 'ice_wisp', 'yeti_brute'],
};

/**
 * Computes effective monster stats combining 7-tier power progression with subtle species specialization.
 */
export function computeMonsterStats(
  tierId: MonsterTierId,
  speciesId: MonsterSpeciesId
) {
  const tier = MONSTER_TIERS[tierId];
  const species = MONSTER_SPECIES[speciesId];

  const hpMult =
    species.behavior === 'guardian'
      ? 1.28
      : species.behavior === 'skirmisher'
      ? 0.82
      : 1.0;
  const speedMult =
    species.behavior === 'charger'
      ? 1.12
      : species.behavior === 'guardian'
      ? 0.84
      : 1.0;

  return {
    tierRank: tier.rank,
    maxHp: Math.round(tier.maxHp * hpMult),
    damage: tier.damage,
    speed: Math.round(tier.speed * speedMult),
    detectRange: tier.detectRange,
    powerReward: tier.powerReward,
    spriteSize: Math.round(species.spriteSize * tier.scaleMultiplier),
    knockbackResist: tier.knockbackResist,
  };
}
