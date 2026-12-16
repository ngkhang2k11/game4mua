import test from 'node:test';
import assert from 'node:assert/strict';
import { ChunkManager } from '../chunkManager';
import { hasCollisionAt, makeCenterHitbox } from '../collision';
import { CombatFxPool } from '../combat';
import { WORLD_ORDER } from '../constants';
import { createMonsterInstance } from '../monsters/spawner';
import { createPlayer, updatePlayer } from '../player';
import {
  findNearestInteractableGate,
  findTriggeredGate,
  getSeasonalGatesForWorld,
} from '../worlds/gates';
import { StormAuthorityServer } from './authority';
import { updateMonsters } from '../monsters/ai';
import {
  getSkillById,
  getSkillsBySeason,
  SKILL_CATALOG,
} from './catalog';
import {
  createCooldownMap,
  getRemainingCooldown,
  isSkillReady,
  startSkillCooldown,
  tickCooldowns,
} from './cooldowns';
import { SkillRuntimePool } from './executor';
import {
  createInitialLoadout,
  equipSkillInLoadout,
  getCollectionSkills,
  getMaxSkillSlots,
  MAX_EQUIPPED_NORMAL,
  MAX_EQUIPPED_STORM,
  normalizeEquippedLoadout,
  SKILL_SLOT_KEYS,
  unequipSkillFromLoadout,
} from './loadout';
import {
  createInitialUnlockedSkills,
  normalizeUnlockedSkills,
  unlockRandomSkillsForLevelUp,
} from './unlocks';
import {
  getEffectiveSkillDefinition,
  getSkillLevel,
  getSkillUpgradePreview,
  MAX_SKILL_RANK,
  upgradeExistingSkill,
} from './upgrades';

test('skill catalog fulfills exact seasonal and Storm skill counts with unique visuals and deliveries', () => {
  const spring = getSkillsBySeason('spring');
  const summer = getSkillsBySeason('summer');
  const autumn = getSkillsBySeason('autumn');
  const winter = getSkillsBySeason('winter');
  const storm = getSkillsBySeason('storm');

  assert.ok(spring.length >= 7 && spring.length <= 8, `spring=${spring.length}`);
  assert.ok(summer.length >= 7 && summer.length <= 8, `summer=${summer.length}`);
  assert.ok(autumn.length >= 7 && autumn.length <= 8, `autumn=${autumn.length}`);
  assert.ok(winter.length >= 7 && winter.length <= 8, `winter=${winter.length}`);
  assert.equal(storm.length, 10);

  const uniqueIds = new Set(SKILL_CATALOG.map((s) => s.id));
  const uniqueShapes = new Set(SKILL_CATALOG.map((s) => s.visual.shapeId));
  const uniqueGlyphs = new Set(SKILL_CATALOG.map((s) => s.visual.glyphId));
  assert.equal(uniqueIds.size, SKILL_CATALOG.length);
  assert.equal(uniqueShapes.size, SKILL_CATALOG.length);
  assert.equal(uniqueGlyphs.size, SKILL_CATALOG.length);

  // Each season uses multiple distinct delivery mechanics (not recolored clones)
  for (const season of ['spring', 'summer', 'autumn', 'winter', 'storm'] as const) {
    const deliveries = new Set(getSkillsBySeason(season).map((s) => s.delivery));
    assert.ok(
      deliveries.size >= 5,
      `Season ${season} should have varied combat mechanics, got ${deliveries.size}`
    );
  }
});

test('enforces 4-slot cap for normal players and 6-slot cap for Storm Bearers', () => {
  assert.equal(MAX_EQUIPPED_NORMAL, 4);
  assert.equal(MAX_EQUIPPED_STORM, 6);
  assert.equal(getMaxSkillSlots(false), 4);
  assert.equal(getMaxSkillSlots(true), 6);

  const normalLoadout = createInitialLoadout(false);
  const stormLoadout = createInitialLoadout(true);
  assert.equal(normalLoadout.length, 4);
  assert.equal(stormLoadout.length, 6);

  // Normal player cannot equip slot index 4 or 5
  const invalidNormalSlot = equipSkillInLoadout({
    equipped: normalLoadout,
    skillId: 'summer_heat_nova',
    slotIndex: 4,
    hasStormAuthority: false,
    inCombat: false,
  });
  assert.equal(invalidNormalSlot.ok, false);
  assert.equal(invalidNormalSlot.reason, 'invalid_slot');

  // Normalization truncates 6 slots down to 4 and strips Storm skills if authority revoked
  const stripped = normalizeEquippedLoadout(
    [
      'spring_petal_crescent',
      'storm_chain_lightning',
      'summer_solar_lance',
      'autumn_gale_vortex',
      'winter_ice_nova',
      'storm_gale_dash',
    ],
    false
  );
  assert.equal(stripped.length, 4);
  assert.equal(stripped[1], null);
  assert.equal(stripped.includes('storm_chain_lightning'), false);
  assert.equal(stripped.includes('storm_gale_dash'), false);

  // Storm Bearer can equip all 6 slots
  const validStormSlot = equipSkillInLoadout({
    equipped: stormLoadout,
    skillId: 'storm_cataclysm_nova',
    slotIndex: 5,
    hasStormAuthority: true,
    inCombat: false,
  });
  assert.equal(validStormSlot.ok, true);
  assert.equal(validStormSlot.equipped[5], 'storm_cataclysm_nova');
});

