/* Shared sanitized Markdown. DOMPurify is pinned locally; math renders afterward. */
(() => {
  "use strict";
  const escapeHtml=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const stripMdFences=text=>String(text || "").trim().replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/, "$1");
  function clean(html) {
    if (!window.DOMPurify) return `<pre>${escapeHtml(html)}</pre>`;
    return window.DOMPurify.sanitize(html, {USE_PROFILES:{html:true}, FORBID_TAGS:["iframe","object","embed","form","input","textarea","select","button","video","audio","style"], FORBID_ATTR:["style"], ALLOW_UNKNOWN_PROTOCOLS:false});
  }
  function normalizeLegacyMathMarkdown(text) {
    return String(text || "").replace(
      /^\[\s*\n([\s\S]*?)\n\]\s*$/gm,
      (match, body) => {
        const mathLike = /\\[a-zA-Z]+|[_^]|(?:^|\s)[PC](?:_\d+)?(?:\s|$)/m.test(body);
        return mathLike ? `$$\n${body}\n$$` : match;
      },
    );
  }

  function protectAlignedMathMarkdown(text) {
    const raw = String(text || "");
    if (!raw.includes("\\begin{aligned}")) return raw;
    // Historical comments may store one or two slashes at a row ending.
    // Marked consumes part of them, so preserve the two TeX slashes KaTeX needs.
    return raw.replace(
      /(^|[^\\])\\{1,2}[ \t]*\n/g,
      (_match, prefix) => `${prefix}\\\\\\\\\n`,
    );
  }

  function normalizeAlignedMathNodes(target) {
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.nodeValue || !node.nodeValue.includes("\\begin{aligned}")) continue;
      node.nodeValue = node.nodeValue.replace(
        /(^|[^\\])\\[ \t]*\n/g,
        (_match, prefix) => `${prefix}\\\\\n`,
      );
    }
  }

  function explicitFootnotes(text) {
    return String(text).replace(/^<!-- FOOTNOTE START id="([A-Za-z0-9_-]+)" -->[ \t]*\r?\n((?:(?!^<!-- FOOTNOTE (?:START|END) ).)*?)^<!-- FOOTNOTE END id="\1" -->[ \t]*(?=\r?$)/gms,
      (_match,id,body)=>`<div data-footnote-id="${id}">\n\n${body}\n\n</div>\n`);
  }
  function renderMarkdownHtml(text) {
    const raw = protectAlignedMathMarkdown(
      normalizeLegacyMathMarkdown(explicitFootnotes(stripMdFences(text))),
    ).replace(
      /^<!--\s*PAGE\s+(\d+)\s*-->[ \t]*\n\s*\1[ \t]*(?=\n|$)/gm,
      (_match, number) => `<p class="ocr-page"><strong>${number}</strong></p>\n`,
    );
    if (!raw) return "<p class=\"muted\">(sin texto)</p>";
    if (typeof marked !== "undefined" && typeof marked.parse === "function") {
      return clean(marked.parse(raw));
    }
    return `<p>${escapeHtml(raw).replace(/\n/g, "<br>")}</p>`;
  }

  function renderRichMarkdown(target, text) {
    if (!target) return;
    target.innerHTML = renderMarkdownHtml(text);
    normalizeAlignedMathNodes(target);
    if (typeof renderMathInElement === "function") {
      renderMathInElement(target, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
          { left: "\\(", right: "\\)", display: false },
          { left: "\\[", right: "\\]", display: true },
        ],
        throwOnError: false,
      });
    }
  }

  function relativeUrl(value, repo, path, image=false) {
    if (/^(https?:|mailto:|#|\/raw\/)/i.test(value)) return value;
    if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith("//")) return "";
    if (!repo || !path) return value;
    let resolved,parts;try {resolved=new URL(value, "https://local.invalid/"+path);parts=resolved.pathname.split("/").filter(Boolean).map(decodeURIComponent);}catch{return "";}
    return image || !/\.md(?:$|#)/i.test(value) ? `/raw/${encodeURIComponent(repo)}/${parts.map(encodeURIComponent).join("/")}` : `#/${repo}/${parts.map(encodeURIComponent).join("/")}${resolved.search}${resolved.hash}`;
  }
  function decorate(target, options={}) {
    window.ViewerFootnotes?.mark(target);
    target.querySelectorAll("a[href]").forEach(link=>{
      if (options.repo) link.setAttribute("href",relativeUrl(link.getAttribute("href"),options.repo,options.path));
      if (/^https?:/i.test(link.href)) {link.target="_blank"; link.rel="noopener noreferrer";}
    });
    target.querySelectorAll("img").forEach(img=>{
      if (img.dataset.richImage) return;
      const src=img.getAttribute("src") || "";
      if (/^(?:data:|javascript:|blob:|\/\/)/i.test(src)) {img.remove();return;}
      if (options.repo) img.src=relativeUrl(src,options.repo,options.path,true);
      img.dataset.richImage="true"; img.loading="lazy";img.decoding="async";
      const figure=document.createElement("figure"), frame=document.createElement("div");
      figure.className="rich-image"; frame.className="rich-image-frame";
      const declaredWidth=img.getAttribute("width") || "";
      if (/^(?:[1-9]\d?|100)%$/.test(declaredWidth)) frame.style.width=declaredWidth;
      const width=Number(declaredWidth),height=Number(img.getAttribute("height"));
      if (width>0 && height>0) frame.style.aspectRatio=`${width}/${height}`;
      img.before(figure); frame.append(img); figure.append(frame);
      const failure=document.createElement("span");failure.dataset.readerUi="media-status";failure.className="rich-image-failure";failure.hidden=true;failure.textContent=img.alt || "Imagen no disponible. Conservá la referencia de la fuente.";
      frame.append(failure);
      const failed=()=>{img.hidden=true;failure.hidden=false;};
      img.addEventListener("error",failed,{once:true}); if(img.complete&&!img.naturalWidth) failed();
    });
  }
  function render(target,text,options={}) {renderRichMarkdown(target,text);decorate(target,options);}
  function media(target,items=[]) {
    for (const item of items) {
      let url,source;try {url=new URL(item.url);source=new URL(item.source_url);} catch {continue;}
      if (![url,source].every(u=>["http:","https:"].includes(u.protocol)&&!u.username&&!u.password)) continue;
      const card=document.createElement("figure");card.dataset.readerUi="media-reference";card.className="rich-media-card";
      const title=document.createElement("a");title.href=url.href;title.target="_blank";title.rel="noopener noreferrer";title.textContent=(item.kind==="video"?"▶ ":"")+item.title;
      card.append(title);
      if(item.kind==="image") {const img=document.createElement("img");img.src=url.href;img.alt=item.title;card.append(img);}
      const reason=document.createElement("p");reason.textContent=item.reason || "Referencia añadida por vos.";card.append(reason);
      const provenance=document.createElement("a");provenance.href=source.href;provenance.target="_blank";provenance.rel="noopener noreferrer";provenance.textContent="Procedencia";card.append(provenance);
      if(item.creator||item.license) {const caption=document.createElement("p");caption.textContent=[item.creator,item.license].filter(Boolean).join(" · ");card.append(caption);}
      target.append(card);decorate(card);
    }
  }
  let mapSequence=0;
  function map(target,value) {
    if (!value || !Array.isArray(value.nodes) || !Array.isArray(value.edges) || !value.nodes.length || value.nodes.length>7 || value.edges.length>10) return;
    if(value.nodes.some(n=>!n||typeof n.id!=="string"||typeof n.label!=="string"||!n.label.trim()||n.label.length>80))return;
    const ids=new Set(value.nodes.map(n=>n.id));if(ids.size!==value.nodes.length||value.edges.some(e=>!e||!ids.has(e.from)||!ids.has(e.to)||typeof e.label!=="string"||!e.label.trim()||e.label.length>64))return;
    const details=document.createElement("details");details.dataset.readerUi="concept-map";details.className="rich-concept-map";
    const summary=document.createElement("summary");summary.textContent="Ver relaciones";details.append(summary);
    const list=document.createElement("ul"),labels=new Map(value.nodes.map(n=>[n.id,n.label]));
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox",`0 0 600 ${value.nodes.length*90+30}`);svg.setAttribute("role","img");svg.setAttribute("aria-label","Mapa conceptual. Las relaciones también se leen en la lista textual.");
    const positions=new Map(),arrowId='map-arrow-'+(++mapSequence);
    const defs=document.createElementNS(svg.namespaceURI,'defs'),marker=document.createElementNS(svg.namespaceURI,'marker'),arrow=document.createElementNS(svg.namespaceURI,'path');
    marker.setAttribute('id',arrowId);marker.setAttribute('viewBox','0 0 10 10');marker.setAttribute('refX','9');marker.setAttribute('refY','5');marker.setAttribute('markerWidth','6');marker.setAttribute('markerHeight','6');marker.setAttribute('orient','auto-start-reverse');arrow.setAttribute('d','M 0 0 L 10 5 L 0 10 z');arrow.setAttribute('fill','currentColor');marker.append(arrow);defs.append(marker);svg.append(defs);
    function node(tag,attrs,text) {const n=document.createElementNS(svg.namespaceURI,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));if(text!==undefined)n.textContent=text;svg.append(n);return n;}
    value.nodes.forEach((n,i)=>positions.set(n.id,50+i*90));
    value.edges.forEach(edge=>{if(!positions.has(edge.from)||!positions.has(edge.to))return;node("path",{d:`M 390 ${positions.get(edge.from)} Q 570 ${(positions.get(edge.from)+positions.get(edge.to))/2} 390 ${positions.get(edge.to)}`,fill:"none",stroke:"currentColor","stroke-width":1.5,"marker-end":`url(#${arrowId})`});const li=document.createElement("li");li.textContent=`${labels.get(edge.from)} — ${edge.label} → ${labels.get(edge.to)}`;list.append(li);});
    value.nodes.forEach((n,i)=>{const y=positions.get(n.id);node("rect",{x:10,y:y-30,width:380,height:60,rx:10,fill:"var(--bg-main)",stroke:"currentColor"});const words=n.label.match(/.{1,43}(?:\s|$)|.{1,43}/g)||[n.label];words.slice(0,2).forEach((line,j)=>node("text",{x:22,y:y+(j?16:-3),"font-size":15,fill:"currentColor"},line));});
    details.append(svg,list);target.append(details);
  }
  window.ViewerMarkdown={html:renderMarkdownHtml,inline:text=>typeof marked!=="undefined"?clean(marked.parseInline(text)):escapeHtml(text),render,decorate,media,map,clean};
})();
