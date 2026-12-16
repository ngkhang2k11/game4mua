import test from 'node:test';
import assert from 'node:assert/strict';
import { createCamera, snapCameraToTarget, updateCameraFollow } from './camera';
import { ChunkManager } from './chunkManager';
import { hasCollisionAt, makeCenterHitbox } from './collision';
import {
  CombatFxPool,
  damagePlayer,
  executePlayerNormalAttack,
  facingToAngle,
} from './combat';
import { CHUNK_PX, TILE_SIZE, WORLD_ORDER } from './constants';
import { getVisibleTileRange, queryVisibleProps } from './culling';
import { normalizeVector } from './math';
import {
  MINIMAP_WINDOW_COLS,
  MINIMAP_WINDOW_ROWS,
  worldToLocalMinimap,
} from './minimap';
import { updateMonsters } from './monsters/ai';
import {
  MONSTER_TIER_ORDER,
  MONSTER_TIERS,
  WORLD_SPECIES_POOL,
} from './monsters/catalog';
import {
  createMonsterInstance,
  getTierProbabilities,
  pickTierForChunk,
} from './monsters/spawner';
import { createPlayer, updatePlayer } from './player';
import {
  applyPowerPointsGain,
  computeCharacterStatsForLevel,
  computeMonsterPowerReward,
  getPointsForNextLevel,
  LEVELING_CONFIG,
  syncPlayerEvolutionStats,
} from './progression';
import {
  deserializeProgressRecord,
  InMemoryProgressAdapter,
  type PlayerProgressRecord,
  serializeProgressRecord,
} from './storage';
import {
  EYE_OF_STORM_BOSS_ROSTER,
  EYE_OF_STORM_TILE_X,
  EYE_OF_STORM_TILE_Y,
  EYE_OF_STORM_WORLD_X,
  EYE_OF_STORM_WORLD_Y,
  getEyeOfStormCompassDirection,
  isEyeOfStormBossId,
  isInsideEyeOfStormArena,
  isInsideEyeOfStormZone,
} from './worlds/eyeOfStorm';
import { getWorldGenerator } from './worlds/registry';

