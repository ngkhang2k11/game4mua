import { TILE_SIZE, WORLD_META } from '../constants';
import { fbm2D, hash2D, ridgedNoise2D } from '../noise';
import type { PropEntity, Vector2 } from '../types';
import {
  createPropAtTile,
  getNearestSpecialCenter,
  isInsideSpawnSafeRadius,
  isOnSpawnCenterPad,
  iterateChunkTiles,
} from './shared';
import type { SeasonalWorldGenerator, TileSample } from './types';

const REGION_SIZE = 36;

export const autumnWorld: SeasonalWorldGenerator = {
  id: 'autumn',

  getSpawnPoint(): Vector2 {
    return { x: TILE_SIZE * 0.5, y: TILE_SIZE * 0.5 };
  },

  sampleTile(wx: number, wy: number, rawSeed: number): TileSample {
    const seed = rawSeed + WORLD_META.autumn.seedOffset;

    if (isInsideSpawnSafeRadius(wx, wy, 3)) {
      return {
        tile: isOnSpawnCenterPad(wx, wy) ? 'dirt_path' : 'autumn_grass',
        biome: 'plains',
      };
    }

    // 1. Special Zone: Trại Cổ Mùa Thu (Autumn Harvest Courtyard)
    const special = getNearestSpecialCenter(wx, wy, REGION_SIZE, seed + 29);
    if (Math.abs(special.dx) <= 4 && Math.abs(special.dy) <= 4) {
      if (Math.abs(special.dx) <= 3 && Math.abs(special.dy) <= 3) {
        return { tile: 'stone_path', biome: 'special' };
      }
      return { tile: 'dirt_path', biome: 'special' };
    }

    // 2. Oxbow Marsh Ponds & Narrow Creeks
    const pondNoise = fbm2D(wx * 0.065, wy * 0.065, seed + 13, 3);
    const creekNoise = ridgedNoise2D(wx * 0.036, wy * 0.036, seed + 51, 2);

    if (pondNoise < 0.27 || creekNoise > 0.925) {
      if (Math.abs(wx) % 16 <= 1 && creekNoise > 0.925) {
        return { tile: 'bridge', biome: 'water' };
      }
      return { tile: 'water', biome: 'water' };
    }

    // 3. Leaf-strewn Plains vs Crimson Maple Woods
    const woodsNoise = fbm2D(wx * 0.08 + 12, wy * 0.08 - 9, seed + 71, 3);
    const trail = ridgedNoise2D(wx * 0.042 - 5, wy * 0.042 + 8, seed + 89, 1);

    if (trail > 0.93) {
      return { tile: 'dirt_path', biome: 'plains' };
    }

    if (woodsNoise > 0.55) {
      return { tile: woodsNoise > 0.67 ? 'leaf_bed' : 'autumn_grass', biome: 'forest' };
    }

    return {
      tile: woodsNoise > 0.42 ? 'leaf_bed' : 'autumn_grass',
      biome: 'plains',
    };
  },

  generateChunkProps(cx, cy, rawSeed, sampleFn): PropEntity[] {
    const seed = rawSeed + WORLD_META.autumn.seedOffset;
    const props: PropEntity[] = [];

    iterateChunkTiles(cx, cy, (wx, wy) => {
      if (isInsideSpawnSafeRadius(wx, wy, 3)) return;
      const sample = sampleFn(wx, wy);
      if (sample.tile === 'water' || sample.tile === 'bridge') return;

      const special = getNearestSpecialCenter(wx, wy, REGION_SIZE, seed + 29);
      if (sample.biome === 'special') {
        const dx = Math.round(special.dx);
        const dy = Math.round(special.dy);
        if (dx === 0 && dy === 0) {
          props.push(createPropAtTile(`au_cen_${wx}_${wy}`, 'red_maple', wx, wy));
          return;
        }
        // Courtyard fences leaving cardinal entrances clear
        if (Math.abs(dy) === 3 && Math.abs(dx) >= 2 && Math.abs(dx) <= 3) {
          props.push(createPropAtTile(`au_fen_${wx}_${wy}`, 'fence_h', wx, wy));
          return;
        }
        if (Math.abs(dx) === 2 && Math.abs(dy) === 2) {
          props.push(createPropAtTile(`au_lan_${wx}_${wy}`, 'lantern', wx, wy));
          return;
        }
        if (dx === -2 && dy === 1) {
          props.push(createPropAtTile(`au_crt_${wx}_${wy}`, 'wooden_crate', wx, wy));
          return;
        }
        return;
      }

      if (sample.tile === 'dirt_path' || sample.tile === 'stone_path') return;

      const r = hash2D(wx, wy, seed + 123);
      const nearWater =
        sampleFn(wx + 1, wy).tile === 'water' ||
        sampleFn(wx - 1, wy).tile === 'water' ||
        sampleFn(wx, wy + 1).tile === 'water' ||
        sampleFn(wx, wy - 1).tile === 'water';
      if (nearWater) return;

      if (sample.biome === 'forest') {
        if ((wx + wy) % 2 === 0 && r < 0.23) {
          const kind = r < 0.11 ? 'red_maple' : 'autumn_tree';
          props.push(createPropAtTile(`au_tree_${wx}_${wy}`, kind, wx, wy));
        } else if (r > 0.9 && r < 0.94) {
          props.push(createPropAtTile(`au_stump_${wx}_${wy}`, 'stump', wx, wy));
        } else if (r >= 0.955) {
          props.push(createPropAtTile(`au_boul_${wx}_${wy}`, 'boulder', wx, wy));
        }
      } else {
        if (r < 0.03) {
          props.push(createPropAtTile(`au_p_stump_${wx}_${wy}`, 'stump', wx, wy));
        } else if (r > 0.95 && r < 0.975) {
          props.push(createPropAtTile(`au_p_crate_${wx}_${wy}`, 'wooden_crate', wx, wy));
        } else if (r >= 0.975 && (wx + wy) % 2 === 0) {
          props.push(createPropAtTile(`au_p_tree_${wx}_${wy}`, 'autumn_tree', wx, wy));
        }
      }
    });

    return props;
  },
};
