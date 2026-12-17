/**
 * Unified multi-touch + keyboard + mouse input controller.
 * Supports simultaneous two-thumb mobile play via pointer ID tracking.
 */
export class InputManager {
  constructor(audioManager) {
    this.audio = audioManager;

    this.keys = new Set();
    this.touchPointers = {
      jump: new Set(),
      fire: new Set(),
      flip: new Set(),
      missile: new Set(),
      mech: new Set()
    };

    this.mouseFire = false;
    this.stickX = 0; // -1..1 horizontal joystick
    this.stickY = 0; // -1..1 vertical joystick (-1 = up/jump, +1 = down/crouch)
    this._stickWasUp = false;
    this._stickPointerId = null;

    // Edge-triggered queues
    this._flipQueued = false;
    this._jumpPressed = false;
    this._touchJumpPressed = false;
    this._pauseQueued = false;
    this._reloadQueued = false;
    this._mechToggleQueued = false;
    this._missileQueued = false;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onMouseDown = this._onMouseDown.bind(this);
    this._onMouseUp = this._onMouseUp.bind(this);
    this._onBlur = this._onBlur.bind(this);

    this._onContextMenu = (e) => e.preventDefault();
    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('blur', this._onBlur);
  }

  _onKeyDown(e) {
    this.audio?.unlock();
    const code = e.code;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    const wasDown = this.keys.has(code);
    this.keys.add(code);

    if (!wasDown) {
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE' || code === 'KeyG') {
        this._flipQueued = true;
      }
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        this._jumpPressed = true;
      }
      if (code === 'KeyP' || code === 'Escape') {
        this._pauseQueued = true;
      }
      if (code === 'KeyR') {
        this._reloadQueued = true;
      }
      if (code === 'KeyV' || code === 'Enter') {
        this._mechToggleQueued = true;
      }
      if (code === 'KeyQ' || code === 'KeyM') {
        this._missileQueued = true;
      }
    }
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
  }

  _onMouseDown(e) {
    this.audio?.unlock();
    // Don't fire when clicking interactive HUD buttons/overlays
    if (e.target && e.target.closest('button, .hud-interactive, .overlay-card')) {
      return;
    }
    if (e.button === 0) {
      this.mouseFire = true;
    } else if (e.button === 2) {
      this._missileQueued = true;
    }
  }

  _onMouseUp(e) {
    if (e.button === 0) {
      this.mouseFire = false;
    }
  }

  _onBlur() {
    this.keys.clear();
    this.mouseFire = false;
    this.stickX = 0;
    this.stickY = 0;
    this._stickWasUp = false;
    this._stickPointerId = null;
    for (const set of Object.values(this.touchPointers)) {
      set.clear();
    }
  }

  /**
   * Bind a DOM button element to a multi-touch action using pointer events.
   * @param {HTMLElement} el
   * @param {'left'|'right'|'jump'|'fire'|'flip'} action
   */
  bindTouchButton(el, action) {
    if (!el || !this.touchPointers[action]) return;
    const set = this.touchPointers[action];

    const onDown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.audio?.unlock();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on synthetic events
      }
      const wasEmpty = set.size === 0;
      set.add(e.pointerId);
      el.classList.add('active');

      if (wasEmpty) {
        if (action === 'flip') this._flipQueued = true;
        if (action === 'jump') {
          this._jumpPressed = true;
          this._touchJumpPressed = true;
        }
        if (action === 'missile') this._missileQueued = true;
        if (action === 'mech') this._mechToggleQueued = true;
      }
    };

    const onUp = (e) => {
      e.preventDefault();
      set.delete(e.pointerId);
      if (set.size === 0) {
        el.classList.remove('active');
      }
    };

    el.addEventListener('pointerdown', onDown, { passive: false });
    el.addEventListener('pointerup', onUp, { passive: false });
    el.addEventListener('pointercancel', onUp, { passive: false });
    el.addEventListener('lostpointercapture', onUp);
  }

  /**
   * Bind the 360-degree virtual joystick:
   * Left/Right = Move, Up = Jump/Jetpack, Down = Crouch (and diagonal Crouch-Walk).
   */
  bindThumbstick(baseEl, knobEl) {
    if (!baseEl || !knobEl) return;
    const maxRadius = 42;

    const updateStick = (clientX, clientY) => {
      const rect = baseEl.getBoundingClientRect();
      const centerX = rect.left + rect.width * 0.5;
      const centerY = rect.top + rect.height * 0.5;
      let dx = clientX - centerX;
      let dy = clientY - centerY;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }

      this.stickX = Math.abs(dx) < 8 ? 0 : dx / maxRadius;
      this.stickY = Math.abs(dy) < 10 ? 0 : dy / maxRadius;
      knobEl.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;

      // Trigger jump edge when pushing joystick upward past threshold
      const isUp = this.stickY < -0.45;
      if (isUp && !this._stickWasUp) {
        this._jumpPressed = true;
      }
      this._stickWasUp = isUp;
    };

    baseEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.audio?.unlock();
      this._stickPointerId = e.pointerId;
      try {
        baseEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      baseEl.classList.add('active');
      updateStick(e.clientX, e.clientY);
    }, { passive: false });

    baseEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._stickPointerId) return;
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    }, { passive: false });

    const release = (e) => {
      if (e.pointerId !== this._stickPointerId) return;
      this._stickPointerId = null;
      this.stickX = 0;
      this.stickY = 0;
      this._stickWasUp = false;
      knobEl.style.transform = 'translate3d(0, 0, 0)';
      baseEl.classList.remove('active');
    };

    baseEl.addEventListener('pointerup', release);
    baseEl.addEventListener('pointercancel', release);
    baseEl.addEventListener('lostpointercapture', release);
  }

  get moveX() {
    let dir = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) {
      dir -= 1;
    }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) {
      dir += 1;
    }
    if (dir === 0 && Math.abs(this.stickX) > 0.16) {
      return this.stickX;
    }
    return dir;
  }

  get jumpHeld() {
    return (
      this.keys.has('Space') ||
      this.keys.has('KeyW') ||
      this.keys.has('ArrowUp') ||
      this.stickY < -0.45 ||
      this.touchPointers.jump.size > 0
    );
  }

  get crouchHeld() {
    return (
      this.keys.has('ArrowDown') ||
      this.keys.has('KeyS') ||
      this.stickY > 0.45
    );
  }

  get fireHeld() {
    return (
      this.keys.has('KeyJ') ||
      this.keys.has('KeyF') ||
      this.mouseFire ||
      this.touchPointers.fire.size > 0
    );
  }

  consumeFlip() {
    const v = this._flipQueued;
    this._flipQueued = false;
    return v;
  }

  consumeJumpPress() {
    const v = this._jumpPressed;
    this._jumpPressed = false;
    return v;
  }

  consumeTouchJumpPress() {
    const v = this._touchJumpPressed;
    this._touchJumpPressed = false;
    return v;
  }

  consumePause() {
    const v = this._pauseQueued;
    this._pauseQueued = false;
    return v;
  }

  consumeReload() {
    const v = this._reloadQueued;
    this._reloadQueued = false;
    return v;
  }

  consumeMechToggle() {
    const v = this._mechToggleQueued;
    this._mechToggleQueued = false;
    return v;
  }

  consumeMissile() {
    const v = this._missileQueued;
    this._missileQueued = false;
    return v;
  }

  get missileHeld() {
    return (
      this.keys.has('KeyQ') ||
      this.keys.has('KeyM') ||
      this.touchPointers.missile.size > 0
    );
  }

  triggerMechToggle() {
    this._mechToggleQueued = true;
  }

  triggerMissile() {
    this._missileQueued = true;
  }

  triggerPause() {
    this._pauseQueued = true;
  }

  triggerReload() {
    this._reloadQueued = true;
  }

  clearQueued() {
    this._flipQueued = false;
    this._jumpPressed = false;
    this._touchJumpPressed = false;
    this._reloadQueued = false;
    this._mechToggleQueued = false;
    this._missileQueued = false;
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('contextmenu', this._onContextMenu);
    window.removeEventListener('blur', this._onBlur);
  }
}