test('skill collection filtering shows only unlocked skills, swapping out of combat, and combat lock work accurately', () => {
  // Unlocked-only collection filtering
  const unlockedSet = ['spring_petal_crescent', 'summer_solar_lance', 'winter_frost_lances'];
  const unlockedVisible = getCollectionSkills({
    season: 'all',
    hasStormAuthority: false,
    unlockedSkills: unlockedSet,
  });
  assert.deepEqual(
    unlockedVisible.map((s) => s.id),
    unlockedSet
  );

  // Even if someone tampers a storm skill into unlockedSkills without authority, it stays hidden
  const tamperedVisible = getCollectionSkills({
    season: 'all',
    hasStormAuthority: false,
    unlockedSkills: [...unlockedSet, 'storm_chain_lightning'],
  });
  assert.equal(
    tamperedVisible.some((s) => s.season === 'storm'),
    false
  );

  // Storm Bearer sees unlocked Storm skills too
  const stormTabUnlocked = getCollectionSkills({
    season: 'storm',
    hasStormAuthority: true,
    unlockedSkills: ['storm_chain_lightning', 'storm_gale_dash'],
  });
  assert.equal(stormTabUnlocked.length, 2);
  assert.equal(stormTabUnlocked.every((s) => s.unlocked), true);

  let loadout = createInitialLoadout(false);
  const unlockedForTest = [
    ...loadout.filter((id): id is string => id !== null),
    'winter_frost_lances',
  ];
  // Swap out of combat succeeds
  const swapped = equipSkillInLoadout({
    equipped: loadout,
    skillId: 'winter_frost_lances',
    slotIndex: 0,
    hasStormAuthority: false,
    inCombat: false,
    unlockedSkills: unlockedForTest,
  });
  assert.equal(swapped.ok, true);
  assert.equal(swapped.equipped[0], 'winter_frost_lances');
  loadout = swapped.equipped;

  // Equipping a locked skill is rejected
  const blockedLocked = equipSkillInLoadout({
    equipped: loadout,
    skillId: 'autumn_gale_vortex',
    slotIndex: 1,
    hasStormAuthority: false,
    inCombat: false,
    unlockedSkills: unlockedForTest.filter((id) => id !== 'autumn_gale_vortex'),
  });
  assert.equal(blockedLocked.ok, false);
  assert.equal(blockedLocked.reason, 'locked_skill');

  // Equipping an already-equipped skill into another slot swaps instead of duplicating
  const deduped = equipSkillInLoadout({
    equipped: loadout,
    skillId: 'winter_frost_lances',
    slotIndex: 2,
    hasStormAuthority: false,
    inCombat: false,
  });
  assert.equal(deduped.ok, true);
  assert.equal(deduped.equipped[2], 'winter_frost_lances');
  assert.equal(
    deduped.equipped.filter((id) => id === 'winter_frost_lances').length,
    1
  );

  // In-combat blocks both equipping and unequipping
  const blockedEquip = equipSkillInLoadout({
    equipped: deduped.equipped,
    skillId: 'summer_heat_nova',
    slotIndex: 1,
    hasStormAuthority: false,
    inCombat: true,
  });
  assert.equal(blockedEquip.ok, false);
  assert.equal(blockedEquip.reason, 'in_combat');

  const blockedUnequip = unequipSkillFromLoadout({
    equipped: deduped.equipped,
    slotIndex: 1,
    hasStormAuthority: false,
    inCombat: true,
  });
  assert.equal(blockedUnequip.ok, false);
  assert.equal(blockedUnequip.reason, 'in_combat');
});

