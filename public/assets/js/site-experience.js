'use strict';

(() => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return;

  const loadClassic = (src, ready) => new Promise((resolve, reject) => {
    if (ready()) return resolve();
    const existing = document.querySelector('script[data-liso-lib="' + src + '"]');
    if (existing) {
      existing.addEventListener('load', resolve, { once: true });
      existing.addEventListener('error', reject, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.lisoLib = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Optional animation library failed to load'));
    document.head.append(script);
  });

  const updateProgress = (node) => {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const amount = scrollable > 0 ? window.scrollY / scrollable : 0;
    node.style.transform = 'scaleX(' + Math.max(0, Math.min(1, amount)).toFixed(4) + ')';
  };

  const start = async () => {
    const progress = document.createElement('div');
    progress.className = 'liso-scroll-progress';
    progress.setAttribute('aria-hidden', 'true');
    document.body.append(progress);

    const results = await Promise.allSettled([
      loadClassic('https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/gsap.min.js', () => Boolean(window.gsap)),
      loadClassic('https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/ScrollTrigger.min.js', () => Boolean(window.ScrollTrigger)),
      loadClassic('https://unpkg.com/lenis@1.3.32/dist/lenis.min.js', () => Boolean(window.Lenis)),
      loadClassic('https://cdnjs.cloudflare.com/ajax/libs/vanilla-tilt/1.8.1/vanilla-tilt.min.js', () => Boolean(window.VanillaTilt))
    ]);
    results.forEach((result) => {
      if (result.status === 'rejected') {
        console.warn('[LISO LAB] Optional motion dependency unavailable.', result.reason);
      }
    });

    const gsap = window.gsap || null;
    const ScrollTrigger = window.ScrollTrigger || null;
    const Lenis = window.Lenis || null;
    const VanillaTilt = window.VanillaTilt || null;
    let motion = null;
    try {
      motion = await import('https://cdn.jsdelivr.net/npm/motion@15.0.3/+esm');
    } catch (error) {
      console.warn('[LISO LAB] Motion enhancement unavailable.', error);
    }

    const canUseScrollTrigger = Boolean(gsap && ScrollTrigger);
    if (canUseScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);
      gsap.to(progress, {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: document.documentElement,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.18
        }
      });
    } else {
      let ticking = false;
      const onScroll = () => {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(() => {
          updateProgress(progress);
          ticking = false;
        });
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });
      updateProgress(progress);
    }

    if (gsap && ScrollTrigger) {
      const hero = document.querySelector('.home-copy, .catalog-page-heading, .launcher-copy, .detail-hero');
      if (hero) {
        gsap.fromTo(hero,
          { autoAlpha: 0, y: 18, filter: 'blur(6px)' },
          {
            autoAlpha: 1, y: 0, filter: 'blur(0px)',
            duration: 0.78, ease: 'power2.out', clearProps: 'filter'
          }
        );
      }
      const selectors = [
        '.home-proof-grid > *', '.home-section-head', '.section-heading',
        '.problem-card', '.principle-card', '.tool-feature-card',
        '.tool-secondary-card', '.creator-panel', '.launcher-panel',
        '.launcher-card', '.paketscope-release-card', '.sorot-release-card',
        '.detail-layout > *'
      ];
      gsap.utils.toArray(selectors.join(',')).forEach((element, index) => {
        if (hero && (element === hero || hero.contains(element))) return;
        gsap.fromTo(element,
          { autoAlpha: 0, y: 20, filter: 'blur(5px)' },
          {
            autoAlpha: 1, y: 0, filter: 'blur(0px)',
            duration: 0.66, delay: (index % 3) * 0.035,
            ease: 'power2.out', clearProps: 'filter',
            scrollTrigger: { trigger: element, start: 'top 88%', once: true }
          }
        );
      });
    }

    if (Lenis) {
      try {
        const lenis = new Lenis({
          autoRaf: !canUseScrollTrigger,
          smoothWheel: true,
          lerp: 0.085,
          anchors: { offset: -86 }
        });
        if (canUseScrollTrigger) {
          lenis.on('scroll', ScrollTrigger.update);
          gsap.ticker.add((time) => lenis.raf(time * 1000));
          gsap.ticker.lagSmoothing(0);
        }
        window.LISO_LENIS = lenis;
      } catch (error) {
        console.warn('[LISO LAB] Lenis initialisation skipped.', error);
      }
    }

    const revealWithObserver = (element) => {
      if (element.dataset.lisoObserverReveal) return;
      element.dataset.lisoObserverReveal = 'true';
      element.classList.add('liso-motion-reveal');
      if (!('IntersectionObserver' in window)) {
        element.classList.add('is-motion-visible');
        return;
      }
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-motion-visible');
          observer.unobserve(entry.target);
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -5% 0px' });
      observer.observe(element);
    };

    const revealWithMotion = (element) => {
      if (element.dataset.lisoMotionReveal) return;
      if (!motion || typeof motion.inView !== 'function' || typeof motion.animate !== 'function') {
        revealWithObserver(element);
        return;
      }
      element.dataset.lisoMotionReveal = 'true';
      motion.inView(element, (target) => {
        motion.animate(target, {
          opacity: [0.72, 1],
          filter: ['blur(3px)', 'blur(0px)'],
          y: [8, 0]
        }, {
          duration: 0.48,
          ease: [0.22, 1, 0.36, 1]
        });
      }, { amount: 0.12 });
    };

    const attachTilt = (element) => {
      if (element.dataset.lisoTiltReady) return;
      element.dataset.lisoTiltReady = 'true';
      element.classList.add('liso-tilt-target');
      if (VanillaTilt && typeof VanillaTilt.init === 'function') {
        VanillaTilt.init(element, {
          max: 4,
          speed: 520,
          scale: 1.012,
          glare: true,
          'max-glare': 0.11,
          gyroscope: false,
          reverse: false
        });
        return;
      }
      element.addEventListener('pointermove', (event) => {
        if (!event.isPrimary || event.pointerType === 'touch') return;
        const rect = element.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;
        const rotateY = (x - 0.5) * 4.5;
        const rotateX = (0.5 - y) * 4.5;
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
      const selectors = '.software-card,.problem-card,.principle-card,.tool-feature-card,.tool-secondary-card,.creator-panel,.launcher-card';
      if (root.matches && root.matches(selectors)) {
        attachTilt(root);
        if (!canUseScrollTrigger) revealWithMotion(root);
      }
      if (!root.querySelectorAll) return;
      root.querySelectorAll(selectors).forEach((element) => {
        attachTilt(element);
        if (!canUseScrollTrigger) revealWithMotion(element);
      });
    };

    attach(document);
    const observer = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach((node) => {
        if (node.nodeType === 1) attach(node);
      }));
    });
    observer.observe(document.body, { childList: true, subtree: true });

    if (canUseScrollTrigger) ScrollTrigger.refresh();
    window.LISO_EXPERIENCE_READY = true;
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { void start(); }, { once: true });
  } else {
    void start();
  }
})();
