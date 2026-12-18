import { describe, expect, it } from 'vitest';
import { GameEngine, SKI_FINISH_Y, createEmptyInput } from '../src/game/engine';
import { fuseRoms, getTotalCombinationCount } from '../src/game/fusion';
import { GAME_ROMS } from '../src/game/gameRoms';
import { MAPS } from '../src/game/maps';
import {
  RUN_MODES,
  RUN_MONSTER_TYPES,
  RUN_STAGES,
  damageRunMonster,
  tryCloneRunMonster,
} from '../src/game/modes/runMode';
import { bfsDistanceCells } from '../src/game/modes/shared';
import { ROM_MODULES } from '../src/game/roms';
import {
  FIXED_DT,
  GameRomId,
  MAX_BLOCKS_PER_PLAYER,
  MAX_BOMBS_PER_PLAYER,
  MAX_BULLETS_TOTAL,
  MAX_PARTICLES_TOTAL,
  MAX_RUN_MONSTER_CLONES,
  MAX_TRAPS_PER_PLAYER,
  RomId,
  SERVER_DT,
} from '../src/game/types';

function getAll465RulePairs(): [RomId, RomId][] {
  const pairs: [RomId, RomId][] = [];
  for (let i = 0; i < ROM_MODULES.length; i++) {
    for (let j = i; j < ROM_MODULES.length; j++) {
      pairs.push([ROM_MODULES[i].id, ROM_MODULES[j].id]);
    }
  }
  return pairs;
}

