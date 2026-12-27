/**
 * Dark-glass Tactical Sci-Fi HUD with custom SVGs, live Minimap canvas,
 * multi-touch mobile controls, optional virtual thumbstick toggle,
 * Pause menu, and Game Over / Restart overlay.
 */
export class HUD {
  constructor(container, inputManager, audioManager, callbacks) {
    this.container = container;
    this.input = inputManager;
    this.audio = audioManager;
    this.callbacks = callbacks;

    this.thumbstickEnabled = false;
    this._render();
    this._bindEvents();
  }

  _render() {
    this.container.innerHTML = `
      <!-- Crimson Damage Vignette Feedback -->
      <div class="damage-vignette" id="hud-damage-vignette"></div>

      <div class="hud-top">
        <!-- Top-Left: Helmet Portrait, Health, G-DRIVE, Ammo, Score -->
        <div class="hud-status-panel" id="hud-status-panel">
          <div class="hud-portrait" id="hud-portrait" aria-label="Vanguard Helmet">
            <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M14 56 C14 44 20 39 32 39 C44 39 50 44 50 56 Z" fill="#1e5ba8" stroke="#5cc4ff" stroke-width="1.5"/>
              <path d="M22 42 L32 48 L42 42" stroke="#ff9d2e" stroke-width="2" stroke-linecap="round"/>
              <path d="M32 8 L47 18 L45 36 L32 43 L19 36 L17 18 Z" fill="#1b4d8e" stroke="#66d9ff" stroke-width="2"/>
              <path d="M23 22 L32 26 L41 22 L39 32 L32 35 L25 32 Z" fill="#ff9d2e" stroke="#ffd27d" stroke-width="1.2"/>
              <path d="M28 11 L36 11 L35 17 L29 17 Z" fill="#5cc4ff"/>
              <circle cx="20" cy="30" r="2" fill="#00e5ff"/>
              <circle cx="44" cy="30" r="2" fill="#00e5ff"/>
            </svg>
          </div>
          <div class="hud-bars-col">
            <div class="hud-bar-row">
              <div class="bar-track" aria-label="Health Bar">
                <div class="bar-fill health" id="hud-health-bar"></div>
              </div>
              <div class="hud-ammo" id="hud-ammo-box">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <rect x="4" y="6" width="3" height="13" rx="1"/>
                  <path d="M4 6 L5.5 2 L7 6 Z"/>
                  <rect x="10.5" y="6" width="3" height="13" rx="1"/>
                  <path d="M10.5 6 L12 2 L13.5 6 Z"/>
                  <rect x="17" y="6" width="3" height="13" rx="1"/>
                  <path d="M17 6 L18.5 2 L20 6 Z"/>
                </svg>
                <span id="hud-ammo-text">32 / ∞</span>
              </div>
            </div>
            <div class="hud-bar-row">
              <div class="bar-track thin" aria-label="G-DRIVE Energy Bar">
                <div class="bar-fill gdrive" id="hud-gdrive-bar"></div>
              </div>
            </div>
            <div class="hud-meta-row">
              <div class="hud-gdrive-text" id="hud-gdrive-text">G-DRIVE: 100%</div>
              <div class="hud-score-text">SCORE <span id="hud-score-val">0</span></div>
            </div>
          </div>
        </div>

        <!-- Top-Right: Fullscreen, Pause, Live Minimap -->
        <div class="hud-right-col">
          <div class="hud-util-btns hud-interactive">
            <button class="icon-btn" id="btn-fullscreen" title="Toggle Fullscreen" aria-label="Toggle Fullscreen">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>
              </svg>
            </button>
            <button class="icon-btn" id="btn-pause" title="Pause (P / Esc)" aria-label="Pause Game">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="5" width="4.2" height="14" rx="1"/>
                <rect x="13.8" y="5" width="4.2" height="14" rx="1"/>
              </svg>
            </button>
          </div>
          <div class="minimap-wrap">
            <canvas id="minimap-canvas" width="196" height="76"></canvas>
            <div class="wave-tag" id="hud-wave-tag">WAVE 01</div>
          </div>
        </div>
      </div>

      <!-- Sector Wave Announcement -->
      <div class="wave-banner" id="hud-wave-banner">SECTOR WAVE 01</div>

      <!-- Mech Board / Status Prompt -->
      <button class="mech-prompt hud-interactive" id="btn-mech-prompt" aria-label="Board Combat Mech">
        TAP JUMP / [V] BOARD MECH
      </button>

      <!-- Bottom Multi-Touch Controls -->
      <div class="hud-bottom">
        <div class="controls-left hud-interactive">
          <div class="thumbstick-base enabled" id="touch-stick-base" aria-label="4-Way Movement Joystick (Left, Right, Up to Jump, Down to Crouch)">
            <span class="stick-arrow up">▲</span>
            <span class="stick-arrow down">▼</span>
            <span class="stick-arrow left">◄</span>
            <span class="stick-arrow right">►</span>
            <div class="thumbstick-knob" id="touch-stick-knob"></div>
          </div>
        </div>

        <div class="controls-right hud-interactive">
          <button class="touch-btn fire-btn" id="btn-fire" aria-label="Fire Weapon">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="14" cy="14" r="8"/>
              <circle cx="14" cy="14" r="2" fill="currentColor"/>
              <path d="M14 2v5M14 21v5M2 14h5M21 14h5"/>
            </svg>
            <span>FIRE</span>
          </button>

          <button class="touch-btn missile-btn" id="btn-missile" aria-label="Launch Homing Missiles">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <path d="M5 19 L14 10 M14 10 L19 5 M14 5 H19 V10"/>
              <path d="M4 14 L10 20"/>
            </svg>
            <span id="hud-missile-count">MSL 6</span>
          </button>

          <button class="touch-btn flip-btn" id="btn-flip" aria-label="Ram Shield Boost">
            <svg width="26" height="14" viewBox="0 0 36 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="M6 12 C12 4 24 4 30 12"/>
              <path d="M25 12 L30 12 L29 7"/>
            </svg>
            <span>RAM<br/>SHIELD</span>
            <svg width="26" height="14" viewBox="0 0 36 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="M30 4 C24 12 12 12 6 4"/>
              <path d="M11 4 L6 4 L7 9"/>
            </svg>
          </button>

          <button class="touch-btn eject-btn" id="btn-eject" aria-label="Board or Exit Craft">
            <span>EXIT<br/>CRAFT</span>
          </button>
        </div>
      </div>

      <!-- Pause Overlay -->
      <div class="hud-overlay" id="overlay-pause">
        <div class="overlay-card">
          <h2 class="overlay-title">SYSTEM PAUSED</h2>
          <p class="overlay-sub">ZERO-G VANGUARD // TACTICAL LINK STANDBY</p>
          <div class="overlay-actions">
            <button class="sci-btn" id="btn-resume">Resume Mission</button>
            <button class="sci-btn secondary" id="btn-switch-stage">Skip to Stage 2: Orbital Station</button>
            <button class="sci-btn secondary" id="btn-mute">Audio: ON</button>
            <button class="sci-btn secondary" id="btn-pause-restart">Restart Stage</button>
          </div>
          <div class="key-hints" id="pause-key-hints">
            <kbd>A</kbd>/<kbd>D</kbd> or <kbd>←</kbd>/<kbd>→</kbd> Drive &nbsp;•&nbsp;
            <kbd>W</kbd>/<kbd>Space</kbd> Thruster Jump<br/>
            <kbd>Shift</kbd>/<kbd>E</kbd>/<kbd>G</kbd> Ram Shield Boost &nbsp;•&nbsp;
            <kbd>J</kbd>/<kbd>F</kbd>/Click Plasma Cannon<br/>
            <kbd>Q</kbd>/<kbd>M</kbd>/Right-Click Homing Missiles
          </div>
        </div>
      </div>

      <!-- Game Over Overlay -->
      <div class="hud-overlay" id="overlay-gameover">
        <div class="overlay-card">
          <h2 class="overlay-title danger">VANGUARD DOWN</h2>
          <p class="overlay-sub" id="go-sub">Tanker hull breached in the Desolate Wasteland.</p>
          <div class="overlay-stats">
            <div class="stat-item">
              <span class="stat-label">Score</span>
              <span class="stat-val" id="go-score">0</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">Wave</span>
              <span class="stat-val" id="go-wave">1</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">Kills</span>
              <span class="stat-val" id="go-kills">0</span>
            </div>
          </div>
          <div class="overlay-actions">
            <button class="sci-btn" id="btn-restart">Redeploy Vanguard</button>
          </div>
        </div>
      </div>

      <!-- Mobile Portrait Rotate-to-Landscape Overlay -->
      <div class="rotate-overlay" id="overlay-rotate">
        <div class="overlay-card">
          <svg class="rotate-icon" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <rect x="18" y="8" width="28" height="48" rx="5"/>
            <line x1="28" y1="48" x2="36" y2="48"/>
            <path d="M52 24 C56 30 56 38 50 44" stroke="#ffbe33"/>
            <path d="M50 38 L50 44 L56 44" stroke="#ffbe33"/>
          </svg>
          <h2 class="overlay-title">ROTATE DEVICE</h2>
          <p class="overlay-sub">ZERO-G VANGUARD is designed for horizontal landscape combat. Rotate your phone sideways or launch Fullscreen Landscape.</p>
          <div class="overlay-actions">
            <button class="sci-btn" id="btn-force-landscape">Enter Fullscreen Landscape</button>
          </div>
        </div>
      </div>
    `;

    this.el = {
      damageVignette: this.container.querySelector('#hud-damage-vignette'),
      statusPanel: this.container.querySelector('#hud-status-panel'),
      portrait: this.container.querySelector('#hud-portrait'),
      healthBar: this.container.querySelector('#hud-health-bar'),
      gdriveBar: this.container.querySelector('#hud-gdrive-bar'),
      gdriveText: this.container.querySelector('#hud-gdrive-text'),
      ammoBox: this.container.querySelector('#hud-ammo-box'),
      ammoText: this.container.querySelector('#hud-ammo-text'),
      scoreVal: this.container.querySelector('#hud-score-val'),
      waveTag: this.container.querySelector('#hud-wave-tag'),
      waveBanner: this.container.querySelector('#hud-wave-banner'),
      mechPrompt: this.container.querySelector('#btn-mech-prompt'),
      missileBtn: this.container.querySelector('#btn-missile'),
      missileCount: this.container.querySelector('#hud-missile-count'),
      ejectBtn: this.container.querySelector('#btn-eject'),
      minimap: this.container.querySelector('#minimap-canvas'),
      flipBtn: this.container.querySelector('#btn-flip'),
      stickBase: this.container.querySelector('#touch-stick-base'),
      stickKnob: this.container.querySelector('#touch-stick-knob'),
      pauseOverlay: this.container.querySelector('#overlay-pause'),
      pauseKeyHints: this.container.querySelector('#pause-key-hints'),
      switchStageBtn: this.container.querySelector('#btn-switch-stage'),
      gameoverOverlay: this.container.querySelector('#overlay-gameover'),
      goSub: this.container.querySelector('#go-sub'),
      muteBtn: this.container.querySelector('#btn-mute'),
      goScore: this.container.querySelector('#go-score'),
      goWave: this.container.querySelector('#go-wave'),
      goKills: this.container.querySelector('#go-kills')
    };

    this.minimapCtx = this.el.minimap.getContext('2d');
  }

