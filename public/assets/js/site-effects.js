'use strict';
(() => {
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.classList.add('site-loading');
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    root.classList.remove('site-loading');
  };
  if (reducedMotion) finish();
  else window.addEventListener('load', finish, { once: true });
  window.setTimeout(finish, reducedMotion ? 0 : 2400);
})();
