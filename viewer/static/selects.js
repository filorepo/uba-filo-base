/* Styled single-choice controls; retain the native select as the value/change API. */
(() => {
  let current = null, sequence = 0;
  document.addEventListener('pointerdown', event => {
    if (current && !current.root.contains(event.target)) current.close();
  });
  window.ViewerSelects = {
    enhance(select) {
      if (!select || select.dataset.enhanced) return;
      const label = select.closest('label');
      if (!label) return;
      select.dataset.enhanced = 'true';
      const name = select.getAttribute('aria-label') || [...label.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
      const field = document.createElement('div');
      field.className = 'learning-select-field';
      if (label.id) field.id = label.id;
      field.append(...label.childNodes);
      label.replaceWith(field);
      const root = document.createElement('div');
      root.className = 'viewer-select';
      const trigger = document.createElement('button');
      trigger.type = 'button'; trigger.className = 'repo-trigger';
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-expanded', 'false');
      const caption = document.createElement('span');
      caption.className = 'repo-trigger-label';
      const arrow = document.createElement('span');
      arrow.className = 'repo-trigger-chev'; arrow.innerHTML = window.ViewerIcons.icon('nav-arrow-down'); arrow.setAttribute('aria-hidden', 'true');
      trigger.append(caption, arrow);
      const menu = document.createElement('div');
      menu.className = 'repo-menu'; menu.id = `viewer-select-${++sequence}`;
      menu.setAttribute('role', 'listbox'); menu.setAttribute('aria-label', name); menu.hidden = true;
      trigger.setAttribute('aria-controls', menu.id);
      let buttons = [];
      function rebuild() {
      menu.replaceChildren();
      buttons = [...select.options].map(option => {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'repo-option'; button.tabIndex = -1;
        button.setAttribute('role', 'option'); button.textContent = option.textContent;
        button.disabled = option.disabled;
        button.addEventListener('click', () => {
          select.value = option.value; sync(); close(true);
          select.dispatchEvent(new Event('change', {bubbles:true}));
        });
        menu.append(button); return button;
      });
      sync();
      }
      rebuild();
      select.addEventListener('reading:options', rebuild);
      function sync() {
        caption.textContent = select.selectedOptions[0]?.textContent || '';
        trigger.setAttribute('aria-label', `${name}: ${caption.textContent}`);
        buttons.forEach((b,i) => b.setAttribute('aria-selected', String(i === select.selectedIndex)));
      }
      function close(focus = false) {
        menu.hidden = true; trigger.setAttribute('aria-expanded', 'false');
        if (current?.root === root) current = null;
        if (focus) trigger.focus();
      }
      function open() {
        if (select.disabled) return;
        current?.close(); current = {root, close}; menu.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        (buttons[select.selectedIndex] || buttons[0])?.focus();
      }
      trigger.addEventListener('click', () => menu.hidden ? open() : close());
      root.addEventListener('focusout', event => { if (!root.contains(event.relatedTarget)) close(); });
      root.addEventListener('keydown', event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === 'Tab') { close(); return; }
        // Keep application shortcuts out of the open choice list.
        event.stopPropagation();
        if (event.key === 'Escape') { event.preventDefault(); close(true); return; }
        if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
          event.preventDefault();
          if (menu.hidden) { open(); return; }
          const enabled = buttons.filter(b => !b.disabled), i = enabled.indexOf(document.activeElement);
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length-1 : (i + (event.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length;
          enabled[next]?.focus();
        } else if (event.key.length === 1 && event.key !== ' ') {
          event.preventDefault();
          if (menu.hidden) open();
          buttons.find(b => !b.disabled && b.textContent.toLocaleLowerCase().startsWith(event.key.toLocaleLowerCase()))?.focus();
        }
      });
      select.addEventListener('change', sync);
      select.addEventListener('reading:sync', sync);
      select.hidden = true; select.style.display = 'none';
      root.append(trigger, menu); select.after(root); sync();
    }
  };
})();
