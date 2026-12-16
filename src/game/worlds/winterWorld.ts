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

export const winterWorld: SeasonalWorldGenerator = {
  id: 'winter',

  getSpawnPoint(): Vector2 {
    return { x: TILE_SIZE * 0.5, y: TILE_SIZE * 0.5 };
  },

  sampleTile(wx: number, wy: number, rawSeed: number): TileSample {
    const seed = rawSeed + WORLD_META.winter.seedOffset;

    if (isInsideSpawnSafeRadius(wx, wy, 3)) {
      return {
        tile: isOnSpawnCenterPad(wx, wy) ? 'stone_path' : 'packed_snow',
        biome: 'plains',
      };
    }

    // 1. Special Zone: Đài Băng Cổ (Frozen Observatory Diamond)
    const special = getNearestSpecialCenter(wx, wy, REGION_SIZE, seed + 37);
    const manhattan = Math.abs(special.dx) + Math.abs(special.dy);
    if (manhattan <= 5) {
      if (manhattan <= 3) {
        return { tile: 'ice', biome: 'special' };
      }
      return { tile: 'stone_path', biome: 'special' };
    }

    // 2. Glacial Ice Lakes & Deep Unfrozen Rifts + Mountain Cliff Ridges
    const lakeNoise = fbm2D(wx * 0.052, wy * 0.052, seed + 17, 3);
    const riftNoise = ridgedNoise2D(wx * 0.04, wy * 0.04, seed + 43, 2);

    if (lakeNoise < 0.34) {
      // Narrow deep icy water channel inside large glacial basins
      if (lakeNoise < 0.19 || (riftNoise > 0.93 && lakeNoise < 0.28)) {
        return { tile: 'water', biome: 'water' };
      }
      return { tile: 'ice', biome: 'water' };
    }

    const cliffRidge = fbm2D(wx * 0.07 - 20, wy * 0.07 + 15, seed + 61, 3);
    if (cliffRidge > 0.77) {
      return { tile: 'cliff_wall', biome: 'forest' };
    }

    // 3. Boreal Pine Forest vs Tundra Snow Plains
    if (cliffRidge > 0.56) {
      return { tile: 'winter_snow', biome: 'forest' };
    }

    return {
      tile: cliffRidge > 0.43 ? 'packed_snow' : 'winter_snow',
      biome: 'plains',
    };
  },

  generateChunkProps(cx, cy, rawSeed, sampleFn): PropEntity[] {
    const seed = rawSeed + WORLD_META.winter.seedOffset;
    const props: PropEntity[] = [];

    iterateChunkTiles(cx, cy, (wx, wy) => {
      if (isInsideSpawnSafeRadius(wx, wy, 3)) return;
      const sample = sampleFn(wx, wy);
      if (sample.tile === 'water' || sample.tile === 'cliff_wall') return;

      const special = getNearestSpecialCenter(wx, wy, REGION_SIZE, seed + 37);
      if (sample.biome === 'special') {
        const dx = Math.round(special.dx);
        const dy = Math.round(special.dy);
        if (dx === 0 && dy === 0) {
          props.push(createPropAtTile(`wi_crys_${wx}_${wy}`, 'ice_crystal', wx, wy));
          return;
        }
        if ((Math.abs(dx) === 3 && dy === 0) || (dx === 0 && Math.abs(dy) === 3)) {
          props.push(createPropAtTile(`wi_lan_${wx}_${wy}`, 'lantern', wx, wy));
          return;
        }
        if (Math.abs(dx) === 2 && Math.abs(dy) === 2) {
          props.push(createPropAtTile(`wi_srock_${wx}_${wy}`, 'snow_rock', wx, wy));
          return;
        }
        return;
      }

      if (sample.tile === 'ice' || sample.tile === 'stone_path') return;

      const r = hash2D(wx, wy, seed + 149);
      const nearSolid =
        sampleFn(wx + 1, wy).tile === 'water' ||
        sampleFn(wx - 1, wy).tile === 'water' ||
        sampleFn(wx, wy + 1).tile === 'water' ||
        sampleFn(wx, wy - 1).tile === 'water';
      if (nearSolid) return;

      if (sample.biome === 'forest') {
        if ((wx + wy) % 2 === 0 && r < 0.25) {
          const kind = r < 0.12 ? 'frost_pine' : 'winter_pine';
          props.push(createPropAtTile(`wi_pine_${wx}_${wy}`, kind, wx, wy));
        } else if (r > 0.91 && r < 0.955) {
          props.push(createPropAtTile(`wi_rock_${wx}_${wy}`, 'snow_rock', wx, wy));
        }
      } else {
        if (r < 0.03) {
          props.push(createPropAtTile(`wi_p_rock_${wx}_${wy}`, 'snow_rock', wx, wy));
        } else if (r > 0.96 && r < 0.975) {
          props.push(createPropAtTile(`wi_p_lan_${wx}_${wy}`, 'lantern', wx, wy));
        } else if (r >= 0.975 && (wx + wy) % 2 === 0) {
          props.push(createPropAtTile(`wi_p_pine_${wx}_${wy}`, 'winter_pine', wx, wy));
        }
      }
    });

    return props;
  },
};
