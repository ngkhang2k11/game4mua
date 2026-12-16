import type { ChunkManager } from './chunkManager';
import type { CombatFxPool } from './combat';
import { WORLD_META } from './constants';
import { getVisibleTileRange, isRectVisible, queryVisibleProps } from './culling';
import { MONSTER_TIERS } from './monsters/catalog';
import type { MonsterSpriteAtlas } from './monsters/sprites';
import type { ParticlePool } from './particles';
import type { SpriteAtlas } from './sprites';
import type {
  CameraState,
  MonsterEntity,
  PlayerState,
  PropEntity,
  RenderStats,
  WorldChunk,
} from './types';

interface DrawableItem {
  sortY: number;
  kind: 'player' | 'prop' | 'monster';
  prop?: PropEntity;
  monster?: MonsterEntity;
}

export class GameRenderer {
  private readonly atlas: SpriteAtlas;
  private readonly monsterAtlas: MonsterSpriteAtlas;
  private readonly visiblePropsBuffer: PropEntity[] = [];
  private readonly visibleMonstersBuffer: MonsterEntity[] = [];
  private readonly seenPropIds = new Set<string>();
  private readonly drawQueue: DrawableItem[] = [];

  constructor(atlas: SpriteAtlas, monsterAtlas: MonsterSpriteAtlas) {
    this.atlas = atlas;
    this.monsterAtlas = monsterAtlas;
  }

  private ensureChunkTerrainCanvas(
    chunk: WorldChunk,
    chunkTiles: number,
    tileSize: number
  ): HTMLCanvasElement {
    if (chunk.terrainCanvas) return chunk.terrainCanvas;

    const pxSize = chunkTiles * tileSize;
    const canvas = document.createElement('canvas');
    canvas.width = pxSize;
    canvas.height = pxSize;
    const cctx = canvas.getContext('2d')!;
    cctx.imageSmoothingEnabled = false;

    const baseWX = chunk.cx * chunkTiles;
    const baseWY = chunk.cy * chunkTiles;

    for (let ly = 0; ly < chunkTiles; ly++) {
      const wy = baseWY + ly;
      const py = ly * tileSize;
      const rowOffset = ly * chunkTiles;
      for (let lx = 0; lx < chunkTiles; lx++) {
        const tileType = chunk.tiles[rowOffset + lx];
        if (tileType === 'water') continue;
        const wx = baseWX + lx;
        const variants = this.atlas.tiles[tileType];
        const variantIdx =
          ((Math.imul(wx, 73) + Math.imul(wy, 37)) >>> 0) % variants.length;
        cctx.drawImage(variants[variantIdx], lx * tileSize, py);
      }
    }

    chunk.terrainCanvas = canvas;
    return canvas;
  }

