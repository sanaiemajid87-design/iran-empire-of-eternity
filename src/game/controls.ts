import { isClickGesture } from './rules';

/**
 * Unified Desktop + Mobile input controller with edge-triggered actions,
 * click-vs-drag camera handling, buffering, and focus-loss safety so keys never stick.
 */
export class InputController {
  private readonly held = new Set<string>();
  private readonly justPressed = new Set<string>();
  private readonly buffer = new Map<string, number>();

  public rightMouseHeld = false;
  public leftMouseHeld = false;
  public touchMoveX = 0;
  public touchMoveY = 0;
  public touchSprint = false;
  public touchBlock = false;
  public isPointerLocked = false;

  private isDraggingCamera = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private lastDragX = 0;
  private lastDragY = 0;
  private spaceJustReleased = false;
  private gestureFired = false;

  private readonly onCameraRotate: (dx: number, dy: number) => void;
  private readonly onZoom: (dy: number) => void;
  private readonly onActionKey: (code: string) => void;
  private readonly onFirstUserGesture?: () => void;
  private readonly domElement: HTMLElement;

  constructor(
    domElement: HTMLElement,
    callbacks: {
      onCameraRotate: (dx: number, dy: number) => void;
      onZoom: (dy: number) => void;
      onActionKey: (code: string) => void;
      onFirstUserGesture?: () => void;
    },
  ) {
    this.domElement = domElement;
    this.onCameraRotate = callbacks.onCameraRotate;
    this.onZoom = callbacks.onZoom;
    this.onActionKey = callbacks.onActionKey;
    this.onFirstUserGesture = callbacks.onFirstUserGesture;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    domElement.addEventListener('mousedown', this.handleMouseDown);
    domElement.addEventListener('dblclick', this.handleDoubleClick);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    domElement.addEventListener('wheel', this.handleWheel, { passive: true });
    domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  private notifyGesture(): void {
    if (!this.gestureFired) {
      this.gestureFired = true;
      this.onFirstUserGesture?.();
    }
  }

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleDoubleClick = () => {
    if (document.body.dataset.state !== 'playing') return;
    try {
      if (document.pointerLockElement === this.domElement) {
        document.exitPointerLock?.();
      } else {
        const res = this.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Pointer lock may be blocked in sandboxed iframes; drag fallback remains active.
          });
        }
      }
    } catch {
      // Safe fallback to click-drag camera rotation
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    this.notifyGesture();
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (!this.held.has(e.code)) {
      this.justPressed.add(e.code);
      this.buffer.set(e.code, 0.14);
      this.onActionKey(e.code);
    }
    this.held.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'Space' && this.held.has('Space')) {
      this.spaceJustReleased = true;
    }
    this.held.delete(e.code);
  };

  private handleBlur = () => {
    this.clearAll();
  };

  private handlePointerLockChange = () => {
    this.isPointerLocked = document.pointerLockElement === this.domElement;
  };

  private handleMouseDown = (e: MouseEvent) => {
    this.notifyGesture();
    if (e.button === 0) {
      this.leftMouseHeld = true;
      this.isDraggingCamera = !this.isPointerLocked;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      // Only fire immediately when pointer-locked; otherwise decide on mouseup (click vs drag)
      if (this.isPointerLocked && document.body.dataset.state === 'playing') {
        this.justPressed.add('MouseLeft');
        this.buffer.set('MouseLeft', 0.12);
      }
    } else if (e.button === 2) {
      this.rightMouseHeld = true;
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      const wasDragging = this.isDraggingCamera;
      this.leftMouseHeld = false;
      this.isDraggingCamera = false;
      if (
        wasDragging &&
        !this.isPointerLocked &&
        document.body.dataset.state === 'playing' &&
        isClickGesture(e.clientX - this.dragStartX, e.clientY - this.dragStartY, 7)
      ) {
        this.justPressed.add('MouseLeft');
        this.buffer.set('MouseLeft', 0.12);
      }
    } else if (e.button === 2) {
      this.rightMouseHeld = false;
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (document.body.dataset.state !== 'playing') return;
    if (this.isPointerLocked) {
      this.onCameraRotate(e.movementX, e.movementY);
    } else if (this.isDraggingCamera) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.onCameraRotate(dx * 1.4, dy * 1.4);
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (document.body.dataset.state === 'playing') {
      this.onZoom(e.deltaY);
    }
  };

  triggerVirtualAction(code: string): void {
    this.notifyGesture();
    this.justPressed.add(code);
    this.buffer.set(code, 0.14);
    this.onActionKey(code);
  }

  getMoveInput(): { x: number; y: number } {
    let x = this.touchMoveX;
    let y = this.touchMoveY;
    if (this.held.has('KeyA') || this.held.has('ArrowLeft')) x -= 1;
    if (this.held.has('KeyD') || this.held.has('ArrowRight')) x += 1;
    if (this.held.has('KeyW') || this.held.has('ArrowUp')) y += 1;
    if (this.held.has('KeyS') || this.held.has('ArrowDown')) y -= 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  isSprinting(): boolean {
    return this.held.has('ShiftLeft') || this.held.has('ShiftRight') || this.touchSprint;
  }

  isBlocking(): boolean {
    return this.rightMouseHeld || this.held.has('KeyK') || this.touchBlock;
  }

  consumeSpaceRelease(): boolean {
    if (this.spaceJustReleased) {
      this.spaceJustReleased = false;
      return true;
    }
    return false;
  }

  consumePress(code: string): boolean {
    if (this.justPressed.has(code) || (this.buffer.get(code) ?? 0) > 0) {
      this.justPressed.delete(code);
      this.buffer.delete(code);
      return true;
    }
    return false;
  }

  tickBuffers(dt: number): void {
    this.justPressed.clear();
    this.spaceJustReleased = false;
    for (const [k, v] of this.buffer.entries()) {
      const next = v - dt;
      if (next <= 0) this.buffer.delete(k);
      else this.buffer.set(k, next);
    }
  }

  clearAll(): void {
    this.held.clear();
    this.justPressed.clear();
    this.buffer.clear();
    this.rightMouseHeld = false;
    this.leftMouseHeld = false;
    this.isDraggingCamera = false;
    this.spaceJustReleased = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSprint = false;
    this.touchBlock = false;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.domElement.removeEventListener('mousedown', this.handleMouseDown);
    this.domElement.removeEventListener('dblclick', this.handleDoubleClick);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    this.domElement.removeEventListener('wheel', this.handleWheel);
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
