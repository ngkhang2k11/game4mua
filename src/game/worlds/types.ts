import type { BiomeKind, PropEntity, SeasonWorldId, TileType, Vector2 } from '../types';

export interface TileSample {
  tile: TileType;
  biome: BiomeKind;
}

export interface SeasonalWorldGenerator {
  readonly id: SeasonWorldId;
  sampleTile(wx: number, wy: number, seed: number): TileSample;
  generateChunkProps(
    cx: number,
    cy: number,
    seed: number,
    sampleFn: (wx: number, wy: number) => TileSample
  ): PropEntity[];
  getSpawnPoint(seed: number): Vector2;
}
