/* GradualBlur adapted from React Bits' official implementation. */
(() => {
  const mount = () => {
    if (document.querySelector('.gradual-blur')) return;
    const host = document.createElement('div');
    host.className = 'gradual-blur';
    host.setAttribute('aria-hidden', 'true');
    host.innerHTML = '<div class="gradual-blur-edge gradual-blur-top"></div><div class="gradual-blur-edge gradual-blur-bottom"></div>';
    document.body.append(host);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