test('Storm skills require Storm authority and cannot be equipped or cast by normal players', () => {
  const server = new StormAuthorityServer();
  server.registerPlayer({ playerId: 'normal_1', displayName: 'Lữ Khách A' });
  server.registerPlayer({
    playerId: 'bearer_1',
    displayName: 'Lữ Khách B',
    isStormBearer: true,
  });

  // Normal player cannot equip Storm skill
  const normalEquipStorm = server.equipSkill(
    'normal_1',
    'storm_chain_lightning',
    0
  );
  assert.equal(normalEquipStorm.ok, false);
  assert.equal(normalEquipStorm.reason, 'unauthorized_storm');

  // Normal player cannot cast Storm skill
  const normalCastStorm = server.requestCastSkill(
    'normal_1',
    'storm_chain_lightning'
  );
  assert.equal(normalCastStorm.ok, false);
  assert.equal(normalCastStorm.reason, 'unauthorized_storm');

  // Storm Bearer CAN equip and cast Storm skill and obeys cooldown
  const bearerEquipStorm = server.equipSkill(
    'bearer_1',
    'storm_cataclysm_nova',
    5
  );
  assert.equal(bearerEquipStorm.ok, true);
  const bearerCast = server.requestCastSkill('bearer_1', 'storm_cataclysm_nova');
  assert.equal(bearerCast.ok, true);

  const bearerRecast = server.requestCastSkill('bearer_1', 'storm_cataclysm_nova');
  assert.equal(bearerRecast.ok, false);
  assert.equal(bearerRecast.reason, 'on_cooldown');
});

test('Storm Bearer identity, aura, slots, and Storm skills stay strictly hidden from other clients before Eye of the Storm boss event', () => {
  const server = new StormAuthorityServer();
  server.registerPlayer({ playerId: 'alice', displayName: 'Alice' });
  server.registerPlayer({
    playerId: 'bob',
    displayName: 'Bob',
    isStormBearer: true,
  });
  server.registerPlayer({ playerId: 'carol', displayName: 'Carol' });

  // Bob privately receives 6 slots and Storm authority
  const bobPrivate = server.getPrivateSelfSnapshot('bob');
  assert.ok(bobPrivate);
  assert.equal(bobPrivate.hasStormAuthority, true);
  assert.equal(bobPrivate.maxSkillSlots, 6);
  assert.equal(bobPrivate.equippedSkills.length, 6);
  assert.equal(bobPrivate.faction, 'coop');

  // Alice and Carol inspect public match state BEFORE Eye of the Storm event
  const aliceView = server.getPublicMatchSnapshotForClient('alice');
  const carolView = server.getPublicMatchSnapshotForClient('carol');
  assert.equal(aliceView.bossEventPhase, 'dormant');
  assert.equal(aliceView.revealedStormBearerId, null);

  const publicBobForAlice = aliceView.players.find((p) => p.playerId === 'bob');
  assert.ok(publicBobForAlice);
  assert.equal(publicBobForAlice.appearance, 'standard');
  assert.equal(publicBobForAlice.faction, 'coop');
  assert.equal(publicBobForAlice.revealedStormBearer, false);
  assert.equal(publicBobForAlice.visibleMaxSkillSlots, 4);
  assert.equal(publicBobForAlice.visibleEquippedSkillIds.length, 4);
  assert.equal(server.arePlayersHostile('alice', 'bob'), false);

  // Raw serialized JSON sent to other clients must contain ZERO storm secrets
  const serializedForAlice = JSON.stringify(aliceView);
  const serializedForCarol = JSON.stringify(carolView);
  for (const payload of [serializedForAlice, serializedForCarol]) {
    assert.equal(payload.includes('storm_'), false);
    assert.equal(payload.includes('isStormBearer'), false);
    assert.equal(payload.includes('storm_antagonist'), false);
    assert.equal(payload.includes('storm_awakened'), false);
  }

  // Even if Bob casts a Storm skill pre-event, public broadcast masks Storm signature
  const preEventCast = server.requestCastSkill('bob', 'storm_chain_lightning');
  assert.equal(preEventCast.ok, true);
  assert.ok(preEventCast.publicBroadcast);
  assert.equal(preEventCast.publicBroadcast.maskedAsNormal, true);
  assert.equal(preEventCast.publicBroadcast.season, 'neutral');
  assert.equal(preEventCast.publicBroadcast.skillId, null);
  assert.equal(preEventCast.publicBroadcast.glyphId, null);
});

