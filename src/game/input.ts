import { WORLD_ORDER } from './constants';
import type { SeasonWorldId, Vector2 } from './types';

export interface InputCallbacks {
  onStartPressed?: () => void;
  onAttackPressed?: () => void;
  onPauseToggle?: () => void;
  onMuteToggle?: () => void;
  onWorldSelect?: (worldId: SeasonWorldId) => void;
}

const MOVEMENT_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

export class InputManager {
  private readonly keysHeld = new Set<string>();
  private touchVector: Vector2 = { x: 0, y: 0 };
  private callbacks: InputCallbacks;

  private readonly handleKeyDown = (e: KeyboardEvent) => {
    if (MOVEMENT_KEYS.has(e.code)) {
      e.preventDefault();
      this.keysHeld.add(e.code);
      return;
    }

    if (e.repeat) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      this.callbacks.onPauseToggle?.();
    } else if (e.code === 'KeyM') {
      e.preventDefault();
      this.callbacks.onMuteToggle?.();
    } else if (e.code === 'KeyJ') {
      e.preventDefault();
      this.callbacks.onAttackPressed?.();
    } else if (e.code === 'Space') {
      e.preventDefault();
      this.callbacks.onStartPressed?.();
      this.callbacks.onAttackPressed?.();
    } else if (e.code === 'Enter') {
      this.callbacks.onStartPressed?.();
    } else if (e.code === 'Digit1') {
      this.callbacks.onWorldSelect?.(WORLD_ORDER[0]);
    } else if (e.code === 'Digit2') {
      this.callbacks.onWorldSelect?.(WORLD_ORDER[1]);
    } else if (e.code === 'Digit3') {
      this.callbacks.onWorldSelect?.(WORLD_ORDER[2]);
    } else if (e.code === 'Digit4') {
      this.callbacks.onWorldSelect?.(WORLD_ORDER[3]);
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private readonly handleClearInputs = () => {
    this.clearAll();
  };

  private readonly handleVisibilityChange = () => {
    if (document.hidden) {
      this.clearAll();
    }
  };

  constructor(callbacks: InputCallbacks = {}) {
    this.callbacks = callbacks;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleClearInputs);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  setCallbacks(callbacks: InputCallbacks): void {
    this.callbacks = callbacks;
  }

  setTouchVector(x: number, y: number): void {
    this.touchVector.x = x;
    this.touchVector.y = y;
  }

  clearAll(): void {
    this.keysHeld.clear();
    this.touchVector.x = 0;
    this.touchVector.y = 0;
  }

  getMoveAxis(): Vector2 {
    let x = this.touchVector.x;
    let y = this.touchVector.y;

    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) x -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) x += 1;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) y -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) y += 1;

    return { x, y };
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleClearInputs);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }
}
