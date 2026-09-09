/* Compact card layout without moving nodes or rebuilding the HOME on scroll. */
(() => {
  let observer, frame;
  function disconnect() { observer?.disconnect(); cancelAnimationFrame(frame); observer = null; }
  function mount(grid) {
    disconnect();
    if (!grid || !window.ResizeObserver) return;
    grid.classList.add("is-masonry");
    const layout = () => {
      if (!grid.isConnected) { disconnect(); return; }
      const gap = parseFloat(getComputedStyle(grid).columnGap) || 16;
      const sizes = [...grid.children].map(card => [card, Math.ceil(card.getBoundingClientRect().height + gap)]);
      for (const [card, height] of sizes) {
        const span = `span ${Math.max(1, height)}`;
        if (card.style.gridRowEnd !== span) card.style.gridRowEnd = span;
      }
    };
    observer = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(layout); });
    for (const card of grid.children) observer.observe(card);
    layout();
  }
  window.HomeLayout = {mount, disconnect};
})();
