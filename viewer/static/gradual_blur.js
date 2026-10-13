/* Reading-pane GradualBlur adapted from React Bits. */
(() => {
  const mount = () => {
    if (document.querySelector('.gradual-blur')) return;
    const host = document.createElement('div');
    host.className = 'gradual-blur';
    host.setAttribute('aria-hidden', 'true');
    const layers = '<i></i>'.repeat(6);
    host.innerHTML = `<div class="gradual-blur-edge gradual-blur-top">${layers}</div><div class="gradual-blur-edge gradual-blur-bottom">${layers}</div>`;
    document.body.append(host);

    const viewport = document.getElementById('viewport');
    if (!viewport) return;
    let updateFrame = 0;
    const update = () => {
      updateFrame = 0;
      const rect = viewport.getBoundingClientRect();
      const style = getComputedStyle(viewport);
      const top = rect.top + (parseFloat(style.paddingTop) || 0);
      const left = rect.left + (parseFloat(style.paddingLeft) || 0);
      host.style.top = `${Math.max(0, top)}px`;
      // Extend one pixel past each edge to cover subpixel rounding/antialiasing
      // where the reading pane meets the sidebar and the viewport boundary.
      host.style.left = `${Math.max(-1, left - 1)}px`;
      host.style.right = `${Math.max(-1, innerWidth - rect.right - 1)}px`;
      host.style.bottom = `${Math.max(0, innerHeight - rect.bottom)}px`;
      host.classList.toggle('is-reading', Boolean(viewport.querySelector('.reader')));
    };
    const scheduleUpdate = () => {
      if (!updateFrame) updateFrame = requestAnimationFrame(update);
    };
    const resize = new ResizeObserver(scheduleUpdate);
    resize.observe(viewport);
    new MutationObserver(scheduleUpdate).observe(document.body, {attributes:true, attributeFilter:['class']});
    viewport.addEventListener('transitionend', scheduleUpdate);
    window.addEventListener('resize', scheduleUpdate, {passive:true});
    document.addEventListener('viewer:md-ready', scheduleUpdate);
    document.addEventListener('viewer:md-leave', scheduleUpdate);
    scheduleUpdate();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
