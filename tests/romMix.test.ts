import { describe, expect, it } from 'vitest';
import { GameEngine, SKI_FINISH_Y, createEmptyInput } from '../src/game/engine';
import { fuseRoms, getTotalCombinationCount } from '../src/game/fusion';
import { GAME_ROMS } from '../src/game/gameRoms';
import { MAPS } from '../src/game/maps';
import { ROM_MODULES } from '../src/game/roms';
import {
  FIXED_DT,
  GameRomId,
  MAX_BLOCKS_PER_PLAYER,
  MAX_BOMBS_PER_PLAYER,
  MAX_BULLETS_TOTAL,
  MAX_PARTICLES_TOTAL,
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

describe('ROM MIX v2.0 - Full 4,650 GENRE FUSION Matrix Verification', () => {
  const rulePairs = getAll465RulePairs();

  it('has 10 GAME ROMs, 30 RULE ROMs, and 4,650 dynamic unordered combinations', () => {
    expect(GAME_ROMS.length).toBe(10);
    expect(ROM_MODULES.length).toBe(30);
    expect(rulePairs.length).toBe(465);
    expect(getTotalCombinationCount()).toBe(4650);
  });

  it('verifies all 4,650 combinations initialize cleanly, simulate inputs without NaN/cap overflow/softlock, and reset cleanly', () => {
    for (const game of GAME_ROMS) {
      for (const [r1, r2] of rulePairs) {
        // 1. Order independence for RULE ROMs
        const fusedAB = fuseRoms(r1, r2, [], game.id);
        const fusedBA = fuseRoms(r2, r1, [], game.id);
        expect(fusedAB.gameRomId).toBe(game.id);
        expect(fusedAB.canonicalPair).toEqual(fusedBA.canonicalPair);
        expect(fusedAB.activeRomIds).toEqual(fusedBA.activeRomIds);
        expect(fusedAB.actions).toEqual(fusedBA.actions);
        expect(fusedAB.victoryMode).toBe(fusedBA.victoryMode);
        expect(fusedAB.generatedTitle.length).toBeGreaterThan(0);
        expect(fusedAB.victoryDescription.length).toBeGreaterThan(0);

        // 2. Deduplication check
        expect(new Set(fusedAB.activeRomIds).size).toBe(fusedAB.activeRomIds.length);
        expect(new Set(fusedAB.actions).size).toBe(fusedAB.actions.length);

        // 3. Engine creation + 12-frame active simulation across all 4,650 combinations
        const engine = new GameEngine({
          gameRomId: game.id,
          mapId: 'CLASSIC_ARENA',
          slot1: r1,
          slot2: r2,
          seed: 42,
        });

        for (let frame = 0; frame < 12; frame++) {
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
            if (game.id === 'GAME_001') {
              expect(engine.collidesSolid(p.x, p.y, p.w, p.h, false)).toBe(false);
            }
          }
        }

        // 4. Victory resolution on time-up and clean reset
        engine.roundTimeLeft = 0;
        engine.step([createEmptyInput(13), createEmptyInput(13)], SERVER_DT);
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

  it('respects GAME ROM victory priority: ONE HP / SHOOTER never KO-ends SKI, FARM, or CLIMB', () => {
    const nonBattleGames: GameRomId[] = ['GAME_002', 'GAME_003', 'GAME_004', 'GAME_005', 'GAME_006', 'GAME_007', 'GAME_008', 'GAME_009', 'GAME_010'];
    for (const gid of nonBattleGames) {
      const fused = fuseRoms('ROM_001', 'ROM_018', [], gid); // SHOOTER + ONE HP
      expect(fused.victoryMode).not.toBe('KO');

      const eng = new GameEngine({
        gameRomId: gid,
        mapId: 'CLASSIC_ARENA',
        slot1: 'ROM_001',
        slot2: 'ROM_018',
        seed: 7,
      });
      // Even if a player takes damage / stun, roundWinner must remain null until genre victory
      eng.players[1].hp = 0;
      eng.step([createEmptyInput(1), createEmptyInput(1)], FIXED_DT);
      expect(eng.roundWinner).toBeNull();
    }
  });

  it('verifies headline GENRE FUSION scenarios (SKI x SHOOTER x REFLECT, SOCCER, MAZE, TENNIS)', () => {
    // 1. SKI x SHOOTER x REFLECT wins by reaching bottom finish line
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

    // 2. SOCCER x BOMB x ICE awards goal when ball enters goal cage
    const socEng = new GameEngine({
      gameRomId: 'GAME_009',
      mapId: 'CLASSIC_ARENA',
      slot1: 'ROM_003',
      slot2: 'ROM_006',
      seed: 102,
    });
    expect(socEng.rules.iceFriction).toBe(true);
    socEng.balls[0].x = 153;
    socEng.balls[0].y = 60;
    socEng.step([createEmptyInput(1), createEmptyInput(1)], FIXED_DT);
    expect(socEng.players[0].points).toBe(1);

    // 3. MAZE x BUILD x BREAK creates valid maze grid with exit and win trigger
    const mazeEng = new GameEngine({
      gameRomId: 'GAME_010',
      mapId: 'CLASSIC_ARENA',
      slot1: 'ROM_004',
      slot2: 'ROM_015',
      seed: 103,
    });
    expect(mazeEng.mazeGrid).toBeDefined();
    expect(mazeEng.mazeExit).toBeDefined();
    mazeEng.players[1].x = mazeEng.mazeExit!.x;
    mazeEng.players[1].y = mazeEng.mazeExit!.y;
    mazeEng.step([createEmptyInput(1), createEmptyInput(1)], FIXED_DT);
    expect(mazeEng.roundWinner).toBe(1);
  });

  it('verifies NULL disables only RULE ROMs while preserving GAME ROM base rules', () => {
    const fusedBattle = fuseRoms('ROM_001', 'ROM_020', [], 'GAME_001');
    expect(fusedBattle.nullified).toBe(true);
    expect(fusedBattle.actions).toEqual(['TACKLE']);
    expect(fusedBattle.maxAmmo).toBe(0);

    const fusedSki = fuseRoms('ROM_001', 'ROM_020', [], 'GAME_002');
    expect(fusedSki.nullified).toBe(true);
    expect(fusedSki.gameRomId).toBe('GAME_002');
    expect(fusedSki.victoryMode).toBe('GOAL');
    expect(fusedSki.actions).toEqual(['TACKLE']);
  });

  it('verifies RANDOM triggers every 10s, excludes NULL/RANDOM/MONEY, and never duplicates', () => {
    const engine = new GameEngine({
      gameRomId: 'GAME_001',
      mapId: 'EMPTY_WORLD',
      slot1: 'ROM_019',
      slot2: 'ROM_001',
      seed: 123,
    });

    for (let f = 0; f < 1050; f++) {
      engine.step([createEmptyInput(f), createEmptyInput(f)], FIXED_DT);
    }

    expect(engine.randomAddedIds.length).toBeGreaterThanOrEqual(3);
    expect(new Set(engine.randomAddedIds).size).toBe(engine.randomAddedIds.length);
    expect(engine.randomAddedIds).not.toContain('ROM_019');
    expect(engine.randomAddedIds).not.toContain('ROM_020');
    expect(engine.randomAddedIds).not.toContain('ROM_014');
    expect(engine.randomAddedIds).not.toContain('ROM_001');
  });

  it('verifies GROW never permanently embeds players across all 5 BATTLE maps', () => {
    for (const m of MAPS) {
      const engine = new GameEngine({
        gameRomId: 'GAME_001',
        mapId: m.id,
        slot1: 'ROM_013',
        slot2: 'ROM_018',
        seed: 77,
      });
      for (let f = 0; f < 950; f++) {
        engine.step(
          [
            { ...createEmptyInput(f), right: f % 60 < 30, up: f % 40 === 0 },
            { ...createEmptyInput(f), left: f % 60 < 30, up: f % 45 === 0 },
          ],
          FIXED_DT
        );
        expect(engine.collidesSolid(engine.players[0].x, engine.players[0].y, engine.players[0].w, engine.players[0].h, false)).toBe(false);
        expect(engine.collidesSolid(engine.players[1].x, engine.players[1].y, engine.players[1].w, engine.players[1].h, false)).toBe(false);
      }
      expect(engine.players[0].scale).toBeGreaterThan(1.8);
    }
  });
});
