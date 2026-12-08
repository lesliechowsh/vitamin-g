import { clamp, smoothstep } from '../core/layout.js';

const qs = (sel, root = document) => root.querySelector(sel);

/**
 * Diegetic instrument HUD: segmented vitals, round pips, wave/score counter,
 * dynamic crosshair, hitmarker, banners, damage vignette, menu and after-action
 * report. All DOM writes are diffed so per-frame sync stays cheap.
 */
export function createHUD() {
  const menu = qs('#menu');
  const hud = qs('#hud');
  const gameover = qs('#gameover');
  const damageEl = qs('#damage-vignette');
  const banner = qs('#hud-banner');
  const bannerTitle = qs('#banner-title');
  const bannerSub = qs('#banner-sub');
  const intermission = qs('#hud-intermission');
  const intermissionTime = qs('#intermission-time');
  const healthFill = qs('#health-fill');
  const healthNum = qs('#hud-health-num');
  const vitals = qs('#hud-vitals');
  const ammoNum = qs('#ammo-num');
  const ammoMag = qs('#ammo-mag');
  const ammoPips = qs('#ammo-pips');
  const ammoBlock = qs('#hud-ammo');
  const reloadFill = qs('#reload-fill');
  const crosshair = qs('#hud-crosshair');
  const hitmarkerEl = qs('#hitmarker');
  const waveNum = qs('#hud-wave');
  const remainingEl = qs('#hud-remaining');
  const scoreEl = qs('#hud-score');
  const bestEl = qs('#hud-best');
  const muteEl = qs('#hud-mute');
  const deploy = qs('#hud-deploy');
  const deployFill = qs('#deploy-fill');
  const deployPct = qs('#deploy-pct');
  const pops = qs('#score-pops');
  const goScore = qs('#go-score');
  const goBest = qs('#go-best');
  const goWave = qs('#go-wave');
  const goKills = qs('#go-kills');
  const goAccuracy = qs('#go-accuracy');
  const goTime = qs('#go-time');
  const menuBest = qs('#menu-best');

  const state = {
    health: -1,
    maxHealth: -1,
    ammo: -1,
    mag: -1,
    reloading: null,
    reloadProgress: -1,
    wave: -1,
    remaining: -1,
    score: -1,
    best: -1,
    spreadPx: -1,
    aim: -1,
    muted: null,
    lowHealth: null
  };

  let bannerTimer = 0;
  let popIndex = 0;

  // Build ammo pips once.
  const pipEls = [];
  const maxPips = 24;
  for (let i = 0; i < maxPips; i++) {
    const pip = document.createElement('i');
    ammoPips.appendChild(pip);
    pipEls.push(pip);
  }

  function setMenuVisible(visible) {
    menu.classList.toggle('is-hidden', !visible);
    menu.setAttribute('aria-hidden', visible ? 'false' : 'true');
  }

  function setGameVisible(visible) {
    hud.classList.toggle('is-live', visible);
    hud.setAttribute('aria-hidden', visible ? 'false' : 'true');
  }

  function bannerShow(title, sub, dur = 2.4) {
    bannerTitle.textContent = title;
    bannerSub.textContent = sub || '';
    banner.classList.remove('is-visible');
    // restart CSS animation
    void banner.offsetWidth;
    banner.classList.add('is-visible');
    bannerTimer = dur;
  }

  function hitmarker(crit) {
    hitmarkerEl.classList.remove('is-hit', 'is-crit');
    void hitmarkerEl.offsetWidth;
    hitmarkerEl.classList.add('is-hit');
    if (crit) hitmarkerEl.classList.add('is-crit');
  }

  function damage(amount) {
    damageEl.classList.remove('is-hit');
    void damageEl.offsetWidth;
    damageEl.style.setProperty('--dmg', String(clamp(0.35 + amount * 0.02, 0.3, 0.85)));
    damageEl.classList.add('is-hit');
    vitals.classList.remove('is-hurt');
    void vitals.offsetWidth;
    vitals.classList.add('is-hurt');
  }

  function popScore(score) {
    const el = document.createElement('span');
    el.className = 'score-pop';
    el.textContent = `+${Math.round(score)}`;
    const row = popIndex++ % 3;
    el.style.setProperty('--row', String(row));
    pops.appendChild(el);
    window.setTimeout(() => el.remove(), 950);
  }

  function formatTime(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function showGameOver(report) {
    goScore.textContent = String(report.score);
    goBest.textContent = String(report.best);
    goWave.textContent = String(report.wave).padStart(2, '0');
    goKills.textContent = String(report.kills);
    goAccuracy.textContent = `${report.accuracy}%`;
    goTime.textContent = formatTime(report.time);
    hud.classList.add('is-dim');
    gameover.classList.add('is-visible');
    gameover.setAttribute('aria-hidden', 'false');
  }

  function hideGameOver() {
    gameover.classList.remove('is-visible');
    gameover.setAttribute('aria-hidden', 'true');
    hud.classList.remove('is-dim');
  }

  function setIntermission(seconds) {
    const active = seconds > 0.05;
    intermission.classList.toggle('is-visible', active);
    if (active) intermissionTime.textContent = String(Math.ceil(seconds));
  }

  function setMuted(muted) {
    muteEl.classList.toggle('is-muted', muted);
    muteEl.textContent = muted ? 'M · 静音' : 'M · 声音';
  }

  function update(dt, info) {
    // banner timer
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) banner.classList.remove('is-visible');
    }

    const health = Math.round(info.health ?? 0);
    if (health !== state.health || info.maxHealth !== state.maxHealth) {
      state.health = health;
      state.maxHealth = info.maxHealth;
      const frac = clamp(health / Math.max(1, info.maxHealth), 0, 1);
      healthFill.style.transform = `scaleX(${frac.toFixed(4)})`;
      healthNum.textContent = String(health);
      const low = frac < 0.35;
      if (low !== state.lowHealth) {
        state.lowHealth = low;
        vitals.classList.toggle('is-low', low);
        hud.classList.toggle('is-critical', low);
      }
    }

    const w = info.wave ?? 0;
    if (w !== state.wave) {
      state.wave = w;
      waveNum.textContent = String(w).padStart(2, '0');
    }
    const rem = info.remaining ?? 0;
    if (rem !== state.remaining) {
      state.remaining = rem;
      remainingEl.textContent = rem > 0 ? `剩余 ${rem}` : w > 0 ? '空域清洁' : '待命';
      remainingEl.classList.toggle('is-clear', rem === 0 && w > 0);
    }
    const sc = Math.round(info.score ?? 0);
    if (sc !== state.score) {
      state.score = sc;
      scoreEl.textContent = String(sc).padStart(5, '0');
    }
    const best = Math.round(info.best ?? 0);
    if (best !== state.best) {
      state.best = best;
      bestEl.textContent = String(best).padStart(5, '0');
      if (menuBest) menuBest.textContent = String(best).padStart(5, '0');
    }

    const ammo = info.ammo ?? 0;
    const mag = info.magSize ?? 24;
    if (ammo !== state.ammo || mag !== state.mag) {
      state.ammo = ammo;
      state.mag = mag;
      ammoNum.textContent = String(ammo).padStart(2, '0');
      ammoMag.textContent = String(mag).padStart(2, '0');
      for (let i = 0; i < pipEls.length; i++) {
        pipEls[i].classList.toggle('spent', i >= ammo || i >= mag);
        pipEls[i].style.display = i < mag ? '' : 'none';
      }
    }
    const reloading = Boolean(info.reloading);
    if (reloading !== state.reloading) {
      state.reloading = reloading;
      ammoBlock.classList.toggle('is-reloading', reloading);
    }
    if (reloading) {
      const p = clamp(info.reloadProgress ?? 0, 0, 1);
      if (Math.abs(p - state.reloadProgress) > 0.01) {
        state.reloadProgress = p;
        reloadFill.style.transform = `scaleX(${p.toFixed(3)})`;
      }
    }

    const spreadPx = clamp((info.spread ?? 0.012) * 1150 + 5, 7, 46);
    if (Math.abs(spreadPx - state.spreadPx) > 0.4) {
      state.spreadPx = spreadPx;
      crosshair.style.setProperty('--spread', `${spreadPx.toFixed(1)}px`);
    }
    const aim = info.aiming ?? 0;
    if (Math.abs(aim - state.aim) > 0.02) {
      state.aim = aim;
      crosshair.style.opacity = String(1 - smoothstep(0.25, 0.85, aim) * 0.92);
    }

    if (info.muted !== undefined && info.muted !== state.muted) {
      state.muted = info.muted;
      setMuted(info.muted);
    }

    const deploying = info.state === 'deploying';
    deploy.classList.toggle('is-visible', deploying);
    if (deploying) {
      const p = clamp(info.deployProgress ?? 0, 0, 1);
      deployFill.style.transform = `scaleX(${p.toFixed(3)})`;
      deployPct.textContent = String(Math.round(p * 100)).padStart(2, '0');
    }

    const live = info.state === 'playing' || info.state === 'intermission' || info.state === 'deploying';
    setGameVisible(live || info.state === 'gameover');
    if (info.state === 'menu') {
      setGameVisible(false);
      setIntermission(0);
      deploy.classList.remove('is-visible');
    }
  }

  function bindStart(fn) {
    qs('#menu-start').addEventListener('click', fn);
  }

  function bindRestart(fn) {
    qs('#go-restart').addEventListener('click', fn);
  }

  return {
    setMenuVisible,
    setGameVisible,
    banner: bannerShow,
    hitmarker,
    damage,
    popScore,
    showGameOver,
    hideGameOver,
    hideMenu: () => setMenuVisible(false),
    setMenu: (v) => setMenuVisible(v),
    setIntermission,
    setMuted,
    update,
    bindStart,
    bindRestart
  };
}
