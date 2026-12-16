import type { Vector2 } from './types';

export interface InputCallbacks {
  onStartPressed?: () => void;
  onAttackPressed?: () => void;
  onPauseToggle?: () => void;
  onMuteToggle?: () => void;
  onInteractPressed?: () => void;
  onSkillSlot?: (slotIndex: number) => void;
  onToggleCollection?: () => void;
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

const SKILL_KEY_SLOTS: Record<string, number> = {
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Digit4: 3,
  Digit5: 4,
  Digit6: 5,
};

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
    } else if (e.code === 'KeyK') {
      e.preventDefault();
      this.callbacks.onToggleCollection?.();
    } else if (e.code === 'KeyE') {
      e.preventDefault();
      this.callbacks.onInteractPressed?.();
    } else if (e.code in SKILL_KEY_SLOTS) {
      e.preventDefault();
      this.callbacks.onSkillSlot?.(SKILL_KEY_SLOTS[e.code]);
    } else if (e.code === 'KeyJ') {
      e.preventDefault();
      this.callbacks.onAttackPressed?.();
    } else if (e.code === 'Space') {
      e.preventDefault();
      this.callbacks.onStartPressed?.();
      this.callbacks.onAttackPressed?.();
    } else if (e.code === 'Enter') {
      this.callbacks.onStartPressed?.();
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
