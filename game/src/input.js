// Skyfall Isles — keyboard, mouse and pointer-lock input.
// The game reads a simple command object each frame; action keys are
// callbacks so mining, placing and gravity flips fire exactly once.

const BLOCK_KEYS = ['Digit1', 'Digit2', 'Digit3'];

export class Input {
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.keys = new Set();
    this.locked = false;
    this.enabled = false;

    this.onKeyDown = (event) => {
      if (!this.enabled) return;
      if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
      if (event.repeat) return;
      this.keys.add(event.code);

      if (event.code === 'KeyF') this.handlers.onFlip?.();
      if (BLOCK_KEYS.includes(event.code)) this.handlers.onSelect?.(BLOCK_KEYS.indexOf(event.code));
      if (event.code === 'Enter') this.handlers.onEnter?.();
      if (event.code === 'KeyR') this.handlers.onRestart?.();
    };

    this.onKeyUp = (event) => {
      this.keys.delete(event.code);
    };

    this.onMouseMove = (event) => {
      if (!this.locked) return;
      this.handlers.onLook?.(event.movementX || 0, event.movementY || 0);
    };

    this.onMouseDown = (event) => {
      if (!this.enabled || event.target !== this.canvas) return;
      if (!this.locked) {
        this.requestLock();
        return;
      }
      if (event.button === 0) this.handlers.onMine?.();
      if (event.button === 2) this.handlers.onPlace?.();
    };

    this.onContextMenu = (event) => event.preventDefault();

    this.onLockChange = () => {
      this.locked = document.pointerLockElement === this.canvas;
      this.handlers.onLockChange?.(this.locked);
    };

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onLockChange);
    window.addEventListener('blur', () => this.keys.clear());
  }

  requestLock() {
    if (this.locked) return;
    try {
      const result = this.canvas.requestPointerLock?.();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch {
      // Pointer lock needs a focused document; headless captures do not grant it.
    }
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  isDown(code) {
    return this.keys.has(code);
  }

  move() {
    return {
      forward: this.isDown('KeyW') || this.isDown('ArrowUp'),
      back: this.isDown('KeyS') || this.isDown('ArrowDown'),
      left: this.isDown('KeyA') || this.isDown('ArrowLeft'),
      right: this.isDown('KeyD') || this.isDown('ArrowRight'),
      jump: this.isDown('Space'),
    };
  }

  clear() {
    this.keys.clear();
  }
}
