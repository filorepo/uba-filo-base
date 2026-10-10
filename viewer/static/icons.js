/* Iconoir adapter and code-native, equal-sized format icons. */
(() => {
  function icon(name, label = "", className = "", size = "") {
    const labelAttrs = label ? ` role="img" aria-label="${escapeAttr(label)}"` : ' aria-hidden="true"';
    const sizeAttr = size ? ` data-icon-size="${escapeAttr(size)}"` : "";
    return `<span class="iconoir-icon iconoir-${escapeAttr(name)} ${escapeAttr(className)}"${sizeAttr}${labelAttrs}></span>`;
  }
  function escapeAttr(value) {
    return String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"}[ch]));
  }
  const shapes = {
    ".pdf": '<path d="M8 18c3-4 5-9 4-11-2-1-1 6 2 8 3 2 5 1 4 0-2-1-8 0-11 2-2 2 0 3 1 1Z"/>',
    ".docx": '<path d="m7 11 2 7 3-5 3 5 2-7"/>',
    ".md": '<path d="M6 18v-6l3 3 3-3v6m4-6v6m-2-2 2 2 2-2"/>',
    ".mp4": '<path d="m10 11 5 3-5 3Z"/>',
    ".mp3": '<path d="M14 10v7m0-7 3 1M14 17c-3-2-5 2-2 2 1 0 2-1 2-2Z"/>',
  };
  function file(ext) {
    const names = {".pdf":"page-star", ".docx":"page-edit", ".md":"page", ".txt":"page", ".mp4":"video-camera", ".mp3":"sound-high", ".epub":"book"};
    const kind = ext === ".pdf" ? "pdf" : ext === ".docx" ? "docx" : "generic";
    return icon(names[ext] || "page", "", `file-icon file-icon-${kind}`);
  }
  window.ViewerIcons = {file, icon};
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-file-icon]").forEach(el => {el.innerHTML = file(el.dataset.fileIcon);});
    document.querySelectorAll("[data-icon]").forEach(el => {
      const name = el.dataset.icon;
      const label = el.getAttribute("aria-label") || "";
      el.replaceWith(document.createRange().createContextualFragment(icon(name, label, el.className.replace(/\biconoir-icon\b/g, ""), el.dataset.iconSize)));
    });
  });
})();