  _bindEvents() {
    // Multi-touch controls (4-way Joystick [Up = Jump/Jet] + Right Action Row: FIRE, MSL, SHIELD/FLIP, EXIT/BOARD)
    this.input.bindTouchButton(this.container.querySelector('#btn-fire'), 'fire');
    this.input.bindTouchButton(this.el.missileBtn, 'missile');
    this.input.bindTouchButton(this.el.flipBtn, 'flip');
    this.input.bindTouchButton(this.el.ejectBtn, 'mech');
    this.input.bindThumbstick(this.el.stickBase, this.el.stickKnob);

    this.el.mechPrompt.addEventListener('click', () => {
      this.audio?.unlock();
      this.input.triggerMechToggle();
    });

    // Fullscreen + Landscape Orientation Lock helper with guaranteed CSS Forced-Landscape fallback
    const isMobileTouch =
      window.matchMedia?.('(pointer: coarse)')?.matches ||
      navigator.maxTouchPoints > 0 ||
      'ontouchstart' in window;
    const isStandalonePWA =
      window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator?.standalone === true;
    let userExitedFullscreen = false;

    const lockNativeLandscapeOrFallback = () => {
      const tryFallbackIfStillPortrait = () => {
        if (window.innerHeight > window.innerWidth) {
          document.body.classList.add('force-landscape-fallback');
        } else {
          document.body.classList.remove('force-landscape-fallback');
        }
        window.dispatchEvent(new Event('resize'));
      };

      const lockFn = screen.orientation?.lock;
      if (typeof lockFn === 'function') {
        lockFn
          .call(screen.orientation, 'landscape-primary')
          .catch(() => lockFn.call(screen.orientation, 'landscape'))
          .then(() => {
            setTimeout(tryFallbackIfStillPortrait, 180);
          })
          .catch(() => {
            tryFallbackIfStillPortrait();
          });
      } else {
        tryFallbackIfStillPortrait();
      }
    };

    const enterFullscreenLandscape = () => {
      this.audio?.unlock();
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
      if (req && !document.fullscreenElement && !document.webkitFullscreenElement) {
        try {
          const p = req.call(el, { navigationUI: 'hide' });
          Promise.resolve(p)
            .then(() => {
              setTimeout(lockNativeLandscapeOrFallback, 60);
            })
            .catch(() => {
              lockNativeLandscapeOrFallback();
            });
        } catch {
          try {
            req.call(el);
          } catch {
            // ignore
          }
          setTimeout(lockNativeLandscapeOrFallback, 80);
        }
      } else {
        lockNativeLandscapeOrFallback();
      }
    };

    const onFullscreenChange = () => {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        setTimeout(lockNativeLandscapeOrFallback, 60);
      }
      window.dispatchEvent(new Event('resize'));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);

