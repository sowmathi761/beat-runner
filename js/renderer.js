(function (global) {
  "use strict";

  const WIDTH = 1280;
  const HEIGHT = 720;

  class BeatRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.particles = [];
      this.popups = [];
      this.afterimages = [];
      this.shakeTime = 0;
      this.shakeIntensity = 0;
      this.beatFlash = 0;

      // Pre-generate city skyline silhouettes
      this.farBuildings = this._genBuildings(26, 90, 230, 65, 110);
      this.nearBuildings = this._genBuildings(20, 70, 175, 80, 130);
    }

    _genBuildings(count, minH, maxH, minW, maxW) {
      const list = [];
      let x = 0;
      for (let i = 0; i < count; i++) {
        const w = minW + ((i * 37) % (maxW - minW));
        const h = minH + ((i * 73) % (maxH - minH));
        list.push({ x, w, h, seed: i });
        x += w + 12;
      }
      const totalWidth = x;
      return { list, totalWidth };
    }

    resetEffects() {
      this.particles = [];
      this.popups = [];
      this.afterimages = [];
      this.shakeTime = 0;
      this.shakeIntensity = 0;
      this.beatFlash = 0;
    }

    renderBackgroundOnly(palette, dist, beatFrac) {
      const ctx = this.ctx;
      const pulse = Math.pow(1 - beatFrac, 2);
      this._drawCyberSun(ctx, palette, pulse, false);
      this._drawSkyline(ctx, this.farBuildings, dist * 0.14, BeatLevels.GROUND_Y, "rgba(12,16,44,0.72)", palette.accent, 0.22, pulse);
      this._drawFloorGrid(ctx, BeatLevels.GROUND_Y, dist, palette, pulse);
    }
    _drawCyberSun(ctx, palette, pulse, isBoss) {
      const cx = WIDTH * 0.68;
      const cy = 225;
      const radius = 108 + pulse * 10;

      ctx.save();
      const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, radius * 1.45);
      grad.addColorStop(0, isBoss ? "#ffd447" : palette.secondary);
      grad.addColorStop(0.55, isBoss ? "rgba(255, 59, 92, 0.55)" : "rgba(255, 46, 151, 0.35)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Striped synthwave sun disc
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();
      const discGrad = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
      discGrad.addColorStop(0, isBoss ? "#ffd447" : palette.accent);
      discGrad.addColorStop(1, isBoss ? "#ff2e63" : "#ff2e97");
      ctx.fillStyle = discGrad;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

      // Horizontal scanline slices
      ctx.fillStyle = palette.skyBottom;
      for (let y = cy + 8; y < cy + radius; y += 16) {
        const stripeH = 3 + ((y - cy) / radius) * 6;
        ctx.fillRect(cx - radius, y, radius * 2, stripeH);
      }
      ctx.restore();
    }

    _drawSkyline(ctx, data, scroll, groundY, fill, glowColor, alpha, pulse) {
      const offset = scroll % data.totalWidth;
      ctx.save();
      for (let pass = 0; pass < 2; pass++) {
        const baseX = pass * data.totalWidth - offset;
        for (let i = 0; i < data.list.length; i++) {
          const b = data.list[i];
          const bx = baseX + b.x;
          if (bx + b.w < -20 || bx > WIDTH + 20) continue;
          const eqBoost = (b.seed % 3 === 0 ? pulse * 14 : 0);
          const bh = b.h + eqBoost;
          const by = groundY - bh;

          ctx.fillStyle = fill;
          ctx.fillRect(bx, by, b.w, bh);

          // Neon roof trim
          ctx.fillStyle = glowColor;
          ctx.globalAlpha = alpha + pulse * 0.22;
          ctx.fillRect(bx, by, b.w, 3);

          // Equalizer window bars
          ctx.globalAlpha = alpha * 0.8;
          for (let wy = by + 14; wy < groundY - 14; wy += 18) {
            for (let wx = bx + 10; wx < bx + b.w - 14; wx += 18) {
              if ((wx + wy + b.seed) % 5 !== 0) {
                ctx.fillRect(wx, wy, 7, 8);
              }
            }
          }
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    }

    _drawFloorGrid(ctx, groundY, dist, palette, pulse) {
      ctx.save();
      // Ground fill
      const fg = ctx.createLinearGradient(0, groundY, 0, HEIGHT);
      fg.addColorStop(0, "#101436");
      fg.addColorStop(1, "#050610");
      ctx.fillStyle = fg;
      ctx.fillRect(0, groundY, WIDTH, HEIGHT - groundY);

      // Perspective horizontal lines
      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 1.5;
      for (let i = 1; i <= 6; i++) {
        const y = groundY + Math.pow(i / 6, 1.55) * (HEIGHT - groundY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(WIDTH, y);
        ctx.stroke();
      }

      // Scrolling vertical grid lines
      const spacing = 72;
      const shift = dist % spacing;
      for (let x = -shift; x < WIDTH + spacing; x += spacing) {
        const dx = (x - WIDTH * 0.5) * 1.45;
        ctx.beginPath();
        ctx.moveTo(x, groundY);
        ctx.lineTo(WIDTH * 0.5 + dx, HEIGHT);
        ctx.stroke();
      }

      // Glowing neon horizon track line
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 3 + pulse * 1.5;
      ctx.shadowColor = palette.accent;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(WIDTH, groundY);
      ctx.stroke();
      ctx.restore();
    }

  }
  global.BeatRenderer = BeatRenderer;
})(window);