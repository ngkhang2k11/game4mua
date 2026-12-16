import type { SeasonWorldId } from '../types';
import { autumnWorld } from './autumnWorld';
import { springWorld } from './springWorld';
import { summerWorld } from './summerWorld';
import type { SeasonalWorldGenerator } from './types';
import { winterWorld } from './winterWorld';

export const WORLD_GENERATORS: Record<SeasonWorldId, SeasonalWorldGenerator> = {
  spring: springWorld,
  summer: summerWorld,
  autumn: autumnWorld,
  winter: winterWorld,
};

export function getWorldGenerator(id: SeasonWorldId): SeasonalWorldGenerator {
  return WORLD_GENERATORS[id];
}