    // Clear CSS fallback automatically if the user physically rotates their phone to native landscape
    window.addEventListener('resize', () => {
      if (window.innerWidth > window.innerHeight) {
        document.body.classList.remove('force-landscape-fallback');
      }
    });

    // Force Fullscreen Landscape automatically on mobile browsers on trusted tap/click gestures!
    if (isMobileTouch && !isStandalonePWA) {
      const autoMobileFullscreen = (e) => {
        if (userExitedFullscreen) return;
        if (document.fullscreenElement || document.webkitFullscreenElement) return;
        if (e.target && e.target.closest?.('#btn-fullscreen')) return;
        enterFullscreenLandscape();
      };
      window.addEventListener('touchend', autoMobileFullscreen, { capture: true, passive: true });
      window.addEventListener('click', autoMobileFullscreen, { capture: true, passive: true });
    }

    // Fullscreen toggle
    this.container.querySelector('#btn-fullscreen').addEventListener('click', () => {
      this.audio?.unlock();
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        userExitedFullscreen = false;
        enterFullscreenLandscape();
      } else {
        userExitedFullscreen = true;
        document.body.classList.remove('force-landscape-fallback');
        (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
      }
    });

    // Portrait overlay Force Fullscreen Landscape button
    this.container.querySelector('#btn-force-landscape')?.addEventListener('click', () => {
      enterFullscreenLandscape();
    });

