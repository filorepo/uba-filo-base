/* Code-native, equal-sized format icons. Labels live in aria-label/title, not SVG text. */
(() => {
  const shapes = {
    ".pdf": '<path d="M8 18c3-4 5-9 4-11-2-1-1 6 2 8 3 2 5 1 4 0-2-1-8 0-11 2-2 2 0 3 1 1Z"/>',
    ".docx": '<path d="m7 11 2 7 3-5 3 5 2-7"/>',
    ".md": '<path d="M6 18v-6l3 3 3-3v6m4-6v6m-2-2 2 2 2-2"/>',
    ".mp4": '<path d="m10 11 5 3-5 3Z"/>',
    ".mp3": '<path d="M14 10v7m0-7 3 1M14 17c-3-2-5 2-2 2 1 0 2-1 2-2Z"/>',
  };
  function file(ext) {
    const content = shapes[ext] || '<path d="M8 12h8M8 15h8M8 18h5"/>';
    const kind = ext === ".pdf" ? "pdf" : ext === ".docx" ? "docx" : "generic";
    return `<svg class="file-icon file-icon-${kind}" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H5a1 1 0 0 0-1 1v18a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V8ZM14 2v6h6"/>${content}</svg>`;
  }
  window.ViewerIcons = {file};
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-file-icon]").forEach(el => {el.innerHTML = file(el.dataset.fileIcon);});
  });
})();
