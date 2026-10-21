(() => {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  function burst(x, y) {
    if (reducedMotion?.matches) return;
    const layer = document.createElement('span');
    layer.className = 'click-spark';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = `${x}px`;
    layer.style.top = `${y}px`;
    const colors = ['#68d9ff', '#ffffff', '#ffd166', '#9b8cff'];
    for (let i = 0; i < 10; i += 1) {
      const spark = document.createElement('i');
      spark.style.setProperty('--spark-angle', `${i * 36 + (Math.random() * 12 - 6)}deg`);
      spark.style.setProperty('--spark-distance', `${18 + Math.random() * 17}px`);
      spark.style.setProperty('--spark-delay', `${Math.random() * 55}ms`);
      spark.style.setProperty('--spark-color', colors[i % colors.length]);
      layer.append(spark);
    }
    document.body.append(layer);
    window.setTimeout(() => layer.remove(), 650);
  }

  function burstAt(element) {
    if (!element?.isConnected || element.hidden) return;
    const rect = element.getBoundingClientRect();
    burst(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  window.ViewerClickSpark = { burstAt };

  document.addEventListener('click', (event) => {
    const hasPointer = event.detail !== 0 && Number.isFinite(event.clientX) && Number.isFinite(event.clientY);
    if (hasPointer) {
      burst(event.clientX, event.clientY);
      return;
    }

    const target = event.target.closest?.('button,[role="button"],[role="switch"],input[type="checkbox"]');
    if (!target) return;
    burstAt(target);
  }, true);
})();
