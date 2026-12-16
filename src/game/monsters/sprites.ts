import type { MonsterSpeciesId } from '../types';

export interface MonsterSpriteSet {
  frames: [HTMLCanvasElement, HTMLCanvasElement];
  flash: HTMLCanvasElement;
}

function makeCanvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function makeBrush(canvas: HTMLCanvasElement, scale = 2) {
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return {
    ctx,
    px(x: number, y: number, color: string, w = 1, h = 1) {
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, w * scale, h * scale);
    },
  };
}

function buildFlashSilhouette(source: HTMLCanvasElement): HTMLCanvasElement {
  const flash = makeCanvas(source.width);
  const ctx = flash.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, flash.width, flash.height);
  return flash;
}

function drawMonsterFrame(
  species: MonsterSpeciesId,
  frame: 0 | 1
): HTMLCanvasElement {
  // Logical 16x16 grid scaled 2x -> 32x32 base canvas
  const c = makeCanvas(32);
  const { px } = makeBrush(c, 2);
  const bob = frame === 1 ? -1 : 0;

  switch (species) {
    case 'blossom_slime': {
      // Pink petal slime with green sprout on crown
      px(6, 2 + bob, '#4e9e45', 4, 2);
      px(7, 1 + bob, '#78d468', 2, 1);
      px(3, 5 + bob, '#a13866', 10, 9);
      px(2, 7 + bob, '#a13866', 12, 7);
      px(3, 6 + bob, '#eb71a3', 10, 7);
      px(4, 5 + bob, '#f9b7d2', 7, 4);
      px(5, 6 + bob, '#ffdceb', 3, 2);
      // Eyes
      px(5, 9 + bob, '#1c1b24', 2, 2);
      px(9, 9 + bob, '#1c1b24', 2, 2);
      break;
    }

    case 'petal_wisp': {
      // Floating cherry blossom spirit
      const hover = frame === 1 ? -2 : 0;
      px(5, 2 + hover, '#ffdceb', 6, 2);
      px(3, 4 + hover, '#f57cb2', 10, 7);
      px(4, 3 + hover, '#ffb3d6', 8, 6);
      px(6, 5 + hover, '#fff7fb', 4, 3);
      // Eyes & trailing petal wisps
      px(5, 6 + hover, '#451530', 2, 2);
      px(9, 6 + hover, '#451530', 2, 2);
      px(4, 11 + hover, '#f57cb2', 2, 3);
      px(7, 12 + hover, '#ffb3d6', 2, 3);
      px(10, 11 + hover, '#f57cb2', 2, 3);
      break;
    }

    case 'moss_boar': {
      // Mossy horned meadow boar
      px(2, 5 + bob, '#385e2c', 12, 7);
      px(3, 4 + bob, '#5a8c42', 10, 6);
      px(5, 4 + bob, '#7ebf58', 6, 3); // mossy back
      // Snout & tusks
      px(5, 9 + bob, '#d49a89', 6, 3);
      px(4, 10 + bob, '#f7f0df', 1, 2);
      px(11, 10 + bob, '#f7f0df', 1, 2);
      px(5, 7 + bob, '#1c1b24', 2, 1);
      px(9, 7 + bob, '#1c1b24', 2, 1);
      // Hooves
      px(3, 12 + (frame === 1 ? 1 : 0), '#3b2516', 2, 3);
      px(11, 12 + (frame === 0 ? 1 : 0), '#3b2516', 2, 3);
      break;
    }

    case 'sand_crab': {
      // Armored summer coral crab
      const clawY = frame === 1 ? 3 : 4;
      px(1, clawY, '#d9482b', 3, 4);
      px(12, clawY, '#d9482b', 3, 4);
      px(2, clawY, '#ff774f', 2, 2);
      px(12, clawY, '#ff774f', 2, 2);
      px(3, 6, '#b8351d', 10, 6);
      px(4, 5, '#eb5b38', 8, 6);
      px(5, 6, '#ff8e5e', 6, 3);
      px(5, 8, '#1c1b24', 2, 2);
      px(9, 8, '#1c1b24', 2, 2);
      px(2, 12, '#8c2816', 2, 2);
      px(6, 12, '#8c2816', 1, 2);
      px(9, 12, '#8c2816', 1, 2);
      px(12, 12, '#8c2816', 2, 2);
      break;
    }

    case 'sun_beetle': {
      // Golden sunlit scarab
      px(3, 4 + bob, '#784812', 10, 9);
      px(4, 3 + bob, '#d48d24', 8, 9);
      px(5, 4 + bob, '#f5c642', 6, 6);
      px(7, 4 + bob, '#784812', 2, 8); // wing seam
      px(5, 2 + bob, '#f5c642', 1, 2); // horns
      px(10, 2 + bob, '#f5c642', 1, 2);
      px(5, 6 + bob, '#1c1b24', 1, 1);
      px(10, 6 + bob, '#1c1b24', 1, 1);
      px(2, 7 + (frame === 1 ? 1 : 0), '#4a2c0c', 1, 2);
      px(13, 7 + (frame === 0 ? 1 : 0), '#4a2c0c', 1, 2);
      px(2, 11 + (frame === 0 ? 1 : 0), '#4a2c0c', 1, 2);
      px(13, 11 + (frame === 1 ? 1 : 0), '#4a2c0c', 1, 2);
      break;
    }

    case 'oasis_golem': {
      // Sandstone guardian construct with glowing gold core
      px(4, 2 + bob, '#735c3d', 8, 5);
      px(5, 3 + bob, '#cbb07c', 6, 4);
      px(2, 6 + bob, '#856b46', 12, 6);
      px(3, 6 + bob, '#d6bc87', 10, 5);
      // Glowing sun core
      px(6, 7 + bob, '#ffbe3b', 4, 3);
      px(7, 8 + bob, '#fff3a8', 2, 1);
      px(5, 4 + bob, '#ffbe3b', 2, 1);
      px(9, 4 + bob, '#ffbe3b', 2, 1);
      // Heavy stone fists & legs
      px(1, 7 + bob, '#5c4930', 2, 5);
      px(13, 7 + bob, '#5c4930', 2, 5);
      px(4, 12 + (frame === 1 ? -1 : 0), '#5c4930', 3, 3);
      px(9, 12 + (frame === 0 ? -1 : 0), '#5c4930', 3, 3);
      break;
    }

    case 'acorn_imp': {
      // Chestnut woodland imp
      px(3, 2 + bob, '#5c3318', 10, 4);
      px(4, 1 + bob, '#7d4723', 8, 3);
      px(7, 0 + bob, '#4a2811', 2, 2); // stem
      px(4, 6 + bob, '#c97e42', 8, 5);
      px(5, 7 + bob, '#ffe07d', 2, 2);
      px(9, 7 + bob, '#ffe07d', 2, 2);
      px(5, 11 + bob, '#8f4722', 6, 3);
      px(4, 14 + (frame === 1 ? -1 : 0), '#3d2110', 3, 2);
      px(9, 14 + (frame === 0 ? -1 : 0), '#3d2110', 3, 2);
      break;
    }

    case 'spore_shroom': {
      // Crimson-capped autumn mushroom
      px(2, 4 + bob, '#9c2424', 12, 5);
      px(3, 2 + bob, '#cf3a32', 10, 6);
      px(5, 3 + bob, '#f5e1c3', 2, 2);
      px(10, 4 + bob, '#f5e1c3', 2, 2);
      px(5, 8 + bob, '#e8d4b5', 6, 6);
      px(6, 10 + bob, '#1c1b24', 1, 2);
      px(9, 10 + bob, '#1c1b24', 1, 2);
      px(5, 14 + (frame === 1 ? -1 : 0), '#bfa786', 2, 2);
      px(9, 14 + (frame === 0 ? -1 : 0), '#bfa786', 2, 2);
      break;
    }

    case 'bark_treant': {
      // Gnarled maple treant guardian
      px(2, 2 + bob, '#a32c24', 12, 5);
      px(3, 1 + bob, '#d94e34', 10, 4);
      px(5, 2 + bob, '#f59842', 5, 2);
      px(4, 6 + bob, '#4f301b', 8, 7);
      px(5, 6 + bob, '#6e4528', 6, 6);
      px(5, 8 + bob, '#ffbe42', 2, 2); // amber eyes
      px(9, 8 + bob, '#ffbe42', 2, 2);
      px(2, 7 + bob, '#4f301b', 2, 5);
      px(12, 7 + bob, '#4f301b', 2, 5);
      px(4, 13 + (frame === 1 ? -1 : 0), '#3b2212', 3, 3);
      px(9, 13 + (frame === 0 ? -1 : 0), '#3b2212', 3, 3);
      break;
    }

    case 'frost_wolf': {
      // Swift pale-ice snow wolf
      px(3, 2 + bob, '#7eb4cf', 2, 3); // ears
      px(11, 2 + bob, '#7eb4cf', 2, 3);
      px(3, 4 + bob, '#9ed2eb', 10, 6);
      px(4, 5 + bob, '#dcf2fc', 8, 4);
      px(2, 7 + bob, '#b8e3f7', 12, 5);
      px(6, 8 + bob, '#e8f8ff', 4, 3); // snout
      px(7, 9 + bob, '#1c1b24', 2, 1);
      px(5, 6 + bob, '#2bb8ff', 2, 2); // glowing frost eyes
      px(9, 6 + bob, '#2bb8ff', 2, 2);
      px(4, 12 + (frame === 1 ? -1 : 0), '#6d9eb8', 2, 3);
      px(10, 12 + (frame === 0 ? -1 : 0), '#6d9eb8', 2, 3);
      break;
    }

    case 'ice_wisp': {
      // Crystalline snow wisp
      const hover = frame === 1 ? -2 : 0;
      px(7, 1 + hover, '#ffffff', 2, 2);
      px(5, 3 + hover, '#6ec8f0', 6, 8);
      px(3, 5 + hover, '#4ba5d1', 10, 4);
      px(6, 4 + hover, '#cff2ff', 4, 5);
      px(5, 6 + hover, '#102a3d', 2, 2);
      px(9, 6 + hover, '#102a3d', 2, 2);
      px(6, 12 + hover, '#8ce0ff', 4, 2);
      break;
    }

    case 'yeti_brute': {
      // Massive frosted snow brute
      px(3, 1 + bob, '#9ebad1', 10, 5);
      px(4, 2 + bob, '#e6f3fa', 8, 4);
      px(1, 5 + bob, '#b3cde0', 14, 7);
      px(2, 5 + bob, '#eef7fc', 12, 6);
      px(5, 4 + bob, '#496e8c', 6, 3); // brow
      px(5, 5 + bob, '#62d9ff', 2, 1);
      px(9, 5 + bob, '#62d9ff', 2, 1);
      // Heavy fists & feet
      px(0, 7 + bob, '#7898b2', 2, 6);
      px(14, 7 + bob, '#7898b2', 2, 6);
      px(3, 12 + (frame === 1 ? -1 : 0), '#67849c', 4, 3);
      px(9, 12 + (frame === 0 ? -1 : 0), '#67849c', 4, 3);
      break;
    }

    case 'storm_overlord': {
      // Crowned Eye of the Storm titan in violet-obsidian armor & golden storm halo
      const hover = frame === 1 ? -1 : 0;
      // Golden lightning crown spikes
      px(4, 0 + hover, '#ffd859', 2, 2);
      px(7, 0 + hover, '#fff3a8', 2, 3);
      px(10, 0 + hover, '#ffd859', 2, 2);
      // Helmet & glowing storm eye visor
      px(4, 2 + hover, '#2f1c4d', 8, 4);
      px(5, 3 + hover, '#5f3799', 6, 3);
      px(6, 4 + hover, '#d9b5ff', 4, 1);
      px(7, 4 + hover, '#ffffff', 2, 1);
      // Shoulder pauldrons & storm cloak
      px(1, 5 + hover, '#452473', 14, 7);
      px(2, 6 + hover, '#7c47c9', 12, 6);
      px(1, 6 + hover, '#ffd859', 2, 2);
      px(13, 6 + hover, '#ffd859', 2, 2);
      // Chest Storm Eye Core
      px(6, 7 + hover, '#180d2b', 4, 4);
      px(7, 8 + hover, '#c985ff', 2, 2);
      px(7, 8 + hover, '#ffffff', 1, 1);
      // Floating tempest gauntlet bolts & trailing cloak wisps
      px(0, 8 + (frame === 1 ? 0 : 1), '#b48cff', 2, 4);
      px(14, 8 + (frame === 0 ? 0 : 1), '#b48cff', 2, 4);
      px(4, 12 + hover, '#3a1f61', 3, 4);
      px(9, 12 + hover, '#3a1f61', 3, 4);
      px(6, 12 + (frame === 1 ? 1 : 0), '#9b63f2', 4, 3);
      break;
    }
  }

  return c;
}

export type MonsterSpriteAtlas = Record<MonsterSpeciesId, MonsterSpriteSet>;

export function createMonsterSpriteAtlas(): MonsterSpriteAtlas {
  const speciesList: MonsterSpeciesId[] = [
    'blossom_slime',
    'petal_wisp',
    'moss_boar',
    'sand_crab',
    'sun_beetle',
    'oasis_golem',
    'acorn_imp',
    'spore_shroom',
    'bark_treant',
    'frost_wolf',
    'ice_wisp',
    'yeti_brute',
    'storm_overlord',
  ];

  const atlas = {} as MonsterSpriteAtlas;
  for (const s of speciesList) {
    const f0 = drawMonsterFrame(s, 0);
    const f1 = drawMonsterFrame(s, 1);
    atlas[s] = {
      frames: [f0, f1],
      flash: buildFlashSilhouette(f0),
    };
  }
  return atlas;
}