test('Eye of the Storm boss event publicly reveals the Storm Bearer and switches them to opposing faction', () => {
  const server = new StormAuthorityServer();
  server.registerPlayer({ playerId: 'alice', displayName: 'Alice' });
  server.registerPlayer({
    playerId: 'bob',
    displayName: 'Bob',
    isStormBearer: true,
  });
  server.registerPlayer({ playerId: 'carol', displayName: 'Carol' });

  const revealRes = server.startEyeOfTheStormBossEvent();
  assert.equal(revealRes.bossEventPhase, 'revealed');
  assert.equal(revealRes.revealedStormBearerId, 'bob');

  const publicAfter = server.getPublicMatchSnapshotForClient('alice');
  assert.equal(publicAfter.bossEventPhase, 'revealed');
  assert.equal(publicAfter.revealedStormBearerId, 'bob');

  const publicBob = publicAfter.players.find((p) => p.playerId === 'bob');
  const publicAlice = publicAfter.players.find((p) => p.playerId === 'alice');
  assert.ok(publicBob && publicAlice);

  assert.equal(publicBob.revealedStormBearer, true);
  assert.equal(publicBob.appearance, 'storm_awakened');
  assert.equal(publicBob.faction, 'storm_antagonist');
  assert.equal(publicBob.visibleMaxSkillSlots, 6);

  assert.equal(publicAlice.revealedStormBearer, false);
  assert.equal(publicAlice.appearance, 'standard');
  assert.equal(publicAlice.faction, 'coop');
  assert.equal(publicAlice.visibleMaxSkillSlots, 4);

  // Hostility flips: Bob is now hostile to Alice & Carol, while Alice & Carol stay allied
  assert.equal(server.arePlayersHostile('alice', 'bob'), true);
  assert.equal(server.arePlayersHostile('carol', 'bob'), true);
  assert.equal(server.arePlayersHostile('alice', 'carol'), false);

  // Post-reveal Storm skill cast broadcasts full Storm visual signature
  server.updateServerCooldowns(10);
  const postEventCast = server.requestCastSkill('bob', 'storm_chain_lightning');
  assert.equal(postEventCast.ok, true);
  assert.equal(postEventCast.publicBroadcast?.maskedAsNormal, false);
  assert.equal(postEventCast.publicBroadcast?.season, 'storm');
  assert.equal(postEventCast.publicBroadcast?.skillId, 'storm_chain_lightning');
});

test('cooldowns tick accurately and skill runtime executes healing, beams, vortex pulls, freeze, and chain lightning', () => {
  const cds = createCooldownMap();
  const healSkill = getSkillById('spring_vital_bloom')!;
  startSkillCooldown(cds, healSkill);
  assert.equal(isSkillReady(cds, healSkill.id), false);
  tickCooldowns(cds, 4.0);
  assert.ok(getRemainingCooldown(cds, healSkill.id) > 0);
  tickCooldowns(cds, 6.5);
  assert.equal(isSkillReady(cds, healSkill.id), true);

  const chunks = new ChunkManager('spring', 202604);
  const spawn = chunks.getSpawnPoint();
  chunks.updateAroundPosition(spawn.x, spawn.y);

  const player = createPlayer(spawn);
  player.hp = 50;
  const fx = new CombatFxPool();
  const runtime = new SkillRuntimePool();

  const m1 = createMonsterInstance(
    'skill_test_m1',
    'blossom_slime',
    'low',
    'spring',
    spawn.x + 70,
    spawn.y
  );
  m1.hp = 400;
  m1.maxHp = 400;
  const m2 = createMonsterInstance(
    'skill_test_m2',
    'petal_wisp',
    'low',
    'spring',
    spawn.x + 120,
    spawn.y
  );
  m2.hp = 400;
  m2.maxHp = 400;
  const monsters = [m1, m2];

  // 1. Spring Vital Bloom heals player, adds shield, and boosts speed
  runtime.executeSkill(healSkill, player, 0, monsters, chunks, null, fx);
  assert.ok(player.hp > 50, 'Spring heal should restore HP');
  assert.ok(player.shieldHp > 0, 'Spring bloom should grant shield');
  assert.ok(player.speedBuffPct > 0, 'Spring bloom should grant speed buff');

  // 2. Summer Solar Lance beam pierces both aligned monsters
  const beamSkill = getSkillById('summer_solar_lance')!;
  const m1HpBefore = m1.hp;
  const m2HpBefore = m2.hp;
  const beamRes = runtime.executeSkill(beamSkill, player, 0, monsters, chunks, null, fx);
  assert.equal(beamRes.hitCount, 2);
  assert.ok(m1.hp < m1HpBefore && m2.hp < m2HpBefore);

  // 3. Winter Ice Nova stuns & slows nearby monsters
  const iceNova = getSkillById('winter_ice_nova')!;
  runtime.executeSkill(iceNova, player, 0, monsters, chunks, null, fx);
  assert.ok(m1.stunTimer > 0 && m1.slowTimer > 0);

  // 4. Autumn Gale Vortex spawns active zone pulling monsters inward
  const vortex = getSkillById('autumn_gale_vortex')!;
  runtime.executeSkill(vortex, player, 0, monsters, chunks, null, fx);
  runtime.update(0.05, player, monsters, chunks, fx);
  assert.ok(runtime.zones.some((z) => z.active && z.skillId === vortex.id));

  // 5. Storm Chain Lightning chains across monsters
  const chainLightning = getSkillById('storm_chain_lightning')!;
  const chainRes = runtime.executeSkill(chainLightning, player, 0, monsters, chunks, null, fx);
  assert.equal(chainRes.hitCount, 2);
  assert.ok(runtime.chains.some((c) => c.active));

  // Player combat timer clears after 5+ seconds of updatePlayer without combat
  updatePlayer(player, 0, 0, 6.0, chunks);
  assert.equal(player.combatTimer, 0);
});

