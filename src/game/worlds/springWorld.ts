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

const REGION_SIZE = 34;

export const springWorld: SeasonalWorldGenerator = {
  id: 'spring',

  getSpawnPoint(): Vector2 {
    return { x: TILE_SIZE * 0.5, y: TILE_SIZE * 0.5 };
  },

  sampleTile(wx: number, wy: number, rawSeed: number): TileSample {
    const seed = rawSeed + WORLD_META.spring.seedOffset;

    if (isInsideSpawnSafeRadius(wx, wy, 3)) {
      return {
        tile: isOnSpawnCenterPad(wx, wy) ? 'stone_path' : 'spring_meadow',
        biome: 'plains',
      };
    }

    // 1. Special Zone: Đền Hoa Anh Đào (Sakura Stone Sanctuary)
    const special = getNearestSpecialCenter(wx, wy, REGION_SIZE, seed + 11);
    if (special.dist <= 4.3) {
      if (special.dist <= 3.1) {
        return { tile: 'stone_path', biome: 'special' };
      }
      return { tile: 'spring_meadow', biome: 'special' };
    }

    // 2. Winding Crystal Rivers with periodic Wooden Bridges
    const warpX = fbm2D(wx * 0.04, wy * 0.04, seed + 5, 2) * 3.5;
    const warpY = fbm2D(wx * 0.04 + 19, wy * 0.04 - 7, seed + 9, 2) * 3.5;
    const riverRidge = ridgedNoise2D((wx + warpX) * 0.032, (wy + warpY) * 0.032, seed + 23, 2);

    if (riverRidge > 0.895) {
      // Natural wooden bridges along major cardinal intervals
      const onBridgeBand =
        (Math.abs(wx) % 18 <= 1 && Math.abs(special.dy) > 4) ||
        (Math.abs(wy) % 18 <= 1 && Math.abs(special.dx) > 4);
      if (onBridgeBand) {
        return { tile: 'bridge', biome: 'water' };
      }
      return { tile: 'water', biome: 'water' };
    }

    // 3. Plains vs Sakura Forest
    const forestNoise = fbm2D(wx * 0.075, wy * 0.075, seed + 41, 3);
    const trailNoise = ridgedNoise2D(wx * 0.048, wy * 0.048, seed + 63, 1);

    if (trailNoise > 0.935 && forestNoise < 0.62) {
      return { tile: 'dirt_path', biome: 'plains' };
    }

    if (forestNoise > 0.56) {
      return { tile: 'spring_grass', biome: 'forest' };
    }

    return {
      tile: forestNoise > 0.36 ? 'spring_meadow' : 'spring_grass',
      biome: 'plains',
    };
  },

  generateChunkProps(cx, cy, rawSeed, sampleFn): PropEntity[] {
    const seed = rawSeed + WORLD_META.spring.seedOffset;
    const props: PropEntity[] = [];

    iterateChunkTiles(cx, cy, (wx, wy) => {
      if (isInsideSpawnSafeRadius(wx, wy, 3)) return;

      const sample = sampleFn(wx, wy);
      if (sample.tile === 'water' || sample.tile === 'bridge' || sample.tile === 'cliff_wall') {
        return;
      }

      const special = getNearestSpecialCenter(wx, wy, REGION_SIZE, seed + 11);

      // Special Zone structures
      if (sample.biome === 'special') {
        const dx = Math.round(special.dx);
        const dy = Math.round(special.dy);
        if (dx === 0 && dy === 0) {
          props.push(createPropAtTile(`sp_shrine_${wx}_${wy}`, 'sakura_shrine', wx, wy));
          return;
        }
        if ((Math.abs(dx) === 3 && Math.abs(dy) === 3) || (Math.abs(dx) === 2 && Math.abs(dy) === 2)) {
          if (Math.abs(dx) === 2) {
            props.push(createPropAtTile(`sp_lan_${wx}_${wy}`, 'lantern', wx, wy));
          } else {
            props.push(createPropAtTile(`sp_pil_${wx}_${wy}`, 'ruin_pillar', wx, wy));
          }
          return;
        }
        return;
      }

      if (sample.tile === 'dirt_path' || sample.tile === 'stone_path') return;

      const r = hash2D(wx, wy, seed + 99);
      const nearWater =
        sampleFn(wx + 1, wy).tile === 'water' ||
        sampleFn(wx - 1, wy).tile === 'water' ||
        sampleFn(wx, wy + 1).tile === 'water' ||
        sampleFn(wx, wy - 1).tile === 'water';

      if (nearWater) return;

      if (sample.biome === 'forest') {
        // Spaced checkerboard bias so trees never choke paths completely
        if ((wx + wy) % 2 === 0 && r < 0.24) {
          props.push(createPropAtTile(`sp_tree_${wx}_${wy}`, 'spring_tree', wx, wy));
        } else if (r > 0.88 && r < 0.93) {
          props.push(createPropAtTile(`sp_bush_${wx}_${wy}`, 'bush', wx, wy));
        } else if (r >= 0.96) {
          props.push(createPropAtTile(`sp_rock_${wx}_${wy}`, 'boulder', wx, wy));
        }
      } else {
        if (r < 0.085) {
          props.push(createPropAtTile(`sp_flw_${wx}_${wy}`, 'flower_patch', wx, wy));
        } else if (r > 0.975 && (wx + wy) % 2 === 0) {
          props.push(createPropAtTile(`sp_ptree_${wx}_${wy}`, 'spring_tree', wx, wy));
        } else if (r > 0.955 && r <= 0.975) {
          props.push(createPropAtTile(`sp_pbush_${wx}_${wy}`, 'bush', wx, wy));
        }
      }
    });

    return props;
  },
};