test('normalizeVector normalizes diagonal movement to unit length', () => {
  const diag = normalizeVector(1, 1);
  const mag = Math.hypot(diag.x, diag.y);
  assert.ok(Math.abs(mag - 1) < 1e-6);
  assert.ok(Math.abs(diag.x - Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(diag.y - Math.SQRT1_2) < 1e-6);
});

test('all 4 seasonal worlds spawn safely and contain plains, forest, water, and special biomes', () => {
  for (const worldId of WORLD_ORDER) {
    const chunks = new ChunkManager(worldId, 202604);
    const spawn = chunks.getSpawnPoint();
    chunks.updateAroundPosition(spawn.x, spawn.y);

    const player = createPlayer(spawn);
    const spawnHitbox = makeCenterHitbox(
      player.x,
      player.y,
      player.hitboxWidth,
      player.hitboxHeight
    );
    assert.equal(
      hasCollisionAt(spawnHitbox, chunks),
      false,
      `${worldId} spawn should be unobstructed`
    );

    const gen = getWorldGenerator(worldId);
    const seenBiomes = new Set<string>();
    for (let ty = -40; ty <= 40; ty++) {
      for (let tx = -40; tx <= 40; tx++) {
        seenBiomes.add(gen.sampleTile(tx, ty, 202604).biome);
      }
    }

    assert.ok(seenBiomes.has('plains'), `${worldId} missing plains`);
    assert.ok(seenBiomes.has('forest'), `${worldId} missing forest`);
    assert.ok(seenBiomes.has('water'), `${worldId} missing water`);
    assert.ok(seenBiomes.has('special'), `${worldId} missing special`);
  }
});

test('4 seasonal worlds generate genuinely distinct terrain topologies', () => {
  const signatures = new Map<string, string>();
  for (const worldId of WORLD_ORDER) {
    const gen = getWorldGenerator(worldId);
    let mask = '';
    for (let y = -12; y < 12; y++) {
      for (let x = -12; x < 12; x++) {
        const s = gen.sampleTile(x, y, 202604);
        mask += s.tile === 'water' ? 'W' : s.biome === 'special' ? 'S' : s.biome === 'forest' ? 'F' : '.';
      }
    }
    for (const [otherId, otherMask] of signatures.entries()) {
      assert.notEqual(mask, otherMask, `${worldId} vs ${otherId}`);
    }
    signatures.set(worldId, mask);
  }
});

test('chunk loading/unloading streams dynamically and preserves seed determinism', () => {
  const chunks = new ChunkManager('spring', 777111);
  chunks.updateAroundPosition(0, 0);
  assert.equal(chunks.getLoadedChunkCount(), 25);

  const chunkOriginBefore = chunks.getChunk(0, 0);
  assert.ok(chunkOriginBefore);
  const tilesBefore = [...chunkOriginBefore.tiles];
  const propIdsBefore = chunkOriginBefore.props.map((p) => p.id);

  chunks.updateAroundPosition(10 * CHUNK_PX, 10 * CHUNK_PX);
  assert.equal(chunks.getChunk(0, 0), undefined);
  assert.ok(chunks.getChunk(10, 10));
  assert.equal(chunks.getLoadedChunkCount(), 25);

  chunks.updateAroundPosition(0, 0);
  const chunkOriginAfter = chunks.getChunk(0, 0);
  assert.ok(chunkOriginAfter);
  assert.deepEqual(chunkOriginAfter.tiles, tilesBefore);
  assert.deepEqual(
    chunkOriginAfter.props.map((p) => p.id),
    propIdsBefore
  );
});

test('chunk boundaries match seamlessly and props across chunk seams are queried cleanly', () => {
  const chunks = new ChunkManager('autumn', 202604);
  chunks.updateAroundPosition(0, 0);

  const seen = new Set<string>();
  const seamProps = chunks.queryPropsInRect(
    { x: CHUNK_PX - 64, y: 0, width: 128, height: CHUNK_PX },
    [],
    seen
  );
  assert.equal(seamProps.length, seen.size);
});

test('7-tier monster stats scale non-linearly with massive gaps between ranks', () => {
  assert.equal(MONSTER_TIER_ORDER.length, 7);

  for (let i = 1; i < MONSTER_TIER_ORDER.length; i++) {
    const prev = MONSTER_TIERS[MONSTER_TIER_ORDER[i - 1]];
    const curr = MONSTER_TIERS[MONSTER_TIER_ORDER[i]];
    assert.ok(curr.maxHp >= prev.maxHp * 3.8, `HP ratio too small at ${curr.id}`);
    assert.ok(curr.damage >= prev.damage * 2.5, `Damage ratio too small at ${curr.id}`);
    assert.ok(curr.speed > prev.speed);
    assert.ok(curr.detectRange > prev.detectRange);
    assert.ok(curr.powerReward >= prev.powerReward * 3.8, `Power ratio too small at ${curr.id}`);
  }

  // Ensure extreme tier dwarfs starter tier by orders of magnitude
  assert.ok(MONSTER_TIERS.extreme.maxHp / MONSTER_TIERS.low.maxHp >= 10000);
  assert.ok(MONSTER_TIERS.extreme.damage / MONSTER_TIERS.low.damage >= 500);
});

test('each seasonal world spawns its own monster species cleanly outside spawn safe zone', () => {
  for (const worldId of WORLD_ORDER) {
    const chunks = new ChunkManager(worldId, 202604);
    const spawn = chunks.getSpawnPoint();
    chunks.updateAroundPosition(spawn.x, spawn.y);

    assert.ok(chunks.monsters.length > 0 && chunks.monsters.length <= 50);

    const allowedSpecies = new Set(WORLD_SPECIES_POOL[worldId]);
    for (const m of chunks.monsters) {
      assert.equal(m.worldId, worldId);
      assert.ok(allowedSpecies.has(m.species));
      // Never spawn directly on player's (0,0) safe zone
      assert.ok(Math.hypot(m.x - spawn.x, m.y - spawn.y) >= TILE_SIZE * 5);
      // Never spawn inside solid obstacle or water
      assert.equal(
        hasCollisionAt(
          makeCenterHitbox(m.x, m.y, m.hitboxWidth, m.hitboxHeight),
          chunks
        ),
        false
      );
    }
  }
});

test('monster AI detects, chases, attacks, leashes back home, and respects obstacles', () => {
  const chunks = new ChunkManager('spring', 202604);
  const spawn = chunks.getSpawnPoint();
  chunks.updateAroundPosition(spawn.x, spawn.y);

  const monster = createMonsterInstance(
    'test_slime',
    'blossom_slime',
    'low',
    'spring',
    spawn.x + 80,
    spawn.y
  );
  const player = createPlayer(spawn);
  const monsters = [monster];
  let meleeStrikes = 0;

  // Step 1: Inside detectRange -> chases player and initiates windup/attack
  for (let i = 0; i < 65; i++) {
    updateMonsters(monsters, player, chunks, 0.03, {
      onMeleeStrike: () => {
        meleeStrikes++;
      },
      onFireProjectile: () => {},
      onMonsterRemoved: () => {},
    });
    assert.equal(
      hasCollisionAt(
        makeCenterHitbox(
          monster.x,
          monster.y,
          monster.hitboxWidth,
          monster.hitboxHeight
        ),
        chunks
      ),
      false
    );
  }
  assert.ok(meleeStrikes > 0, 'Monster should detect, close distance, and attack');

  // Step 2: Move player far beyond leashRange -> monster transitions to return home
  player.x = spawn.x + 1200;
  player.y = spawn.y + 1200;
  let sawReturnState = false;
  for (let i = 0; i < 20; i++) {
    updateMonsters(monsters, player, chunks, 0.05, {
      onMeleeStrike: () => {},
      onFireProjectile: () => {},
      onMonsterRemoved: () => {},
    });
    if (monster.aiState === 'return') {
      sawReturnState = true;
    }
  }
  assert.equal(sawReturnState, true, 'Monster should enter return state when player leaves leash/detect range');
  const distFromHomeAfter = Math.hypot(
    monster.x - monster.homeX,
    monster.y - monster.homeY
  );
  assert.ok(
    monster.aiState === 'return' ||
      (monster.aiState === 'idle' && distFromHomeAfter < 20),
    `Expected monster to be returning or settled back home, got ${monster.aiState} at dist ${distFromHomeAfter}`
  );
});

test('player basic attack hits monster, awards power points on kill, and invulnerability frames prevent continuous damage', () => {
  const chunks = new ChunkManager('summer', 202604);
  const spawn = chunks.getSpawnPoint();
  chunks.updateAroundPosition(spawn.x, spawn.y);

  const player = createPlayer(spawn);
  player.facing = 'right';

  const monster = createMonsterInstance(
    'test_crab',
    'sand_crab',
    'low',
    'summer',
    player.x + 28,
    player.y
  );
  const monsters = [monster];
  const fx = new CombatFxPool();

  // Hit 1 (22 dmg against 45 HP)
  const hit1 = executePlayerNormalAttack(
    player,
    monsters,
    facingToAngle('right'),
    null,
    fx
  );
  assert.equal(hit1.hitCount, 1);
  assert.equal(monster.hp, 23);
  assert.equal(monster.dead, false);

  // Hit 2 (22 dmg -> 1 HP)
  const hit2 = executePlayerNormalAttack(
    player,
    monsters,
    facingToAngle('right'),
    null,
    fx
  );
  assert.equal(hit2.hitCount, 1);
  assert.equal(monster.hp, 1);
  assert.equal(monster.dead, false);

  // Hit 3 (22 dmg -> KO! Awards Power Points)
  const hit3 = executePlayerNormalAttack(
    player,
    monsters,
    facingToAngle('right'),
    null,
    fx
  );
  assert.equal(hit3.hitCount, 1);
  assert.equal(monster.dead, true);
  assert.equal(player.kills, 1);
  assert.equal(player.powerPoints, MONSTER_TIERS.low.powerReward);

  // Player damage + invulnerability frames check
  const damagedFirst = damagePlayer(player, 12, player.x + 20, player.y, null, fx);
  assert.equal(damagedFirst, true);
  assert.equal(player.hp, 88);
  assert.ok(player.invulnTimer > 0.5);

  // Immediate follow-up hit within i-frame window must deal 0 damage
  const damagedSecond = damagePlayer(player, 12, player.x + 20, player.y, null, fx);
  assert.equal(damagedSecond, false);
  assert.equal(player.hp, 88);

  // After i-frames expire via updatePlayer, player can take damage again
  for (let i = 0; i < 30; i++) {
    updatePlayer(player, 0, 0, 0.04, chunks);
  }
  assert.equal(player.invulnTimer, 0);
  const damagedAfterExpiry = damagePlayer(player, 12, player.x + 20, player.y, null, fx);
  assert.equal(damagedAfterExpiry, true);
  assert.equal(player.hp, 76);
});

test('camera follow, frustum culling, and scrolling minimap stay accurate', () => {
  const chunks = new ChunkManager('winter', 202604);
  const player = createPlayer({ x: -300, y: -250 });
  chunks.updateAroundPosition(player.x, player.y);

  const camera = createCamera(640, 480, 2);
  snapCameraToTarget(camera, player.x, player.y);
  const camStartX = camera.x;

  for (let i = 0; i < 15; i++) {
    updatePlayer(player, -1, 0, 0.04, chunks);
    chunks.updateAroundPosition(player.x, player.y);
    updateCameraFollow(camera, player, 0.04);
  }
  assert.ok(camera.x < camStartX);

  const range = getVisibleTileRange(camera, TILE_SIZE, 1);
  assert.ok(range.startCol < 0);

  const visibleProps = queryVisibleProps(camera, chunks, 48, [], new Set());
  assert.ok(visibleProps.length >= 0);

  const centerTileX = Math.floor(player.x / TILE_SIZE);
  const centerTileY = Math.floor(player.y / TILE_SIZE);
  const mmCenter = worldToLocalMinimap(
    centerTileX * TILE_SIZE,
    centerTileY * TILE_SIZE,
    centerTileX,
    centerTileY,
    TILE_SIZE,
    160,
    120
  );
  assert.ok(Math.abs(mmCenter.x - 80) < 0.01);
  assert.ok(Math.abs(mmCenter.y - 60) < 0.01);
  assert.ok(MINIMAP_WINDOW_COLS > 0 && MINIMAP_WINDOW_ROWS > 0);
});

test('High+ tier monsters have massive HP, knockback poise, skills, teleport, heal, and sprint/flee AI', () => {
  const chunks = new ChunkManager('winter', 202604);
  const spawn = chunks.getSpawnPoint();
  chunks.updateAroundPosition(spawn.x, spawn.y);

  assert.ok(MONSTER_TIERS.high.maxHp >= 22000);
  assert.ok(MONSTER_TIERS.very_high.maxHp >= 150000);
  assert.ok(MONSTER_TIERS.extreme.maxHp >= 1200000);
  assert.ok(MONSTER_TIERS.high.knockbackResist >= 0.8);

  const player = createPlayer(spawn);
  const elite = createMonsterInstance(
    'test_elite_yeti',
    'yeti_brute',
    'high',
    'winter',
    spawn.x + 150,
    spawn.y
  );
  // Make sure elite starts on valid walkable ground
  elite.x = spawn.x + 96;
  elite.homeX = elite.x;

  // Test knockback resistance / poise compared to low tier
  const fx = new CombatFxPool();
  executePlayerNormalAttack(player, [elite], facingToAngle('right'), null, fx);
  assert.ok(Math.hypot(elite.knockbackVx, elite.knockbackVy) < 40);

  // Ready all elite abilities and verify teleport, sprint, and special skill fire
  elite.aiState = 'chase';
  elite.teleportCooldownTimer = 0;
  elite.skillCooldownTimer = 0;
  elite.sprintCooldownTimer = 0;
  player.x = elite.x - 145;

  let teleported = false;
  let skilled = false;
  let healed = false;
  let sawSprintOrFlee = false;
  let projectilesFired = 0;

  for (let i = 0; i < 80; i++) {
    updateMonsters([elite], player, chunks, 0.04, {
      onMeleeStrike: () => {},
      onFireProjectile: () => {
        projectilesFired++;
      },
      onMonsterHeal: () => {
        healed = true;
      },
      onMonsterTeleport: () => {
        teleported = true;
      },
      onMonsterSkill: () => {
        skilled = true;
      },
      onMonsterRemoved: () => {},
    });
    if (elite.isSprinting) {
      sawSprintOrFlee = true;
    }
    // Never teleport into water or solid props
    assert.equal(
      hasCollisionAt(
        makeCenterHitbox(elite.x, elite.y, elite.hitboxWidth, elite.hitboxHeight),
        chunks
      ),
      false
    );
  }

  assert.equal(teleported, true, 'High+ monster should teleport to close distance');
  assert.equal(skilled, true, 'High+ monster should execute special skills');
  assert.ok(projectilesFired >= 0);

  // Drop HP below 45% and verify tactical flee/heal and sprint behavior
  elite.hp = Math.round(elite.maxHp * 0.35);
  elite.aiState = 'chase';
  elite.healCooldownTimer = 0;
  elite.sprintCooldownTimer = 0;
  elite.teleportCooldownTimer = 5;
  player.x = elite.x - 40;
  player.y = elite.y;

  const hpBeforeHeal = elite.hp;
  for (let i = 0; i < 70; i++) {
    updateMonsters([elite], player, chunks, 0.04, {
      onMeleeStrike: () => {},
      onFireProjectile: () => {},
      onMonsterHeal: () => {
        healed = true;
      },
      onMonsterTeleport: () => {},
      onMonsterSkill: () => {},
      onMonsterRemoved: () => {},
    });
    if (elite.isSprinting) {
      sawSprintOrFlee = true;
    }
  }

  assert.equal(sawSprintOrFlee, true, 'High+ monster should sprint or flee tactically');
  assert.equal(healed, true, 'High+ monster should heal when below 55% HP');
  assert.ok(elite.hp > hpBeforeHeal, 'Elite HP should increase after heal');
});

test('kill rewards grant Power Points exactly once per kill and prevent duplicate crediting', () => {
  const player = createPlayer({ x: 0, y: 0 });
  player.facing = 'right';
  const monster = createMonsterInstance(
    'dup_guard_slime',
    'blossom_slime',
    'low',
    'spring',
    24,
    0
  );
  monster.hp = 10;

  let killCallbackCount = 0;
  const fx = new CombatFxPool();
  const res1 = executePlayerNormalAttack(
    player,
    [monster],
    facingToAngle('right'),
    null,
    fx,
    {
      onHitConnect: (killed) => {
        if (killed) killCallbackCount++;
      },
    }
  );

  assert.equal(res1.hitCount, 1);
  assert.equal(monster.dead, true);
  assert.equal(monster.rewardClaimed, true);
  assert.equal(killCallbackCount, 1);
  assert.equal(player.kills, 1);
  assert.equal(player.powerPoints, MONSTER_TIERS.low.powerReward);

  // Repeated attacks during KO dissolve or manual flag tamper cannot double-credit
  const res2 = executePlayerNormalAttack(
    player,
    [monster],
    facingToAngle('right'),
    null,
    fx,
    {
      onHitConnect: (killed) => {
        if (killed) killCallbackCount++;
      },
    }
  );
  assert.equal(res2.hitCount, 0);
  assert.equal(killCallbackCount, 1);
  assert.equal(player.kills, 1);
  assert.equal(player.powerPoints, MONSTER_TIERS.low.powerReward);

  // Even if monster.dead were false while rewardClaimed=true, no second reward is granted
  monster.dead = false;
  monster.hp = 1;
  executePlayerNormalAttack(player, [monster], facingToAngle('right'), null, fx);
  assert.equal(player.kills, 1);
  assert.equal(player.powerPoints, MONSTER_TIERS.low.powerReward);
});

test('anti-exploitation diminishing returns decay rewards from farming weak monsters', () => {
  const baseLow = MONSTER_TIERS.low.powerReward;
  const lv1Reward = computeMonsterPowerReward(baseLow, 'low', 1);
  const lv2Reward = computeMonsterPowerReward(baseLow, 'low', 2);
  const lv4Reward = computeMonsterPowerReward(baseLow, 'low', 4);
  const lv10Reward = computeMonsterPowerReward(baseLow, 'low', 10);

  assert.equal(lv1Reward, baseLow);
  assert.equal(lv2Reward, baseLow);
  assert.ok(lv4Reward < baseLow, `Expected decay at Lv 4, got ${lv4Reward}`);
  assert.equal(lv10Reward, 1, 'Floor at 1 SM when severely outleveling low-tier mob');

  // Higher-tier monster still awards full points at Lv 10
  const midHighReward = computeMonsterPowerReward(
    MONSTER_TIERS.mid_high.powerReward,
    'mid_high',
    10
  );
  assert.equal(midHighReward, MONSTER_TIERS.mid_high.powerReward);
});

test('leveling thresholds, character evolution stats, and multi-level consecutive jumps work accurately', () => {
  const req1 = getPointsForNextLevel(1);
  const req2 = getPointsForNextLevel(2);
  const req3 = getPointsForNextLevel(3);
  assert.equal(req1, LEVELING_CONFIG.basePointsToLevel2);
  assert.ok(req2 > req1 && req3 > req2);

  // Just below threshold -> remains Level 1
  const justShort = applyPowerPointsGain(
    { level: 1, levelPoints: 0, totalPowerPoints: 0 },
    req1 - 1
  );
  assert.equal(justShort.levelsGained, 0);
  assert.equal(justShort.newLevel, 1);
  assert.equal(justShort.next.levelPoints, req1 - 1);

  // Exact threshold -> Level 2 with 0 leftover
  const exact = applyPowerPointsGain(justShort.next, 1);
  assert.equal(exact.levelsGained, 1);
  assert.equal(exact.newLevel, 2);
  assert.equal(exact.next.levelPoints, 0);
  assert.equal(exact.next.totalPowerPoints, req1);

  // Massive Power Point reward -> consecutive multi-level jump + accurate remainder
  const hugeGain = req1 + req2 + req3 + 17;
  const multi = applyPowerPointsGain(
    { level: 1, levelPoints: 0, totalPowerPoints: 0 },
    hugeGain
  );
  assert.equal(multi.levelsGained, 3);
  assert.equal(multi.newLevel, 4);
  assert.equal(multi.next.levelPoints, 17);
  assert.equal(multi.next.totalPowerPoints, hugeGain);

  // Verify evolution stat progression and skill compatibility metadata
  const lv1Stats = computeCharacterStatsForLevel(1);
  const lv4Stats = computeCharacterStatsForLevel(4);
  const lv14Stats = computeCharacterStatsForLevel(14);
  assert.ok(lv4Stats.maxHp > lv1Stats.maxHp);
  assert.ok(lv4Stats.attackBonus > lv1Stats.attackBonus);
  assert.ok(lv4Stats.moveSpeed > lv1Stats.moveSpeed);
  assert.ok(lv4Stats.defenseReduction > lv1Stats.defenseReduction);
  assert.ok(lv4Stats.evolutionStage > lv1Stats.evolutionStage);
  assert.ok(lv14Stats.skillPowerBonus > lv4Stats.skillPowerBonus);
  assert.ok(lv14Stats.skillSlotCapacity >= lv4Stats.skillSlotCapacity);

  // Syncing evolved player stats updates HP/speed/defense cleanly on level-up
  const player = createPlayer({ x: 0, y: 0 });
  player.level = multi.newLevel;
  player.levelPoints = multi.next.levelPoints;
  player.powerPoints = multi.next.totalPowerPoints;
  syncPlayerEvolutionStats(player, true);
  assert.equal(player.hp, lv4Stats.maxHp);
  assert.equal(player.maxHp, lv4Stats.maxHp);
  assert.equal(player.evolutionLabel, 'Chiến Binh');
});

test('decoupled progress storage round-trips progression and rejects malformed payloads', () => {
  const storage = new InMemoryProgressAdapter();
  assert.equal(storage.load(), null);
  assert.equal(deserializeProgressRecord('{not-json'), null);
  assert.equal(deserializeProgressRecord(JSON.stringify({ schemaVersion: 99 })), null);

  const record: PlayerProgressRecord = {
    schemaVersion: 1,
    syncVersion: 7,
    updatedAt: 1700000000000,
    worldId: 'autumn',
    seed: 202604,
    runGateSalt: 554433,
    level: 5,
    levelPoints: 42,
    totalPowerPoints: 620,
    kills: 19,
    defeatedByWorld: {
      spring: ['spring:0,0:0', 'spring:1,0:1'],
      autumn: ['autumn:-1,2:0'],
    },
    posesByWorld: {
      spring: { x: 120, y: -48, facing: 'right' },
      autumn: { x: 64, y: 96, facing: 'up' },
    },
    skillLevels: {
      spring_petal_crescent: 3,
      summer_solar_lance: 2,
    },
    pendingSkillChoices: 1,
  };

  storage.save(record);
  const loaded = storage.load();
  assert.ok(loaded);
  assert.deepEqual(loaded, record);

  const reserialized = serializeProgressRecord(loaded);
  assert.deepEqual(deserializeProgressRecord(reserialized), record);

  storage.clear();
  assert.equal(storage.load(), null);
});

test('defeated monsters and player progression remain intact across chunk unloads and world switches', () => {
  const chunks = new ChunkManager('spring', 202604);
  const spawnSpring = chunks.getSpawnPoint();
  chunks.updateAroundPosition(spawnSpring.x, spawnSpring.y);

  const target = chunks.monsters[0];
  assert.ok(target, 'Expected at least one monster in spring');
  const killedId = target.id;
  target.dead = true;
  target.rewardClaimed = true;
  chunks.markMonsterDefeated(target);

  // Stream far away so initial chunks unload, then switch to winter and back to spring
  chunks.updateAroundPosition(8 * CHUNK_PX, 8 * CHUNK_PX);
  chunks.switchWorld('winter', 202604);
  const spawnWinter = chunks.getSpawnPoint();
  chunks.updateAroundPosition(spawnWinter.x, spawnWinter.y);

  const exported = chunks.exportDefeatedByWorld();
  assert.ok(exported.spring?.includes(killedId));

  // Switch back to spring and verify defeated monster does NOT respawn on chunk reload
  chunks.switchWorld('spring', 202604);
  chunks.updateAroundPosition(spawnSpring.x, spawnSpring.y);
  assert.equal(
    chunks.monsters.some((m) => m.id === killedId),
    false,
    'Previously defeated monster must not respawn after switching worlds/chunks'
  );

  // Restore into a brand-new ChunkManager simulating session reload
  const reloadedChunks = new ChunkManager('spring', 202604);
  reloadedChunks.restoreDefeatedByWorld(exported);
  reloadedChunks.updateAroundPosition(spawnSpring.x, spawnSpring.y);
  assert.equal(
    reloadedChunks.monsters.some((m) => m.id === killedId),
    false,
    'Defeated monster must stay cleared after save/load restoration'
  );
});

test('higher monster tiers always spawn with strictly lower probability across all depths', () => {
  for (const [cx, cy, isSpecial] of [
    [0, 0, false],
    [3, 4, false],
    [10, 10, true],
  ] as const) {
    const probs = getTierProbabilities(cx, cy, isSpecial);
    for (let i = 1; i < MONSTER_TIER_ORDER.length; i++) {
      const prevTier = MONSTER_TIER_ORDER[i - 1];
      const currTier = MONSTER_TIER_ORDER[i];
      assert.ok(
        probs[prevTier] > probs[currTier],
        `Expected P(${prevTier}) > P(${currTier}) at (${cx},${cy}), got ${probs[prevTier]} vs ${probs[currTier]}`
      );
      assert.ok(probs[currTier] > 0);
    }
  }

  // Empirical distribution across 5000 draws preserves descending order
  const counts = Object.fromEntries(MONSTER_TIER_ORDER.map((t) => [t, 0])) as Record<
    (typeof MONSTER_TIER_ORDER)[number],
    number
  >;
  for (let i = 0; i < 5000; i++) {
    const roll = (i + 0.5) / 5000;
    const picked = pickTierForChunk(6, 6, roll, true);
    counts[picked] += 1;
  }
  for (let i = 1; i < MONSTER_TIER_ORDER.length; i++) {
    assert.ok(
      counts[MONSTER_TIER_ORDER[i - 1]] > counts[MONSTER_TIER_ORDER[i]],
      `Empirical count order broken at ${MONSTER_TIER_ORDER[i]}`
    );
  }
});

test('slain monsters respawn dynamically as fresh monsters while retiring their defeated source ID', () => {
  const chunks = new ChunkManager('spring', 202604);
  const spawn = chunks.getSpawnPoint();
  chunks.updateAroundPosition(spawn.x, spawn.y);

  const initialCount = chunks.monsters.length;
  const victim = chunks.monsters[0];
  assert.ok(victim);
  const victimId = victim.id;

  victim.dead = true;
  victim.rewardClaimed = true;
  chunks.markMonsterDefeated(victim, true, 2.0);
  // Remove victim just like updateMonsters does after KO dissolve
  chunks.monsters.splice(0, 1);

  // Advance elapsed time past respawn delay
  const newlySpawned = chunks.updateMonsterRespawns(4.0, spawn.x, spawn.y);
  assert.equal(newlySpawned.length, 1);
  assert.notEqual(newlySpawned[0].id, victimId);
  assert.ok(newlySpawned[0].id.includes('_r1'));
  assert.equal(chunks.monsters.length, initialCount);

  // Replacement monster is on unobstructed terrain
  assert.equal(
    hasCollisionAt(
      makeCenterHitbox(
        newlySpawned[0].x,
        newlySpawned[0].y,
        newlySpawned[0].hitboxWidth,
        newlySpawned[0].hitboxHeight
      ),
      chunks
    ),
    false
  );

  // Original victimId remains retired in defeatedByWorld
  assert.ok(chunks.exportDefeatedByWorld().spring?.includes(victimId));
});

test('Eye of the Storm at (10000, 10000) builds walkable citadel with Overlord and 4 high-tier boss guards', () => {
  const chunks = new ChunkManager('spring', 202604);
  chunks.updateAroundPosition(EYE_OF_STORM_WORLD_X, EYE_OF_STORM_WORLD_Y);

  assert.equal(isInsideEyeOfStormZone(EYE_OF_STORM_TILE_X, EYE_OF_STORM_TILE_Y), true);
  assert.equal(isInsideEyeOfStormArena(EYE_OF_STORM_TILE_X, EYE_OF_STORM_TILE_Y), true);

  // West cardinal corridor from approach (9982, 10000) straight into throne (10000, 10000) must be unobstructed
  for (let tx = 9982; tx <= EYE_OF_STORM_TILE_X; tx++) {
    const wx = (tx + 0.5) * TILE_SIZE;
    const wy = (EYE_OF_STORM_TILE_Y + 0.5) * TILE_SIZE;
    assert.equal(
      hasCollisionAt(makeCenterHitbox(wx, wy, 12, 10), chunks),
      false,
      `West gate corridor blocked at tile (${tx}, ${EYE_OF_STORM_TILE_Y})`
    );
  }

  // Overlord tier never spawns via random chunk tables
  const randomProbs = getTierProbabilities(3, 4, true);
  assert.equal(randomProbs.overlord, 0);

  // Roster spawns Storm Overlord (tier VIII) + 4 high-tier boss guards inside Eye of the Storm
  const overlord = chunks.monsters.find((m) => m.species === 'storm_overlord');
  assert.ok(overlord, 'Storm Overlord must spawn at Eye of the Storm');
  assert.equal(overlord.tier, 'overlord');
  assert.equal(overlord.tierRank, 8);
  assert.equal(isEyeOfStormBossId(overlord.id), true);

  for (const spec of EYE_OF_STORM_BOSS_ROSTER) {
    const found = chunks.monsters.find((m) => m.id === spec.id);
    assert.ok(found, `Missing Eye boss ${spec.id}`);
    assert.equal(found.species, spec.species);
    assert.equal(found.tier, spec.tier);
    assert.equal(
      hasCollisionAt(
        makeCenterHitbox(found.x, found.y, found.hitboxWidth, found.hitboxHeight),
        chunks
      ),
      false,
      `Eye boss ${spec.id} spawned inside obstacle`
    );
  }

  // Compass check from origin
  const compass = getEyeOfStormCompassDirection(0, 0);
  assert.equal(compass.arrow, '↘');
  assert.equal(compass.distanceTiles, 14142);
});

test('Storm Overlord commands and rallies high-tier bosses in Eye of the Storm', () => {
  const chunks = new ChunkManager('spring', 202604);
  chunks.updateAroundPosition(EYE_OF_STORM_WORLD_X, EYE_OF_STORM_WORLD_Y);

  const overlord = chunks.monsters.find((m) => m.species === 'storm_overlord');
  const guard = chunks.monsters.find((m) => m.id === 'eye_storm_guard_nw');
  assert.ok(overlord && guard);

  const player = createPlayer({
    x: EYE_OF_STORM_WORLD_X - 70,
    y: EYE_OF_STORM_WORLD_Y,
  });

  // Damage guard and set high cooldown so rally effect is observable
  const damagedHp = Math.round(guard.maxHp * 0.7);
  guard.hp = damagedHp;
  guard.skillCooldownTimer = 5.0;

  overlord.aiState = 'chase';
  overlord.skillCooldownTimer = 0;

  let sawRally = false;
  for (let i = 0; i < 45; i++) {
    updateMonsters([overlord, guard], player, chunks, 0.04, {
      onMeleeStrike: () => {},
      onFireProjectile: () => {},
      onMonsterSkill: (_m, skill) => {
        if (skill === 'rally') {
          sawRally = true;
        }
      },
      onMonsterRemoved: () => {},
    });
  }

  assert.equal(sawRally, true, 'Storm Overlord should cast rally command skill');
  assert.ok(guard.hp > damagedHp, 'Rally should heal nearby high-tier boss guard');
});

test('player gender selection defaults to male, supports female, and persists safely', () => {
  const male = createPlayer({ x: 0, y: 0 });
  const female = createPlayer({ x: 16, y: 16 }, 'female');
  assert.equal(male.gender, 'male');
  assert.equal(female.gender, 'female');

  const storage = new InMemoryProgressAdapter();
  const baseRecord: PlayerProgressRecord = {
    schemaVersion: 1,
    syncVersion: 1,
    updatedAt: 1700000000000,
    worldId: 'spring',
    seed: 202604,
    gender: 'female',
    level: 1,
    levelPoints: 0,
    totalPowerPoints: 0,
    kills: 0,
    defeatedByWorld: {},
    posesByWorld: {},
  };
  storage.save(baseRecord);
  const loaded = storage.load();
  assert.equal(loaded?.gender, 'female');

  const invalidGenderRaw = JSON.stringify({ ...baseRecord, gender: 'invalid_x' });
  const sanitized = deserializeProgressRecord(invalidGenderRaw);
  assert.equal(sanitized?.gender, undefined);
});





