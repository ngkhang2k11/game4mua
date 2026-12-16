import type { BiomeKind, SeasonWorldId, TileType } from './types';

export const TILE_SIZE = 32;
export const CHUNK_TILES = 16; // 16x16 tiles per chunk
export const CHUNK_PX = TILE_SIZE * CHUNK_TILES; // 512x512 world pixels per chunk

export const CHUNK_LOAD_RADIUS = 2; // 5x5 = 25 chunks around player
export const CHUNK_UNLOAD_RADIUS = 3;

export const DEFAULT_WORLD_SEED = 202604;

export const PLAYER_SPEED = 152;
export const PLAYER_SPRITE_WIDTH = 32;
export const PLAYER_SPRITE_HEIGHT = 40;
export const PLAYER_HITBOX_WIDTH = 16;
export const PLAYER_HITBOX_HEIGHT = 12;

export const PLAYER_MAX_HP = 100;
export const PLAYER_BASE_DAMAGE = 22;
export const PLAYER_ATTACK_COOLDOWN = 0.34;
export const PLAYER_ATTACK_RANGE = 48;
export const PLAYER_INVULN_DURATION = 0.85;

export const DEFAULT_CAMERA_ZOOM = 2;
export const CAMERA_SMOOTHING = 10;

export const SOLID_TILES: ReadonlySet<TileType> = new Set<TileType>([
  'water',
  'cliff_wall',
]);

export const WORLD_ORDER: readonly SeasonWorldId[] = [
  'spring',
  'summer',
  'autumn',
  'winter',
];

export const WORLD_META: Record<
  SeasonWorldId,
  {
    name: string;
    shortName: string;
    subtitle: string;
    accent: string;
    bgColor: string;
    seedOffset: number;
  }
> = {
  spring: {
    name: 'Thế Giới Xuân',
    shortName: 'Xuân',
    subtitle: 'Đồng hoa anh đào & suối ngọc',
    accent: '#f59dc4',
    bgColor: '#233d28',
    seedOffset: 101,
  },
  summer: {
    name: 'Thế Giới Hạ',
    shortName: 'Hạ',
    subtitle: 'Quần đảo nắng vàng & ốc đảo cổ',
    accent: '#f2b844',
    bgColor: '#2a3d1f',
    seedOffset: 202,
  },
  autumn: {
    name: 'Thế Giới Thu',
    shortName: 'Thu',
    subtitle: 'Rừng phong đỏ & trại cổ mùa gặt',
    accent: '#e07a3d',
    bgColor: '#3d281c',
    seedOffset: 303,
  },
  winter: {
    name: 'Thế Giới Đông',
    shortName: 'Đông',
    subtitle: 'Hồ băng vĩnh cửu & đài tuyết',
    accent: '#7cc4eb',
    bgColor: '#1f2d38',
    seedOffset: 404,
  },
};

export const BIOME_LABELS: Record<BiomeKind, string> = {
  plains: 'Đồng bằng',
  forest: 'Khu rừng',
  water: 'Sông hồ',
  special: 'Khu vực đặc biệt',
};

export const TILE_MINIMAP_COLORS: Record<TileType, string> = {
  spring_grass: '#5ca856',
  spring_meadow: '#75bd65',
  summer_grass: '#70b342',
  sun_stone: '#d4bd85',
  autumn_grass: '#c47937',
  leaf_bed: '#d96c38',
  winter_snow: '#ddeaf2',
  packed_snow: '#c1d6e5',
  stone_path: '#9b9589',
  dirt_path: '#a87d52',
  sand: '#e6ca83',
  water: '#2e74a6',
  ice: '#98d2eb',
  bridge: '#9b643b',
  cliff_wall: '#48444f',
};
