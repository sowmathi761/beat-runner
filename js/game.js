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

    _judgeTimingAction(action) {
      let bestObs = null;
      let bestDelta = Infinity;

      for (let i = 0; i < this.level.obstacles.length; i++) {
        const obs = this.level.obstacles[i];
        if (obs.judged || obs.hit) continue;

        const isJumpTarget =
          obs.type === "low" ||
          obs.type === "moving_low" ||
          obs.type === "moving_surge" ||
          obs.type === "boss_low" ||
          obs.type === "platform";
        const isSlideTarget =
          obs.type === "high" ||
          obs.type === "moving_high" ||
          obs.type === "boss_high";

        if ((action === "jump" && !isJumpTarget) || (action === "slide" && !isSlideTarget)) {
          continue;
        }

        const delta = Math.abs(obs.targetTime - this.songTime);
        if (delta <= this.level.goodWindow && delta < bestDelta) {
          bestDelta = delta;
          bestObs = obs;
        }
      }

      if (!bestObs) return;
      bestObs.judged = true;

      if (bestDelta <= this.level.perfectWindow) {
        bestObs.perfectTiming = true;
        this.dom.beatTimingLabel.textContent = "PERFECT!";
        this.dom.beatTimingLabel.style.color = "#ffd447";
      } else {
        bestObs.perfectTiming = false;
        this.dom.beatTimingLabel.textContent = "GOOD";
        this.dom.beatTimingLabel.style.color = "#00f5ff";
      }
    }

    _awardClear(obs) {
      if (obs.cleared || obs.hit) return;
      obs.cleared = true;

      let pts = 10;
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);

      if (obs.perfectTiming) {
        pts += 20;
        this.perfectCount += 1;
        this.audio.playPerfect();
        this.renderer.spawnParticles(this.player.x, this.player.y - 46, "#ffd447", 20, 300);
        this.renderer.addPopup(this.player.x + 20, this.player.y - 98, `PERFECT! +${pts}`, "#ffd447");
      } else {
        this.renderer.addPopup(this.player.x + 15, this.player.y - 88, `+${pts}`, "#00f5ff");
      }

      this.score += pts;
    }

    _loop(now) {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (this.state === STATES.PLAYING) {
        this._updatePlaying(dt);
      } else {
        this.menuBgTime += dt;
        this.renderer.updateEffects(dt);
        this._renderIdleOrCurrent();
      }

      requestAnimationFrame((ts) => this._loop(ts));
    }

    _renderIdleOrCurrent() {
      if (
        this.state === STATES.PAUSED ||
        this.state === STATES.LEVEL_COMPLETE ||
        this.state === STATES.GAME_OVER ||
        this.state === STATES.VICTORY
      ) {
        const beatState = this.level.timeline.getStateAtTime(this.songTime);
        this.renderer.render({
          level: this.level,
          songTime: this.songTime,
          beatState,
          player: this.player,
          obstacles: this.level.obstacles,
          isBossPhase: beatState.isBoss,
          activeHint: null,
        });
      } else {
        // Animated cyber-city backdrop on Main Menu / Level Select
        const previewLevel = this.levels[0];
        const beatState = previewLevel.timeline.getStateAtTime(this.menuBgTime);
        this.renderer.render({
          level: previewLevel,
          songTime: this.menuBgTime,
          beatState,
          player: {
            x: BeatLevels.PLAYER_X,
            y: BeatLevels.GROUND_Y,
            sliding: false,
            onGround: true,
            invulnTimer: 0,
          },
          obstacles: [],
          isBossPhase: false,
          activeHint: null,
        });
      }
    }

    _updatePlaying(dt) {
      if (this.transitionTimer > 0) {
        this.transitionTimer -= dt;
        if (this.transitionTimer <= 0) {
          this.dom.transitionBanner.classList.add("hidden");
        }
      }

      this.songTime += dt;
      const beatState = this.level.timeline.getStateAtTime(this.songTime);

      // Detect tempo shift in Level 4
      if (beatState.segmentIndex !== this.lastSegmentIdx) {
        this.lastSegmentIdx = beatState.segmentIndex;
        if (beatState.label) {
          this.tempoAlertText = beatState.label;
          this.tempoAlertTimer = 3.0;
          this.audio.playTempoShift();
          this.renderer.triggerShake(8, 0.2);
        }
      }
      if (this.tempoAlertTimer > 0) {
        this.tempoAlertTimer -= dt;
      }

      // Music & Beat pulse
      this.audio.updateMusic(beatState.beat, this.level.id, beatState.isBoss);
      const beatInt = Math.floor(beatState.beat);
      if (beatInt > this.lastBeatInt) {
        this.lastBeatInt = beatInt;
        this.renderer.triggerBeatFlash();
        this.dom.hudBeatPill.classList.add("pulse");
        this.dom.beatHudIndicator.classList.add("on-beat");
        setTimeout(() => {
          this.dom.hudBeatPill.classList.remove("pulse");
          this.dom.beatHudIndicator.classList.remove("on-beat");
        }, 110);
      }

      // Input buffers
      if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;
      if (this.slideBufferTimer > 0) this.slideBufferTimer -= dt;
      if (this.player.invulnTimer > 0) this.player.invulnTimer -= dt;

      // Update player vertical & slide physics
      const prevY = this.player.y;
      if (!this.player.onGround) {
        this.player.vy += GRAVITY * dt;
        this.player.y += this.player.vy * dt;
      }

      let landedOnSurface = false;
      let groundLevel = BeatLevels.GROUND_Y;

      // Check hover platforms (one-way landing from above)
      const pLeft = this.player.x - 16;
      const pRight = this.player.x + 16;
      for (let i = 0; i < this.level.obstacles.length; i++) {
        const obs = this.level.obstacles[i];
        if (obs.type !== "platform") continue;
        const rect = BeatLevels.computeObstacleRect(obs, this.songTime, beatState.dist);
        if (pRight > rect.x + 4 && pLeft < rect.x + rect.w - 4) {
          if (this.player.vy >= 0 && prevY <= rect.y + 14 && this.player.y >= rect.y) {
            this.player.y = rect.y;
            this.player.vy = 0;
            this.player.onGround = true;
            landedOnSurface = true;
            if (!obs.cleared) {
              this._awardClear(obs);
            }
            break;
          }
        }
      }

      // Check main floor
      if (!landedOnSurface) {
        if (this.player.y >= groundLevel) {
          this.player.y = groundLevel;
          this.player.vy = 0;
          this.player.onGround = true;
        } else {
          // If walked off a platform edge, start falling
          this.player.onGround = false;
        }
      }

      // Consume buffered actions right on landing
      this._tryConsumeJump();
      this._tryConsumeSlide();

      // Slide timer & sparks
      if (this.player.sliding) {
        if (!this.keys.down && !this.slideHoldTouch) {
          this.player.slideTimer -= dt;
        } else {
          this.player.slideTimer = Math.max(this.player.slideTimer, 0.14);
        }
        if (Math.random() < 0.45) {
          this.renderer.spawnParticles(this.player.x - 16, this.player.y - 2, "#ff2e97", 1, 120);
        }
        if (this.player.slideTimer <= 0 || !this.player.onGround) {
          this.player.sliding = false;
        }
      }

      // Afterimages during jumps/fast action
      this.player.afterimageTimer -= dt;
      if ((!this.player.onGround || this.player.sliding) && this.player.afterimageTimer <= 0) {
        this.renderer.addAfterimage(this.player);
        this.player.afterimageTimer = 0.045;
      }

      // Player hitbox for hazard collision
      const pBox = this.player.sliding
        ? { x: this.player.x - 26, y: this.player.y - 36, w: 52, h: 36 }
        : { x: this.player.x - 18, y: this.player.y - 80, w: 36, h: 80 };

      // Check hazard collisions & clears
      for (let i = 0; i < this.level.obstacles.length; i++) {
        const obs = this.level.obstacles[i];
        if (obs.type === "platform") continue;

        const rect = BeatLevels.computeObstacleRect(obs, this.songTime, beatState.dist);

        // Forgiveness margin of 4px on obstacle hitbox
        const oBox = {
          x: rect.x + 4,
          y: rect.y + 4,
          w: Math.max(8, rect.w - 8),
          h: Math.max(8, rect.h - 8),
        };

        if (!obs.hit && this._aabb(pBox, oBox)) {
          obs.hit = true;
          obs.cleared = true;
          if (this.player.invulnTimer <= 0) {
            this._onPlayerHit();
            if (this.state !== STATES.PLAYING) return;
          }
        } else if (!obs.cleared && !obs.hit && rect.x + rect.w < this.player.x - 24) {
          this._awardClear(obs);
        }
      }

      // Determine active tutorial or tempo alert banner
      const activeHint = this._getActiveHint(beatState.beat);

      this.renderer.updateEffects(dt);
      this.renderer.render({
        level: this.level,
        songTime: this.songTime,
        beatState,
        player: this.player,
        obstacles: this.level.obstacles,
        isBossPhase: beatState.isBoss,
        activeHint,
      });

      this._updateHud(beatState);

      // Check level completion at finish line
      if (beatState.beat >= this.level.timeline.totalBeats) {
        this._handleLevelFinish();
      }
    }

    _getActiveHint(currentBeat) {
      if (this.tempoAlertTimer > 0 && this.tempoAlertText) {
        return this.tempoAlertText;
      }
      for (let i = 0; i < this.level.tutorials.length; i++) {
        const t = this.level.tutorials[i];
        if (currentBeat >= t.startBeat && currentBeat <= t.endBeat) {
          return t.text;
        }
      }
      for (let i = 0; i < this.level.obstacles.length; i++) {
        const obs = this.level.obstacles[i];
        if (obs.hint && currentBeat >= obs.beat - 5.5 && currentBeat <= obs.beat + 0.8) {
          return obs.hint;
        }
      }
      return null;
    }

    _aabb(a, b) {
      return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    }

    _onPlayerHit() {
      this.hp = Math.max(0, this.hp - 1);
      this.combo = 0;
      this.player.invulnTimer = 1.05;
      this.dom.beatTimingLabel.textContent = "MISS!";
      this.dom.beatTimingLabel.style.color = "#ff3b5c";

      this.audio.playHit();
      this.renderer.triggerShake(14, 0.28);
      this.renderer.spawnParticles(this.player.x, this.player.y - 36, "#ff3b5c", 22, 320);
      this.renderer.addPopup(this.player.x, this.player.y - 96, "HIT! -1 SHIELD", "#ff3b5c");

      if (this.hp <= 0) {
        this._triggerGameOver("Your cyber-shield was depleted.");
      }
    }

    _updateHud(beatState) {
      this.dom.hudScore.textContent = this.score;
      this.dom.hudCombo.textContent = `x${this.combo}`;
      this.dom.hudBpm.textContent = `${beatState.bpm} BPM`;

      const progress = Math.min(1, Math.max(0, beatState.beat / this.level.timeline.totalBeats));
      this.dom.hudProgressFill.style.width = `${(progress * 100).toFixed(1)}%`;

      const remaining = Math.max(0, this.level.timeline.totalDuration - this.songTime);
      if (!this.level.strictTimer) {
        const mins = Math.floor(remaining / 60);
        const secs = Math.floor(remaining % 60);
        this.dom.hudTime.textContent = `TRAINING · ${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
      } else {
        const mins = Math.floor(remaining / 60);
        const secs = Math.floor(remaining % 60);
        this.dom.hudTime.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
      }

      const hpPct = (this.hp / this.level.maxHp) * 100;
      this.dom.hudHealthFill.style.width = `${hpPct}%`;
      this.dom.hudHealthText.textContent = `${this.hp}/${this.level.maxHp}`;
    }

    _handleLevelFinish() {
      // Level 3 requires achieving target score
      if (this.level.targetScore > 0 && this.score < this.level.targetScore) {
        this._triggerGameOver(
          `Score ${this.score} fell short of the ${this.level.targetScore}-point target! Build combos and hit Perfects.`
        );
        return;
      }

      // Save progression
      const prevBest = this.saveData.bestScores[this.level.id] || 0;
      if (this.score > prevBest) {
        this.saveData.bestScores[this.level.id] = this.score;
      }
      if (this.level.id < 4 && this.saveData.unlockedLevel <= this.level.id) {
        this.saveData.unlockedLevel = this.level.id + 1;
      }
      this._writeSave();
      this.audio.playVictory();

      if (this.level.id === 4) {
        const totalBest = Object.values(this.saveData.bestScores).reduce((sum, v) => sum + v, 0);
        this.dom.victoryScore.textContent = this.score;
        this.dom.victoryTotal.textContent = totalBest;
        this.dom.victoryCombo.textContent = `x${this.maxCombo}`;
        this.dom.victoryPerfects.textContent = this.perfectCount;
        this._setState(STATES.VICTORY);
        return;
      }

      const totalHazards = this.level.obstacles.filter((o) => o.type !== "platform").length;
      const ratio = totalHazards > 0 ? this.perfectCount / totalHazards : 0;
      const rank = ratio >= 0.65 ? "S" : ratio >= 0.4 ? "A" : ratio >= 0.2 ? "B" : "C";

      this.dom.completeTitle.textContent = `LEVEL ${this.level.id} COMPLETE!`;
      this.dom.completeDesc.textContent = `Sector 0${this.level.id + 1} (${this.levels[this.level.id].name}) unlocked!`;
      this.dom.completeScore.textContent = this.score;
      this.dom.completeCombo.textContent = `x${this.maxCombo}`;
      this.dom.completePerfects.textContent = this.perfectCount;
      this.dom.completeRank.textContent = rank;
      this._setState(STATES.LEVEL_COMPLETE);
    }

    _triggerGameOver(reason) {
      this.audio.playGameOver();
      const beatState = this.level.timeline.getStateAtTime(this.songTime);
      const pct = Math.min(100, Math.round((beatState.beat / this.level.timeline.totalBeats) * 100));

      this.dom.gameoverReason.textContent = reason;
      this.dom.gameoverScore.textContent = this.score;
      this.dom.gameoverProgress.textContent = `${pct}%`;
      this.dom.gameoverCombo.textContent = `x${this.maxCombo}`;
      this.dom.gameoverPerfects.textContent = this.perfectCount;
      this._setState(STATES.GAME_OVER);
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    global.beatRunnerGame = new BeatRunnerGame();
  });
})(window);
