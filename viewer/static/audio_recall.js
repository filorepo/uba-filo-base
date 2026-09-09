/* Paragraph-aware listening windows. No DOM mutations, wall-clock timers or API calls. */
(function(root) {
  const A = typeof module === 'object' ? require('./read_aloud_alignment.js') : root.ReadAloudAlignment;
  function paragraphs(manifest) {
    let chars = 0, words = 0;
    const tokens = [];
    manifest.parts_text.forEach((text, part) => {
      const flat = text.replace(/\s+/gu, ' ').trim();
      A.tokens(flat).forEach(w => tokens.push({...w, start:w.start+chars, end:w.end+chars, word:words++, part}));
      chars += flat.length + 1;
    });
    let cursor = 0;
    return (manifest.paragraphs || []).map((p, index) => {
      while (cursor < tokens.length && tokens[cursor].end <= p.start) cursor++;
      const first = tokens[cursor];
      let end = cursor;
      while (end + 1 < tokens.length && tokens[end+1].start < p.end) end++;
      const last = tokens[end];
      return first && last ? {index, startWord:first.word, endWord:last.word, part:last.part} : null;
    }).filter(Boolean);
  }
  function edges(paragraphs, timing, part, lastWord, duration) {
    return paragraphs.filter(p => p.part === part).flatMap(p => {
      const word = timing.findLast(w => w.expected === p.endWord);
      const time = p.endWord === lastWord ? duration : word?.end;
      return Number.isFinite(time) ? [{...p, time}] : [];
    });
  }
  class Window {
    constructor(paragraphs, count=3, seconds=300) { this.paragraphs=paragraphs; this.count=count; this.seconds=seconds; this.reset(0); }
    reset(word) { this.start=this.paragraphs.find(p=>p.startWord>=word)?.index ?? Infinity; this.end=this.start-1; this.elapsed=0; this.part=null; this.time=0; }
    enter(part, time) { this.part=part; this.time=time; }
    sample(part, time) {
      if (this.part===part) this.elapsed += Math.max(0,time-this.time);
      this.enter(part,time);
    }
    boundary(index, final=false) {
      if (index<this.start || index<=this.end) return null;
      this.end=index;
      return index-this.start+1>=this.count || this.elapsed>=this.seconds || final ? {start:this.start,end:index} : null;
    }
  }
  const api={paragraphs,edges,Window};
  if(typeof module==='object') module.exports=api; else root.AudioRecall=api;
})(typeof window==='object'?window:globalThis);
