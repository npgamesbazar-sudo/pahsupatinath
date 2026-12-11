import {
  DEFAULT_KEY_BINDINGS,
  type KeyAction,
  type KeyBindingsMap,
  type TouchInputState,
} from '../types/explorer';

const CONTROLS_STORAGE_KEY = 'pashupati.controls.v1';

export const KEY_ACTION_LABELS: Array<{ action: KeyAction; label: string }> = [
  { action: 'moveForward', label: 'Move Forward' },
  { action: 'moveBackward', label: 'Move Backward' },
  { action: 'moveLeft', label: 'Move Left' },
  { action: 'moveRight', label: 'Move Right' },
  { action: 'walk', label: 'Slow Walk (Hold)' },
  { action: 'sprint', label: 'Sprint (Hold)' },
  { action: 'crouch', label: 'Crouch (Toggle)' },
  { action: 'jump', label: 'Jump' },
  { action: 'switchCamera', label: 'Switch 1P / 3P Camera' },
  { action: 'photoMode', label: 'Photography Mode' },
  { action: 'interact', label: 'Interact / Inspect / Ring' },
  { action: 'openJournal', label: 'Exploration Journal' },
  { action: 'toggleQuests', label: 'Quest Journal' },
  { action: 'toggleTourMode', label: 'Educational Tour Mode' },
  { action: 'pause', label: 'Pause Menu' },
];

export function formatKeyCodeLabel(code: string): string {
  if (!code) return 'Unbound';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  switch (code) {
    case 'Space':
      return 'Space';
    case 'ShiftLeft':
      return 'L-Shift';
    case 'ShiftRight':
      return 'R-Shift';
    case 'AltLeft':
      return 'L-Alt';
    case 'AltRight':
      return 'R-Alt';
    case 'ControlLeft':
      return 'L-Ctrl';
    case 'ControlRight':
      return 'R-Ctrl';
    case 'ArrowUp':
      return 'Up';
    case 'ArrowDown':
      return 'Down';
    case 'ArrowLeft':
      return 'Left';
    case 'ArrowRight':
      return 'Right';
    case 'Escape':
      return 'Esc';
    default:
      return code;
  }
}

export function loadStoredKeyBindings(): KeyBindingsMap {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_KEY_BINDINGS };
    const raw = window.localStorage.getItem(CONTROLS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEY_BINDINGS };
    const parsed = JSON.parse(raw) as Partial<KeyBindingsMap>;
    return {
      ...DEFAULT_KEY_BINDINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_KEY_BINDINGS };
  }
}

