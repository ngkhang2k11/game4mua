export type SkillSeasonId = 'spring' | 'summer' | 'autumn' | 'winter' | 'storm';

export type SkillDeliveryKind =
  | 'projectile_burst'
  | 'beam_line'
  | 'dash_strike'
  | 'nova_aoe'
  | 'ground_zone'
  | 'chain_arc'
  | 'orbit_blades'
  | 'shield_aura'
  | 'blink_strike'
  | 'cone_sweep'
  | 'portal_anchor'
  | 'ice_wall';

export type SkillGlyphId =
  | 'petal_blade'
  | 'vine_snare'
  | 'lotus_heal'
  | 'breeze_dash'
  | 'pollen_orb'
  | 'life_tendril'
  | 'sakura_fan'
  | 'sanctuary_ring'
  | 'solar_lance'
  | 'flame_dash'
  | 'sun_meteor'
  | 'heat_nova'
  | 'sun_disc'
  | 'flare_dart'
  | 'solar_aegis'
  | 'magma_eruption'
  | 'maple_shuriken'
  | 'gale_vortex'
  | 'harvest_scythe'
  | 'leaf_blink'
  | 'amber_chain'
  | 'canopy_ward'
  | 'leaf_tempest'
  | 'dusk_stomp'
  | 'autumn_portal'
  | 'gale_stride'
  | 'frost_lance'
  | 'glacial_breath'
  | 'ice_nova'
  | 'blizzard_cloud'
  | 'ice_mirror'
  | 'frost_blink'
  | 'frost_crystal'
  | 'polar_beam'
  | 'winter_wall'
  | 'glacial_fortress'
  | 'thunder_pillar'
  | 'chain_lightning'
  | 'gale_bolt'
  | 'storm_eye'
  | 'twin_cyclone'
  | 'thunder_blink'
  | 'static_aegis'
  | 'storm_blades'
  | 'sky_splitter'
  | 'cataclysm_nova'
  | 'storm_portal'
  | 'storm_wall';

export interface SkillEffectSpec {
  readonly damageScale: number;
  readonly range: number;
  readonly radius?: number;
  readonly angleSpread?: number;
  readonly projectileCount?: number;
  readonly projectileSpeed?: number;
  readonly pierceCount?: number;
  readonly duration?: number;
  readonly tickInterval?: number;
  readonly dashDistance?: number;
  readonly healRatio?: number;
  readonly lifestealRatio?: number;
  readonly shieldAmount?: number;
  readonly speedBoostPct?: number;
  readonly knockbackForce?: number;
  readonly slowPct?: number;
  readonly slowDuration?: number;
  readonly stunDuration?: number;
  readonly chainCount?: number;
  readonly orbitCount?: number;
  readonly wallSegments?: number;
  readonly wallSegmentSize?: number;
  readonly portalDuration?: number;
  readonly partyTeleportRadius?: number;
}

export interface SkillVisualSpec {
  readonly shapeId: string;
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly glyphId: SkillGlyphId;
}

export interface SkillDefinition {
  readonly id: string;
  readonly season: SkillSeasonId;
  readonly name: string;
  readonly role: string;
  readonly description: string;
  readonly cooldown: number;
  readonly requiresStormAuthority: boolean;
  readonly delivery: SkillDeliveryKind;
  readonly effect: SkillEffectSpec;
  readonly visual: SkillVisualSpec;
}

export type SkillCooldownMap = Record<string, number>;

export interface SkillSlotHudInfo {
  slotIndex: number;
  keyLabel: string;
  skillId: string | null;
  remainingCooldown: number;
  totalCooldown: number;
}
