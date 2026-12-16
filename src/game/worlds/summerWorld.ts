import { TILE_SIZE, WORLD_META } from '../constants';
import { fbm2D, hash2D } from '../noise';
import type { PropEntity, Vector2 } from '../types';
import {
  createPropAtTile,
  getNearestSpecialCenter,
  isInsideSpawnSafeRadius,
  isOnSpawnCenterPad,
  iterateChunkTiles,
} from './shared';
import type { SeasonalWorldGenerator, TileSample } from './types';

const REGION_SIZE = 38;

export const summerWorld: SeasonalWorldGenerator = {
  id: 'summer',

  getSpawnPoint(): Vector2 {
    return { x: TILE_SIZE * 0.5, y: TILE_SIZE * 0.5 };
  },

  sampleTile(wx: number, wy: number, rawSeed: number): TileSample {
    const seed = rawSeed + WORLD_META.summer.seedOffset;

    if (isInsideSpawnSafeRadius(wx, wy, 3)) {
      return {
        tile: isOnSpawnCenterPad(wx, wy) ? 'sun_stone' : 'sand',
        biome: 'plains',
      };
    }

    // 1. Special Zone: Di Tích Ốc Đảo (Sunlit Sandstone Ruins)
    const special = getNearestSpecialCenter(wx, wy, REGION_SIZE, seed + 19);
    if (special.dist <= 4.6) {
      if (special.dist <= 3.3) {
        return { tile: 'sun_stone', biome: 'special' };
      }
      return { tile: 'sand', biome: 'special' };
    }

    // 2. Archipelago Lagoons & Sandy Beaches
    const elevation = fbm2D(wx * 0.055, wy * 0.055, seed + 7, 3);
    if (elevation < 0.34) {
      // Wooden boardwalk piers crossing narrow channels
      const onBoardwalk = Math.abs(wx) % 20 === 0 || Math.abs(wy) % 20 === 0;
      if (onBoardwalk && elevation > 0.25) {
        return { tile: 'bridge', biome: 'water' };
      }
      return { tile: 'water', biome: 'water' };
    }

    if (elevation < 0.43) {
      return { tile: 'sand', biome: 'plains' };
    }

    // 3. Coastal Jungle vs Sunlit Savannah Plains
    const grove = fbm2D(wx * 0.085 + 31, wy * 0.085 - 14, seed + 31, 3);
    if (grove > 0.57) {
      return { tile: 'summer_grass', biome: 'forest' };
    }

    return { tile: 'summer_grass', biome: 'plains' };
  },

  generateChunkProps(cx, cy, rawSeed, sampleFn): PropEntity[] {
    const seed = rawSeed + WORLD_META.summer.seedOffset;
    const props: PropEntity[] = [];

    iterateChunkTiles(cx, cy, (wx, wy) => {
      if (isInsideSpawnSafeRadius(wx, wy, 3)) return;
      const sample = sampleFn(wx, wy);
      if (sample.tile === 'water' || sample.tile === 'bridge') return;

      const special = getNearestSpecialCenter(wx, wy, REGION_SIZE, seed + 19);
      if (sample.biome === 'special') {
        const dx = Math.round(special.dx);
        const dy = Math.round(special.dy);
        if (dx === 0 && dy === 0) {
          props.push(createPropAtTile(`su_totem_${wx}_${wy}`, 'sun_totem', wx, wy));
          return;
        }
        if (Math.abs(dx) === 3 && Math.abs(dy) === 3) {
          props.push(createPropAtTile(`su_pil_${wx}_${wy}`, 'ruin_pillar', wx, wy));
          return;
        }
        if (dx === 2 && dy === 0) {
          props.push(createPropAtTile(`su_crate_${wx}_${wy}`, 'wooden_crate', wx, wy));
          return;
        }
        return;
      }

      const r = hash2D(wx, wy, seed + 77);
      const nearWater =
        sampleFn(wx + 1, wy).tile === 'water' ||
        sampleFn(wx - 1, wy).tile === 'water' ||
        sampleFn(wx, wy + 1).tile === 'water' ||
        sampleFn(wx, wy - 1).tile === 'water';

      if (sample.tile === 'sand') {
        if (!nearWater && (wx + wy) % 2 === 0 && r < 0.11) {
          props.push(createPropAtTile(`su_palm_${wx}_${wy}`, 'palm_tree', wx, wy));
        } else if (r > 0.965) {
          props.push(createPropAtTile(`su_boulder_${wx}_${wy}`, 'boulder', wx, wy));
        } else if (r > 0.945 && r <= 0.965) {
          props.push(createPropAtTile(`su_scrate_${wx}_${wy}`, 'wooden_crate', wx, wy));
        }
        return;
      }

      if (sample.biome === 'forest') {
        if ((wx + wy) % 2 === 0 && r < 0.22) {
          props.push(createPropAtTile(`su_oak_${wx}_${wy}`, 'summer_tree', wx, wy));
        } else if (r > 0.91 && r < 0.95) {
          props.push(createPropAtTile(`su_rock_${wx}_${wy}`, 'boulder', wx, wy));
        } else if (r >= 0.96) {
          props.push(createPropAtTile(`su_bush_${wx}_${wy}`, 'bush', wx, wy));
        }
      } else {
        if (r < 0.035) {
          props.push(createPropAtTile(`su_p_rock_${wx}_${wy}`, 'boulder', wx, wy));
        } else if (r > 0.965 && (wx + wy) % 2 === 0) {
          props.push(createPropAtTile(`su_p_palm_${wx}_${wy}`, 'palm_tree', wx, wy));
        }
      }
    });

    return props;
  },
};
