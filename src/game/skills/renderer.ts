import type { CameraState, PlayerState } from '../types';
import type { SkillRuntimePool } from './executor';

export class SkillEffectRenderer {
  renderGroundLayer(
    ctx: CanvasRenderingContext2D,
    pool: SkillRuntimePool,
    camera: CameraState,
    elapsedSec: number
  ): void {
    for (let i = 0; i < pool.zones.length; i++) {
      const z = pool.zones[i];
      if (!z.active) continue;
      if (
        z.x + z.radius < camera.x - 16 ||
        z.x - z.radius > camera.x + camera.viewWidth + 16 ||
        z.y + z.radius < camera.y - 16 ||
        z.y - z.radius > camera.y + camera.viewHeight + 16
      ) {
        continue;
      }

      const fade = Math.min(1, z.life / 0.4);
      ctx.save();
      ctx.globalAlpha = fade;

      if (z.shapeId === 'thorny_vines') {
        ctx.fillStyle = 'rgba(88, 179, 90, 0.2)';
        ctx.strokeStyle = z.primaryColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crossed vine ribs + thorns
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + elapsedSec * 0.4;
          const r2 = z.radius * 0.85;
          ctx.beginPath();
          ctx.moveTo(z.x, z.y);
          ctx.lineTo(z.x + Math.cos(ang) * r2, z.y + Math.sin(ang) * r2);
          ctx.stroke();
          ctx.fillStyle = z.secondaryColor;
          ctx.fillRect(
            Math.round(z.x + Math.cos(ang) * r2 * 0.65 - 2),
            Math.round(z.y + Math.sin(ang) * r2 * 0.65 - 2),
            4,
            4
          );
        }
      } else if (z.shapeId === 'sanctuary_lotus') {
        ctx.fillStyle = 'rgba(120, 230, 154, 0.18)';
        ctx.strokeStyle = z.primaryColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2 - elapsedSec * 1.1;
          const px = z.x + Math.cos(ang) * (z.radius * 0.68);
          const py = z.y + Math.sin(ang) * (z.radius * 0.68);
          ctx.fillStyle = z.secondaryColor;
          ctx.fillRect(Math.round(px - 2), Math.round(py - 2), 4, 4);
        }
      } else if (z.shapeId === 'solar_crater') {
        ctx.fillStyle = 'rgba(255, 93, 41, 0.25)';
        ctx.strokeStyle = z.secondaryColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = z.primaryColor;
        for (let k = 0; k < 5; k++) {
          const ang = (k / 5) * Math.PI * 2 + 0.3;
          ctx.beginPath();
          ctx.moveTo(z.x, z.y);
          ctx.lineTo(
            z.x + Math.cos(ang) * z.radius * 0.9,
            z.y + Math.sin(ang) * z.radius * 0.9
          );
          ctx.stroke();
        }
      } else if (z.shapeId === 'autumn_vortex' || z.shapeId === 'storm_cyclone') {
        const isStorm = z.shapeId === 'storm_cyclone';
        ctx.fillStyle = isStorm
          ? 'rgba(156, 110, 255, 0.22)'
          : 'rgba(217, 123, 52, 0.22)';
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();

        // Swirling inward spiral arms
        ctx.strokeStyle = z.primaryColor;
        ctx.lineWidth = 2;
        for (let arm = 0; arm < 3; arm++) {
          ctx.beginPath();
          const base = elapsedSec * (isStorm ? 6.5 : 4.2) + (arm * Math.PI * 2) / 3;
          for (let step = 0; step <= 10; step++) {
            const t = step / 10;
            const r = z.radius * (1 - t * 0.85);
            const ang = base + t * 2.6;
            const sx = z.x + Math.cos(ang) * r;
            const sy = z.y + Math.sin(ang) * r;
            if (step === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
        }
      } else if (z.shapeId === 'blizzard_vortex') {
        ctx.fillStyle = 'rgba(138, 212, 245, 0.22)';
        ctx.strokeStyle = z.secondaryColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Hexagonal frost rune
        ctx.strokeStyle = z.primaryColor;
        ctx.beginPath();
        for (let k = 0; k <= 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + elapsedSec * 0.9;
          const vx = z.x + Math.cos(ang) * z.radius * 0.72;
          const vy = z.y + Math.sin(ang) * z.radius * 0.72;
          if (k === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.stroke();
      } else if (z.shapeId === 'lightning_pillar') {
        ctx.fillStyle = 'rgba(183, 140, 255, 0.26)';
        ctx.strokeStyle = z.secondaryColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Vertical crackling thunder bolt
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(z.x + Math.sin(elapsedSec * 30) * 4, z.y - 80);
        ctx.lineTo(z.x - 6, z.y - 44);
        ctx.lineTo(z.x + 7, z.y - 22);
        ctx.lineTo(z.x, z.y);
        ctx.stroke();
      }

      ctx.restore();
    }

    // Active Recall Portal Anchors (pre-placed Gate 1)
    for (let i = 0; i < pool.recallPortals.length; i++) {
      const rp = pool.recallPortals[i];
      if (!rp.active) continue;
      if (
        rp.x + 36 < camera.x ||
        rp.x - 36 > camera.x + camera.viewWidth ||
        rp.y + 36 < camera.y ||
        rp.y - 36 > camera.y + camera.viewHeight
      ) {
        continue;
      }

      const pulse = 0.55 + 0.45 * Math.sin(elapsedSec * 5.2);
      const fade = Math.min(1, rp.life / 0.8);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = rp.season === 'storm' ? 'rgba(180, 140, 255, 0.25)' : 'rgba(242, 140, 56, 0.25)';
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, 18 + pulse * 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rp.primaryColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, 16, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = rp.secondaryColor;
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 4; k++) {
        const ang = elapsedSec * 2.5 + (k * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(rp.x + Math.cos(ang) * 7, rp.y + Math.sin(ang) * 7);
        ctx.lineTo(rp.x + Math.cos(ang) * 14, rp.y + Math.sin(ang) * 14);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  renderOverlayLayer(
    ctx: CanvasRenderingContext2D,
    pool: SkillRuntimePool,
    player: PlayerState,
    camera: CameraState,
    elapsedSec: number,
    stormRevealed: boolean
  ): void {
    // 0. Solid crystalline Ice / Storm barrier walls
    for (let i = 0; i < pool.walls.length; i++) {
      const wall = pool.walls[i];
      if (!wall.active) continue;
      if (
        wall.x + wall.width < camera.x - 16 ||
        wall.x - wall.width > camera.x + camera.viewWidth + 16 ||
        wall.y + wall.height < camera.y - 16 ||
        wall.y - wall.height > camera.y + camera.viewHeight + 16
      ) {
        continue;
      }

      const fade = Math.min(1, wall.life / 0.6);
      const wx = Math.round(wall.x - wall.width * 0.5);
      const wy = Math.round(wall.y - wall.height * 0.5);
      const ww = Math.round(wall.width);
      const wh = Math.round(wall.height);

      ctx.save();
      ctx.globalAlpha = fade;
      // Ground shadow
      ctx.fillStyle = 'rgba(14, 18, 26, 0.38)';
      ctx.fillRect(wx + 2, wy + wh - 3, ww - 2, 6);
      // Dark outline & stepped crystal block
      ctx.fillStyle = '#14181f';
      ctx.fillRect(wx - 1, wy - 8, ww + 2, wh + 8);
      ctx.fillStyle = wall.primaryColor;
      ctx.fillRect(wx, wy - 6, ww, wh + 5);
      // Top bevel & inner highlight
      ctx.fillStyle = wall.secondaryColor;
      ctx.fillRect(wx + 2, wy - 5, ww - 4, 5);
      ctx.fillRect(wx + 4, wy + 2, 4, wh - 6);
      ctx.restore();
    }

    // 1. Player active shield / speed buff ring
    if (player.shieldHp > 0 && player.shieldTimer > 0) {
      ctx.save();
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 8);
      ctx.strokeStyle = stormRevealed ? '#c39eff' : '#8de2ff';
      ctx.fillStyle = stormRevealed
        ? `rgba(180, 140, 255, ${0.14 + pulse * 0.08})`
        : `rgba(141, 226, 255, ${0.14 + pulse * 0.08})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y - 6, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Storm Bearer public reveal aura ONLY after Eye of the Storm Boss Event starts
    if (stormRevealed) {
      ctx.save();
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 10);
      ctx.strokeStyle = `rgba(180, 140, 255, ${0.65 + pulse * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y + 1, 16 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Dash / Blink trails
    for (let i = 0; i < pool.dashes.length; i++) {
      const d = pool.dashes[i];
      if (!d.active) continue;
      const alpha = Math.max(0, d.timer / d.duration);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = d.primaryColor;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(d.x1, d.y1);
      ctx.lineTo(d.x2, d.y2);
      ctx.stroke();

      ctx.strokeStyle = d.secondaryColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(d.x1, d.y1 - 2);
      ctx.lineTo(d.x2, d.y2 - 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Cone, beam, nova, and blink waves
    for (let i = 0; i < pool.waves.length; i++) {
      const w = pool.waves[i];
      if (!w.active) continue;
      const progress = 1 - w.timer / w.duration;
      const alpha = Math.max(0, 1 - progress * 0.75);

      ctx.save();
      ctx.globalAlpha = alpha;

      if (w.kind === 'beam') {
        const width = Math.max(4, w.spread * (1 - progress * 0.5));
        ctx.strokeStyle = w.primaryColor;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(w.x, w.y);
        ctx.lineTo(w.endX, w.endY);
        ctx.stroke();

        ctx.strokeStyle = w.secondaryColor;
        ctx.lineWidth = Math.max(2, width * 0.35);
        ctx.beginPath();
        ctx.moveTo(w.x, w.y);
        ctx.lineTo(w.endX, w.endY);
        ctx.stroke();
      } else if (w.kind === 'cone') {
        const startA = w.angle - w.spread * 0.5;
        const endA = w.angle + w.spread * 0.5;
        const r = w.radius * (0.4 + progress * 0.6);

        ctx.fillStyle = w.primaryColor;
        ctx.globalAlpha = alpha * 0.28;
        ctx.beginPath();
        ctx.moveTo(w.x, w.y);
        ctx.arc(w.x, w.y, r, startA, endA);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = w.secondaryColor;
        ctx.lineWidth = w.shapeId === 'harvest_scythe' ? 6 : 3.5;
        ctx.beginPath();
        ctx.arc(w.x, w.y, r, startA, endA);
        ctx.stroke();
      } else {
        const r = w.radius * (0.25 + progress * 0.85);
        ctx.strokeStyle = w.primaryColor;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(w.x, w.y, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = w.secondaryColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(w.x, w.y, r * 0.72, 0, Math.PI * 2);
        ctx.stroke();

        if (w.shapeId === 'crystal_nova' || w.shapeId === 'cataclysm_ring') {
          for (let k = 0; k < 8; k++) {
            const ang = (k / 8) * Math.PI * 2 + progress;
            ctx.beginPath();
            ctx.moveTo(w.x + Math.cos(ang) * r * 0.6, w.y + Math.sin(ang) * r * 0.6);
            ctx.lineTo(w.x + Math.cos(ang) * r * 1.05, w.y + Math.sin(ang) * r * 1.05);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // 4. Chain arcs (lightning / life tendrils / amber wind)
    for (let i = 0; i < pool.chains.length; i++) {
      const c = pool.chains[i];
      if (!c.active || c.points.length < 2) continue;
      const alpha = Math.max(0, c.timer / c.duration);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = c.primaryColor;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let pIdx = 0; pIdx < c.points.length; pIdx++) {
        const pt = c.points[pIdx];
        if (pIdx === 0) ctx.moveTo(pt.x, pt.y);
        else {
          const prev = c.points[pIdx - 1];
          const midX = (prev.x + pt.x) * 0.5 + (pIdx % 2 === 0 ? 5 : -5);
          const midY = (prev.y + pt.y) * 0.5 + (pIdx % 2 === 0 ? -4 : 4);
          ctx.lineTo(midX, midY);
          ctx.lineTo(pt.x, pt.y);
        }
      }
      ctx.stroke();

      ctx.strokeStyle = c.secondaryColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // 5. Orbiting blades / discs / crystals
    for (let i = 0; i < pool.orbits.length; i++) {
      const o = pool.orbits[i];
      if (!o.active) continue;
      const fade = Math.min(1, o.life / 0.4);
      ctx.save();
      ctx.globalAlpha = fade;
      for (let b = 0; b < o.orbitCount; b++) {
        const ang = o.angle + (b / o.orbitCount) * Math.PI * 2;
        const bx = Math.round(player.x + Math.cos(ang) * o.radius);
        const by = Math.round(player.y - 6 + Math.sin(ang) * o.radius);

        ctx.fillStyle = '#14181f';
        ctx.fillRect(bx - 5, by - 5, 10, 10);
        ctx.fillStyle = o.primaryColor;
        ctx.fillRect(bx - 4, by - 4, 8, 8);
        ctx.fillStyle = o.secondaryColor;
        ctx.fillRect(bx - 2, by - 2, 4, 4);
      }
      ctx.restore();
    }

    // 6. Skill projectiles (shaped uniquely per season motif)
    for (let i = 0; i < pool.projectiles.length; i++) {
      const p = pool.projectiles[i];
      if (!p.active) continue;
      if (
        p.x < camera.x - 16 ||
        p.x > camera.x + camera.viewWidth + 16 ||
        p.y < camera.y - 16 ||
        p.y > camera.y + camera.viewHeight + 16
      ) {
        continue;
      }

      const ang = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(Math.round(p.x), Math.round(p.y));
      ctx.rotate(ang);

      if (p.shapeId === 'icicle_spears' || p.shapeId === 'flare_darts') {
        ctx.fillStyle = '#14181f';
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-6, -4);
        ctx.lineTo(-6, 4);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = p.primaryColor;
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(-5, -3);
        ctx.lineTo(-5, 3);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = p.secondaryColor;
        ctx.fillRect(-3, -1, 6, 2);
      } else if (p.shapeId === 'maple_shurikens' || p.shapeId === 'cyclone_bolts') {
        ctx.rotate(elapsedSec * 14);
        ctx.fillStyle = p.primaryColor;
        ctx.fillRect(-6, -2, 12, 4);
        ctx.fillRect(-2, -6, 4, 12);
        ctx.fillStyle = p.secondaryColor;
        ctx.fillRect(-2, -2, 4, 4);
      } else {
        ctx.fillStyle = '#14181f';
        ctx.fillRect(-5, -5, 10, 10);
        ctx.fillStyle = p.primaryColor;
        ctx.fillRect(-4, -4, 8, 8);
        ctx.fillStyle = p.secondaryColor;
        ctx.fillRect(-2, -2, 4, 4);
      }

      ctx.restore();
    }
  }
}