test('unlocks 1 random skill per new level, uses keys 1-6, and respects seasonal vs Storm pools', () => {
  assert.deepEqual(SKILL_SLOT_KEYS, ['1', '2', '3', '4', '5', '6']);

  let seedIdx = 0;
  const detRng = () => {
    seedIdx += 1;
    return ((seedIdx * 0.37) % 1);
  };

  // Level 1 starts with normal attack only (0 unlocked skills, 4 empty slots)
  const unlockedLv1 = createInitialUnlockedSkills(false);
  assert.equal(unlockedLv1.length, 0);
  const equipped = createInitialLoadout(false, unlockedLv1);
  assert.deepEqual(equipped, [null, null, null, null]);

  // Level up by 1 (Lv 1 -> Lv 2) unlocks 1 random seasonal skill and auto-equips into slot 1
  const lv2Res = unlockRandomSkillsForLevelUp({
    unlockedSkills: unlockedLv1,
    equippedSkills: equipped,
    levelsGained: 1,
    hasStormAuthority: false,
    rng: detRng,
  });
  assert.equal(lv2Res.unlockedSkills.length, 1);
  assert.equal(lv2Res.newlyUnlocked.length, 1);
  assert.equal(lv2Res.equippedSkills[0], lv2Res.newlyUnlocked[0].id);
  assert.equal(lv2Res.equippedSkills[1], null);
  assert.equal(
    lv2Res.unlockedSkills.every((id) => !getSkillById(id)?.requiresStormAuthority),
    true
  );

  // Multi-level jump (+3 levels -> Lv 5) unlocks 3 more distinct skills and fills slots 1..4
  const lv5Res = unlockRandomSkillsForLevelUp({
    unlockedSkills: lv2Res.unlockedSkills,
    equippedSkills: lv2Res.equippedSkills,
    levelsGained: 3,
    hasStormAuthority: false,
    rng: detRng,
  });
  assert.equal(lv5Res.unlockedSkills.length, 4);
  assert.equal(new Set(lv5Res.unlockedSkills).size, 4);
  assert.equal(lv5Res.equippedSkills.filter(Boolean).length, 4);

  // Normal player cannot unlock Storm skills even across 40 level-ups (caps at 32 seasonal skills)
  const capRes = unlockRandomSkillsForLevelUp({
    unlockedSkills: lv5Res.unlockedSkills,
    equippedSkills: lv5Res.equippedSkills,
    levelsGained: 40,
    hasStormAuthority: false,
    rng: detRng,
  });
  assert.equal(capRes.unlockedSkills.length, 32);
  assert.equal(
    capRes.unlockedSkills.some((id) => getSkillById(id)?.requiresStormAuthority),
    false
  );

  // Legacy save migration grants up to (level - 1) random skills cleanly
  const migrated = normalizeUnlockedSkills({
    rawUnlocked: undefined,
    level: 4,
    hasStormAuthority: false,
    rng: detRng,
  });
  assert.equal(migrated.length, 3);

  // Explicit empty array for Level 1 save stays empty
  const emptySaved = normalizeUnlockedSkills({
    rawUnlocked: [],
    level: 1,
    hasStormAuthority: false,
    rng: detRng,
  });
  assert.deepEqual(emptySaved, []);
});

