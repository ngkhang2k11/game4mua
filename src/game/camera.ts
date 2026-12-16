import { CAMERA_SMOOTHING, DEFAULT_CAMERA_ZOOM } from './constants';
import { damp } from './math';
import type { CameraState, PlayerState } from './types';

export function createCamera(
  viewportCssWidth: number,
  viewportCssHeight: number,
  zoom = DEFAULT_CAMERA_ZOOM
): CameraState {
  return {
    x: 0,
    y: 0,
    viewWidth: Math.max(1, viewportCssWidth / zoom),
    viewHeight: Math.max(1, viewportCssHeight / zoom),
    zoom,
    shakeTrauma: 0,
  };
}

export function resizeCamera(
  camera: CameraState,
  viewportCssWidth: number,
  viewportCssHeight: number
): void {
  camera.zoom = DEFAULT_CAMERA_ZOOM;
  camera.viewWidth = Math.max(1, viewportCssWidth / DEFAULT_CAMERA_ZOOM);
  camera.viewHeight = Math.max(1, viewportCssHeight / DEFAULT_CAMERA_ZOOM);
}

export function snapCameraToTarget(
  camera: CameraState,
  targetX: number,
  targetY: number
): void {
  camera.x = targetX - camera.viewWidth * 0.5;
  camera.y = targetY - camera.viewHeight * 0.5;
}

export function updateCameraFollow(
  camera: CameraState,
  player: PlayerState,
  dt: number
): void {
  const targetX = player.x - camera.viewWidth * 0.5;
  const targetY = player.y - 10 - camera.viewHeight * 0.5;
  camera.x = damp(camera.x, targetX, CAMERA_SMOOTHING, dt);
  camera.y = damp(camera.y, targetY, CAMERA_SMOOTHING, dt);

  if (camera.shakeTrauma > 0) {
    camera.shakeTrauma = Math.max(0, camera.shakeTrauma - dt * 2.2);
  }
}

export function updateTitleTourCamera(
  camera: CameraState,
  elapsedSec: number
): void {
  const centerX = Math.cos(elapsedSec * 0.14) * 260;
  const centerY = Math.sin(elapsedSec * 0.11) * 180;
  camera.x = centerX - camera.viewWidth * 0.5;
  camera.y = centerY - camera.viewHeight * 0.5;
}