describe('ROM MIX v2.1 - 50 GAME x 30 RULE (23,250 Combinations) & Multi-Genre Verification', () => {
  const rulePairs = getAll465RulePairs();

  it('registers 50 GAME ROMs, 30 RULE ROMs, and 23,250 unordered combinations', () => {
    expect(GAME_ROMS.length).toBe(50);
    expect(ROM_MODULES.length).toBe(30);
    expect(rulePairs.length).toBe(465);
    expect(getTotalCombinationCount()).toBe(23250);
  });

  it('verifies order-independence and dynamic adaptation across all 23,250 GAME x RULE combinations', () => {
    for (const game of GAME_ROMS) {
      for (const [r1, r2] of rulePairs) {
        const fusedAB = fuseRoms(r1, r2, [], game.id);
        const fusedBA = fuseRoms(r2, r1, [], game.id);
        expect(fusedAB.gameRomId).toBe(game.id);
        expect(fusedAB.canonicalPair).toEqual(fusedBA.canonicalPair);
        expect(fusedAB.activeRomIds).toEqual(fusedBA.activeRomIds);
        expect(fusedAB.actions).toEqual(fusedBA.actions);
        expect(fusedAB.victoryMode).toBe(fusedBA.victoryMode);
        expect(fusedAB.generatedTitle.length).toBeGreaterThan(0);
        expect(fusedAB.victoryDescription.length).toBeGreaterThan(0);
        expect(fusedAB.ruleAdaptations?.length ?? 0).toBeGreaterThan(0);
        expect(new Set(fusedAB.activeRomIds).size).toBe(fusedAB.activeRomIds.length);
        expect(new Set(fusedAB.actions).size).toBe(fusedAB.actions.length);
      }
    }
  });

  it('simulates all 50 GAME ROMs cleanly across initialization, active ticks, time-up victory, and round reset', () => {
    const samplePairs: [RomId, RomId][] = [
      ['ROM_001', 'ROM_005'],
      ['ROM_003', 'ROM_006'],
      ['ROM_004', 'ROM_015'],
      ['ROM_009', 'ROM_016'],
      ['ROM_021', 'ROM_026'],
      ['ROM_020', 'ROM_020'],
    ];

    for (const game of GAME_ROMS) {
      for (const [r1, r2] of samplePairs) {
        const engine = new GameEngine({
          gameRomId: game.id,
          mapId: 'CLASSIC_ARENA',
          slot1: r1,
          slot2: r2,
          seed: 42 + game.num,
        });

        for (let frame = 0; frame < 18; frame++) {
          const inp0 = {
            ...createEmptyInput(frame),
            right: frame % 6 < 3,
            left: frame % 6 >= 3,
            up: frame % 5 === 1,
            down: frame % 7 === 2,
            a: frame % 4 === 1,
            b: frame % 5 === 2,
            select: frame % 8 === 4,
          };
          const inp1 = {
            ...createEmptyInput(frame),
            left: frame % 6 < 3,
            right: frame % 6 >= 3,
            up: frame % 4 === 2,
            down: frame % 6 === 3,
            a: frame % 5 === 1,
            b: frame % 4 === 3,
            select: frame % 9 === 3,
          };
          engine.step([inp0, inp1], SERVER_DT);

          expect(engine.bullets.length).toBeLessThanOrEqual(MAX_BULLETS_TOTAL);
          expect(engine.bombs.filter((b) => b.ownerId === 0).length).toBeLessThanOrEqual(MAX_BOMBS_PER_PLAYER);
          expect(engine.bombs.filter((b) => b.ownerId === 1).length).toBeLessThanOrEqual(MAX_BOMBS_PER_PLAYER);
          expect(engine.blocks.filter((b) => b.ownerId === 0).length).toBeLessThanOrEqual(MAX_BLOCKS_PER_PLAYER);
          expect(engine.blocks.filter((b) => b.ownerId === 1).length).toBeLessThanOrEqual(MAX_BLOCKS_PER_PLAYER);
          expect(engine.traps.filter((t) => t.ownerId === 0).length).toBeLessThanOrEqual(MAX_TRAPS_PER_PLAYER);
          expect(engine.traps.filter((t) => t.ownerId === 1).length).toBeLessThanOrEqual(MAX_TRAPS_PER_PLAYER);
          expect(engine.particles.length).toBeLessThanOrEqual(MAX_PARTICLES_TOTAL);

          for (const p of engine.players) {
            expect(Number.isFinite(p.x)).toBe(true);
            expect(Number.isFinite(p.y)).toBe(true);
            expect(Number.isFinite(p.vx)).toBe(true);
            expect(Number.isFinite(p.vy)).toBe(true);
          }
        }

        engine.roundTimeLeft = 0;
        engine.step([createEmptyInput(19), createEmptyInput(19)], SERVER_DT);
        expect(engine.roundWinner).not.toBeNull();

        engine.resetForNextRound();
        expect(engine.bullets.length).toBe(0);
        expect(engine.bombs.length).toBe(0);
        expect(engine.blocks.length).toBe(0);
        expect(engine.traps.length).toBe(0);
        expect(engine.portals.length).toBe(0);
        expect(engine.clones.length).toBe(0);
        expect(engine.roundWinner).toBeNull();
      }
    }
  }, 30000);

  it('verifies all 12 special fusion headlines and distinct mechanics', () => {
    const specialCombos: [GameRomId, RomId, RomId, string][] = [
      ['GAME_050', 'ROM_001', 'ROM_005', 'BULLET ESCAPE'],
      ['GAME_050', 'ROM_009', 'ROM_016', 'BETRAYAL RUN'],
      ['GAME_050', 'ROM_010', 'ROM_019', 'MONSTER PANIC'],
      ['GAME_037', 'ROM_001', 'ROM_008', 'BUTTON SNIPER'],
      ['GAME_049', 'ROM_004', 'ROM_015', 'DESTRUCTION TOWER'],
      ['GAME_020', 'ROM_001', 'ROM_021', 'BULLET DELIVERY'],
      ['GAME_038', 'ROM_003', 'ROM_004', 'EXPLOSION SLEEP'],
      ['GAME_012', 'ROM_005', 'ROM_006', 'REFLECT GOLF'],
      ['GAME_045', 'ROM_001', 'ROM_017', 'PAINT WAR'],
      ['GAME_024', 'ROM_026', 'ROM_030', 'FACTORY INFLATION'],
      ['GAME_043', 'ROM_023', 'ROM_024', 'CAT CHAOS'],
      ['GAME_048', 'ROM_009', 'ROM_016', 'RAILWAY REVOLUTION'],
    ];

    for (const [gid, r1, r2, expectedTitle] of specialCombos) {
      const fused = fuseRoms(r1, r2, [], gid);
      expect(fused.generatedTitle).toBe(expectedTitle);
      const eng = new GameEngine({
        gameRomId: gid,
        mapId: 'CLASSIC_ARENA',
        slot1: r1,
        slot2: r2,
        seed: 99,
      });
      for (let f = 0; f < 10; f++) {
        eng.step(
          [
            { ...createEmptyInput(f), right: true, a: f % 3 === 0, b: f % 4 === 0 },
            { ...createEmptyInput(f), left: true, a: f % 2 === 0, b: f % 5 === 0 },
          ],
          FIXED_DT
        );
      }
      expect(eng.getSnapshot().rules.generatedTitle).toBe(expectedTitle);
    }
  });

  it('verifies GAME_050 (RUN) 7 stages reachability, 5 monsters, 6 modes, clone cap <= 3, kill heal/buff, and escape victory', () => {
    // 1. All 7 stages guarantee BFS reachability to key and exit
    for (const stageId of RUN_STAGES) {
      const eng = new GameEngine({
        gameRomId: 'GAME_050',
        mapId: 'CLASSIC_ARENA',
        slot1: 'ROM_001',
        slot2: 'ROM_005',
        runStageId: stageId,
        seed: 303,
      });
      expect(eng.mazeGrid).toBeDefined();
      expect(eng.mazeExit).toBeDefined();
      expect(eng.modeData.runKeyPos).toBeDefined();
      const ec = Math.floor(eng.mazeExit!.x / 8);
      const er = Math.floor(eng.mazeExit!.y / 8);
      const kc = Math.floor(eng.modeData.runKeyPos!.x / 8);
      const kr = Math.floor(eng.modeData.runKeyPos!.y / 8);
      expect(bfsDistanceCells(eng.mazeGrid!, 1, 1, kc, kr, false)).toBeLessThan(9999);
      expect(bfsDistanceCells(eng.mazeGrid!, 1, 1, ec, er, false)).toBeLessThan(9999);
    }

    // 2. All 5 monster types + 6 modes initialize and step cleanly
    for (const monsterType of RUN_MONSTER_TYPES) {
      for (const runMode of RUN_MODES) {
        const eng = new GameEngine({
          gameRomId: 'GAME_050',
          mapId: 'CLASSIC_ARENA',
          slot1: 'ROM_030',
          slot2: 'ROM_003',
          runMonsterType: monsterType,
          runMode,
          seed: 555,
        });
        expect(eng.modeData.monsters?.length).toBeGreaterThanOrEqual(1);
        eng.step([createEmptyInput(1), createEmptyInput(1)], FIXED_DT);
        expect(Number.isFinite(eng.modeData.monsters![0].x)).toBe(true);
      }
    }

    // 3. Clone cap <= 3 and slay heals full HP + grants speed buff + survivor key/exit wins
    const runEng = new GameEngine({
      gameRomId: 'GAME_050',
      mapId: 'CLASSIC_ARENA',
      slot1: 'ROM_030',
      slot2: 'ROM_001',
      runMode: 'NORMAL',
      seed: 707,
    });
    const baseMonster = runEng.modeData.monsters![0];
    for (let i = 0; i < 6; i++) {
      tryCloneRunMonster(runEng, baseMonster);
    }
    const activeClones = runEng.modeData.monsters!.filter((m) => m.isClone && m.state !== 'DEAD');
    expect(activeClones.length).toBeLessThanOrEqual(MAX_RUN_MONSTER_CLONES);

    runEng.players[0].hp = 1;
    damageRunMonster(runEng, baseMonster, 999, 0);
    expect(baseMonster.state).toBe('DEAD');
    expect(runEng.players[0].hp).toBe(runEng.players[0].maxHp);
    expect(runEng.modeData.runBuffTimers![0]).toBeGreaterThan(0);

    // Collect key then reach exit -> P1 wins
    runEng.players[0].x = runEng.modeData.runKeyPos!.x;
    runEng.players[0].y = runEng.modeData.runKeyPos!.y;
    runEng.step([createEmptyInput(2), createEmptyInput(2)], FIXED_DT);
    expect(runEng.modeData.runExitOpen).toBe(true);
    runEng.players[0].x = runEng.mazeExit!.x;
    runEng.players[0].y = runEng.mazeExit!.y;
    runEng.step([createEmptyInput(3), createEmptyInput(3)], FIXED_DT);
    expect(runEng.roundWinner).toBe(0);
  });

  it('respects GAME ROM victory priority: ONE HP / SHOOTER never KO-ends non-BATTLE genres', () => {
    const nonBattleGames: GameRomId[] = ['GAME_002', 'GAME_005', 'GAME_012', 'GAME_024', 'GAME_037', 'GAME_045', 'GAME_049'];
    for (const gid of nonBattleGames) {
      const fused = fuseRoms('ROM_001', 'ROM_018', [], gid);
      expect(fused.victoryMode).not.toBe('KO');

      const eng = new GameEngine({
        gameRomId: gid,
        mapId: 'CLASSIC_ARENA',
        slot1: 'ROM_001',
        slot2: 'ROM_018',
        seed: 7,
      });
      eng.players[1].hp = 0;
      eng.step([createEmptyInput(1), createEmptyInput(1)], FIXED_DT);
      expect(eng.roundWinner).toBeNull();
    }
  });

  it('verifies core v2.0 scenarios (SKI, SOCCER, MAZE, NULL, RANDOM, GROW) remain intact', () => {
    const skiEng = new GameEngine({
      gameRomId: 'GAME_002',
      mapId: 'CLASSIC_ARENA',
      slot1: 'ROM_001',
      slot2: 'ROM_005',
      seed: 101,
    });
    expect(skiEng.rules.reflectCount).toBe(3);
    skiEng.players[0].y = SKI_FINISH_Y + 2;
    skiEng.step([createEmptyInput(1), createEmptyInput(1)], FIXED_DT);
    expect(skiEng.roundWinner).toBe(0);

    const fusedSkiNull = fuseRoms('ROM_001', 'ROM_020', [], 'GAME_002');
    expect(fusedSkiNull.nullified).toBe(true);
    expect(fusedSkiNull.victoryMode).toBe('GOAL');

    const randomEng = new GameEngine({
      gameRomId: 'GAME_001',
      mapId: 'EMPTY_WORLD',
      slot1: 'ROM_019',
      slot2: 'ROM_001',
      seed: 123,
    });
    for (let f = 0; f < 1050; f++) {
      randomEng.step([createEmptyInput(f), createEmptyInput(f)], FIXED_DT);
    }
    expect(randomEng.randomAddedIds.length).toBeGreaterThanOrEqual(3);
    expect(randomEng.randomAddedIds).not.toContain('ROM_020');

    for (const m of MAPS) {
      const growEng = new GameEngine({
        gameRomId: 'GAME_001',
        mapId: m.id,
        slot1: 'ROM_013',
        slot2: 'ROM_018',
        seed: 77,
      });
      for (let f = 0; f < 950; f++) {
        growEng.step(
          [
            { ...createEmptyInput(f), right: f % 60 < 30, up: f % 40 === 0 },
            { ...createEmptyInput(f), left: f % 60 < 30, up: f % 45 === 0 },
          ],
          FIXED_DT
        );
        expect(growEng.collidesSolid(growEng.players[0].x, growEng.players[0].y, growEng.players[0].w, growEng.players[0].h, false)).toBe(false);
        expect(growEng.collidesSolid(growEng.players[1].x, growEng.players[1].y, growEng.players[1].w, growEng.players[1].h, false)).toBe(false);
      }
      expect(growEng.players[0].scale).toBeGreaterThan(1.8);
    }
  });
});
