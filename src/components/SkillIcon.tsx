import type { FC } from 'react';
import type { SkillGlyphId } from '../game/skills/types';

interface SkillIconProps {
  glyphId: SkillGlyphId;
  primaryColor: string;
  secondaryColor: string;
  size?: number;
}

export const SkillIcon: FC<SkillIconProps> = ({
  glyphId,
  primaryColor,
  secondaryColor,
  size = 24,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="1" y="1" width="14" height="14" fill="#11151c" />
      {renderGlyphPixels(glyphId, primaryColor, secondaryColor)}
    </svg>
  );
};

function renderGlyphPixels(
  glyphId: SkillGlyphId,
  c1: string,
  c2: string
) {
  switch (glyphId) {
    case 'petal_blade':
    case 'harvest_scythe':
      return (
        <>
          <rect x="3" y="10" width="2" height="3" fill="#6b5239" />
          <rect x="5" y="8" width="2" height="2" fill={c2} />
          <rect x="6" y="4" width="6" height="2" fill={c1} />
          <rect x="10" y="6" width="3" height="5" fill={c1} />
          <rect x="8" y="5" width="4" height="2" fill={c2} />
        </>
      );
    case 'vine_snare':
    case 'life_tendril':
      return (
        <>
          <rect x="3" y="11" width="10" height="2" fill={c1} />
          <rect x="4" y="8" width="2" height="3" fill={c1} />
          <rect x="7" y="5" width="2" height="6" fill={c1} />
          <rect x="10" y="6" width="2" height="5" fill={c1} />
          <rect x="3" y="6" width="2" height="2" fill={c2} />
          <rect x="11" y="4" width="2" height="2" fill={c2} />
        </>
      );
    case 'lotus_heal':
    case 'sanctuary_ring':
      return (
        <>
          <rect x="6" y="3" width="4" height="9" fill={c1} />
          <rect x="3" y="6" width="10" height="4" fill={c1} />
          <rect x="6" y="6" width="4" height="4" fill={c2} />
          <rect x="4" y="11" width="8" height="2" fill="#4aa866" />
        </>
      );
    case 'breeze_dash':
    case 'flame_dash':
    case 'gale_bolt':
    case 'gale_stride':
      return (
        <>
          <rect x="2" y="5" width="6" height="2" fill={c2} />
          <rect x="4" y="8" width="6" height="2" fill={c1} />
          <rect x="8" y="4" width="3" height="8" fill={c1} />
          <rect x="11" y="6" width="3" height="4" fill={c2} />
        </>
      );
    case 'autumn_portal':
    case 'storm_portal':
      return (
        <>
          <rect x="4" y="2" width="8" height="2" fill={c1} />
          <rect x="3" y="4" width="2" height="9" fill={c1} />
          <rect x="11" y="4" width="2" height="9" fill={c1} />
          <rect x="5" y="4" width="6" height="9" fill="#181f2c" />
          <rect x="6" y="5" width="4" height="7" fill={c2} />
        </>
      );
    case 'winter_wall':
    case 'glacial_fortress':
    case 'storm_wall':
      return (
        <>
          <rect x="2" y="5" width="3" height="8" fill={c1} />
          <rect x="6" y="3" width="4" height="10" fill={c1} />
          <rect x="11" y="5" width="3" height="8" fill={c1} />
          <rect x="3" y="5" width="1" height="4" fill={c2} />
          <rect x="7" y="4" width="2" height="5" fill={c2} />
          <rect x="12" y="5" width="1" height="4" fill={c2} />
        </>
      );
    case 'pollen_orb':
    case 'flare_dart':
      return (
        <>
          <rect x="3" y="4" width="3" height="3" fill={c1} />
          <rect x="9" y="3" width="4" height="4" fill={c2} />
          <rect x="6" y="8" width="4" height="4" fill={c1} />
          <rect x="11" y="10" width="2" height="2" fill={c2} />
        </>
      );
    case 'sakura_fan':
    case 'sun_disc':
    case 'leaf_tempest':
    case 'frost_crystal':
    case 'storm_blades':
      return (
        <>
          <rect x="7" y="2" width="2" height="3" fill={c1} />
          <rect x="7" y="11" width="2" height="3" fill={c1} />
          <rect x="2" y="7" width="3" height="2" fill={c1} />
          <rect x="11" y="7" width="3" height="2" fill={c1} />
          <rect x="6" y="6" width="4" height="4" fill={c2} />
        </>
      );
    case 'solar_lance':
    case 'polar_beam':
    case 'sky_splitter':
      return (
        <>
          <rect x="2" y="7" width="10" height="2" fill={c1} />
          <rect x="3" y="6" width="8" height="4" fill={c1} />
          <rect x="4" y="7" width="9" height="2" fill={c2} />
          <rect x="11" y="5" width="3" height="6" fill={c2} />
        </>
      );
    case 'sun_meteor':
    case 'magma_eruption':
      return (
        <>
          <rect x="5" y="3" width="6" height="6" fill={c1} />
          <rect x="6" y="4" width="4" height="4" fill={c2} />
          <rect x="3" y="10" width="10" height="3" fill={c1} />
          <rect x="5" y="11" width="6" height="1" fill={c2} />
        </>
      );
    case 'heat_nova':
    case 'dusk_stomp':
    case 'ice_nova':
    case 'cataclysm_nova':
      return (
        <>
          <rect x="4" y="3" width="8" height="2" fill={c1} />
          <rect x="4" y="11" width="8" height="2" fill={c1} />
          <rect x="3" y="5" width="2" height="6" fill={c1} />
          <rect x="11" y="5" width="2" height="6" fill={c1} />
          <rect x="6" y="6" width="4" height="4" fill={c2} />
        </>
      );
    case 'solar_aegis':
    case 'canopy_ward':
    case 'ice_mirror':
    case 'static_aegis':
      return (
        <>
          <rect x="4" y="3" width="8" height="6" fill={c1} />
          <rect x="5" y="9" width="6" height="3" fill={c1} />
          <rect x="7" y="12" width="2" height="2" fill={c1} />
          <rect x="6" y="5" width="4" height="4" fill={c2} />
        </>
      );
    case 'maple_shuriken':
    case 'twin_cyclone':
      return (
        <>
          <rect x="7" y="2" width="2" height="12" fill={c1} />
          <rect x="2" y="7" width="12" height="2" fill={c1} />
          <rect x="4" y="4" width="8" height="8" fill={c1} />
          <rect x="6" y="6" width="4" height="4" fill={c2} />
        </>
      );
    case 'gale_vortex':
    case 'blizzard_cloud':
    case 'storm_eye':
      return (
        <>
          <rect x="3" y="3" width="10" height="2" fill={c1} />
          <rect x="4" y="6" width="8" height="2" fill={c2} />
          <rect x="5" y="9" width="6" height="2" fill={c1} />
          <rect x="7" y="12" width="2" height="2" fill={c2} />
        </>
      );
    case 'leaf_blink':
    case 'frost_blink':
    case 'thunder_blink':
      return (
        <>
          <rect x="3" y="9" width="3" height="4" fill={c1} />
          <rect x="7" y="6" width="3" height="4" fill={c1} />
          <rect x="10" y="3" width="3" height="5" fill={c2} />
        </>
      );
    case 'amber_chain':
    case 'chain_lightning':
    case 'thunder_pillar':
      return (
        <>
          <rect x="8" y="2" width="3" height="4" fill={c2} />
          <rect x="5" y="6" width="6" height="2" fill={c1} />
          <rect x="6" y="8" width="3" height="5" fill={c2} />
          <rect x="4" y="12" width="6" height="2" fill={c1} />
        </>
      );
    case 'frost_lance':
    case 'glacial_breath':
    default:
      return (
        <>
          <rect x="3" y="7" width="8" height="2" fill={c1} />
          <rect x="6" y="5" width="5" height="6" fill={c1} />
          <rect x="10" y="6" width="3" height="4" fill={c2} />
        </>
      );
  }
}
