import type { CameraState, SeasonWorldId } from './types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

const POOL_SIZE = 128;

const WORLD_PARTICLE_COLORS: Record<SeasonWorldId, string[]> = {
  spring: ['#f9b7d2', '#ffdceb', '#fff3b8'],
  summer: ['#fff099', '#ffe169', '#a6f086'],
  autumn: ['#eb8634', '#e85d3f', '#f7b54a'],
  winter: ['#ffffff', '#dceef7', '#b8e3fa'],
};

/**
 * Zero-GC pooled ring buffer for world ambiance & combat hit burst particles.
 */
export class ParticlePool {
  private readonly items: Particle[];
  private cursor = 0;
  private spawnTimer = 0;

  constructor() {
    this.items = Array.from({ length: POOL_SIZE }, () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 2,
      color: '#ffffff',
    }));
  }

  clear(): void {
    for (let i = 0; i < POOL_SIZE; i++) {
      this.items[i].life = 0;
    }
    this.spawnTimer = 0;
  }

  spawnBurst(x: number, y: number, color: string, count = 8): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 45 + Math.random() * 85;
      const p = this.items[this.cursor];
      this.cursor = (this.cursor + 1) % POOL_SIZE;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.maxLife = 0.25 + Math.random() * 0.2;
      p.life = p.maxLife;
      p.size = 3;
      p.color = color;
    }
  }

  update(dt: number, camera: CameraState, worldId: SeasonWorldId): void {
    this.spawnTimer += dt;
    if (this.spawnTimer >= 0.08) {
      this.spawnTimer = 0;
      this.spawnInCamera(camera, worldId);
    }

    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.items[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  render(ctx: CanvasRenderingContext2D, camera: CameraState): void {
    const minX = camera.x - 8;
    const maxX = camera.x + camera.viewWidth + 8;
    const minY = camera.y - 8;
    const maxY = camera.y + camera.viewHeight + 8;

    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.items[i];
      if (p.life <= 0) continue;
      if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;

      const alpha = Math.min(1, p.life / (p.maxLife * 0.35));
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  private spawnInCamera(camera: CameraState, worldId: SeasonWorldId): void {
    const x = camera.x + Math.random() * camera.viewWidth;
    const y = camera.y + Math.random() * camera.viewHeight;
    const colors = WORLD_PARTICLE_COLORS[worldId];
    const color = colors[Math.floor(Math.random() * colors.length)];

    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % POOL_SIZE;

    p.x = x;
    p.y = y;
    p.color = color;
    p.size = worldId === 'winter' || worldId === 'spring' ? 3 : 2;
    p.maxLife = 2.4 + Math.random() * 1.8;
    p.life = p.maxLife;

    if (worldId === 'summer') {
      p.vx = (Math.random() - 0.5) * 14;
      p.vy = -8 - Math.random() * 10;
    } else if (worldId === 'winter') {
      p.vx = -12 + Math.random() * 24;
      p.vy = 20 + Math.random() * 16;
    } else {
      p.vx = 12 + Math.random() * 18;
      p.vy = 10 + Math.random() * 14;
    }
  }
}
