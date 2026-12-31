'use strict';
(() => {
  const root = document.documentElement;
  root.classList.add('site-loading');
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    root.classList.remove('site-loading');
  };
  window.addEventListener('load', finish, { once: true });
  window.setTimeout(finish, 2400);
})();