export function saveKeyBindings(bindings: KeyBindingsMap): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(CONTROLS_STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export interface FrameInputSnapshot {
  moveForward: number;
  moveRight: number;
  walkModifier: boolean;
  sprintHeld: boolean;
  crouchTogglePressed: boolean;
  jumpPressed: boolean;
  switchCameraPressed: boolean;
  photoModePressed: boolean;
  interactPressed: boolean;
  openJournalPressed: boolean;
  toggleQuestsPressed: boolean;
  toggleTourModePressed: boolean;
  lookDeltaYaw: number;
  lookDeltaPitch: number;
  rawUpDown: number;
}

/**
 * Unified input controller combining rebindable desktop keyboard bindings,
 * pointer-lock / drag mouse look, wheel zoom, and mobile virtual joystick / touch look.
 */
export class InputManager {
  private bindings: KeyBindingsMap;
  private readonly keysPressed = new Set<string>();
  private crouchEdgeQueued = false;
  private jumpEdgeQueued = false;
  private switchCameraQueued = false;
  private photoModeQueued = false;
  private interactQueued = false;
  private openJournalQueued = false;
  private toggleQuestsQueued = false;
  private toggleTourModeQueued = false;

  private touchState: TouchInputState = {
    moveX: 0,
    moveZ: 0,
    lookDeltaYaw: 0,
    lookDeltaPitch: 0,
    jumpPressed: false,
    crouchTogglePressed: false,
    switchCameraPressed: false,
    interactPressed: false,
  };

  constructor(initialBindings?: KeyBindingsMap) {
    this.bindings = initialBindings ? { ...initialBindings } : loadStoredKeyBindings();
  }

  public setKeyBindings(next: KeyBindingsMap): void {
    this.bindings = { ...next };
  }

  public getKeyBindings(): KeyBindingsMap {
    return { ...this.bindings };
  }

  public isActionCode(action: KeyAction, code: string): boolean {
    if (this.bindings[action] === code) return true;
    // Allow right-hand modifier equivalents & arrow fallbacks seamlessly
    if (action === 'sprint' && this.bindings.sprint === 'ShiftLeft' && code === 'ShiftRight') {
      return true;
    }
    if (action === 'walk' && this.bindings.walk === 'AltLeft' && code === 'AltRight') {
      return true;
    }
    if (action === 'moveForward' && this.bindings.moveForward === 'KeyW' && code === 'ArrowUp') {
      return true;
    }
    if (action === 'moveBackward' && this.bindings.moveBackward === 'KeyS' && code === 'ArrowDown') {
      return true;
    }
    if (action === 'moveLeft' && this.bindings.moveLeft === 'KeyA' && code === 'ArrowLeft') {
      return true;
    }
    if (action === 'moveRight' && this.bindings.moveRight === 'KeyD' && code === 'ArrowRight') {
      return true;
    }
    if (action === 'pause' && code === 'Escape') {
      return true;
    }
    return false;
  }

  public isCodeHeld(code: string): boolean {
    return this.keysPressed.has(code);
  }

  public isActionHeld(action: KeyAction): boolean {
    for (const code of this.keysPressed) {
      if (this.isActionCode(action, code)) return true;
    }
    return false;
  }

  public handleKeyDown(code: string, repeat: boolean): void {
    this.keysPressed.add(code);
    if (repeat) return;

    if (this.isActionCode('jump', code)) {
      this.jumpEdgeQueued = true;
    } else if (this.isActionCode('crouch', code)) {
      this.crouchEdgeQueued = true;
    } else if (this.isActionCode('switchCamera', code)) {
      this.switchCameraQueued = true;
    } else if (this.isActionCode('photoMode', code)) {
      this.photoModeQueued = true;
    } else if (this.isActionCode('interact', code)) {
      this.interactQueued = true;
    } else if (this.isActionCode('openJournal', code)) {
      this.openJournalQueued = true;
    } else if (this.isActionCode('toggleQuests', code)) {
      this.toggleQuestsQueued = true;
    } else if (this.isActionCode('toggleTourMode', code)) {
      this.toggleTourModeQueued = true;
    }
  }

  public handleKeyUp(code: string): void {
    this.keysPressed.delete(code);
  }

  public clearAllKeys(): void {
    this.keysPressed.clear();
    this.crouchEdgeQueued = false;
    this.jumpEdgeQueued = false;
    this.switchCameraQueued = false;
    this.photoModeQueued = false;
    this.interactQueued = false;
    this.openJournalQueued = false;
    this.toggleQuestsQueued = false;
    this.toggleTourModeQueued = false;
    this.touchState.moveX = 0;
    this.touchState.moveZ = 0;
    this.touchState.lookDeltaYaw = 0;
    this.touchState.lookDeltaPitch = 0;
  }

  public applyTouchMove(moveX: number, moveZ: number): void {
    this.touchState.moveX = Math.max(-1, Math.min(1, moveX));
    this.touchState.moveZ = Math.max(-1, Math.min(1, moveZ));
  }

  public addTouchLookDelta(deltaYaw: number, deltaPitch: number): void {
    this.touchState.lookDeltaYaw += deltaYaw;
    this.touchState.lookDeltaPitch += deltaPitch;
  }

  public triggerTouchAction(action: 'jump' | 'crouch' | 'switchCamera' | 'interact'): void {
    if (action === 'jump') this.touchState.jumpPressed = true;
    else if (action === 'crouch') this.touchState.crouchTogglePressed = true;
    else if (action === 'switchCamera') this.touchState.switchCameraPressed = true;
    else if (action === 'interact') this.touchState.interactPressed = true;
  }

  public consumeFrameSnapshot(): FrameInputSnapshot {
    let kbFwd = 0;
    let kbRight = 0;
    if (this.isActionHeld('moveForward')) kbFwd += 1;
    if (this.isActionHeld('moveBackward')) kbFwd -= 1;
    if (this.isActionHeld('moveRight')) kbRight += 1;
    if (this.isActionHeld('moveLeft')) kbRight -= 1;

    let rawUpDown = 0;
    if (this.keysPressed.has('KeyE') || this.keysPressed.has('Space')) rawUpDown += 1;
    if (this.keysPressed.has('KeyQ') || this.keysPressed.has('ControlLeft')) rawUpDown -= 1;

    const moveForward = Math.max(-1, Math.min(1, kbFwd + this.touchState.moveZ));
    const moveRight = Math.max(-1, Math.min(1, kbRight + this.touchState.moveX));

    const snapshot: FrameInputSnapshot = {
      moveForward,
      moveRight,
      walkModifier: this.isActionHeld('walk'),
      sprintHeld: this.isActionHeld('sprint'),
      crouchTogglePressed: this.crouchEdgeQueued || this.touchState.crouchTogglePressed,
      jumpPressed: this.jumpEdgeQueued || this.touchState.jumpPressed,
      switchCameraPressed: this.switchCameraQueued || this.touchState.switchCameraPressed,
      photoModePressed: this.photoModeQueued,
      interactPressed: this.interactQueued || this.touchState.interactPressed,
      openJournalPressed: this.openJournalQueued,
      toggleQuestsPressed: this.toggleQuestsQueued,
      toggleTourModePressed: this.toggleTourModeQueued,
      lookDeltaYaw: this.touchState.lookDeltaYaw,
      lookDeltaPitch: this.touchState.lookDeltaPitch,
      rawUpDown,
    };

    this.crouchEdgeQueued = false;
    this.jumpEdgeQueued = false;
    this.switchCameraQueued = false;
    this.photoModeQueued = false;
    this.interactQueued = false;
    this.openJournalQueued = false;
    this.toggleQuestsQueued = false;
    this.toggleTourModeQueued = false;
    this.touchState.jumpPressed = false;
    this.touchState.crouchTogglePressed = false;
    this.touchState.switchCameraPressed = false;
    this.touchState.interactPressed = false;
    this.touchState.lookDeltaYaw = 0;
    this.touchState.lookDeltaPitch = 0;

    return snapshot;
  }
}
