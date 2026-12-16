import {
  PLAYER_SPRITE_HEIGHT,
  PLAYER_SPRITE_WIDTH,
  TILE_SIZE,
} from './constants';
import type { CardinalDirection, PlayerGender, PropKind, TileType } from './types';

function makeOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Helper to draw crisp 2x2 logical pixels onto a sprite buffer */
function createPixelBrush(canvas: HTMLCanvasElement, scale = 2) {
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

function buildTileVariants(type: TileType): HTMLCanvasElement[] {
  const variants: HTMLCanvasElement[] = [];

  if (type === 'water') {
    for (let frame = 0; frame < 2; frame++) {
      const c = makeOffscreenCanvas(TILE_SIZE, TILE_SIZE);
      const { px } = createPixelBrush(c, 2);
      px(0, 0, '#2a6f9e', 16, 16);
      px(0, 0, '#327eb0', 16, 2);
      const shift = frame * 3;
      px((2 + shift) % 14, 4, '#5faad6', 3, 1);
      px((9 + shift) % 13, 9, '#5faad6', 4, 1);
      px((4 + shift) % 13, 13, '#7ec3ea', 2, 1);
      px((11 - shift + 16) % 14, 6, '#235c85', 3, 1);
      variants.push(c);
    }
    return variants;
  }

  for (let v = 0; v < 3; v++) {
    const c = makeOffscreenCanvas(TILE_SIZE, TILE_SIZE);
    const { px } = createPixelBrush(c, 2);

    switch (type) {
      case 'spring_grass': {
        px(0, 0, '#5ea856', 16, 16);
        px(2 + v * 3, 3, '#6ebf63', 2, 1);
        px(9 - v * 2, 11, '#4f9448', 2, 1);
        px(12, (5 + v * 4) % 14, '#79cc6d', 1, 2);
        if (v === 1) {
          px(5, 8, '#f6c2d9', 1, 1);
          px(6, 9, '#f6c2d9', 1, 1);
        } else if (v === 2) {
          px(10, 4, '#fff1b8', 1, 1);
        }
        break;
      }
      case 'spring_meadow': {
        px(0, 0, '#72bc62', 16, 16);
        px(3 + v * 2, 5, '#87cf74', 2, 1);
        px(10 - v, 10, '#62ab52', 2, 1);
        if (v === 0) {
          px(4, 11, '#ffd4e6', 2, 1);
          px(11, 4, '#fff4b8', 1, 1);
        } else if (v === 2) {
          px(7, 7, '#f9b7d2', 1, 1);
        }
        break;
      }
      case 'summer_grass': {
        px(0, 0, '#72b543', 16, 16);
        px(3 + v * 2, 4, '#84c950', 2, 1);
        px(10 - v, 10, '#609e35', 2, 1);
        px(6, (12 - v * 3 + 16) % 14, '#92d65a', 1, 2);
        if (v === 2) {
          px(4, 12, '#f5d462', 1, 1);
        }
        break;
      }
      case 'sun_stone': {
        px(0, 0, '#b59d6d', 16, 16);
        px(1, 1, '#d6be89', 7, 6);
        px(1, 1, '#ead4a2', 7, 1);
        px(9, 1, '#cbb27e', 6, 7);
        px(9, 1, '#e3cb96', 6, 1);
        px(1, 8, '#cbb27e', 6, 7);
        px(8, 9, '#d6be89', 7, 6);
        px(8, 9, '#ead4a2', 7, 1);
        if (v === 1) px(4, 4, '#a68c5c', 2, 1);
        break;
      }
      case 'autumn_grass': {
        px(0, 0, '#c77c38', 16, 16);
        px(2 + v * 3, 5, '#d68f45', 2, 1);
        px(9, (3 + v * 4) % 14, '#ad6428', 2, 1);
        if (v === 0) {
          px(11, 11, '#e85d3f', 2, 1);
        } else if (v === 1) {
          px(4, 12, '#efb24d', 2, 1);
        }
        break;
      }
      case 'leaf_bed': {
        px(0, 0, '#b8632d', 16, 16);
        px(2 + v * 2, 3, '#db6a3b', 3, 2);
        px(9 - v, 8, '#f0a643', 3, 2);
        px(4, (11 + v) % 14, '#cf4d34', 2, 2);
        px(12, 4, '#e68c3e', 2, 1);
        break;
      }
      case 'winter_snow': {
        px(0, 0, '#dceaf2', 16, 16);
        px(3 + v * 2, 4, '#eef6fa', 3, 1);
        px(9 - v, 11, '#c4dae8', 2, 1);
        if (v === 1) {
          px(12, 7, '#b5cfe0', 1, 1);
        }
        break;
      }
      case 'packed_snow': {
        px(0, 0, '#c5daea', 16, 16);
        px(2 + v * 2, 3, '#d7e8f4', 4, 1);
        px(8 - v, 10, '#b3cbe0', 3, 1);
        px(5, 13, '#e5f2fa', 3, 1);
        break;
      }
      case 'stone_path': {
        px(0, 0, '#858077', 16, 16);
        px(1, 1, '#a6a095', 6, 6);
        px(1, 1, '#bdb7ac', 6, 1);
        px(8, 1, '#9b958a', 7, 5);
        px(8, 1, '#b5afa4', 7, 1);
        px(1, 8, '#969086', 8, 7);
        px(1, 8, '#b0aaa0', 8, 1);
        px(10, 7, '#a39d92', 5, 8);
        px(10, 7, '#bab4a9', 5, 1);
        if (v === 1) px(4, 11, '#7a756c', 2, 1);
        if (v === 2) px(11, 3, '#c7c1b6', 1, 1);
        break;
      }
      case 'dirt_path': {
        px(0, 0, '#ad8154', 16, 16);
        px(2 + v * 2, 4, '#bc9163', 2, 1);
        px(10 - v, 9, '#966c44', 2, 1);
        px(6, (11 + v * 2) % 14, '#8c633c', 1, 1);
        break;
      }
      case 'sand': {
        px(0, 0, '#e3c882', 16, 16);
        px(3 + v * 2, 6, '#eed898', 3, 1);
        px(8 - v, 12, '#cfb16a', 2, 1);
        break;
      }
      case 'ice': {
        px(0, 0, '#9bd3ec', 16, 16);
        px(2, 2, '#c8ecfa', 4, 1);
        px(3, 3, '#c8ecfa', 2, 1);
        px(10, 10, '#7ebcd9', 3, 1);
        if (v === 1) {
          px(6, 7, '#e2f6ff', 3, 1);
        }
        break;
      }
      case 'bridge': {
        px(0, 0, '#6b4226', 16, 16);
        for (let py = 0; py < 16; py += 4) {
          px(1, py, '#9d663c', 14, 3);
          px(1, py, '#b57b4e', 14, 1);
        }
        px(0, 0, '#52301a', 1, 16);
        px(15, 0, '#52301a', 1, 16);
        px(0, 0, '#7d4e2d', 1, 2);
        px(15, 0, '#7d4e2d', 1, 2);
        break;
      }
      case 'cliff_wall': {
        px(0, 0, '#5d5863', 16, 6);
        px(0, 0, '#746e7a', 16, 2);
        px(2 + v, 3, '#4c4852', 3, 1);
        px(0, 6, '#3c3842', 16, 10);
        px(2, 8, '#4e4954', 5, 3);
        px(9, 10, '#4a4550', 5, 4);
        px(0, 15, '#29262e', 16, 1);
        break;
      }
    }
    variants.push(c);
  }

  return variants;
}

function buildPropSprite(kind: PropKind): HTMLCanvasElement {
  switch (kind) {
    case 'spring_tree':
    case 'summer_tree':
    case 'autumn_tree':
    case 'red_maple': {
      const c = makeOffscreenCanvas(48, 64);
      const { px } = createPixelBrush(c, 2);
      const palette =
        kind === 'spring_tree'
          ? {
              dark: '#a84f73',
              mid: '#e684ad',
              light: '#f9b7d2',
              hi: '#ffdceb',
            }
          : kind === 'summer_tree'
          ? {
              dark: '#255c2b',
              mid: '#3b8c3b',
              light: '#5ab349',
              hi: '#7bd160',
            }
          : kind === 'autumn_tree'
          ? {
              dark: '#8a341b',
              mid: '#cc5826',
              light: '#eb8634',
              hi: '#f7b54a',
            }
          : {
              dark: '#751f1f',
              mid: '#b8322c',
              light: '#e04f3a',
              hi: '#f58453',
            };

      px(10, 20, '#4f3320', 4, 10);
      px(11, 20, '#6b472e', 2, 10);
      px(9, 28, '#3b2516', 6, 2);

      px(4, 14, palette.dark, 16, 10);
      px(3, 10, palette.dark, 18, 8);
      px(5, 5, palette.dark, 14, 7);

      px(4, 9, palette.mid, 16, 10);
      px(6, 4, palette.mid, 12, 8);
      px(3, 12, palette.mid, 18, 5);

      px(5, 5, palette.light, 11, 6);
      px(6, 11, palette.light, 10, 5);
      px(7, 3, palette.hi, 6, 3);
      px(6, 7, palette.hi, 4, 2);
      px(13, 8, palette.hi, 3, 2);
      return c;
    }

    case 'sakura_shrine': {
      const c = makeOffscreenCanvas(48, 56);
      const { px } = createPixelBrush(c, 2);
      // Stone dais base
      px(3, 21, '#54504c', 18, 6);
      px(4, 20, '#8f8980', 16, 5);
      px(5, 20, '#ada69c', 14, 1);
      // Red Torii/shrine pillars
      px(6, 9, '#8c2824', 3, 12);
      px(7, 9, '#c43b35', 1, 11);
      px(15, 9, '#8c2824', 3, 12);
      px(16, 9, '#c43b35', 1, 11);
      // Upper beams
      px(4, 6, '#751f1c', 16, 3);
      px(3, 4, '#2b282b', 18, 3);
      px(4, 4, '#595359', 16, 1);
      px(5, 7, '#d94841', 14, 1);
      // Sakura flower garlands & gold center seal
      px(11, 6, '#e5c16c', 2, 2);
      px(5, 8, '#f9b7d2', 2, 2);
      px(17, 8, '#f9b7d2', 2, 2);
      return c;
    }

    case 'palm_tree': {
      const c = makeOffscreenCanvas(48, 68);
      const { px } = createPixelBrush(c, 2);
      // Curved sunlit palm trunk
      px(11, 24, '#6b472b', 3, 8);
      px(10, 17, '#7d5434', 3, 8);
      px(11, 11, '#8c613d', 3, 7);
      px(10, 30, '#4f331d', 5, 2);
      // Lush palm fronds radiating
      px(3, 8, '#2b6e33', 8, 3);
      px(2, 10, '#3e9442', 6, 3);
      px(13, 8, '#2b6e33', 9, 3);
      px(16, 10, '#3e9442', 6, 3);
      px(6, 4, '#3e9442', 12, 4);
      px(8, 3, '#62ba56', 8, 3);
      px(9, 10, '#235929', 6, 3);
      // Coconuts
      px(10, 10, '#5c381f', 2, 2);
      px(13, 10, '#5c381f', 2, 2);
      return c;
    }

    case 'sun_totem': {
      const c = makeOffscreenCanvas(36, 54);
      const { px } = createPixelBrush(c, 2);
      px(3, 20, '#786644', 12, 6);
      px(4, 19, '#b59c6b', 10, 5);
      px(5, 8, '#8c774f', 8, 12);
      px(6, 8, '#cbb27d', 6, 11);
      // Sun crest ring
      px(5, 2, '#9e7528', 8, 6);
      px(6, 3, '#f2b844', 6, 4);
      px(8, 4, '#fff1a8', 2, 2);
      return c;
    }

    case 'stump': {
      const c = makeOffscreenCanvas(28, 26);
      const { px } = createPixelBrush(c, 2);
      px(3, 6, '#4f331e', 8, 6);
      px(4, 5, '#784e2e', 6, 6);
      px(4, 4, '#c79763', 6, 3);
      px(5, 5, '#ab7c4b', 4, 1);
      px(2, 10, '#3d2515', 10, 2);
      return c;
    }

    case 'winter_pine':
    case 'frost_pine': {
      const height = kind === 'frost_pine' ? 68 : 64;
      const c = makeOffscreenCanvas(44, height);
      const { px } = createPixelBrush(c, 2);
      const yOff = kind === 'frost_pine' ? 2 : 0;
      const dark = kind === 'frost_pine' ? '#1c404a' : '#1e423d';
      const mid = kind === 'frost_pine' ? '#2c6270' : '#2b5e56';
      const hi = kind === 'frost_pine' ? '#408394' : '#326b62';

      px(9, 23 + yOff, '#473022', 4, 8);
      px(10, 23 + yOff, '#634431', 2, 8);

      px(3, 19 + yOff, dark, 16, 6);
      px(4, 18 + yOff, mid, 14, 5);
      px(5, 13 + yOff, dark, 12, 6);
      px(6, 12 + yOff, mid, 10, 5);
      px(7, 7 + yOff, dark, 8, 6);
      px(8, 6 + yOff, hi, 6, 5);
      px(9, 3 + yOff, hi, 4, 4);

      px(9, 2 + yOff, '#eef7fc', 4, 2);
      px(7, 8 + yOff, '#dceef7', 3, 2);
      px(12, 9 + yOff, '#dceef7', 2, 1);
      px(5, 14 + yOff, '#dceef7', 4, 2);
      px(13, 15 + yOff, '#dceef7', 3, 1);
      px(4, 19 + yOff, '#eef7fc', 4, 2);
      px(14, 20 + yOff, '#eef7fc', 3, 1);
      return c;
    }

    case 'ice_crystal': {
      const c = makeOffscreenCanvas(34, 52);
      const { px } = createPixelBrush(c, 2);
      // Stone pedestal
      px(3, 19, '#495866', 11, 6);
      px(4, 18, '#778c9e', 9, 5);
      // Faceted cyan ice spire
      px(6, 6, '#3988ad', 5, 13);
      px(7, 3, '#62bae0', 3, 15);
      px(8, 2, '#b3ecff', 2, 12);
      px(4, 10, '#4fa2c7', 2, 8);
      px(11, 11, '#4fa2c7', 2, 7);
      px(8, 5, '#ffffff', 1, 4);
      return c;
    }

    case 'boulder':
    case 'snow_rock': {
      const c = makeOffscreenCanvas(32, 32);
      const { px } = createPixelBrush(c, 2);
      px(2, 6, '#393b42', 12, 9);
      px(3, 4, '#585c66', 10, 9);
      px(4, 5, '#727885', 8, 5);
      px(5, 5, '#8f96a6', 5, 2);
      px(3, 12, '#41444d', 10, 3);
      if (kind === 'snow_rock') {
        px(4, 4, '#e6f3fa', 7, 3);
        px(5, 3, '#ffffff', 4, 2);
      }
      return c;
    }

    case 'ruin_pillar': {
      const c = makeOffscreenCanvas(32, 48);
      const { px } = createPixelBrush(c, 2);
      px(2, 18, '#4c4944', 12, 5);
      px(3, 17, '#7d7870', 10, 4);
      px(4, 6, '#5c5852', 8, 12);
      px(5, 6, '#8f897f', 6, 11);
      px(6, 7, '#ada79c', 2, 9);
      px(3, 2, '#4c4944', 10, 5);
      px(4, 2, '#b5afa4', 8, 3);
      px(6, 3, '#e5c16c', 4, 1);
      return c;
    }

    case 'wooden_crate': {
      const c = makeOffscreenCanvas(28, 30);
      const { px } = createPixelBrush(c, 2);
      px(1, 2, '#4a2c17', 12, 12);
      px(2, 3, '#9c663b', 10, 5);
      px(2, 3, '#b87d4b', 10, 1);
      px(2, 8, '#7a4d2b', 10, 5);
      px(3, 9, '#8c5a33', 8, 3);
      px(5, 3, '#5c381f', 1, 10);
      px(8, 3, '#5c381f', 1, 10);
      return c;
    }

    case 'fence_h': {
      const c = makeOffscreenCanvas(32, 24);
      const { px } = createPixelBrush(c, 2);
      px(2, 2, '#4f2f1a', 3, 9);
      px(3, 2, '#8c5a35', 1, 8);
      px(11, 2, '#4f2f1a', 3, 9);
      px(12, 2, '#8c5a35', 1, 8);
      px(0, 4, '#6e4526', 16, 2);
      px(0, 4, '#9c673e', 16, 1);
      px(0, 8, '#6e4526', 16, 2);
      return c;
    }

    case 'lantern': {
      const c = makeOffscreenCanvas(24, 40);
      const { px } = createPixelBrush(c, 2);
      px(3, 15, '#47454a', 6, 4);
      px(4, 8, '#69666e', 4, 8);
      px(2, 3, '#47454a', 8, 5);
      px(3, 2, '#8f8b94', 6, 2);
      px(4, 5, '#f5a642', 4, 3);
      px(5, 5, '#ffe58f', 2, 2);
      return c;
    }

    case 'flower_patch': {
      const c = makeOffscreenCanvas(24, 20);
      const { px } = createPixelBrush(c, 2);
      px(2, 5, '#458742', 3, 2);
      px(7, 3, '#458742', 3, 2);
      px(5, 7, '#458742', 4, 2);
      px(3, 4, '#f78fb3', 2, 2);
      px(8, 2, '#ffe07d', 2, 2);
      px(6, 6, '#ffffff', 2, 2);
      return c;
    }

    case 'bush': {
      const c = makeOffscreenCanvas(28, 24);
      const { px } = createPixelBrush(c, 2);
      px(2, 4, '#245228', 10, 7);
      px(3, 3, '#3c7d3b', 8, 6);
      px(4, 3, '#57a34d', 5, 3);
      px(9, 5, '#e86f7b', 1, 1);
      px(4, 6, '#e86f7b', 1, 1);
      return c;
    }
  }
}

function buildMalePlayerFrame(
  dir: CardinalDirection,
  frameIndex: number
): HTMLCanvasElement {
  const c = makeOffscreenCanvas(PLAYER_SPRITE_WIDTH, PLAYER_SPRITE_HEIGHT);
  const { px } = createPixelBrush(c, 2);

  const bobY = frameIndex === 0 ? 0 : -1;
  const leftLegY = frameIndex === 1 ? 15 : 16;
  const rightLegY = frameIndex === 2 ? 15 : 16;

  // Hair crown + dark pixel outline + silver brow circlet
  px(5, 1 + bobY, '#191721', 6, 1);
  px(4, 2 + bobY, '#191721', 8, 6);
  px(5, 2 + bobY, '#593827', 6, 5);
  px(5, 2 + bobY, '#7d4f36', 4, 2);
  px(7, 2 + bobY, '#9c6648', 2, 1);

  if (dir === 'down') {
    px(5, 4 + bobY, '#bfc9d4', 6, 1); // headband
    px(5, 5 + bobY, '#f2c6a0', 6, 3);
    px(6, 6 + bobY, '#1c1b24', 1, 1);
    px(9, 6 + bobY, '#1c1b24', 1, 1);
  } else if (dir === 'up') {
    px(5, 3 + bobY, '#4d3022', 6, 5);
    px(6, 4 + bobY, '#bfc9d4', 4, 1);
  } else if (dir === 'left') {
    px(5, 4 + bobY, '#bfc9d4', 4, 1);
    px(5, 5 + bobY, '#f2c6a0', 4, 3);
    px(5, 6 + bobY, '#1c1b24', 1, 1);
  } else {
    px(7, 4 + bobY, '#bfc9d4', 4, 1);
    px(7, 5 + bobY, '#f2c6a0', 4, 3);
    px(10, 6 + bobY, '#1c1b24', 1, 1);
  }

  // Amber-gold woven scarf
  px(4, 8 + bobY, '#b56324', 8, 2);
  px(5, 8 + bobY, '#f2b354', 5, 1);
  if (dir === 'down' || dir === 'left') {
    px(9, 9 + bobY, '#d97f34', 2, 2);
  } else if (dir === 'up') {
    px(6, 9 + bobY, '#d97f34', 3, 2);
  }

  // Cerulean cloak & leather cross-strap + bronze shoulder guard
  px(4, 10 + bobY, '#161821', 8, 6);
  px(5, 10 + bobY, '#255766', 6, 5);
  px(6, 10 + bobY, '#387c8c', 4, 3);
  if (dir === 'down' || dir === 'left') {
    px(4, 10 + bobY, '#8c5c2b', 2, 2); // bronze pauldron
    px(4, 10 + bobY, '#c78a47', 1, 1);
  } else if (dir === 'right') {
    px(10, 10 + bobY, '#8c5c2b', 2, 2);
    px(11, 10 + bobY, '#c78a47', 1, 1);
  }
  px(5, 13 + bobY, '#593b25', 6, 1); // belt
  px(7, 13 + bobY, '#d6b669', 2, 1); // buckle

  const armLeftOff = frameIndex === 1 ? 1 : frameIndex === 2 ? -1 : 0;
  const armRightOff = -armLeftOff;
  if (dir === 'down' || dir === 'up') {
    px(3, 10 + bobY + armLeftOff, '#255766', 1, 4);
    px(3, 14 + bobY + armLeftOff, '#f2c6a0', 1, 1);
    px(12, 10 + bobY + armRightOff, '#255766', 1, 4);
    px(12, 14 + bobY + armRightOff, '#f2c6a0', 1, 1);
  } else if (dir === 'left') {
    px(7, 11 + bobY + armLeftOff, '#387c8c', 2, 3);
    px(7, 14 + bobY + armLeftOff, '#f2c6a0', 2, 1);
  } else {
    px(7, 11 + bobY + armRightOff, '#387c8c', 2, 3);
    px(7, 14 + bobY + armRightOff, '#f2c6a0', 2, 1);
  }

  px(5, leftLegY, '#241e26', 2, 3);
  px(5, leftLegY, '#4a3a31', 2, 2);
  px(9, rightLegY, '#241e26', 2, 3);
  px(9, rightLegY, '#4a3a31', 2, 2);

  return c;
}

function buildFemalePlayerFrame(
  dir: CardinalDirection,
  frameIndex: number
): HTMLCanvasElement {
  const c = makeOffscreenCanvas(PLAYER_SPRITE_WIDTH, PLAYER_SPRITE_HEIGHT);
  const { px } = createPixelBrush(c, 2);

  const bobY = frameIndex === 0 ? 0 : -1;
  const leftLegY = frameIndex === 1 ? 15 : 16;
  const rightLegY = frameIndex === 2 ? 15 : 16;
  const hairFlutter = frameIndex === 1 ? -1 : frameIndex === 2 ? 1 : 0;

  // Flowing wine-rose hair crown & long cascading locks
  px(5, 1 + bobY, '#241421', 6, 1);
  px(4, 2 + bobY, '#241421', 8, 6);
  px(5, 2 + bobY, '#8c2e4b', 6, 5);
  px(6, 2 + bobY, '#c44d73', 4, 2);

  if (dir === 'down') {
    // Side cascading hair locks
    px(4, 5 + bobY, '#6b1f38', 1, 5);
    px(11, 5 + bobY, '#6b1f38', 1, 5);
    px(4, 6 + bobY, '#9c3255', 1, 3);
    px(11, 6 + bobY, '#9c3255', 1, 3);
    // Face + eyes + warm blush
    px(5, 5 + bobY, '#f7cfb0', 6, 3);
    px(5, 4 + bobY, '#9c3255', 2, 1);
    px(9, 4 + bobY, '#9c3255', 2, 1);
    px(6, 6 + bobY, '#3b1c22', 1, 1);
    px(9, 6 + bobY, '#3b1c22', 1, 1);
    px(5, 7 + bobY, '#f29b94', 1, 1);
    px(10, 7 + bobY, '#f29b94', 1, 1);
    // Sakura-gold hairpin on right temple
    px(10, 3 + bobY, '#f9b7d2', 2, 2);
    px(11, 3 + bobY, '#ffd859', 1, 1);
  } else if (dir === 'up') {
    // Full cascading back hair with sakura hairpin clasp
    px(4, 3 + bobY, '#6b1f38', 8, 8);
    px(5, 4 + bobY, '#9c3255', 6, 6);
    px(6, 3 + bobY, '#c44d73', 4, 2);
    px(5 + (hairFlutter > 0 ? 1 : 0), 10 + bobY, '#8c2e4b', 6, 2);
    px(9, 4 + bobY, '#f9b7d2', 2, 2);
    px(10, 4 + bobY, '#ffd859', 1, 1);
  } else if (dir === 'left') {
    px(5, 5 + bobY, '#f7cfb0', 4, 3);
    px(5, 6 + bobY, '#3b1c22', 1, 1);
    px(6, 7 + bobY, '#f29b94', 1, 1);
    // Trailing hair & sakura hairpin
    px(9, 3 + bobY, '#9c3255', 3, 7);
    px(10 + (hairFlutter < 0 ? 0 : 1), 7 + bobY, '#6b1f38', 2, 4);
    px(8, 3 + bobY, '#f9b7d2', 2, 2);
    px(9, 3 + bobY, '#ffd859', 1, 1);
  } else {
    px(7, 5 + bobY, '#f7cfb0', 4, 3);
    px(10, 6 + bobY, '#3b1c22', 1, 1);
    px(9, 7 + bobY, '#f29b94', 1, 1);
    px(4, 3 + bobY, '#9c3255', 3, 7);
    px(4 - (hairFlutter > 0 ? 0 : 1), 7 + bobY, '#6b1f38', 2, 4);
    px(6, 3 + bobY, '#f9b7d2', 2, 2);
    px(6, 3 + bobY, '#ffd859', 1, 1);
  }

  // Crimson & ivory embroidered mantle collar + gold clasp
  px(4, 8 + bobY, '#8f1d30', 8, 2);
  px(5, 8 + bobY, '#efe5d0', 6, 1);
  px(7, 9 + bobY, '#ffd859', 2, 1);

  // Flared crimson mantle over deep-slate tunic + gold waist sash
  px(4, 10 + bobY, '#241421', 8, 6);
  px(5, 10 + bobY, '#353e4d', 6, 5);
  px(4, 10 + bobY, '#bf3048', 2, 5);
  px(10, 10 + bobY, '#bf3048', 2, 5);
  px(5, 12 + bobY, '#e6b345', 6, 1); // gold sash
  px(4, 14 + bobY, '#8f1d30', 8, 2); // crimson pleated hem
  px(5, 15 + bobY, '#ffd859', 6, 1); // gold hem embroidery

  const armLeftOff = frameIndex === 1 ? 1 : frameIndex === 2 ? -1 : 0;
  const armRightOff = -armLeftOff;
  if (dir === 'down' || dir === 'up') {
    px(3, 10 + bobY + armLeftOff, '#bf3048', 1, 3);
    px(3, 13 + bobY + armLeftOff, '#efe5d0', 1, 1);
    px(3, 14 + bobY + armLeftOff, '#f7cfb0', 1, 1);
    px(12, 10 + bobY + armRightOff, '#bf3048', 1, 3);
    px(12, 13 + bobY + armRightOff, '#efe5d0', 1, 1);
    px(12, 14 + bobY + armRightOff, '#f7cfb0', 1, 1);
  } else if (dir === 'left') {
    px(7, 11 + bobY + armLeftOff, '#bf3048', 2, 2);
    px(7, 13 + bobY + armLeftOff, '#efe5d0', 2, 1);
    px(7, 14 + bobY + armLeftOff, '#f7cfb0', 2, 1);
  } else {
    px(7, 11 + bobY + armRightOff, '#bf3048', 2, 2);
    px(7, 13 + bobY + armRightOff, '#efe5d0', 2, 1);
    px(7, 14 + bobY + armRightOff, '#f7cfb0', 2, 1);
  }

  // Nimble boots
  px(5, leftLegY, '#241e26', 2, 3);
  px(5, leftLegY, '#6e283b', 2, 2);
  px(9, rightLegY, '#241e26', 2, 3);
  px(9, rightLegY, '#6e283b', 2, 2);

  return c;
}

export function buildPlayerSpriteFrame(
  gender: PlayerGender,
  dir: CardinalDirection,
  frameIndex: number
): HTMLCanvasElement {
  return gender === 'female'
    ? buildFemalePlayerFrame(dir, frameIndex)
    : buildMalePlayerFrame(dir, frameIndex);
}

export interface SpriteAtlas {
  tiles: Record<TileType, HTMLCanvasElement[]>;
  props: Record<PropKind, HTMLCanvasElement>;
  player: Record<CardinalDirection, HTMLCanvasElement[]>;
  playerByGender: Record<PlayerGender, Record<CardinalDirection, HTMLCanvasElement[]>>;
}

export function createSpriteAtlas(): SpriteAtlas {
  const tileTypes: TileType[] = [
    'spring_grass',
    'spring_meadow',
    'summer_grass',
    'sun_stone',
    'autumn_grass',
    'leaf_bed',
    'winter_snow',
    'packed_snow',
    'stone_path',
    'dirt_path',
    'sand',
    'water',
    'ice',
    'bridge',
    'cliff_wall',
  ];

  const propKinds: PropKind[] = [
    'spring_tree',
    'sakura_shrine',
    'summer_tree',
    'palm_tree',
    'sun_totem',
    'autumn_tree',
    'red_maple',
    'stump',
    'winter_pine',
    'frost_pine',
    'ice_crystal',
    'boulder',
    'snow_rock',
    'ruin_pillar',
    'wooden_crate',
    'fence_h',
    'lantern',
    'flower_patch',
    'bush',
  ];

  const directions: CardinalDirection[] = ['down', 'up', 'left', 'right'];

  const tiles = {} as Record<TileType, HTMLCanvasElement[]>;
  for (const t of tileTypes) {
    tiles[t] = buildTileVariants(t);
  }

  const props = {} as Record<PropKind, HTMLCanvasElement>;
  for (const p of propKinds) {
    props[p] = buildPropSprite(p);
  }

  const buildDirectionSet = (
    gender: PlayerGender
  ): Record<CardinalDirection, HTMLCanvasElement[]> => {
    const set = {} as Record<CardinalDirection, HTMLCanvasElement[]>;
    for (const d of directions) {
      set[d] = [
        buildPlayerSpriteFrame(gender, d, 0),
        buildPlayerSpriteFrame(gender, d, 1),
        buildPlayerSpriteFrame(gender, d, 2),
      ];
    }
    return set;
  };

  const maleSet = buildDirectionSet('male');
  const femaleSet = buildDirectionSet('female');

  return {
    tiles,
    props,
    player: maleSet,
    playerByGender: {
      male: maleSet,
      female: femaleSet,
    },
  };
}
