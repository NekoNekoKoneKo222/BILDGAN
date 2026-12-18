import { CpuDifficulty, GameSnapshot, PlayerInput } from './types';

interface CpuMemory {
  decisionTimer: number;
  jumpHold: number;
  aPress: boolean;
  bPress: boolean;
  selectPress: boolean;
  desiredDir: -1 | 0 | 1;
}

export class CpuController {
  private mem: Record<number, CpuMemory> = {};

  public computeInput(
    snapshot: GameSnapshot,
    cpuId: 0 | 1,
    difficulty: CpuDifficulty,
    dt: number
  ): PlayerInput {
    const me = snapshot.players[cpuId];
    const enemy = snapshot.players[cpuId === 0 ? 1 : 0];
    const rules = snapshot.rules;

    if (!this.mem[cpuId]) {
      this.mem[cpuId] = {
        decisionTimer: 0,
        jumpHold: 0,
        aPress: false,
        bPress: false,
        selectPress: false,
        desiredDir: 0,
      };
    }

    const m = this.mem[cpuId];
    // Realistic reaction cadence (no inhuman frame-1 input reading!)
    const reactionInterval = difficulty === 'EASY' ? 0.34 : difficulty === 'NORMAL' ? 0.2 : 0.12;
    m.decisionTimer -= dt;
    m.aPress = false;
    m.bPress = false;
    m.selectPress = false;

    if (m.decisionTimer > 0) {
      return {
        seq: snapshot.tick,
        left: m.desiredDir === -1,
        right: m.desiredDir === 1,
        up: m.jumpHold > 0,
        down: false,
        a: false,
        b: false,
        select: false,
      };
    }

    m.decisionTimer = reactionInterval;
    if (m.jumpHold > 0) m.jumpHold = 0;

    // 1. Check incoming bombs to evade
    const dangerousBomb = snapshot.bombs.find(
      (b) => Math.hypot(b.x - me.x, b.y - me.y) < 28 && b.fuse < 1.1
    );

    if (dangerousBomb) {
      m.desiredDir = me.x < dangerousBomb.x ? -1 : 1;
      if (me.grounded) m.jumpHold = 0.1;
      return {
        seq: snapshot.tick,
        left: m.desiredDir === -1,
        right: m.desiredDir === 1,
        up: m.jumpHold > 0,
        down: false,
        a: false,
        b: difficulty !== 'EASY' && me.bCooldown <= 0,
        select: false,
      };
    }

    // 2. Determine target position (MONEY coins vs opponent)
    let targetX = enemy.x;
    let targetY = enemy.y;

    if (rules.enableMoneyCoins && snapshot.coins.length > 0 && !rules.reverseDamageAndHeal) {
      let bestCoin = snapshot.coins[0];
      let bestDist = Infinity;
      for (const c of snapshot.coins) {
        const d = Math.hypot(c.x - me.x, c.y - me.y);
        if (d < bestDist) {
          bestDist = d;
          bestCoin = c;
        }
      }
      if (bestCoin) {
        targetX = bestCoin.x;
        targetY = bestCoin.y;
      }
    }

    const dx = targetX - me.x;
    const dy = (targetY - me.y) * me.gravityDir;
    const dist = Math.hypot(enemy.x - me.x, enemy.y - me.y);

    // 3. Movement toward target (respect DARK visibility limits)
    const canSeeEnemy = !rules.darkFog || dist < 44 || enemy.lightFlashTimer > 0;
    if (!canSeeEnemy && !rules.enableMoneyCoins) {
      // Patrol arena in DARK mode instead of cheating
      if (me.x < 35) m.desiredDir = 1;
      else if (me.x > 120) m.desiredDir = -1;
      else if (m.desiredDir === 0) m.desiredDir = me.facing;
    } else {
      const preferredDist = rules.actions.includes('SHOOT') && !rules.reverseDamageAndHeal ? 42 : 10;
      if (Math.abs(dx) > preferredDist) {
        m.desiredDir = dx > 0 ? 1 : -1;
      } else if (rules.actions.includes('SHOOT') && Math.abs(dx) < 18) {
        m.desiredDir = dx > 0 ? -1 : 1;
      } else {
        m.desiredDir = 0;
      }
    }

    // Jump toward higher target or over obstacles
    if (me.grounded && (dy < -14 || (Math.abs(me.vx) < 4 && m.desiredDir !== 0))) {
      m.jumpHold = 0.1;
    }

    // 4. Select best action for current situation
    const activeAction = rules.actions[me.selectedActionIndex] ?? 'TACKLE';
    if (rules.actions.length > 1 && me.actionCooldown <= 0) {
      const wantClose = dist < 24 && rules.actions.includes('SWORD');
      const wantShoot = dist >= 22 && rules.actions.includes('SHOOT') && me.ammo > 0;
      if (wantClose && activeAction !== 'SWORD') {
        m.selectPress = true;
      } else if (wantShoot && activeAction !== 'SHOOT') {
        m.selectPress = true;
      } else if (
        activeAction === 'PORTAL' &&
        snapshot.portals.filter((p) => p.ownerId === cpuId).length >= 2
      ) {
        m.selectPress = true;
      }
    }

    // 5. Execute attack or utility
    const facingTarget = (enemy.x - me.x) * me.facing > 0;
    const alignY = Math.abs(enemy.y - me.y) < 14;

    if (rules.reverseDamageAndHeal) {
      // Smart CPU understands REVERSE! Uses B (TACKLE) to deal real damage!
      if (dist < 28 && facingTarget && alignY && me.bCooldown <= 0) {
        m.bPress = true;
      }
    } else if (me.actionCooldown <= 0 && !m.selectPress) {
      if (activeAction === 'SHOOT' && me.ammo > 0 && facingTarget && alignY && canSeeEnemy) {
        m.aPress = difficulty !== 'EASY' || snapshot.tick % 2 === 0;
      } else if (activeAction === 'SWORD' && dist < 22 && facingTarget && alignY) {
        m.aPress = true;
      } else if (activeAction === 'BOMB' && dist < 36 && snapshot.bombs.filter((b) => b.ownerId === cpuId).length < 1) {
        m.aPress = true;
      } else if (activeAction === 'BUILD' && snapshot.blocks.filter((b) => b.ownerId === cpuId).length < 3 && dist > 26) {
        m.aPress = true;
      } else if (activeAction === 'GRAVITY_FLIP' && dy < -26 && me.gravityCooldown <= 0) {
        m.aPress = true;
      } else if (activeAction === 'PORTAL' && snapshot.portals.filter((p) => p.ownerId === cpuId).length < 2) {
        m.aPress = true;
      } else if (activeAction === 'CLONE' && snapshot.clones.filter((c) => c.ownerId === cpuId).length === 0) {
        m.aPress = true;
      } else if (activeAction === 'TACKLE' && dist < 28 && facingTarget && alignY) {
        m.aPress = true;
      }
    }

    // Fallback tackle with B when close
    if (!m.aPress && !m.bPress && dist < 18 && facingTarget && alignY && me.bCooldown <= 0) {
      m.bPress = true;
    }

    return {
      seq: snapshot.tick,
      left: m.desiredDir === -1,
      right: m.desiredDir === 1,
      up: m.jumpHold > 0,
      down: false,
      a: m.aPress,
      b: m.bPress,
      select: m.selectPress,
    };
  }
}