  render(
    ctx: CanvasRenderingContext2D,
    canvasCssWidth: number,
    canvasCssHeight: number,
    chunks: ChunkManager,
    camera: CameraState,
    player: PlayerState,
    particles: ParticlePool,
    combatFx: CombatFxPool,
    elapsedSec: number
  ): RenderStats {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    const worldMeta = WORLD_META[chunks.getWorldId()];
    ctx.fillStyle = worldMeta.bgColor;
    ctx.fillRect(0, 0, canvasCssWidth, canvasCssHeight);

    const shakeMag = camera.shakeTrauma * camera.shakeTrauma * 6;
    const shakeX = shakeMag > 0.1 ? Math.round((Math.random() - 0.5) * 2 * shakeMag) : 0;
    const shakeY = shakeMag > 0.1 ? Math.round((Math.random() - 0.5) * 2 * shakeMag) : 0;

    ctx.scale(camera.zoom, camera.zoom);
    const camX = Math.round(camera.x) + shakeX;
    const camY = Math.round(camera.y) + shakeY;
    ctx.translate(-camX, -camY);

    // 1. Viewport-culled chunk terrain + water tiles
    const startCX = Math.floor(camera.x / chunks.chunkPx);
    const endCX = Math.floor((camera.x + camera.viewWidth) / chunks.chunkPx);
    const startCY = Math.floor(camera.y / chunks.chunkPx);
    const endCY = Math.floor((camera.y + camera.viewHeight) / chunks.chunkPx);

    let chunksDrawn = 0;
    const waterFrame = Math.floor(elapsedSec * 2) % 2;
    const waterSprite = this.atlas.tiles.water[waterFrame];
    const range = getVisibleTileRange(camera, chunks.tileSize, 1);

    for (let cy = startCY; cy <= endCY; cy++) {
      for (let cx = startCX; cx <= endCX; cx++) {
        const chunk = chunks.getChunk(cx, cy);
        if (!chunk) continue;
        const terrain = this.ensureChunkTerrainCanvas(
          chunk,
          chunks.chunkTiles,
          chunks.tileSize
        );
        const chunkOriginX = cx * chunks.chunkPx;
        const chunkOriginY = cy * chunks.chunkPx;
        ctx.drawImage(terrain, chunkOriginX, chunkOriginY);

        const waterIndices = chunk.waterTileIndices;
        const baseWX = cx * chunks.chunkTiles;
        const baseWY = cy * chunks.chunkTiles;
        for (let i = 0; i < waterIndices.length; i++) {
          const idx = waterIndices[i];
          const lx = idx % chunks.chunkTiles;
          const ly = (idx / chunks.chunkTiles) | 0;
          const wx = baseWX + lx;
          const wy = baseWY + ly;
          if (
            wx >= range.startCol &&
            wx <= range.endCol &&
            wy >= range.startRow &&
            wy <= range.endRow
          ) {
            ctx.drawImage(
              waterSprite,
              chunkOriginX + lx * chunks.tileSize,
              chunkOriginY + ly * chunks.tileSize
            );
          }
        }
        chunksDrawn++;
      }
    }

    // 2. Frustum-cull props & monsters
    const visibleProps = queryVisibleProps(
      camera,
      chunks,
      48,
      this.visiblePropsBuffer,
      this.seenPropIds
    );

    this.visibleMonstersBuffer.length = 0;
    for (let i = 0; i < chunks.monsters.length; i++) {
      const m = chunks.monsters[i];
      const box = {
        x: m.x - m.spriteSize * 0.6,
        y: m.y - m.spriteSize,
        width: m.spriteSize * 1.2,
        height: m.spriteSize * 1.2,
      };
      if (isRectVisible(box, camera, 32)) {
        this.visibleMonstersBuffer.push(m);
      }
    }

    // 3. Ground shadows & attack windup telegraphs
    ctx.fillStyle = 'rgba(14, 18, 26, 0.28)';
    for (let i = 0; i < visibleProps.length; i++) {
      const p = visibleProps[i];
      if (!p.collider) continue;
      ctx.fillRect(
        Math.round(p.collider.x + 1),
        Math.round(p.collider.y + p.collider.height - 4),
        Math.max(8, p.collider.width - 2),
        6
      );
    }

    for (let i = 0; i < this.visibleMonstersBuffer.length; i++) {
      const m = this.visibleMonstersBuffer[i];
      const sw = Math.round(m.spriteSize * 0.56);
      ctx.fillStyle = 'rgba(14, 18, 26, 0.32)';
      ctx.fillRect(Math.round(m.x - sw * 0.5), Math.round(m.y + 1), sw, 5);

      if (!m.dead) {
        if (
          m.aiState === 'windup' ||
          m.aiState === 'skill_windup' ||
          m.aiState === 'skill_cast' ||
          m.aiState === 'heal' ||
          m.aiState === 'teleport_out' ||
          m.aiState === 'teleport_in'
        ) {
          this.drawMonsterTelegraph(ctx, m, elapsedSec);
        } else if (m.tierRank >= 5) {
          // Subtle elite ground aura ring
          ctx.strokeStyle =
            m.isSprinting
              ? 'rgba(255, 196, 86, 0.65)'
              : `${MONSTER_TIERS[m.tier].color}66`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.hitboxWidth * 0.8 + 4, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    ctx.fillStyle = 'rgba(14, 18, 26, 0.3)';
    ctx.fillRect(Math.round(player.x - 8), Math.round(player.y + 1), 16, 5);

    // 4. Y-sorted 3/4 perspective draw queue
    this.drawQueue.length = 0;
    for (let i = 0; i < visibleProps.length; i++) {
      const p = visibleProps[i];
      this.drawQueue.push({ sortY: p.sortY, kind: 'prop', prop: p });
    }
    for (let i = 0; i < this.visibleMonstersBuffer.length; i++) {
      const m = this.visibleMonstersBuffer[i];
      this.drawQueue.push({
        sortY: m.y + m.hitboxHeight * 0.5,
        kind: 'monster',
        monster: m,
      });
    }
    this.drawQueue.push({
      sortY: player.y + player.hitboxHeight * 0.5,
      kind: 'player',
    });

    this.drawQueue.sort((a, b) => a.sortY - b.sortY);

    for (let i = 0; i < this.drawQueue.length; i++) {
      const item = this.drawQueue[i];
      if (item.kind === 'player') {
        this.drawPlayer(ctx, player, elapsedSec);
      } else if (item.kind === 'monster' && item.monster) {
        this.drawMonster(ctx, item.monster, elapsedSec);
      } else if (item.prop) {
        ctx.drawImage(this.atlas.props[item.prop.kind], item.prop.x, item.prop.y);
      }
    }

    // 5. Monster HP bars & tier badges (drawn above entities for readability)
    for (let i = 0; i < this.visibleMonstersBuffer.length; i++) {
      const m = this.visibleMonstersBuffer[i];
      if (!m.dead) {
        this.drawMonsterHudBar(ctx, m);
      }
    }

    // 6. Combat slash arc, projectiles, particles, and floating numbers
    this.drawSlashEffect(ctx, combatFx);
    this.drawProjectiles(ctx, combatFx, camera);
    particles.render(ctx, camera);
    this.drawFloatingTexts(ctx, combatFx, camera);

    ctx.restore();

    return {
      chunksDrawn,
      propsDrawn: visibleProps.length,
      monstersDrawn: this.visibleMonstersBuffer.length,
      loadedChunks: chunks.getLoadedChunkCount(),
    };
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    elapsedSec: number
  ): void {
    if (player.levelUpEffectTimer > 0) {
      const progress = 1 - Math.max(0, player.levelUpEffectTimer / 1.35);
      const radius = 14 + progress * 24;
      const alpha = Math.max(0, 1 - progress);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 216, 89, ${alpha * 0.9})`;
      ctx.fillStyle = `rgba(255, 216, 89, ${alpha * 0.2})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y - 4, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Blink during invulnerability frames
    if (player.invulnTimer > 0 && Math.floor(elapsedSec * 18) % 2 === 0) {
      ctx.globalAlpha = 0.42;
    }

    let frameIndex = 0;
    if (player.isMoving) {
      frameIndex = Math.sin(player.walkPhase) >= 0 ? 1 : 2;
    }
    const sprite = this.atlas.player[player.facing][frameIndex];
    const drawX = Math.round(player.x - player.spriteWidth * 0.5);
    const drawY = Math.round(
      player.y + player.hitboxHeight * 0.5 - player.spriteHeight + 2
    );
    ctx.drawImage(sprite, drawX, drawY);
    ctx.globalAlpha = 1;
  }

  private drawMonsterTelegraph(
    ctx: CanvasRenderingContext2D,
    m: MonsterEntity,
    elapsedSec: number
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin((m.stateTimer + elapsedSec) * 24);
    const tier = MONSTER_TIERS[m.tier];

    if (m.aiState === 'heal') {
      const r = m.hitboxWidth * 0.9 + 6 + pulse * 4;
      ctx.strokeStyle = 'rgba(110, 242, 149, 0.85)';
      ctx.fillStyle = 'rgba(110, 242, 149, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return;
    }

    if (m.aiState === 'teleport_out' || m.aiState === 'teleport_in') {
      const progress =
        m.aiState === 'teleport_out'
          ? 1 - Math.max(0, m.stateTimer / 0.26)
          : Math.max(0, m.stateTimer / 0.22);
      const r = 10 + progress * 14;
      ctx.strokeStyle = '#c88cff';
      ctx.fillStyle = 'rgba(182, 108, 255, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Show destination portal preview briefly during teleport_out
      if (m.aiState === 'teleport_out') {
        ctx.strokeStyle = 'rgba(200, 140, 255, 0.7)';
        ctx.beginPath();
        ctx.arc(m.teleportTargetX, m.teleportTargetY, 12 + pulse * 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      return;
    }

    if (m.aiState === 'skill_windup') {
      if (m.activeSkillKind === 'shockwave') {
        const rankBoost = Math.max(0, m.tierRank - 5);
        const shockRadius = 74 + rankBoost * 12;
        ctx.fillStyle = `rgba(255, 75, 85, ${0.12 + pulse * 0.12})`;
        ctx.strokeStyle = `rgba(255, 105, 80, ${0.65 + pulse * 0.35})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m.x, m.y, shockRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (m.activeSkillKind === 'barrage') {
        const baseAng = Math.atan2(m.chargeDirY, m.chargeDirX);
        ctx.strokeStyle = `rgba(255, 200, 90, ${0.6 + pulse * 0.35})`;
        ctx.lineWidth = 1.5;
        for (let k = -2; k <= 2; k++) {
          const ang = baseAng + k * 0.28;
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(m.x + Math.cos(ang) * 110, m.y + Math.sin(ang) * 110);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = `rgba(255, 130, 210, ${0.65 + pulse * 0.35})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.hitboxWidth + 12 + pulse * 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      return;
    }

    if (m.aiState === 'skill_cast' && m.activeSkillKind === 'shockwave') {
      const rankBoost = Math.max(0, m.tierRank - 5);
      const shockRadius = 74 + rankBoost * 12;
      ctx.strokeStyle = tier.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(m.x, m.y, shockRadius, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    ctx.strokeStyle = `rgba(255, 84, 96, ${0.45 + pulse * 0.45})`;
    ctx.lineWidth = 1.5;

    if (m.behavior === 'charger') {
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(m.x + m.chargeDirX * 115, m.y + m.chargeDirY * 115);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.hitboxWidth * 0.75 + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawMonster(
    ctx: CanvasRenderingContext2D,
    m: MonsterEntity,
    elapsedSec: number
  ): void {
    const set = this.monsterAtlas[m.species];
    const frameIdx =
      m.walkPhase > 0
        ? Math.sin(m.walkPhase) >= 0
          ? 1
          : 0
        : Math.floor(elapsedSec * 2.2) % 2;

    const img = m.hitFlashTimer > 0 ? set.flash : set.frames[frameIdx];

    if (m.dead) {
      const progress = Math.max(0, m.koTimer / 0.34);
      ctx.globalAlpha = progress;
    } else if (m.aiState === 'teleport_out') {
      ctx.globalAlpha = Math.max(0.2, m.stateTimer / 0.26);
    } else if (m.aiState === 'teleport_in') {
      ctx.globalAlpha = 1 - Math.max(0, m.stateTimer / 0.22) * 0.7;
    }

    const size = m.spriteSize;
    const drawX = Math.round(m.x - size * 0.5);
    const drawY = Math.round(m.y + m.hitboxHeight * 0.5 - size + 2);

    // Sprint ghost afterimage for High+ tiers
    if (!m.dead && m.isSprinting) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      const offsetX = m.facing === 'left' ? 6 : -6;
      ctx.drawImage(img, drawX + offsetX, drawY, size, size);
      ctx.restore();
    }

    if (m.facing === 'left') {
      ctx.save();
      ctx.translate(drawX + size, drawY);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, size, size);
      ctx.restore();
    } else {
      ctx.drawImage(img, drawX, drawY, size, size);
    }

    if (!m.dead && (m.aiState === 'windup' || m.aiState === 'skill_windup')) {
      ctx.fillStyle =
        m.aiState === 'skill_windup'
          ? 'rgba(255, 195, 70, 0.35)'
          : 'rgba(255, 70, 80, 0.35)';
      ctx.fillRect(drawX + 4, drawY + 4, size - 8, size - 8);
    } else if (!m.dead && m.aiState === 'heal') {
      ctx.fillStyle = 'rgba(110, 242, 149, 0.28)';
      ctx.fillRect(drawX + 3, drawY + 3, size - 6, size - 6);
    }

    ctx.globalAlpha = 1;
  }

  private drawMonsterHudBar(
    ctx: CanvasRenderingContext2D,
    m: MonsterEntity
  ): void {
    const tier = MONSTER_TIERS[m.tier];
    const isElite = m.tierRank >= 5;
    const barW = isElite
      ? Math.max(40, Math.min(68, Math.round(m.spriteSize * 1.1)))
      : Math.max(24, Math.min(44, Math.round(m.spriteSize * 0.9)));
    const barH = isElite ? 5 : 4;
    const bx = Math.round(m.x - barW * 0.5);
    const by = Math.round(m.y + m.hitboxHeight * 0.5 - m.spriteSize - 8);

    ctx.fillStyle = '#0e1117';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#2d3340';
    ctx.fillRect(bx, by, barW, barH);

    const ratio = Math.max(0, Math.min(1, m.hp / m.maxHp));
    ctx.fillStyle = m.aiState === 'heal' ? '#6ef295' : tier.color;
    ctx.fillRect(bx, by, Math.round(barW * ratio), barH);

    // Compact Tier Roman badge with clean gap to the left of the HP bar
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0e1117';
    ctx.fillText(tier.roman, bx - 4, by + barH * 0.5 + 0.5);
    ctx.fillStyle = tier.color;
    ctx.fillText(tier.roman, bx - 5, by + barH * 0.5);

    // Elite status icon/crown above bar for High+ tiers
    if (isElite) {
      const cx = Math.round(m.x);
      const cy = by - 5;
      ctx.fillStyle = '#0e1117';
      ctx.fillRect(cx - 4, cy, 8, 3);
      ctx.fillStyle = '#ffd859';
      ctx.fillRect(cx - 3, cy + 1, 6, 1);
      ctx.fillRect(cx - 3, cy, 1, 1);
      ctx.fillRect(cx, cy - 1, 1, 2);
      ctx.fillRect(cx + 2, cy, 1, 1);
    }
  }

  private drawSlashEffect(
    ctx: CanvasRenderingContext2D,
    fx: CombatFxPool
  ): void {
    const s = fx.slash;
    if (!s.active) return;

    const progress = 1 - s.timer / s.duration;
    const alpha = 1 - progress * 0.7;
    const startAngle = s.angle - 1.05;
    const endAngle = s.angle + 1.05;
    const sweepEnd = startAngle + (endAngle - startAngle) * Math.min(1, progress * 1.45);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius * 0.72, startAngle, sweepEnd);
    ctx.stroke();

    ctx.strokeStyle = '#f5a642';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius * 0.85, startAngle, sweepEnd);
    ctx.stroke();
    ctx.restore();
  }

  private drawProjectiles(
    ctx: CanvasRenderingContext2D,
    fx: CombatFxPool,
    camera: CameraState
  ): void {
    for (let i = 0; i < fx.projectiles.length; i++) {
      const p = fx.projectiles[i];
      if (!p.active) continue;
      if (
        p.x < camera.x - 16 ||
        p.x > camera.x + camera.viewWidth + 16 ||
        p.y < camera.y - 16 ||
        p.y > camera.y + camera.viewHeight + 16
      ) {
        continue;
      }
      const r = Math.max(3, Math.round(p.radius - 2));
      ctx.fillStyle = '#14181f';
      ctx.fillRect(Math.round(p.x - r - 1), Math.round(p.y - r - 1), (r + 1) * 2, (r + 1) * 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - r), Math.round(p.y - r), r * 2, r * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(p.x - 1), Math.round(p.y - 1), 2, 2);
    }
  }

  private drawFloatingTexts(
    ctx: CanvasRenderingContext2D,
    fx: CombatFxPool,
    camera: CameraState
  ): void {
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < fx.texts.length; i++) {
      const t = fx.texts[i];
      if (!t.active) continue;
      if (
        t.x < camera.x - 40 ||
        t.x > camera.x + camera.viewWidth + 40 ||
        t.y < camera.y - 40 ||
        t.y > camera.y + camera.viewHeight + 40
      ) {
        continue;
      }
      ctx.globalAlpha = Math.min(1, t.life / (t.maxLife * 0.4));
      ctx.fillStyle = '#0e1117';
      ctx.fillText(t.text, Math.round(t.x) + 1, Math.round(t.y) + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, Math.round(t.x), Math.round(t.y));
    }
    ctx.globalAlpha = 1;
  }
}