test('seasonal transition gates spawn randomly across map regions (not fixed near spawn) and reach all 3 other seasons', () => {
  for (const worldId of WORLD_ORDER) {
    const chunks = new ChunkManager(worldId, 202604);
    const spawn = chunks.getSpawnPoint();
    chunks.updateAroundPosition(spawn.x, spawn.y);

    const gatesRunA = getSeasonalGatesForWorld(worldId, 202604, 111222, spawn.x, spawn.y);
    const gatesRunB = getSeasonalGatesForWorld(worldId, 202604, 777888, spawn.x, spawn.y);

    const expectedTargets = WORLD_ORDER.filter((w) => w !== worldId);
    for (const target of expectedTargets) {
      assert.ok(
        gatesRunA.some((g) => g.targetWorld === target),
        `${worldId} run A missing gate to ${target}`
      );
      assert.ok(
        gatesRunB.some((g) => g.targetWorld === target),
        `${worldId} run B missing gate to ${target}`
      );
    }

    // Coordinates must differ between runs (procedural random placement, not hardcoded)
    const sigA = gatesRunA.map((g) => `${g.tileX},${g.tileY}`).sort().join('|');
    const sigB = gatesRunB.map((g) => `${g.tileX},${g.tileY}`).sort().join('|');
    assert.notEqual(sigA, sigB, `${worldId} gates should randomize per runGateSalt`);

    // Gates must NOT appear at the old fixed spawn-adjacent coordinates
    for (const gate of gatesRunA) {
      assert.ok(
        Math.hypot(gate.tileX, gate.tileY) >= 6,
        `${worldId} gate too close to spawn: (${gate.tileX}, ${gate.tileY})`
      );
      const box = makeCenterHitbox(gate.x, gate.y, 16, 12);
      assert.equal(
        hasCollisionAt(box, chunks),
        false,
        `${worldId} random gate (${gate.tileX},${gate.tileY}) must be walkable`
      );
      assert.equal(
        findTriggeredGate(worldId, gate.x, gate.y, 202604, 111222)?.targetWorld,
        gate.targetWorld
      );
      assert.equal(
        findNearestInteractableGate(worldId, gate.x, gate.y + 24, 202604, 111222)?.targetWorld,
        gate.targetWorld
      );
    }

    // Standing at spawn must NOT immediately trigger or overlap a gate
    assert.equal(findTriggeredGate(worldId, spawn.x, spawn.y, 202604, 111222), null);
  }
});

test('Autumn and Storm portal_anchor skills support two-step placement and group recall with lifesteal', () => {
  for (const portalSkillId of ['autumn_portal_anchor', 'storm_portal_rift'] as const) {
    const chunks = new ChunkManager('autumn', 202604);
    const spawn = chunks.getSpawnPoint();
    chunks.updateAroundPosition(spawn.x, spawn.y);

    const player = createPlayer(spawn);
    player.hp = 60;
    const fx = new CombatFxPool();
    const runtime = new SkillRuntimePool();
    const skill = getSkillById(portalSkillId)!;

    // Step 1: Place Gate 1 at spawn
    const step1 = runtime.executeSkill(skill, player, 0, [], chunks, null, fx);
    assert.equal(step1.portalPhase, 'placed');
    assert.ok(step1.cooldownOverride !== undefined && step1.cooldownOverride < 1.0);
    assert.equal(runtime.hasActiveRecallPortal(skill.id), true);

    // Move player & a nearby ally away to an encounter spot with a monster
    const awayX = spawn.x + 140;
    const awayY = spawn.y + 20;
    player.x = awayX;
    player.y = awayY;

    const m = createMonsterInstance('portal_mob', 'acorn_imp', 'low', 'autumn', awayX + 24, awayY);
    m.hp = 300;
    m.maxHp = 300;

    const nearbyAlly = { playerId: 'ally_near', x: awayX - 24, y: awayY + 12 };
    const farAlly = { playerId: 'ally_far', x: awayX + 450, y: awayY + 450 };

    // Step 2: Summon Gate 2 -> warps self + nearby ally back to Gate 1, deals damage & lifesteals
    const step2 = runtime.executeSkill(
      skill,
      player,
      0,
      [m],
      chunks,
      null,
      fx,
      {},
      { partyMembers: [nearbyAlly, farAlly] }
    );
    assert.equal(step2.portalPhase, 'recalled');
    assert.equal(step2.cooldownOverride, skill.cooldown);
    assert.equal(runtime.hasActiveRecallPortal(skill.id), false);
    assert.ok(Math.hypot(player.x - spawn.x, player.y - spawn.y) < 1);
    assert.deepEqual(step2.teleportedPartyIds, ['ally_near']);
    assert.ok(Math.hypot(nearbyAlly.x - spawn.x, nearbyAlly.y - spawn.y) < 30);
    assert.ok(Math.hypot(farAlly.x - (awayX + 450), farAlly.y - (awayY + 450)) < 1);
    assert.ok(m.hp < 300, 'Recall rift burst should damage monsters');
    assert.ok(player.hp > 60, 'Recall rift should heal caster via lifesteal');
  }
});

