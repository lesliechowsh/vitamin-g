import { clamp } from '../core/layout.js';

const DEPLOY_TIME = 2.6;
const INTERMISSION = 7.0;
const MAX_HEALTH = 100;
const BEST_KEY = 'aurora-watch-best';

/**
 * Run director: state machine (menu → deploying → playing ⇄ intermission →
 * gameover), wave pacing, score/streak, damage and recovery, and the final
 * after-action report. Owns no rendering; HUD and main read from here.
 */
export class Director {
  constructor(opts) {
    this.hud = opts.hud || null;
    this.audio = opts.audio || null;
    this.drones = opts.drones;
    this.weapon = opts.weapon;
    this.controller = opts.controller || null;
    this.vfx = opts.vfx || null;
    this.onStateChange = opts.onStateChange || null;
    this.onRestart = opts.onRestart || null;
    this.onWave = opts.onWave || null;

    this.state = 'menu';
    this.health = MAX_HEALTH;
    this.maxHealth = MAX_HEALTH;
    this.score = 0;
    this.best = this._loadBest();
    this.wave = 0;
    this.kills = 0;
    this.critKills = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.spawned = 0;
    this.killedThisWave = 0;
    this.deployT = 0;
    this.deployProgress = 0;
    this.intermissionT = 0;
    this.waveIntroT = 0;
    this.invulnT = 0;
    this.elapsed = 0;
    this.hitFlash = 0;
    this.god = false;
  }

  _loadBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY) || 0) || 0;
    } catch {
      return 0;
    }
  }

  _saveBest() {
    try {
      localStorage.setItem(BEST_KEY, String(this.best));
    } catch {
      /* private mode */
    }
  }

  _setState(next) {
    const prev = this.state;
    if (prev === next) return;
    this.state = next;
    this.onStateChange?.(next, prev);
  }

  _resetRun() {
    this.health = MAX_HEALTH;
    this.score = 0;
    this.wave = 0;
    this.kills = 0;
    this.critKills = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.spawned = 0;
    this.killedThisWave = 0;
    this.deployT = 0;
    this.deployProgress = 0;
    this.intermissionT = 0;
    this.waveIntroT = 0;
    this.invulnT = 0;
    this.elapsed = 0;
    this.hitFlash = 0;
    this.weapon.shots = 0;
    this.weapon.hits = 0;
    this.weapon.reloadNow();
  }

  startRun({ instant = false } = {}) {
    if (this.state === 'playing' || this.state === 'intermission' || this.state === 'deploying') return;
    this._resetRun();
    this.hud?.hideMenu();
    this.hud?.hideGameOver();
    if (instant) {
      this.deployProgress = 1;
      this._setState('playing');
      this._beginWave();
    } else {
      this._setState('deploying');
    }
  }

  _beginWave() {
    this.wave++;
    this.drones.setWave(this.wave);
    const count = Math.min(16, 3 + Math.ceil(this.wave * 1.7));
    const list = this.drones.spawnWave(count);
    this.spawned = list.length;
    this.killedThisWave = 0;
    this.waveIntroT = 2.1;
    this.audio?.playWaveSiren?.();
    this.hud?.banner(`第 ${this.wave} 波`, `守夜人 · ${count} 架来袭`, 2.4);
    this.onWave?.(this.wave, count);
  }

  onKill(drone, point, crit) {
    if (this.state !== 'playing') return;
    this.kills++;
    this.killedThisWave++;
    this.streak++;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    if (crit) this.critKills++;
    const base = crit ? 160 : 100;
    const bonus = Math.min(80, this.streak * 8);
    const gain = base + bonus + this.wave * 12;
    this.score += gain;
    this.hud?.popScore(gain);
    this.controller?.shake(crit ? 0.3 : 0.22);
    void drone;
    void point;
  }

  damagePlayer(amount, point) {
    if (this.god) return false;
    if (this.state !== 'playing' || this.invulnT > 0) return false;
    this.invulnT = 0.34;
    this.health = Math.max(0, this.health - amount);
    this.streak = 0;
    this.hitFlash = 1;
    this.audio?.playDamage?.();
    this.hud?.damage(amount);
    this.controller?.shake(0.55);
    void point;
    if (this.health <= 0) {
      this._die();
      return true;
    }
    return true;
  }

  _die() {
    this._setState('gameover');
    this.weapon.setActive(false);
    this.drones.setActive(false);
    this.audio?.playDeath?.();
    if (this.score > this.best) {
      this.best = this.score;
      this._saveBest();
    }
    this.hud?.showGameOver(this.report());
  }

  report() {
    const shots = this.weapon.shots;
    const accuracy = shots > 0 ? Math.round((this.weapon.hits / shots) * 100) : 0;
    return {
      score: Math.round(this.score),
      best: Math.round(this.best),
      wave: this.wave,
      kills: this.kills,
      critKills: this.critKills,
      streak: this.bestStreak,
      accuracy,
      time: this.elapsed,
      health: Math.round(this.health)
    };
  }

  restart() {
    this._resetRun();
    this.drones.clearAll(false);
    this.vfx?.clear();
    this.hud?.hideGameOver();
    this.onRestart?.();
    this._setState('playing');
    this._beginWave();
  }

  update(dt) {
    if (this.state === 'menu' || this.state === 'gameover') {
      this.invulnT = Math.max(0, this.invulnT - dt);
      return;
    }
    if (this.state === 'deploying') {
      this.deployT += dt;
      this.deployProgress = clamp(this.deployT / DEPLOY_TIME, 0, 1);
      if (this.deployT >= DEPLOY_TIME) {
        this.deployProgress = 1;
        this._setState('playing');
        this._beginWave();
      }
      return;
    }

    this.elapsed += dt;
    this.invulnT = Math.max(0, this.invulnT - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3.2);
    this.waveIntroT = Math.max(0, this.waveIntroT - dt);

    if (this.state === 'playing') {
      const alive = this.drones.aliveCount();
      if (this.spawned > 0 && this.killedThisWave >= this.spawned && alive === 0) {
        this._setState('intermission');
        this.intermissionT = INTERMISSION;
        this.health = Math.min(this.maxHealth, this.health + 22);
        this.audio?.playWaveClear?.();
        this.hud?.banner('波次清除', '+22 生命 · 撤下火线', 2.6);
        this.hud?.setIntermission(INTERMISSION);
      }
    } else if (this.state === 'intermission') {
      this.intermissionT -= dt;
      this.hud?.setIntermission(this.intermissionT);
      if (this.intermissionT <= 0) {
        this.hud?.setIntermission(0);
        this._setState('playing');
        this._beginWave();
      }
    }
  }

  setHealth(v) {
    this.health = clamp(v, 0, this.maxHealth);
  }

  getState() {
    const remaining = Math.max(0, this.spawned - this.killedThisWave);
    return {
      state: this.state,
      health: this.health,
      maxHealth: this.maxHealth,
      score: Math.round(this.score),
      best: Math.round(this.best),
      wave: this.wave,
      remaining,
      spawned: this.spawned,
      killed: this.killedThisWave,
      kills: this.kills,
      critKills: this.critKills,
      streak: this.streak,
      time: this.elapsed,
      deployProgress: this.deployProgress,
      intermissionT: this.intermissionT
    };
  }
}
