'use strict';

(() => {
  const start = () => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || !('IntersectionObserver' in window)) return;

    const selectors = [
      '.home-copy',
      '.showcase-wrap',
      '.home-proof-grid > *',
      '.home-section-head',
      '.section-heading',
      '.problem-card',
      '.tool-feature-card',
      '.tool-secondary-card',
      '.principle-card',
      '.detail-layout > *',
      '.paketscope-release-card',
      '.sorot-release-card',
      '.launcher-hero',
      '.launcher-panel'
    ];
    const targets = [...new Set(document.querySelectorAll(selectors.join(',')))];
    if (!targets.length) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

    document.documentElement.classList.add('liso-motion-ready');
    targets.forEach((node, index) => {
      node.classList.add('liso-reveal');
      node.style.setProperty('--liso-motion-delay', String((index % 4) * 55) + 'ms');
      observer.observe(node);
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
