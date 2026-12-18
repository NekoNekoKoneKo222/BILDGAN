import { describe, expect, it } from 'vitest';
import { GameEngine, createEmptyInput } from '../src/game/engine';
import { fuseRoms } from '../src/game/fusion';
import { MAPS } from '../src/game/maps';
import { ROM_MODULES } from '../src/game/roms';
import {
  FIXED_DT,
  MAX_BLOCKS_PER_PLAYER,
  MAX_BOMBS_PER_PLAYER,
  MAX_BULLETS_TOTAL,
  MAX_PARTICLES_TOTAL,
  RomId,
} from '../src/game/types';

function getAll210Pairs(): [RomId, RomId][] {
  const pairs: [RomId, RomId][] = [];
  for (let i = 0; i < ROM_MODULES.length; i++) {
    for (let j = i; j < ROM_MODULES.length; j++) {
      pairs.push([ROM_MODULES[i].id, ROM_MODULES[j].id]);
    }
  }
  return pairs;
}

describe('ROM MIX - All 210 ROM Combinations Verification', () => {
  const pairs = getAll210Pairs();

  it('has exactly 210 unique unordered combinations from 20 ROMs', () => {
    expect(ROM_MODULES.length).toBe(20);
    expect(pairs.length).toBe(210);
  });

  it('satisfies order independence, deduplication, playability, caps, and clean round reset across all 210 pairs', () => {
    for (const [r1, r2] of pairs) {
      // 1. Order independence
      const fusedAB = fuseRoms(r1, r2);
      const fusedBA = fuseRoms(r2, r1);
      expect(fusedAB.canonicalPair).toEqual(fusedBA.canonicalPair);
      expect(fusedAB.activeRomIds).toEqual(fusedBA.activeRomIds);
      expect(fusedAB.actions).toEqual(fusedBA.actions);
      expect(fusedAB.maxHp).toBe(fusedBA.maxHp);
      expect(fusedAB.victoryMode).toBe(fusedBA.victoryMode);
      expect(fusedAB.reflectCount).toBe(fusedBA.reflectCount);
      expect(fusedAB.iceFriction).toBe(fusedBA.iceFriction);
      expect(fusedAB.allowGravityFlip).toBe(fusedBA.allowGravityFlip);
      expect(fusedAB.horizontalLoop).toBe(fusedBA.horizontalLoop);

      // 2. Deduplication check
      expect(new Set(fusedAB.activeRomIds).size).toBe(fusedAB.activeRomIds.length);
      expect(new Set(fusedAB.actions).size).toBe(fusedAB.actions.length);

      // 3. Start match, run active inputs (move, jump, A, B, SELECT), verify no crash/embed/overflow
      const engine = new GameEngine({
        mapId: 'CLASSIC_ARENA',
        slot1: r1,
        slot2: r2,
        seed: 42,
      });

      for (let frame = 0; frame < 90; frame++) {
        const inp0 = {
          ...createEmptyInput(frame),
          right: frame % 30 < 15,
          left: frame % 30 >= 15,
          up: frame % 25 === 2,
          a: frame % 12 === 1,
          b: frame % 18 === 5,
          select: frame % 20 === 10,
        };
        const inp1 = {
          ...createEmptyInput(frame),
          left: frame % 28 < 14,
          right: frame % 28 >= 14,
          up: frame % 22 === 3,
          a: frame % 14 === 2,
          b: frame % 19 === 6,
          select: frame % 24 === 8,
        };
        engine.step([inp0, inp1], FIXED_DT);

        // Entity caps & anti-embed check
        expect(engine.bullets.length).toBeLessThanOrEqual(MAX_BULLETS_TOTAL);
        expect(engine.bombs.filter((b) => b.ownerId === 0).length).toBeLessThanOrEqual(MAX_BOMBS_PER_PLAYER);
        expect(engine.bombs.filter((b) => b.ownerId === 1).length).toBeLessThanOrEqual(MAX_BOMBS_PER_PLAYER);
        expect(engine.blocks.filter((b) => b.ownerId === 0).length).toBeLessThanOrEqual(MAX_BLOCKS_PER_PLAYER);
        expect(engine.blocks.filter((b) => b.ownerId === 1).length).toBeLessThanOrEqual(MAX_BLOCKS_PER_PLAYER);
        expect(engine.particles.length).toBeLessThanOrEqual(MAX_PARTICLES_TOTAL);

        for (const p of engine.players) {
          expect(Number.isFinite(p.x)).toBe(true);
          expect(Number.isFinite(p.y)).toBe(true);
          expect(p.hp).toBeGreaterThanOrEqual(0);
          expect(p.hp).toBeLessThanOrEqual(p.maxHp);
          expect(
            engine.collidesSolid(p.x, p.y, p.w, p.h, false),
            `pair ${r1}+${r2} frame ${frame} P${p.id} at (${p.x},${p.y}) ${p.w}x${p.h}`
          ).toBe(false);
        }
      }

      // 4. Verify round can end on time-up or KO and reset cleanly with zero leftover entities
      engine.roundTimeLeft = 0;
      engine.step([createEmptyInput(91), createEmptyInput(91)], FIXED_DT);
      expect(engine.roundWinner).not.toBeNull();

      engine.resetForNextRound();
      expect(engine.bullets.length).toBe(0);
      expect(engine.bombs.length).toBe(0);
      expect(engine.blocks.length).toBe(0);
      expect(engine.portals.length).toBe(0);
      expect(engine.clones.length).toBe(0);
      expect(engine.roundWinner).toBeNull();
    }
  });

  it('verifies NULL neutralizes paired ROMs cleanly and still allows TACKLE combat', () => {
    const fused = fuseRoms('ROM_001', 'ROM_020');
    expect(fused.nullified).toBe(true);
    expect(fused.actions).toEqual(['TACKLE']);
    expect(fused.maxAmmo).toBe(0);

    const fusedNullSelf = fuseRoms('ROM_020', 'ROM_020');
    expect(fusedNullSelf.nullified).toBe(true);
    expect(fusedNullSelf.actions).toEqual(['TACKLE']);
  });

  it('verifies RANDOM triggers every 10s, excludes NULL/RANDOM/MONEY, and never duplicates', () => {
    const engine = new GameEngine({
      mapId: 'EMPTY_WORLD',
      slot1: 'ROM_019',
      slot2: 'ROM_001',
      seed: 123,
    });

    // Simulate 35 seconds (1050 frames at 30Hz)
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

  it('verifies GROW never permanently embeds players across all 5 maps', () => {
    for (const m of MAPS) {
      const engine = new GameEngine({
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
