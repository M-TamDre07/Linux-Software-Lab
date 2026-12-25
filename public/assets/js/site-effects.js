'use strict';
(() => {
 const root=document.documentElement;
 const started=performance.now();
 root.classList.add('site-loading');
 let finished=false;
 const finish=()=>{
  if(finished)return;
  const remaining=Math.max(0,260-(performance.now()-started));
  if(remaining){window.setTimeout(finish,remaining);return;}
  finished=true;
  root.classList.remove('site-loading');
 };
 window.addEventListener('load',finish,{once:true});
 window.setTimeout(finish,5200);

 const reveal=()=>{
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  // Use the page-specific motion controller where it already exists.
  if(document.querySelector('script[src="/assets/js/motion.js"]'))return;
  const selectors=[
   '.problem-card','.tool-feature-card','.tool-secondary-card','.principle-card',
   '.software-card','.sorot-release-card','.paketscope-release-card',
   '.launcher-panel','.launcher-card','.detail-layout > *',
   '.notice-card','.security-notice-card','main article','main section'
  ];
  const nodes=[...new Set(document.querySelectorAll(selectors.join(',')))].filter(n=>!n.classList.contains('site-sweep-reveal'));
  if(!nodes.length)return;
  root.classList.add('site-effects-ready');
  if(!('IntersectionObserver' in window)){nodes.forEach(n=>n.classList.add('is-visible'));return;}
  const observer=new IntersectionObserver(entries=>{
   entries.forEach(entry=>{if(!entry.isIntersecting)return;entry.target.classList.add('is-visible');observer.unobserve(entry.target);});
  },{threshold:.12,rootMargin:'0px 0px -5% 0px'});
  nodes.forEach((node,index)=>{
   node.classList.add('site-sweep-reveal');
   node.style.setProperty('--liso-sweep-delay',String((index%4)*60)+'ms');
   observer.observe(node);
  });
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',reveal,{once:true});
 else reveal();
})();
