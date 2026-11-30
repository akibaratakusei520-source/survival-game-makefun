// Emberwild — keyboard and mouse input. The game reads this one object; nothing
// else touches DOM events, so the controls stay in one place.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false, rightClicked: false };
    this._pressed = new Set();
    this._canvas = canvas;

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        event.preventDefault();
      }
      if (!event.repeat) this._pressed.add(event.code);
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });

    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = event.clientX - rect.left;
      this.mouse.y = event.clientY - rect.top;
    });
    canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0) {
        this.mouse.down = true;
        this.mouse.clicked = true;
      }
      if (event.button === 2) this.mouse.rightClicked = true;
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.mouse.down = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  /** True while the key is held. */
  held(code) {
    return this.keys.has(code);
  }

  /** True once, on the frame the key went down. */
  pressed(code) {
    return this._pressed.has(code);
  }

  /** True once, on the frame the mouse was clicked. */
  clicked() {
    return this.mouse.clicked;
  }

  /** True once, on the frame the right mouse button was clicked. */
  rightClicked() {
    return this.mouse.rightClicked;
  }

  /** WASD or arrow keys as a normalised {x, y} move vector. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.held('KeyA') || this.held('ArrowLeft')) x -= 1;
    if (this.held('KeyD') || this.held('ArrowRight')) x += 1;
    if (this.held('KeyW') || this.held('ArrowUp')) y -= 1;
    if (this.held('KeyS') || this.held('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  /** Call at the end of each frame: one-shot flags live for one frame only. */
  endFrame() {
    this._pressed.clear();
    this.mouse.clicked = false;
    this.mouse.rightClicked = false;
  }
}
