// input.js — mouse + keyboard, mapped into the game's 1280x720 world coordinates.
// The canvas is scaled by CSS, so every pointer event is un-scaled back to world space.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.mouse = { x: 0, y: 0, down: false, justDown: false, justUp: false };
    this.keys = {};
    this._pressed = new Set();
    this._onDown = [];
    this._onUp = [];
    this._onKey = [];

    canvas.addEventListener('pointerdown', (e) => {
      const p = this._toWorld(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
      this.mouse.down = true; this.mouse.justDown = true;
      for (const f of this._onDown) f(p.x, p.y, e);
    });
    window.addEventListener('pointermove', (e) => {
      const p = this._toWorld(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
    });
    window.addEventListener('pointerup', (e) => {
      const p = this._toWorld(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
      this.mouse.down = false; this.mouse.justUp = true;
      for (const f of this._onUp) f(p.x, p.y, e);
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys[e.key.toLowerCase()] = true;
      this._pressed.add(e.key.toLowerCase());
      for (const f of this._onKey) f(e.key.toLowerCase(), e);
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });
  }

  _toWorld(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 1280,
      y: ((e.clientY - r.top) / r.height) * 720,
    };
  }

  onPointerDown(f) { this._onDown.push(f); }
  onPointerUp(f) { this._onUp.push(f); }
  onKey(f) { this._onKey.push(f); }

  // True once, on the frame the key was pressed.
  pressed(key) {
    const k = key.toLowerCase();
    if (this._pressed.has(k)) { this._pressed.delete(k); return true; }
    return false;
  }

  // Call at the end of each frame: edge-triggered mouse flags live one frame only.
  endFrame() {
    this.mouse.justDown = false;
    this.mouse.justUp = false;
  }
}
