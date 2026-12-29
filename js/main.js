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
    const hud = document.getElementById('hud');

    // Menu buttons & panels
    const btnStart = document.getElementById('btn-start');
    const btnControls = document.getElementById('btn-controls');
    const controlsPanel = document.getElementById('controls-panel');

    // Pause buttons & stats
    const btnResume = document.getElementById('btn-resume');
    const btnReset = document.getElementById('btn-reset');
    const btnToMenu = document.getElementById('btn-to-menu');
    const pauseSurveyed = document.getElementById('pause-surveyed');
    const pauseTime = document.getElementById('pause-time');

    // HUD elements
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

    const audio = new Luthier.AcousticAudio();
    const workshop = new Luthier.WorkshopRenderer();
    const sentry = new Luthier.SentryPatrol();
    const prism = new Luthier.PrismController();

    const engine = new Luthier.GameEngine(canvas, workshop, audio, {
      onModeChange(mode, stats) {
        shell.classList.remove('state-menu', 'state-playing', 'state-paused');
        shell.classList.add(`state-${mode}`);

        mainMenu.hidden = mode !== 'menu';
        hud.hidden = mode === 'menu';
        pauseMenu.hidden = mode !== 'paused';

        if (mode === 'paused' && stats) {
          pauseSurveyed.textContent = `${stats.surveyed} / ${stats.total}`;
          pauseTime.textContent = formatTime(stats.elapsed);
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

        if (data.prism) {
          hudPrismAngle.textContent = `${data.prism.prismDeg}° · ${data.prism.prismCompass}`;
          hudBeamDir.textContent = `${data.prism.beamDeg}° · ${data.prism.beamCompass}`;
          hudBeamDir.classList.toggle('is-hit', data.prism.routeStatus === 'safe');
          hudBeamDir.classList.toggle('is-blocked', data.prism.routeStatus === 'blocked');
        }

        if (data.hovered) {
          hudInspectText.textContent = `${data.hovered.name} — ${data.hovered.detail}`;
        } else if (data.prism && data.prism.routeStatus === 'blocked') {
          hudInspectText.textContent = `Route BLOCKED by ${data.prism.blockedBy} · Rotate prism (←/→)`;
        } else if (data.prism && data.prism.hitTarget) {
          hudInspectText.textContent = `SAFE route to ${data.prism.hitTarget} · Press Space to confirm`;
        } else if (data.surveyed === data.total && data.total > 0) {
          hudInspectText.textContent = 'Workshop survey complete · Press E for periscope view';
        } else if (data.periscopeActive) {
          hudInspectText.textContent = 'Periscope active · Sweep across instruments to inspect bracing';
        } else {
          hudInspectText.textContent = 'Rotate prism (←/→) to steer light beam through safe corridors';
        }
      }
    }, prism, sentry);

    // Wire UI actions
    btnStart.addEventListener('click', () => engine.setMode('playing'));

    btnControls.addEventListener('click', () => {
      const isHidden = controlsPanel.hidden;
      controlsPanel.hidden = !isHidden;
      btnControls.setAttribute('aria-expanded', String(isHidden));
    });

    btnResume.addEventListener('click', () => engine.setMode('playing'));
    btnReset.addEventListener('click', () => {
      engine.resetSurvey();
      engine.setMode('playing');
    });
    btnToMenu.addEventListener('click', () => engine.setMode('menu'));

    btnPeriscope.addEventListener('click', () => engine.togglePeriscope());
    btnAudio.addEventListener('click', () => engine.toggleAudio());
    btnPause.addEventListener('click', () => engine.setMode('paused'));
    btnPrismCcw.addEventListener('click', () => engine.rotatePrism(-1));
    btnPrismCw.addEventListener('click', () => engine.rotatePrism(1));
    btnPrismConfirm.addEventListener('click', () => engine.confirmPrism());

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