    // Pause button
    this.container.querySelector('#btn-pause').addEventListener('click', () => {
      this.audio?.unlock();
      this.callbacks.onTogglePause?.();
    });

    // Pause menu buttons
    this.container.querySelector('#btn-resume').addEventListener('click', () => {
      this.callbacks.onTogglePause?.();
    });

    this.el.switchStageBtn?.addEventListener('click', () => {
      this.callbacks.onSwitchStage?.();
    });

    this.el.muteBtn.addEventListener('click', () => {
      const muted = this.audio.toggleMute();
      this.el.muteBtn.textContent = `Audio: ${muted ? 'OFF' : 'ON'}`;
    });

    this.container.querySelector('#btn-pause-restart').addEventListener('click', () => {
      this.callbacks.onRestart?.();
    });

    this.container.querySelector('#btn-restart').addEventListener('click', () => {
      this.callbacks.onRestart?.();
    });
  }

  setPaused(isPaused, stageNum = 1) {
    this.el.pauseOverlay.classList.toggle('open', isPaused);
    if (this.el.switchStageBtn) {
      this.el.switchStageBtn.textContent =
        stageNum === 1 ? 'Skip to Stage 2: Orbital Station' : 'Play Stage 1: Wasteland Tanker';
    }
    if (this.el.pauseKeyHints) {
      this.el.pauseKeyHints.innerHTML =
        stageNum === 1
          ? `<kbd>A</kbd>/<kbd>D</kbd> or <kbd>←</kbd>/<kbd>→</kbd> Drive &nbsp;•&nbsp;
            <kbd>W</kbd>/<kbd>Space</kbd> Thruster Jump<br/>
            <kbd>Shift</kbd>/<kbd>E</kbd>/<kbd>G</kbd> Ram Shield Boost &nbsp;•&nbsp;
            <kbd>J</kbd>/<kbd>F</kbd>/Click Plasma Cannon<br/>
            <kbd>Q</kbd>/<kbd>M</kbd>/Right-Click Homing Missiles`
          : `<kbd>A</kbd>/<kbd>D</kbd> or <kbd>←</kbd>/<kbd>→</kbd> Move &nbsp;•&nbsp;
            <kbd>S</kbd>/<kbd>↓</kbd> Crouch &nbsp;•&nbsp;
            <kbd>W</kbd>/<kbd>Space</kbd> Jump / Jet<br/>
            <kbd>Shift</kbd>/<kbd>E</kbd>/<kbd>G</kbd> Gravity Flip &nbsp;•&nbsp;
            <kbd>J</kbd>/<kbd>F</kbd>/Click Fire &nbsp;•&nbsp; <kbd>R</kbd> Reload<br/>
            <kbd>V</kbd>/<kbd>Enter</kbd> Board/Eject Mech &nbsp;•&nbsp;
            <kbd>Q</kbd>/<kbd>M</kbd>/Right-Click Missiles`;
    }
  }

  setGameOver(isOver, score = 0, wave = 1, kills = 0, stageNum = 1) {
    this.el.gameoverOverlay.classList.toggle('open', isOver);
    if (isOver) {
      if (this.el.goSub) {
        this.el.goSub.textContent =
          stageNum === 1
            ? 'Tanker hull breached in the Desolate Wasteland.'
            : 'Hull integrity breached in Anti-Grav Sector.';
      }
      this.el.goScore.textContent = String(score);
      this.el.goWave.textContent = String(wave);
      this.el.goKills.textContent = String(kills);
    }
  }

  updateStage1(tanker, wasteland) {
    // Hull bar
    const hpPct = Math.max(0, Math.min(100, (tanker.health / tanker.maxHealth) * 100));
    this.el.healthBar.style.width = `${hpPct}%`;
    this.el.healthBar.classList.remove('mech-armor');
    this.el.healthBar.classList.toggle('low', hpPct < 30);

    // G-DRIVE Ram-Boost bar
    const gdPct = Math.round(Math.max(0, Math.min(100, (tanker.gDrive / tanker.maxGDrive) * 100)));
    this.el.gdriveBar.style.width = `${gdPct}%`;
    this.el.gdriveText.textContent = tanker.boostActive
      ? `RAM SHIELD ACTIVE: ${gdPct}%`
      : `TANKER G-DRIVE: ${gdPct}%`;

    // Relabel Flip button to RAM SHIELD in Stage 1
    this.el.flipBtn.classList.toggle('disabled', tanker.gDrive < 22 && !tanker.boostActive);
    this.el.flipBtn.setAttribute('aria-label', 'Ram Shield Boost');
    const flipLabel = this.el.flipBtn.querySelector('span');
    if (flipLabel && flipLabel.innerHTML !== 'RAM<br>SHIELD') {
      flipLabel.innerHTML = 'RAM<br/>SHIELD';
    }

    // Weapons readout & action buttons: FIRE -> MSL -> RAM SHIELD (hide Exit Craft in Stage 1)
    this.el.ammoText.textContent = `CANNON ∞ | M:${tanker.missiles}`;
    this.el.ammoBox.classList.remove('reloading');
    this.el.mechPrompt.classList.remove('visible', 'repairing');
    this.el.missileBtn.style.display = 'flex';
    this.el.ejectBtn.style.display = 'none';
    this.el.missileCount.textContent = `MSL ${tanker.missiles}`;
    this.el.missileBtn.classList.toggle('disabled', tanker.missiles <= 0);

    if (this.el.damageVignette) {
      this.el.damageVignette.style.opacity = String(((tanker.damageFlash || 0) * 0.72).toFixed(3));
    }
    this.el.statusPanel?.classList.remove('mech-mode');
    this.el.portrait?.classList.remove('mech-mode');

    // Score & Stage 1 progress to Orbital Airlock
    this.el.scoreVal.textContent = String(wasteland.score);
    const pct = Math.max(0, Math.min(100, Math.round((tanker.x / wasteland.goalX) * 100)));
    this.el.waveTag.textContent = `STAGE 1 • ${pct}% TO GATE`;

    if (wasteland.waveBannerTimer > 0) {
      this.el.waveBanner.textContent = wasteland.waveBannerText;
      this.el.waveBanner.classList.add('visible');
    } else {
      this.el.waveBanner.classList.remove('visible');
    }

    this._drawMinimap(tanker, wasteland, wasteland, null);
  }

  update(player, enemyManager, level, mech = null) {
    const inMech = Boolean(mech && mech.piloted);
    this.el.ejectBtn.style.display = '';
    this.el.flipBtn.setAttribute('aria-label', 'Gravity Flip');
    const flipLabel = this.el.flipBtn.querySelector('span');
    if (flipLabel && flipLabel.innerHTML !== 'GRAVITY<br>FLIP') {
      flipLabel.innerHTML = 'GRAVITY<br/>FLIP';
    }

    // Health bar (shows Mech Armor in amber when piloting Mech, or Vanguard HP in green on foot)
    if (inMech) {
      const armorPct = Math.max(0, Math.min(100, (mech.armor / mech.maxArmor) * 100));
      this.el.healthBar.style.width = `${armorPct}%`;
      this.el.healthBar.classList.add('mech-armor');
      this.el.healthBar.classList.toggle('low', armorPct < 25);
    } else {
      const hpPct = Math.max(0, Math.min(100, (player.health / player.maxHealth) * 100));
      this.el.healthBar.style.width = `${hpPct}%`;
      this.el.healthBar.classList.remove('mech-armor');
      this.el.healthBar.classList.toggle('low', hpPct < 30);
    }

    // G-DRIVE bar & percentage
    const gdPct = Math.round(Math.max(0, Math.min(100, (player.gDrive / player.maxGDrive) * 100)));
    this.el.gdriveBar.style.width = `${gdPct}%`;
    this.el.gdriveText.textContent = inMech
      ? `MECH G-DRIVE: ${gdPct}%`
      : `G-DRIVE: ${gdPct}%`;
    this.el.flipBtn.classList.toggle('disabled', player.gDrive < player.flipCost);

    // Ammo / Mech Weapons readout
    if (inMech) {
      this.el.ammoText.textContent = `ROTARY ∞ | M:${mech.missiles}`;
      this.el.ammoBox.classList.remove('reloading');
    } else if (player.reloading) {
      this.el.ammoText.textContent = 'RELOAD...';
      this.el.ammoBox.classList.add('reloading');
    } else {
      this.el.ammoText.textContent = `${player.ammo} / ∞`;
      this.el.ammoBox.classList.remove('reloading');
    }

    // Damage Vignette & Mech Portrait Theme Glow
    const dmgAlpha = Math.max(player.damageFlash || 0, (mech && mech.damageFlash) || 0);
    if (this.el.damageVignette) {
      this.el.damageVignette.style.opacity = String((dmgAlpha * 0.72).toFixed(3));
    }
    this.el.statusPanel?.classList.toggle('mech-mode', inMech);
    this.el.portrait?.classList.toggle('mech-mode', inMech);

    // Mech prompt & Right Action Row: FIRE -> MSL -> GRAVITY FLIP -> BOARD / EXIT CRAFT
    if (mech) {
      const canBoardNow = mech.canBoard(player);
      if (mech.repairTimer > 0) {
        this.el.mechPrompt.textContent = `MECH REPAIRING: ${Math.ceil(mech.repairTimer)}s`;
        this.el.mechPrompt.classList.add('visible', 'repairing');
      } else {
        this.el.mechPrompt.textContent = 'TAP BOARD / [V] ENTER MECH';
        this.el.mechPrompt.classList.remove('repairing');
        this.el.mechPrompt.classList.toggle('visible', canBoardNow);
      }

      this.el.missileBtn.style.display = inMech ? 'flex' : 'none';
      this.el.missileCount.textContent = `MSL ${mech.missiles}`;
      this.el.missileBtn.classList.toggle('disabled', mech.missiles <= 0);

      const showCraftBtn = inMech || canBoardNow;
      this.el.ejectBtn.style.display = showCraftBtn ? 'flex' : 'none';
      this.el.ejectBtn.classList.toggle('board-ready', canBoardNow && !inMech);
      const craftLabel = inMech ? 'EXIT<br/>CRAFT' : 'BOARD<br/>CRAFT';
      if (this.el.ejectBtn.innerHTML !== `<span>${craftLabel}</span>`) {
        this.el.ejectBtn.innerHTML = `<span>${craftLabel}</span>`;
      }
    }

    // Score & Wave + Live Remaining Hostiles count
    this.el.scoreVal.textContent = String(enemyManager.score);
    const remaining = enemyManager.enemies.length;
    this.el.waveTag.textContent = `WAVE ${String(enemyManager.wave).padStart(2, '0')} • ${remaining} LEFT`;

    if (enemyManager.waveBannerTimer > 0) {
      this.el.waveBanner.textContent = enemyManager.waveBannerText;
      this.el.waveBanner.classList.add('visible');
    } else {
      this.el.waveBanner.classList.remove('visible');
    }

    // Render live Minimap
    this._drawMinimap(player, enemyManager, level, mech);
  }

  _drawMinimap(player, enemyManager, level, mech = null) {
    const ctx = this.minimapCtx;
    const w = this.el.minimap.width;
    const h = this.el.minimap.height;
    const b = level.bounds;
    const spanX = b.maxX - b.minX;
    const spanY = b.ceilingY - b.floorY;

    const mapX = (wx) => 10 + ((wx - b.minX) / spanX) * (w - 20);
    const mapY = (wy) => h - 10 - ((wy - b.floorY) / spanY) * (h - 22);

    ctx.clearRect(0, 0, w, h);

    // Corridor background frame
    ctx.fillStyle = 'rgba(14, 28, 46, 0.72)';
    ctx.fillRect(10, 12, w - 20, h - 22);
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 12, w - 20, h - 22);

    // Anti-grav zones (cyan vertical bands)
    for (const z of level.antiGravZones) {
      const zx = mapX(z.x - z.width * 0.5);
      const zw = (z.width / spanX) * (w - 20);
      ctx.fillStyle = 'rgba(0, 229, 255, 0.22)';
      ctx.fillRect(zx, 13, zw, h - 24);
    }

    // Platforms
    ctx.fillStyle = 'rgba(130, 185, 225, 0.65)';
    for (const p of level.platforms) {
      const px = mapX(p.x - p.w * 0.5);
      const py = mapY(p.y);
      const pw = (p.w / spanX) * (w - 20);
      ctx.fillRect(px, py - 1.5, pw, 3);
    }

    // Explosive canisters (amber dots)
    ctx.fillStyle = '#ff9233';
    for (const c of level.canisters) {
      if (!c.alive) continue;
      ctx.fillRect(mapX(c.x) - 1.5, mapY(c.y) - 1.5, 3, 3);
    }

    // Enemies (red dots)
    ctx.fillStyle = '#ff2e4c';
    for (const e of enemyManager.enemies) {
      if (!e.alive) continue;
      ctx.beginPath();
      ctx.arc(mapX(e.x), mapY(e.y), 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stage 1 Orbital Airlock Gate beacon on minimap (bright cyan goal bar)
    if (typeof level.goalX === 'number') {
      const gx = mapX(level.goalX);
      ctx.fillStyle = '#00f0ff';
      ctx.fillRect(gx - 2, 13, 4, h - 24);
    }

    // Stage 1 Wasteland Chasm Pits (crimson gaps on floor line of minimap)
    if (Array.isArray(level.pits)) {
      ctx.fillStyle = '#ff2e4c';
      for (const pit of level.pits) {
        const px1 = mapX(pit.x1);
        const px2 = mapX(pit.x2);
        ctx.fillRect(px1, h - 12, Math.max(3, px2 - px1), 3);
      }
    }

    // Stage 1 Wasteland Obstacles (orange bars)
    if (Array.isArray(level.obstacles)) {
      ctx.fillStyle = '#ff7b29';
      for (const o of level.obstacles) {
        if (!o.alive) continue;
        ctx.fillRect(mapX(o.x) - 1.5, h - 16, 3, 5);
      }
    }

    // Parked Combat Mech marker (bright gold diamond)
    if (mech && !mech.piloted && mech.isAvailable()) {
      const mx = mapX(mech.x);
      const my = mapY(mech.y);
      ctx.fillStyle = '#ffbe33';
      ctx.beginPath();
      ctx.moveTo(mx, my - 4.2);
      ctx.lineTo(mx + 4.2, my);
      ctx.lineTo(mx, my + 4.2);
      ctx.lineTo(mx - 4.2, my);
      ctx.closePath();
      ctx.fill();
    }

    // Player blip (bright cyan dot + facing arrow)
    const px = mapX(player.x);
    const py = mapY(player.y);
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + player.facing * 6, py);
    ctx.stroke();
  }
}
