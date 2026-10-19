/* Orbe's first screen. Effects are local, with an explicit navigation lifecycle. */
(() => {
  'use strict';
  let release = null;

  function dispose() {
    release?.();
    release = null;
  }

  function mount(host) {
    dispose();
    host.className = 'orbe-page';
    host.setAttribute('aria-label', 'Orbe');
    host.innerHTML = `
      <div class="orbe-loading" role="status" aria-label="Cargando Orbe">
        <div class="orbe-ball crystalized-ball" aria-hidden="true">
          <div class="orbe-ball-fallback"></div>
        </div>
        <h1 class="orbe-wordmark tech-text">
          <span class="orbe-word">Orbe</span>
          <canvas class="tech-text-canvas" aria-hidden="true"></canvas>
        </h1>
        <span class="orbe-loading-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      </div>`;
    const viewport = host.parentElement;
    viewport.classList.add('is-orbe');
    const ball = host.querySelector('.orbe-ball');
    const title = host.querySelector('.orbe-wordmark');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let stopBall;
    let stopText;

    function startEffects() {
      stopBall?.();
      stopText?.();
      stopBall = stopText = null;
      ball.classList.remove('effect-ready');
      title.classList.remove('effect-ready');
      // A quiet static fallback also covers devices without WebGL2 or canvas.
      if (motion.matches) return;
      try {
        stopBall = window.CrystalizedBallEffect.mount(ball, {
          preset: 'nebula', color: '#9e8cff', size: 0.72,
          particleCount: 12000, speed: 0.65, dustSpeed: 0.65,
        });
        if (stopBall) ball.classList.add('effect-ready');
      } catch (error) {
        ball.querySelectorAll('canvas').forEach(canvas => canvas.remove());
        console.warn('Orbe: esfera estática disponible.', error);
      }
      try {
        stopText = window.TechTextEffect.mount(title, {
          text: 'Orbe', fontFamily: 'Encode Sans, sans-serif', fontWeight: 500,
          fontSize: 104, color: '#f3f1ff', accentColor: '#b9a8ff',
          intro: 'assemble', introDuration: 2, guides: true, reach: 130,
        });
        if (stopText) title.classList.add('effect-ready');
      } catch (error) {
        console.warn('Orbe: título estático disponible.', error);
      }
    }

    motion.addEventListener('change', startEffects);
    startEffects();
    release = () => {
      motion.removeEventListener('change', startEffects);
      stopBall?.();
      stopText?.();
      viewport.classList.remove('is-orbe');
    };
  }

  window.OrbeUI = Object.freeze({ mount, dispose });
})();
