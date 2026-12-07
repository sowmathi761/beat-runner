(function (global) {
  "use strict";

  const STORAGE_KEY = "beat_runner_g0351_save_v1";

  const STATES = {
    MENU: "MENU",
    LEVEL_SELECT: "LEVEL_SELECT",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER",
    VICTORY: "VICTORY",
  };

  const JUMP_VEL = -840;
  const GRAVITY = 2850;
  const FAST_DROP_VEL = 980;
  const SLIDE_DURATION = 0.58;

  class BeatRunnerGame {
    constructor() {
      this.canvas = document.getElementById("game-canvas");
      this.renderer = new BeatRenderer(this.canvas);
      this.audio = new BeatAudioEngine();
      this.levels = BeatLevels.getLevels();

      this.state = STATES.MENU;
      this.currentLevelIdx = 0;
      this.level = this.levels[0];

      // Save data
      this.saveData = this._loadSave();

      // Run state
      this.songTime = 0;
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.perfectCount = 0;
      this.hp = 4;
      this.lastBeatInt = -1;
      this.lastSegmentIdx = 0;
      this.tempoAlertTimer = 0;
      this.tempoAlertText = "";
      this.transitionTimer = 0;
      this.menuBgTime = 0;

      // Input state
      this.keys = { down: false };
      this.slideHoldTouch = false;
      this.jumpBufferTimer = 0;
      this.slideBufferTimer = 0;

      // Player entity
      this.player = {
        x: BeatLevels.PLAYER_X,
        y: BeatLevels.GROUND_Y,
        vy: 0,
        onGround: true,
        sliding: false,
        slideTimer: 0,
        invulnTimer: 0,
        afterimageTimer: 0,
      };

      this._cacheDom();
      this._bindEvents();
      this._renderLevelCards();
      this._syncMuteButtons();
      this._setState(STATES.MENU);

      this.lastFrameTime = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _cacheDom() {
      this.dom = {
        hud: document.getElementById("hud"),
        hudLevel: document.getElementById("hud-level"),
        hudScore: document.getElementById("hud-score"),
        hudTargetWrap: document.getElementById("hud-target-wrap"),
        hudTarget: document.getElementById("hud-target"),
        hudCombo: document.getElementById("hud-combo"),
        hudTime: document.getElementById("hud-time"),
        hudProgressFill: document.getElementById("hud-progress-fill"),
        hudBeatPill: document.getElementById("hud-beat-pill"),
        hudBpm: document.getElementById("hud-bpm"),
        hudHealthFill: document.getElementById("hud-health-fill"),
        hudHealthText: document.getElementById("hud-health-text"),
        beatHudIndicator: document.getElementById("beat-hud-indicator"),
        beatTimingLabel: document.getElementById("beat-timing-label"),
        transitionBanner: document.getElementById("transition-banner"),
        transitionSubtitle: document.getElementById("transition-subtitle"),
        transitionTitle: document.getElementById("transition-title"),
        mobileControls: document.getElementById("mobile-controls"),

        screens: {
          [STATES.MENU]: document.getElementById("screen-menu"),
          [STATES.LEVEL_SELECT]: document.getElementById("screen-levels"),
          [STATES.PAUSED]: document.getElementById("screen-pause"),
          [STATES.LEVEL_COMPLETE]: document.getElementById("screen-complete"),
          [STATES.GAME_OVER]: document.getElementById("screen-gameover"),
          [STATES.VICTORY]: document.getElementById("screen-victory"),
        },

        levelsGrid: document.getElementById("levels-grid"),
        pauseLevelName: document.getElementById("pause-level-name"),
        completeTitle: document.getElementById("complete-title"),
        completeDesc: document.getElementById("complete-desc"),
        completeScore: document.getElementById("complete-score"),
        completeCombo: document.getElementById("complete-combo"),
        completePerfects: document.getElementById("complete-perfects"),
        completeRank: document.getElementById("complete-rank"),
        gameoverReason: document.getElementById("gameover-reason"),
        gameoverScore: document.getElementById("gameover-score"),
        gameoverProgress: document.getElementById("gameover-progress"),
        gameoverCombo: document.getElementById("gameover-combo"),
        gameoverPerfects: document.getElementById("gameover-perfects"),
        victoryScore: document.getElementById("victory-score"),
        victoryTotal: document.getElementById("victory-total"),
        victoryCombo: document.getElementById("victory-combo"),
        victoryPerfects: document.getElementById("victory-perfects"),

        btnMute: document.getElementById("btn-mute"),
        btnMenuMute: document.getElementById("btn-menu-mute"),
        btnTouchJump: document.getElementById("btn-touch-jump"),
        btnTouchSlide: document.getElementById("btn-touch-slide"),
      };
    }

    _bindEvents() {
      // Main Menu
      document.getElementById("btn-play").addEventListener("click", () => {
        this.audio.ensureContext();
        const startIdx = Math.min(this.saveData.unlockedLevel - 1, this.levels.length - 1);
        this.startLevel(startIdx);
      });

      document.getElementById("btn-level-select").addEventListener("click", () => {
        this.audio.ensureContext();
        this._renderLevelCards();
        this._setState(STATES.LEVEL_SELECT);
      });

      document.getElementById("btn-levels-back").addEventListener("click", () => {
        this._setState(STATES.MENU);
      });

      // Mute toggles
      const handleMute = () => {
        this.audio.ensureContext();
        this.audio.toggleMute();
        this._syncMuteButtons();
      };
      this.dom.btnMute.addEventListener("click", handleMute);
      this.dom.btnMenuMute.addEventListener("click", handleMute);

      // HUD Buttons
      document.getElementById("btn-pause").addEventListener("click", () => this.togglePause());
      document.getElementById("btn-restart").addEventListener("click", () => this.restartLevel());

      // Pause Screen
      document.getElementById("btn-resume").addEventListener("click", () => this.togglePause());
      document.getElementById("btn-pause-restart").addEventListener("click", () => this.restartLevel());
      document.getElementById("btn-pause-levels").addEventListener("click", () => {
        this._renderLevelCards();
        this._setState(STATES.LEVEL_SELECT);
      });
      document.getElementById("btn-pause-menu").addEventListener("click", () => this._setState(STATES.MENU));

      // Complete Screen
      document.getElementById("btn-next-level").addEventListener("click", () => {
        const nextIdx = Math.min(this.currentLevelIdx + 1, this.levels.length - 1);
        this.startLevel(nextIdx);
      });
      document.getElementById("btn-complete-replay").addEventListener("click", () => this.restartLevel());
      document.getElementById("btn-complete-levels").addEventListener("click", () => {
        this._renderLevelCards();
        this._setState(STATES.LEVEL_SELECT);
      });

      // Game Over Screen
      document.getElementById("btn-retry").addEventListener("click", () => this.restartLevel());
      document.getElementById("btn-gameover-levels").addEventListener("click", () => {
        this._renderLevelCards();
        this._setState(STATES.LEVEL_SELECT);
      });
      document.getElementById("btn-gameover-menu").addEventListener("click", () => this._setState(STATES.MENU));

      // Final Victory Screen
      document.getElementById("btn-victory-replay").addEventListener("click", () => this.startLevel(3));
      document.getElementById("btn-victory-levels").addEventListener("click", () => {
        this._renderLevelCards();
        this._setState(STATES.LEVEL_SELECT);
      });
      document.getElementById("btn-victory-menu").addEventListener("click", () => this._setState(STATES.MENU));

      // Keyboard Controls
      window.addEventListener("keydown", (e) => {
        if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) {
          e.preventDefault();
        }
        this.audio.ensureContext();

        if (e.code === "Escape") {
          if (this.state === STATES.PLAYING || this.state === STATES.PAUSED) {
            this.togglePause();
          }
          return;
        }

        if (e.code === "KeyR" && !e.repeat) {
          if (
            this.state === STATES.PLAYING ||
            this.state === STATES.PAUSED ||
            this.state === STATES.GAME_OVER ||
            this.state === STATES.LEVEL_COMPLETE
          ) {
            this.restartLevel();
          }
          return;
        }

        if (this.state !== STATES.PLAYING) return;

        if ((e.code === "Space" || e.code === "ArrowUp") && !e.repeat) {
          this.triggerJump();
        } else if (e.code === "ArrowDown") {
          this.keys.down = true;
          if (!e.repeat) this.triggerSlide();
        }
      });

      window.addEventListener("keyup", (e) => {
        if (e.code === "ArrowDown") {
          this.keys.down = false;
        }
      });

      // Mobile / On-Screen Clickable Controls
      const bindTouchBtn = (btn, onPress, onRelease) => {
        btn.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          this.audio.ensureContext();
          btn.classList.add("pressed");
          onPress();
        });
        const release = () => {
          btn.classList.remove("pressed");
          if (onRelease) onRelease();
        };
        btn.addEventListener("pointerup", release);
        btn.addEventListener("pointercancel", release);
        btn.addEventListener("pointerleave", release);
      };

      bindTouchBtn(this.dom.btnTouchJump, () => {
        if (this.state === STATES.PLAYING) this.triggerJump();
      });

      bindTouchBtn(
        this.dom.btnTouchSlide,
        () => {
          this.slideHoldTouch = true;
          if (this.state === STATES.PLAYING) this.triggerSlide();
        },
        () => {
          this.slideHoldTouch = false;
        }
      );
    }

    _loadSave() {
      const fallback = { unlockedLevel: 1, bestScores: { 1: 0, 2: 0, 3: 0, 4: 0 } };
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return {
          unlockedLevel: Math.max(1, Math.min(4, Number(parsed.unlockedLevel) || 1)),
          bestScores: Object.assign({}, fallback.bestScores, parsed.bestScores || {}),
        };
      } catch (_) {
        return fallback;
      }
    }

    _writeSave() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.saveData));
      } catch (_) {
        // Ignore storage errors in private contexts
      }
    }

    _syncMuteButtons() {
      const muted = this.audio.muted;
      this.dom.btnMute.textContent = muted ? "🔇" : "🔊";
      this.dom.btnMenuMute.textContent = muted ? "🔊 SOUND: OFF" : "🔊 SOUND: ON";
    }

    _renderLevelCards() {
      const grid = this.dom.levelsGrid;
      grid.innerHTML = "";
      this.levels.forEach((lvl, idx) => {
        const unlocked = lvl.id <= this.saveData.unlockedLevel;
        const best = this.saveData.bestScores[lvl.id] || 0;
        const card = document.createElement("div");
        card.className = `level-card ${unlocked ? "unlocked" : "locked"}`;
        card.innerHTML = `
          <div class="level-card-top">
            <span class="level-num">SECTOR 0${lvl.id}</span>
            <span class="level-diff">${lvl.difficulty}</span>
          </div>
          <h3>${lvl.name}</h3>
          <p>${lvl.description}</p>
          <div class="level-meta">
            <span>${lvl.timeline.segments[0].bpm}${lvl.id === 4 ? "–172" : ""} BPM</span>
            <span>BEST: ${best}</span>
          </div>
          <button class="level-play-btn" ${unlocked ? "" : "disabled"}>
            ${unlocked ? "▶ DEPLOY" : "🔒 LOCKED"}
          </button>
        `;
        if (unlocked) {
          card.querySelector(".level-play-btn").addEventListener("click", () => {
            this.audio.ensureContext();
            this.startLevel(idx);
          });
        }
        grid.appendChild(card);
      });
    }

    _setState(nextState) {
      this.state = nextState;
      Object.entries(this.dom.screens).forEach(([key, el]) => {
        if (el) el.classList.toggle("hidden", key !== nextState);
      });

      const inRun = nextState === STATES.PLAYING || nextState === STATES.PAUSED;
      this.dom.hud.classList.toggle("hidden", !inRun);
      this.dom.mobileControls.classList.toggle("hidden", !inRun);
      this.dom.beatHudIndicator.classList.toggle("hidden", nextState !== STATES.PLAYING);
    }

    startLevel(levelIdx) {
      this.levels = BeatLevels.getLevels();
      this.currentLevelIdx = levelIdx;
      this.level = this.levels[levelIdx];

      this.songTime = 0;
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.perfectCount = 0;
      this.hp = this.level.maxHp;
      this.lastBeatInt = -1;
      this.lastSegmentIdx = 0;
      this.tempoAlertTimer = 0;
      this.tempoAlertText = "";
      this.jumpBufferTimer = 0;
      this.slideBufferTimer = 0;
      this.keys.down = false;
      this.slideHoldTouch = false;

      this.player = {
        x: BeatLevels.PLAYER_X,
        y: BeatLevels.GROUND_Y,
        vy: 0,
        onGround: true,
        sliding: false,
        slideTimer: 0,
        invulnTimer: 0,
        afterimageTimer: 0,
      };

      this.audio.resetPattern();
      this.renderer.resetEffects();

      // Transition banner
      this.dom.transitionSubtitle.textContent = `SECTOR 0${this.level.id} · ${this.level.difficulty}`;
      this.dom.transitionTitle.textContent = this.level.name.toUpperCase();
      this.dom.transitionBanner.classList.remove("hidden");
      this.transitionTimer = 1.25;

      this.dom.hudLevel.textContent = `${this.level.id} · ${this.level.name.toUpperCase()}`;
      this.dom.pauseLevelName.textContent = `Level ${this.level.id} — ${this.level.name}`;

      if (this.level.targetScore > 0) {
        this.dom.hudTargetWrap.classList.remove("hidden");
        this.dom.hudTarget.textContent = this.level.targetScore;
      } else {
        this.dom.hudTargetWrap.classList.add("hidden");
      }

      this._updateHud(this.level.timeline.getStateAtTime(0));
      this._setState(STATES.PLAYING);
    }

    restartLevel() {
      this.startLevel(this.currentLevelIdx);
    }

    togglePause() {
      if (this.state === STATES.PLAYING) {
        this._setState(STATES.PAUSED);
      } else if (this.state === STATES.PAUSED) {
        this._setState(STATES.PLAYING);
      }
    }

    triggerJump() {
      this.jumpBufferTimer = 0.13;
      this._tryConsumeJump();
    }

    triggerSlide() {
      this.slideBufferTimer = 0.13;
      if (!this.player.onGround && this.player.vy < FAST_DROP_VEL) {
        this.player.vy = FAST_DROP_VEL;
      }
      this._tryConsumeSlide();
    }

    _tryConsumeJump() {
      if (this.jumpBufferTimer <= 0 || !this.player.onGround) return;
      this.jumpBufferTimer = 0;
      this.player.sliding = false;
      this.player.slideTimer = 0;
      this.player.onGround = false;
      this.player.vy = JUMP_VEL;

      this.audio.playJump();
      this.renderer.spawnParticles(this.player.x, this.player.y, "#00f5ff", 10, 180);
      this._judgeTimingAction("jump");
    }

    _tryConsumeSlide() {
      if (this.slideBufferTimer <= 0 || !this.player.onGround) return;
      this.slideBufferTimer = 0;
      if (!this.player.sliding) {
        this.audio.playSlide();
        this._judgeTimingAction("slide");
      }
      this.player.sliding = true;
      this.player.slideTimer = SLIDE_DURATION;
    }

    _judgeTimingAction() {}
    _updateHud() {}
    _loop(now) { requestAnimationFrame((ts) => this._loop(ts)); }
  }
  window.addEventListener("DOMContentLoaded", () => { global.beatRunnerGame = new BeatRunnerGame(); });
})(window);