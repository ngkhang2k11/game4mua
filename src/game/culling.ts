import type {
  CameraState,
  PropEntity,
  Rect,
  VisibleTileRange,
  WorldQueryProvider,
} from './types';

/**
 * Computes inclusive world tile coordinates intersecting the camera viewport.
 * Supports negative and positive infinite world coordinates.
 */
export function getVisibleTileRange(
  camera: CameraState,
  tileSize: number,
  paddingTiles = 1
): VisibleTileRange {
  return {
    startCol: Math.floor(camera.x / tileSize) - paddingTiles,
    endCol: Math.floor((camera.x + camera.viewWidth) / tileSize) + paddingTiles,
    startRow: Math.floor(camera.y / tileSize) - paddingTiles,
    endRow: Math.floor((camera.y + camera.viewHeight) / tileSize) + paddingTiles,
  };
}

export function isRectVisible(
  rect: Rect,
  camera: CameraState,
  margin = 0
): boolean {
  return (
    rect.x + rect.width >= camera.x - margin &&
    rect.x <= camera.x + camera.viewWidth + margin &&
    rect.y + rect.height >= camera.y - margin &&
    rect.y <= camera.y + camera.viewHeight + margin
  );
}

/**
 * Queries ONLY loaded chunks overlapping the expanded camera frustum,
 * avoiding iteration over off-screen objects.
 */
export function queryVisibleProps(
  camera: CameraState,
  world: WorldQueryProvider,
  margin = 48,
  out: PropEntity[] = [],
  seenIds?: Set<string>
): PropEntity[] {
  const viewRect: Rect = {
    x: camera.x - margin,
    y: camera.y - margin,
    width: camera.viewWidth + margin * 2,
    height: camera.viewHeight + margin * 2,
  };
  return world.queryPropsInRect(viewRect, out, seenIds);
}