test('Winter and Storm ice_wall skills erect solid barriers that block and chill monsters without trapping the player', () => {
  for (const wallSkillId of ['winter_ice_wall', 'storm_tempest_wall'] as const) {
    const chunks = new ChunkManager('winter', 202604);
    const spawn = chunks.getSpawnPoint();
    chunks.updateAroundPosition(spawn.x, spawn.y);

    const player = createPlayer(spawn);
    const runtime = new SkillRuntimePool();
    chunks.setDynamicObstaclesProvider((rect, out) =>
      runtime.queryDynamicObstacles(rect, out)
    );

    const skill = getSkillById(wallSkillId)!;
    const fx = new CombatFxPool();
    const monster = createMonsterInstance(
      'wall_mob',
      'frost_wolf',
      'low',
      'winter',
      spawn.x + 110,
      spawn.y
    );

    runtime.executeSkill(skill, player, 0, [monster], chunks, null, fx);
    const activeWalls = runtime.walls.filter((w) => w.active);
    assert.ok(activeWalls.length >= 3);

    // Dynamic obstacle collider exists at wall center for monsters/default checks
    const centerWall = activeWalls[Math.floor(activeWalls.length / 2)];
    assert.equal(
      hasCollisionAt(makeCenterHitbox(centerWall.x, centerWall.y, 16, 12), chunks, true),
      true
    );
    // Player movement ignores dynamic wall obstacles so player is never trapped
    assert.equal(
      hasCollisionAt(makeCenterHitbox(centerWall.x, centerWall.y, 16, 12), chunks, false),
      false
    );

    // Monster chasing toward player stops against the ice wall and gets chilled
    for (let i = 0; i < 30; i++) {
      runtime.update(0.04, player, [monster], chunks, fx);
      updateMonsters([monster], player, chunks, 0.04, {
        onMeleeStrike: () => {},
        onFireProjectile: () => {},
        onMonsterRemoved: () => {},
      });
    }
    assert.ok(monster.x > centerWall.x + 8, 'Monster should remain blocked on far side of ice wall');
    assert.ok(monster.slowTimer > 0 && monster.slowPct >= 0.5, 'Monster should be chilled by ice wall');
  }
});

test('seasonal skill kits strictly reflect their distinct combat identities', () => {
  const spring = getSkillsBySeason('spring');
  const summer = getSkillsBySeason('summer');
  const autumn = getSkillsBySeason('autumn');
  const winter = getSkillsBySeason('winter');
  const storm = getSkillsBySeason('storm');

  const avgDmg = (list: typeof spring) =>
    list.reduce((sum, s) => sum + s.effect.damageScale, 0) / list.length;

  // Summer is the main damage carry (highest average and peak damageScale among base seasons)
  assert.ok(avgDmg(summer) > avgDmg(spring));
  assert.ok(avgDmg(summer) > avgDmg(autumn));
  assert.ok(avgDmg(summer) > avgDmg(winter));

  // Spring specializes in support, healing, buffs & restraint
  assert.ok(spring.some((s) => (s.effect.healRatio ?? 0) > 0));
  assert.ok(spring.some((s) => (s.effect.speedBoostPct ?? 0) > 0));
  assert.ok(spring.some((s) => (s.effect.stunDuration ?? 0) > 0));

  // Autumn specializes in mobility, group portal_anchor & lifesteal
  assert.ok(autumn.some((s) => s.delivery === 'portal_anchor'));
  assert.ok(autumn.filter((s) => (s.effect.lifestealRatio ?? 0) > 0).length >= 3);
  assert.ok(autumn.some((s) => s.delivery === 'dash_strike' || s.delivery === 'blink_strike'));

  // Winter specializes in crowd control, slows, freezes & ice walls
  assert.ok(winter.some((s) => s.delivery === 'ice_wall'));
  assert.ok(winter.filter((s) => (s.effect.slowPct ?? 0) >= 0.5).length >= 5);

  // Storm is all-rounder across every mechanic
  assert.ok(storm.some((s) => s.delivery === 'portal_anchor'));
  assert.ok(storm.some((s) => s.delivery === 'ice_wall'));
  assert.ok(storm.some((s) => (s.effect.healRatio ?? 0) > 0));
  assert.ok(storm.some((s) => (s.effect.lifestealRatio ?? 0) > 0));
  assert.ok(storm.some((s) => (s.effect.stunDuration ?? 0) > 0));
});

