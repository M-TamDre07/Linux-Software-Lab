'use strict';
(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const loadScript = (src, ready) => new Promise((resolve, reject) => {
    if (ready()) return resolve();
    const current = document.querySelector('script[data-liso-lib="' + src + '"]');
    if (current) {
      current.addEventListener('load', resolve, { once: true });
      current.addEventListener('error', reject, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.lisoLib = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Optional motion dependency failed'));
    document.head.append(script);
  });

  const start = async () => {
    const progress = document.createElement('div');
    progress.className = 'liso-scroll-progress';
    progress.setAttribute('aria-hidden', 'true');
    document.body.append(progress);

    let gsap = null;
    let ScrollTrigger = null;
    let Lenis = null;
    let motion = null;
    try {
      await loadScript('https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/gsap.min.js', () => Boolean(window.gsap));
      await loadScript('https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/ScrollTrigger.min.js', () => Boolean(window.ScrollTrigger));
      await loadScript('https://unpkg.com/lenis@1.3.32/dist/lenis.min.js', () => Boolean(window.Lenis));
      gsap = window.gsap;
      ScrollTrigger = window.ScrollTrigger;
      Lenis = window.Lenis;
      motion = await import('https://cdn.jsdelivr.net/npm/motion@15.0.3/+esm');
    } catch (error) {
      document.documentElement.classList.add('liso-motion-fallback');
      console.warn('[LISO LAB] Motion enhancement unavailable; basic page interactions remain active.', error);
    }

    if (gsap && ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);
      gsap.to(progress, {
        scaleX: 1, ease: 'none',
        scrollTrigger: { trigger: document.documentElement, start: 'top top', end: 'bottom bottom', scrub: 0.18 }
      });
      const hero = document.querySelector('.home-copy, .catalog-page-heading, .launcher-hero, .detail-hero');
      if (hero) {
        gsap.fromTo(hero,
          { autoAlpha: 0, y: 20, filter: 'blur(7px)' },
          { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.85, ease: 'power2.out', clearProps: 'filter' }
        );
      }
      const reveal = gsap.utils.toArray(
        '.home-proof-grid > *, .home-section-head, .section-heading, .problem-card, .principle-card, .tool-feature-card, .tool-secondary-card, .creator-panel, .launcher-panel, .paketscope-release-card, .sorot-release-card, .detail-layout > *'
      );
      reveal.forEach((element, index) => {
        if (element === hero || (hero && hero.contains(element))) return;
        gsap.fromTo(element,
          { autoAlpha: 0, y: 22, filter: 'blur(5px)' },
          {
            autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.72,
            delay: (index % 3) * 0.035, ease: 'power2.out', clearProps: 'filter',
            scrollTrigger: { trigger: element, start: 'top 88%', once: true }
          }
        );
      });
      if (Lenis) {
        try {
          const lenis = new Lenis({ autoRaf: false, smoothWheel: true, lerp: 0.085, anchors: { offset: -86 } });
          lenis.on('scroll', ScrollTrigger.update);
          gsap.ticker.add((time) => lenis.raf(time * 1000));
          gsap.ticker.lagSmoothing(0);
          window.LISO_LENIS = lenis;
        } catch (error) {
          console.warn('[LISO LAB] Lenis initialisation skipped.', error);
        }
      }
      ScrollTrigger.refresh();
    }

    const revealWithMotion = (element) => {
      if (!motion || typeof motion.inView !== 'function' || typeof motion.animate !== 'function') return;
      motion.inView(element, (target) => {
        motion.animate(target, { opacity: [0, 1], filter: ['blur(4px)', 'blur(0px)'] }, {
          duration: 0.55, ease: [0.22, 1, 0.36, 1]
        });
      }, { amount: 0.12 });
    };
    const addTilt = (element) => {
      if (element.dataset.lisoTiltReady) return;
      element.dataset.lisoTiltReady = 'true';
      element.classList.add('liso-tilt-target');
      element.addEventListener('pointermove', (event) => {
        if (!event.isPrimary || event.pointerType === 'touch') return;
        const rect = element.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;
        const rotateY = (x - 0.5) * 5.5;
        const rotateX = (0.5 - y) * 5.5;
        element.style.transform = 'perspective(1100px) rotateX(' + rotateX.toFixed(2) +
          'deg) rotateY(' + rotateY.toFixed(2) + 'deg) translateY(-2px)';
        element.classList.add('is-tilting');
      });
      const reset = () => {
        element.style.removeProperty('transform');
        element.classList.remove('is-tilting');
      };
      element.addEventListener('pointerleave', reset);
      element.addEventListener('pointercancel', reset);
    };
    const attach = (root) => {
      if (root.matches && root.matches('.liso-tilt-target,.software-card,.problem-card,.principle-card,.tool-feature-card,.tool-secondary-card,.creator-panel,.launcher-card')) {
        addTilt(root);
        if (root.matches('.software-card')) revealWithMotion(root);
      }
      if (!root.querySelectorAll) return;
      root.querySelectorAll('.software-card,.problem-card,.principle-card,.tool-feature-card,.tool-secondary-card,.creator-panel,.launcher-card').forEach((element) => {
        addTilt(element);
        if (element.matches('.software-card')) revealWithMotion(element);
      });
    };
    attach(document);
    const mutations = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach((node) => {
        if (node.nodeType === 1) attach(node);
      }));
    });
    mutations.observe(document.body, { childList: true, subtree: true });
    window.LISO_EXPERIENCE_READY = true;
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { void start(); }, { once: true });
  else void start();
})();
