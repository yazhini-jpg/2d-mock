(function (global) {
  'use strict';

  const Luthier = (global.Luthier = global.Luthier || {});

  function formatTime(seconds) {
    const s = Math.floor(seconds);
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function bootstrap() {
    const shell = document.getElementById('game-shell');
    const canvas = document.getElementById('workshop-canvas');
    const mainMenu = document.getElementById('main-menu');
    const pauseMenu = document.getElementById('pause-menu');
    const victoryMenu = document.getElementById('victory-menu');
    const failureMenu = document.getElementById('failure-menu');
    const hud = document.getElementById('hud');

    // Menu buttons & panels
    const btnStart = document.getElementById('btn-start');
    const btnStartL2 = document.getElementById('btn-start-l2');
    const btnStartL3 = document.getElementById('btn-start-l3');
    const btnStartL4 = document.getElementById('btn-start-l4');
    const btnStartL5 = document.getElementById('btn-start-l5');
    const btnControls = document.getElementById('btn-controls');
    const controlsPanel = document.getElementById('controls-panel');

    // Pause, Victory & Failure buttons & stats
    const btnResume = document.getElementById('btn-resume');
    const btnReset = document.getElementById('btn-reset');
    const btnToMenu = document.getElementById('btn-to-menu');
    const pauseSurveyed = document.getElementById('pause-surveyed');
    const pauseTime = document.getElementById('pause-time');

    const victoryEyebrow = document.getElementById('victory-eyebrow');
    const victorySubtitle = document.getElementById('victory-subtitle');
    const victoryTime = document.getElementById('victory-time');
    const victorySurveyed = document.getElementById('victory-surveyed');
    const btnNextLevel = document.getElementById('btn-next-level');
    const btnVictoryRestart = document.getElementById('btn-victory-restart');
    const btnVictoryMenu = document.getElementById('btn-victory-menu');

    const failureReason = document.getElementById('failure-reason');
    const btnFailureRestart = document.getElementById('btn-failure-restart');
    const btnFailureMenu = document.getElementById('btn-failure-menu');

    // HUD elements
    const hudLevelKicker = document.getElementById('hud-level-kicker');
    const hudLevelTitle = document.getElementById('hud-level-title');
    const hudDualTargets = document.getElementById('hud-dual-targets');
    const hudT1 = document.getElementById('hud-t1');
    const hudT2 = document.getElementById('hud-t2');
    const hudThermalPill = document.getElementById('hud-thermal-pill');
    const hudThermalPhase = document.getElementById('hud-thermal-phase');
    const hudThermalTimer = document.getElementById('hud-thermal-timer');
    const hudTensionPill = document.getElementById('hud-tension-pill');
    const hudTensionValue = document.getElementById('hud-tension-value');
    const hudResonanceValue = document.getElementById('hud-resonance-value');
    const hudResonanceFill = document.getElementById('hud-resonance-fill');
    const hudResonanceWrap = document.getElementById('hud-resonance-bar-wrap');
    const hudInspectText = document.getElementById('hud-inspect-text');
    const hudInspectedCount = document.getElementById('hud-inspected-count');
    const hudFps = document.getElementById('hud-fps');
    const hudNoteReadout = document.getElementById('hud-note-readout');
    const btnPeriscope = document.getElementById('btn-periscope');
    const btnAudio = document.getElementById('btn-audio');
    const btnPause = document.getElementById('btn-pause');

    // Phase 2 Prism HUD elements
    const hudPrismAngle = document.getElementById('hud-prism-angle');
    const hudBeamDir = document.getElementById('hud-beam-dir');
    const btnPrismCcw = document.getElementById('btn-prism-ccw');
    const btnPrismCw = document.getElementById('btn-prism-cw');
    const btnPrismConfirm = document.getElementById('btn-prism-confirm');
    const hudPrismPosGroup = document.getElementById('hud-prism-pos-group');
    const btnPos1 = document.getElementById('btn-pos-1');
    const btnPos2 = document.getElementById('btn-pos-2');
    const btnPos3 = document.getElementById('btn-pos-3');
    const btnPos4 = document.getElementById('btn-pos-4');
    const btnPos5 = document.getElementById('btn-pos-5');

    const audio = new Luthier.AcousticAudio();
    const workshop = new Luthier.WorkshopRenderer();
    const sentry = new Luthier.SentryPatrol();
    const prism = new Luthier.PrismController();

    const engine = new Luthier.GameEngine(canvas, workshop, audio, {
      onModeChange(mode, stats) {
        shell.classList.remove('state-menu', 'state-playing', 'state-paused', 'state-victory', 'state-failure');
        shell.classList.add(`state-${mode}`);

        mainMenu.hidden = mode !== 'menu';
        hud.hidden = mode === 'menu';
        pauseMenu.hidden = mode !== 'paused';
        victoryMenu.hidden = mode !== 'victory';
        failureMenu.hidden = mode !== 'failure';

        if (mode === 'paused' && stats) {
          pauseSurveyed.textContent = `${stats.surveyed} / ${stats.total}`;
          pauseTime.textContent = formatTime(stats.elapsed);
        } else if (mode === 'victory' && stats) {
          const isL5 = stats.levelId === 5;
          const isL4 = stats.levelId === 4;
          const isL3 = stats.levelId === 3;
          const isL2 = stats.levelId === 2;
          victoryEyebrow.textContent = isL5 ? 'LEVEL 5 COMPLETE' : isL4 ? 'LEVEL 4 COMPLETE' : isL3 ? 'LEVEL 3 COMPLETE' : isL2 ? 'LEVEL 2 COMPLETE' : 'LEVEL 1 COMPLETE';
          victorySubtitle.textContent = isL5
            ? 'Grand Luthier Challenge mastered — All 5 corridors, sentries & tension cleared'
            : isL4
              ? 'All 4 dissonance sections, sentries & tension mastered'
              : isL3
                ? 'All 3 chambers, thermal gates & sentries mastered'
                : isL2
                  ? 'Dual-lane corridors & both sentries cleared'
                  : 'Safe corridor aligned & Guitar Soundhole calibrated';
          btnNextLevel.textContent = isL5 ? 'Play Level 1' : 'Next Level';
          victoryTime.textContent = formatTime(stats.elapsed);
          victorySurveyed.textContent = `${stats.surveyed} / ${stats.total}`;
        } else if (mode === 'failure' && stats) {
          failureReason.textContent = stats.failureReason || 'Beam intercepted before reaching target.';
        }
      },

      onAudioChange(enabled) {
        btnAudio.setAttribute('aria-pressed', String(enabled));
        btnAudio.title = enabled ? 'Mute Sound (M)' : 'Unmute Sound (M)';
      },

      onHudUpdate(data) {
        hudResonanceValue.textContent = `${data.resonance}%`;
        hudResonanceFill.style.width = `${data.resonance}%`;
        hudResonanceWrap.setAttribute('aria-valuenow', String(data.resonance));
        hudInspectedCount.textContent = `${data.surveyed} / ${data.total}`;
        hudFps.textContent = String(data.fps);
        hudNoteReadout.textContent = data.lastNote;
        btnPeriscope.setAttribute('aria-pressed', String(data.periscopeActive));

        if (typeof data.stringTension === 'number') {
          const t = data.stringTension;
          const level = t >= 80 ? 'crit' : t >= 40 ? 'med' : 'low';
          const tag = level === 'crit' ? 'CRIT' : level === 'med' ? 'MED' : 'LOW';
          hudTensionPill.classList.remove('tension-low', 'tension-med', 'tension-crit');
          hudTensionPill.classList.add(`tension-${level}`);
          hudTensionValue.textContent = `${tag} ${t}%`;
        }

        if (data.thermalPhase) {
          const isExp = data.thermalPhase === 'expansion';
          hudThermalPill.classList.toggle('is-expansion', isExp);
          hudThermalPill.classList.toggle('is-contraction', !isExp);
          hudThermalPhase.textContent = isExp ? 'WARM · EXPAND' : 'COOL · CONTRACT';
          hudThermalTimer.textContent = `${String(data.thermalRemaining).padStart(2, '0')}s`;
        }

        if (data.levelId === 5) {
          hudLevelKicker.textContent = data.levelTimeRemaining !== null ? `G1419 · L5 · ${data.levelTimeRemaining}s` : 'G1419 · LEVEL 5';
          hudLevelTitle.textContent = 'Grand Luthier Challenge';
          hudDualTargets.hidden = true;
          hudPrismPosGroup.hidden = false;
          btnPos4.hidden = false;
          btnPos5.hidden = false;
        } else if (data.levelId === 4) {
          hudLevelKicker.textContent = 'G1419 · LEVEL 4';
          hudLevelTitle.textContent = 'Dissonance & Sentry Network';
          hudDualTargets.hidden = true;
          hudPrismPosGroup.hidden = false;
          btnPos4.hidden = false;
          btnPos5.hidden = true;
        } else if (data.levelId === 3) {
          hudLevelKicker.textContent = 'G1419 · LEVEL 3';
          hudLevelTitle.textContent = 'Thermal Distortion Chamber';
          hudDualTargets.hidden = true;
          hudPrismPosGroup.hidden = false;
          btnPos4.hidden = true;
          btnPos5.hidden = true;
        } else if (data.levelId === 2) {
          hudLevelKicker.textContent = 'G1419 · LEVEL 2';
          hudLevelTitle.textContent = 'Split-Lane Workshop';
          hudDualTargets.hidden = false;
          const hasUpper = prism.confirmedTargets.has('blueprints');
          const hasLower = prism.confirmedTargets.has('guitar');
          hudT1.classList.toggle('is-locked', hasUpper);
          hudT2.classList.toggle('is-locked', hasLower);
          hudT1.textContent = hasUpper ? 'T1: UPPER ✓' : 'T1: UPPER';
          hudT2.textContent = hasLower ? 'T2: LOWER ✓' : 'T2: LOWER';
        } else {
          hudLevelKicker.textContent = 'G1419 · LEVEL 1';
          hudLevelTitle.textContent = 'Acoustic Workshop';
          hudDualTargets.hidden = true;
          hudPrismPosGroup.hidden = true;
          btnPos4.hidden = true;
          btnPos5.hidden = true;
        }

        if (data.prism) {
          hudPrismAngle.textContent = `${data.prism.prismDeg}° · ${data.prism.prismCompass}`;
          hudBeamDir.textContent = `${data.prism.beamDeg}° · ${data.prism.beamCompass}`;
          hudBeamDir.classList.toggle('is-hit', data.prism.routeStatus === 'safe');
          hudBeamDir.classList.toggle('is-blocked', data.prism.routeStatus === 'blocked');

          // Objective progress: 50% when aligned on Guitar Soundhole, 100% on Victory
          const objPct = data.prism.routeStatus === 'safe' && data.prism.hitTarget === 'Guitar Soundhole' ? 50 : data.resonance;
          hudResonanceValue.textContent = `${objPct}%`;
          hudResonanceFill.style.width = `${objPct}%`;
          hudResonanceWrap.setAttribute('aria-valuenow', String(objPct));
        }

        if (data.hovered) {
          hudInspectText.textContent = `${data.hovered.name} — ${data.hovered.detail}`;
        } else if (data.prism && data.prism.routeStatus === 'blocked') {
          hudInspectText.textContent = `BLOCKED by ${data.prism.blockedBy} · Wait or rotate prism (←/→)`;
        } else if (data.prism && data.prism.hitTarget === 'Guitar Soundhole') {
          hudInspectText.textContent = `SAFE corridor aligned! Press Space to confirm & complete Level 1`;
        } else if (data.periscopeActive) {
          hudInspectText.textContent = 'Periscope active · Sweep across instruments to inspect bracing';
        } else {
          const lvlCfg = Luthier.CONFIG.LEVELS && Luthier.CONFIG.LEVELS[data.levelId];
          hudInspectText.textContent = (lvlCfg && lvlCfg.objectiveText) || 'Objective: Steer beam through Safe Corridor to Guitar Soundhole (←/→)';
        }
      }
    }, prism, sentry);

    // Wire UI actions
    btnStart.addEventListener('click', () => {
      engine.loadLevel(1);
      engine.setMode('playing');
    });
    btnStartL2.addEventListener('click', () => {
      engine.loadLevel(2);
      engine.setMode('playing');
    });
    btnStartL3.addEventListener('click', () => {
      engine.loadLevel(3);
      engine.setMode('playing');
    });
    btnStartL4.addEventListener('click', () => {
      engine.loadLevel(4);
      engine.setMode('playing');
    });
    btnStartL5.addEventListener('click', () => {
      engine.loadLevel(5);
      engine.setMode('playing');
    });

    btnControls.addEventListener('click', () => {
      const isHidden = controlsPanel.hidden;
      controlsPanel.hidden = !isHidden;
      btnControls.setAttribute('aria-expanded', String(isHidden));
    });

    btnResume.addEventListener('click', () => engine.setMode('playing'));
    const restartLevel = () => {
      engine.resetSurvey();
      engine.setMode('playing');
    };
    btnReset.addEventListener('click', restartLevel);
    btnToMenu.addEventListener('click', () => engine.setMode('menu'));

    btnVictoryRestart.addEventListener('click', restartLevel);
    btnVictoryMenu.addEventListener('click', () => engine.setMode('menu'));
    btnNextLevel.addEventListener('click', () => {
      if (engine.levelId === 1) {
        engine.loadLevel(2);
      } else if (engine.levelId === 2) {
        engine.loadLevel(3);
      } else if (engine.levelId === 3) {
        engine.loadLevel(4);
      } else if (engine.levelId === 4) {
        engine.loadLevel(5);
      } else {
        engine.loadLevel(1);
      }
      engine.setMode('playing');
    });

    btnFailureRestart.addEventListener('click', restartLevel);
    btnFailureMenu.addEventListener('click', () => engine.setMode('menu'));

    btnPeriscope.addEventListener('click', () => engine.togglePeriscope());
    btnAudio.addEventListener('click', () => engine.toggleAudio());
    btnPause.addEventListener('click', () => engine.setMode('paused'));
    btnPrismCcw.addEventListener('click', () => engine.rotatePrism(-1));
    btnPrismCw.addEventListener('click', () => engine.rotatePrism(1));
    btnPrismConfirm.addEventListener('click', () => engine.confirmPrism());
    btnPos1.addEventListener('click', () => engine.selectPrismPosition(0));
    btnPos2.addEventListener('click', () => engine.selectPrismPosition(1));
    btnPos3.addEventListener('click', () => engine.selectPrismPosition(2));
    btnPos4.addEventListener('click', () => engine.selectPrismPosition(3));
    btnPos5.addEventListener('click', () => engine.selectPrismPosition(4));

    // Start responsive canvas loop immediately so the workshop is alive behind the menu
    engine.startLoop();

    // Expose handle for debugging / future phases
    global.LuthierApp = { engine, workshop, audio };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
