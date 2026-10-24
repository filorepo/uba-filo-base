/* One native editing host, with lossless source reuse for untouched tokens. */
(() => {
  'use strict';
  const snapshot = node => {
    if(node.nodeType!==Node.ELEMENT_NODE)return `${node.nodeType}:${node.nodeValue}`;
    const clone=node.cloneNode(true);
    for(const mark of clone.querySelectorAll('.markdown-inline-remove'))mark.remove();
    for(const mark of clone.querySelectorAll('.markdown-inline-add'))mark.replaceWith(...mark.childNodes);
    return clone.outerHTML;
  };

  function prepareImages(fragment, session) {
    if (typeof session.resolveImageSrc !== 'function') return;
    for (const image of fragment.querySelectorAll('img[src]')) {
      const original = image.getAttribute('src') || '';
      const resolved = session.resolveImageSrc(original);
      if (!resolved || resolved === original) continue;
      image.dataset.mdEditSrcOriginal = original;
      image.setAttribute('src', resolved);
    }
  }

  function render(session) {
    const source = session.textarea.value;
    const tokens = window.marked.lexer(source);
    const groups = [], byNode = new Map(), byId = new Map(), byComment = new Map();
    session.preview.replaceChildren();
    session.preview.contentEditable = 'true';
    session.preview.spellcheck = true;
    let prefix = '', cursor = 0;
    function keepInvisible(raw) {
      if (!raw) return;
      if (raw.trim()) {
        // Invisible source has its own position, so changing its neighbouring
        // paragraph cannot move footnote delimiters or reference definitions.
        const node = document.createComment(`md-editor-source:${groups.length}`);
        const group = { index: groups.length, raw, type: 'source', nodes: [node], snapshots: [snapshot(node)] };
        byNode.set(node, group);
        byComment.set(node.nodeValue, group);
        groups.push(group);
        session.preview.append(node);
        return;
      }
      const previous = groups.at(-1);
      if (previous) {
        previous.raw += raw;
      } else prefix += raw;
    }
    for (const token of tokens) {
      const raw = token.raw || '';
      const start = source.indexOf(raw, cursor);
      if (start < 0) throw new Error('No se pudo localizar un bloque en el Markdown original');
      // Marked keeps link definitions in lexer metadata rather than emitting
      // them as rendered tokens. Preserve those source gaps as well.
      keepInvisible(source.slice(cursor, start));
      cursor = start + raw.length;
      const template = document.createElement('template');
      // Keep reference-style links available when rendering individual tokens.
      const batch = [token];
      batch.links = tokens.links;
      template.innerHTML = window.ViewerMarkdown.clean(window.marked.parser(batch));
      prepareImages(template.content, session);
      const nodes = Array.from(template.content.childNodes);
      if (!nodes.length) {
        keepInvisible(raw);
        continue;
      }
      const group = { index: groups.length, raw: token.raw || '', type: token.type, nodes };
      for (const node of nodes) {
        byNode.set(node, group);
        if (node.nodeType === Node.ELEMENT_NODE) {
          const id = String(byId.size);
          node.dataset.mdEditToken = id;
          byId.set(id, group);
        }
      }
      group.snapshots = nodes.map(snapshot);
      groups.push(group);
      session.preview.append(template.content);
    }
    keepInvisible(source.slice(cursor));
    session.editDocument = { byNode, byId, byComment, prefix };
  }

  function html(node) {
    const copy = node.cloneNode(true);
    if(copy.nodeType===1){for(const mark of copy.querySelectorAll('.markdown-inline-remove'))mark.remove();for(const mark of copy.querySelectorAll('.markdown-inline-add'))mark.replaceWith(...mark.childNodes);}
    if (copy.nodeType !== Node.ELEMENT_NODE) return `<!--${copy.nodeValue}-->`;
    for (const image of [copy, ...copy.querySelectorAll('img[data-md-edit-src-original]')]) {
      if (image.matches?.('img[data-md-edit-src-original]')) {
        image.setAttribute('src', image.dataset.mdEditSrcOriginal);
        image.removeAttribute('data-md-edit-src-original');
      }
    }
    for (const element of [copy, ...copy.querySelectorAll('[data-md-edit-token]')]) element.removeAttribute('data-md-edit-token');
    return copy.outerHTML;
  }

  function inline(parent) {
    return Array.from(parent.childNodes).map(child => {
      if (child.nodeType === Node.TEXT_NODE) return child.nodeValue;
      if (child.nodeType === Node.COMMENT_NODE) return html(child);
      if (child.nodeType !== Node.ELEMENT_NODE || child.classList.contains('markdown-inline-remove')) return '';
      const tag = child.tagName.toLowerCase(), body = inline(child);
      if (tag === 'strong' || tag === 'b') return `**${body}**`;
      if (tag === 'em' || tag === 'i') return `*${body}*`;
      if (tag === 'del' || tag === 's') return `~~${body}~~`;
      if (tag === 'code') return `\`${child.textContent}\``;
      if (tag === 'a') return `[${body}](${child.getAttribute('href') || ''})`;
      if (tag === 'img') return `![${child.getAttribute('alt') || ''}](${child.dataset.mdEditSrcOriginal || child.getAttribute('src') || ''})`;
      if (tag === 'sup' || tag === 'sub') return `<${tag}>${body}</${tag}>`;
      if (tag === 'br') return child === parent.lastChild ? '' : '  \n';
      if (tag === 'div' || tag === 'p') return `${child.previousSibling ? '  \n' : ''}${body}`;
      return body;
    }).join('');
  }

  function block(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.trim() ? `${node.nodeValue}\n\n` : '';
    if (node.nodeType === Node.COMMENT_NODE) return `${html(node)}\n`;
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = node.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) return `${'#'.repeat(Number(tag[1]))} ${inline(node)}\n\n`;
    if (tag === 'p') return `${inline(node)}\n\n`;
    if (tag === 'div') {
      return Array.from(node.children).some(el => /^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|PRE|TABLE)$/.test(el.tagName))
        ? Array.from(node.childNodes).map(block).join('') : `${inline(node)}\n\n`;
    }
    if (tag === 'pre') {
      const code = node.querySelector('code');
      const language = code?.className.match(/(?:^|\s)language-([^\s]+)/)?.[1] || '';
      const fence = '`'.repeat(Math.max(3, ...(node.textContent.match(/`+/g) || []).map(run => run.length + 1)));
      return `${fence}${language}\n${node.textContent.replace(/\n$/, '')}\n${fence}\n\n`;
    }
    if (tag === 'blockquote') {
      const body = Array.from(node.childNodes).map(block).join('').trimEnd();
      return `${body.split('\n').map(line => `> ${line}`).join('\n')}\n\n`;
    }
    if (tag === 'ul' || tag === 'ol') {
      const start = Number(node.getAttribute('start')) || 1;
      return `${Array.from(node.children).filter(li => li.tagName === 'LI').map((li, index) => {
        const children = Array.from(li.childNodes);
        const nested = children.filter(child => child.nodeType === Node.ELEMENT_NODE && /^(UL|OL)$/.test(child.tagName));
        const body = inline({ childNodes: children.filter(child => !nested.includes(child)) }).trimEnd();
        const marker = tag === 'ol' ? `${start + index}.` : '-';
        return `${marker} ${body}${nested.map(list => `\n${block(list).trimEnd().split('\n').map(line => `    ${line}`).join('\n')}`).join('')}`;
      }).join('\n')}\n\n`;
    }
    if (tag === 'hr') return '---\n\n';
    if (tag === 'br') return '';
    // Tables and HTML retain their full structure instead of flattening cells.
    return `${html(node)}\n\n`;
  }

  function read(session) {
    const { byNode, byId, byComment, prefix } = session.editDocument;
    const nodes = Array.from(session.preview.childNodes), reused = new Set();
    let output = prefix, previous = null;
    session.sourceBlocks=[];
    function append(text, group = null) {
      if (!text) return;
      // Original adjacent groups concatenate byte-for-byte. A native edit may
      // create/remove/merge blocks, so new boundaries need Markdown separation.
      const adjacent = group && previous && group.index === previous.index + 1;
      if (output && !output.endsWith('\n\n') && previous !== undefined && !adjacent) {
        output += output.endsWith('\n') ? '\n' : '\n\n';
      }
      output += text;
      previous = group;
    }
    // The prefix already belongs immediately before the first rendered token.
    previous = undefined;
    for (let index = 0; index < nodes.length;) {
      const node = nodes[index];
      const group = byNode.get(node) || byId.get(node.dataset?.mdEditToken) || (node.nodeType === Node.COMMENT_NODE && byComment.get(node.nodeValue));
      const intact = group && !reused.has(group) && group.snapshots.every((value, offset) => nodes[index + offset] && snapshot(nodes[index + offset]) === value);
      if (intact) {
        append(group.raw, group);
        session.sourceBlocks.push({nodes:nodes.slice(index,index+group.nodes.length),raw:group.raw,start:output.length-group.raw.length});
        reused.add(group);
        index += group.nodes.length;
      } else {
        const raw=group?.type === 'html' && node.nodeType !== Node.TEXT_NODE ? `${html(node)}\n` : block(node);
        append(raw);session.sourceBlocks.push({nodes:[node],raw,start:output.length-raw.length});
        index++;
      }
    }
    return output;
  }

  window.ViewerMarkdownEditor = { render, read };
})();