test('upgrading existing skills reduces cooldown, widens range, boosts damage, and extends duration up to MAX_SKILL_RANK', () => {
  const baseSkill = getSkillById('summer_meteor_drop')!;
  const wallSkill = getSkillById('winter_ice_wall')!;
  const unlocked = [baseSkill.id, wallSkill.id];
  let skillLevels: Record<string, number> = {};

  // Cannot upgrade a locked skill
  const lockedRes = upgradeExistingSkill({
    skillId: 'spring_vital_bloom',
    unlockedSkills: unlocked,
    skillLevels,
  });
  assert.equal(lockedRes.ok, false);
  assert.equal(lockedRes.reason, 'not_unlocked');

  // Upgrade from Rank 1 -> 5 and check monotonic improvement
  let prevEff = getEffectiveSkillDefinition(baseSkill, 1);
  for (let expectedRank = 2; expectedRank <= MAX_SKILL_RANK; expectedRank++) {
    const preview = getSkillUpgradePreview(baseSkill, expectedRank - 1);
    assert.equal(preview.canUpgrade, true);
    assert.equal(preview.nextRank, expectedRank);

    const res = upgradeExistingSkill({
      skillId: baseSkill.id,
      unlockedSkills: unlocked,
      skillLevels,
    });
    assert.equal(res.ok, true);
    assert.equal(res.newRank, expectedRank);
    skillLevels = res.skillLevels;
    assert.equal(getSkillLevel(skillLevels, baseSkill.id), expectedRank);

    const nextEff = getEffectiveSkillDefinition(baseSkill, expectedRank);
    assert.ok(nextEff.cooldown < prevEff.cooldown, 'Cooldown must decrease per rank');
    assert.ok(nextEff.effect.range > prevEff.effect.range, 'Range must widen per rank');
    assert.ok((nextEff.effect.radius ?? 0) > (prevEff.effect.radius ?? 0), 'Radius must widen per rank');
    assert.ok(nextEff.effect.damageScale > prevEff.effect.damageScale, 'Damage must increase per rank');
    assert.ok((nextEff.effect.duration ?? 0) > (prevEff.effect.duration ?? 0), 'Duration must extend per rank');
    prevEff = nextEff;
  }

  // Attempting rank > MAX_SKILL_RANK is blocked cleanly
  const maxRes = upgradeExistingSkill({
    skillId: baseSkill.id,
    unlockedSkills: unlocked,
    skillLevels,
  });
  assert.equal(maxRes.ok, false);
  assert.equal(maxRes.reason, 'max_rank');

  // Runtime execution with skillLevel=4 reflects wider reach, higher damage, longer duration, and shorter cooldown
  const chunks = new ChunkManager('winter', 202604);
  const spawn = chunks.getSpawnPoint();
  chunks.updateAroundPosition(spawn.x, spawn.y);

  const player = createPlayer(spawn);
  const fx = new CombatFxPool();
  const rtRank1 = new SkillRuntimePool();
  const rtRank4 = new SkillRuntimePool();

  const iceNova = getSkillById('winter_ice_nova')!;
  const baseNova = getEffectiveSkillDefinition(iceNova, 1);
  const upgradedNova = getEffectiveSkillDefinition(iceNova, 4);

  // Target just outside Rank 1 radius (98px), well inside Rank 4 radius (~142px)
  const targetAt120 = createMonsterInstance('upg_m1', 'frost_wolf', 'low', 'winter', spawn.x + 120, spawn.y);
  targetAt120.hp = 500;
  targetAt120.maxHp = 500;
  const targetCopy = { ...targetAt120 };

  const resR1 = rtRank1.executeSkill(iceNova, player, 0, [targetAt120], chunks, null, fx, {}, { skillLevel: 1 });
  const resR4 = rtRank4.executeSkill(iceNova, player, 0, [targetCopy], chunks, null, fx, {}, { skillLevel: 4 });
  assert.equal(resR1.hitCount, 0);
  assert.equal(resR4.hitCount, 1);
  assert.ok(targetCopy.hp < 500);
  assert.ok(targetCopy.stunTimer > baseNova.effect.stunDuration!);

  // Upgraded ice wall lasts longer and gets extra segment
  rtRank1.executeSkill(wallSkill, player, 0, [], chunks, null, fx, {}, { skillLevel: 1 });
  rtRank4.executeSkill(wallSkill, player, 0, [], chunks, null, fx, {}, { skillLevel: 4 });
  const r1Walls = rtRank1.walls.filter((w) => w.active);
  const r4Walls = rtRank4.walls.filter((w) => w.active);
  assert.ok(r4Walls.length > r1Walls.length);
  assert.ok(r4Walls[0].life > r1Walls[0].life);

  // Cooldown map uses upgraded effective cooldown
  const cds = createCooldownMap();
  startSkillCooldown(cds, iceNova, undefined, upgradedNova.cooldown);
  assert.equal(getRemainingCooldown(cds, iceNova.id), upgradedNova.cooldown);
  assert.ok(upgradedNova.cooldown < iceNova.cooldown);
});


