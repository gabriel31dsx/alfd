(() => {
  if (!document.body.matches('.venice, .javlog') ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const splash = document.querySelector('.tracking-splash');
  const startedAt = performance.now();
  let finished = false;

  function finishSplash() {
    if (finished) return;
    finished = true;
    splash.classList.add('is-complete');
    window.setTimeout(() => { splash.hidden = true; }, 220);
  }

  window.setTimeout(finishSplash, 1500);
  window.addEventListener('load', () => {
    window.setTimeout(finishSplash, Math.max(0, 480 - (performance.now() - startedAt)));
  }, { once: true });
  document.addEventListener('focusin', () => {
    finishSplash();
    splash.hidden = true;
  }, { once: true });

  splash.hidden = false;
})();
