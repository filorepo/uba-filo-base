/* Character commands always require Option/Alt, including inside the editor. */
(() => {
  'use strict';
  const punctuation={Quote:"'",Slash:'/',Backquote:'`',Backslash:'\\',Minus:'-',Digit1:'1',Digit8:'8'};
  function key(event){
    if(!event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.repeat||event.isComposing||event.getModifierState?.('AltGraph'))return '';
    // Option changes event.key on macOS (e.g. KeyZ becomes Ω); code stays stable.
    if(/^Key[A-Z]$/.test(event.code||''))return event.code.slice(3).toLowerCase();
    return punctuation[event.code]||(event.key?.length===1?event.key.toLowerCase():'');
  }
  function typingOutsideEditor(event){
    const target=event.target;
    return Boolean((target?.isContentEditable||target?.closest?.('input,textarea,select,[contenteditable]'))&&!target.closest('.markdown-editor-shell'));
  }
  const commands=new Set(['e','z','h','v','b','n','p','m','t','w','x','i','1','8',"'",'/', '`','\\','-']);
  document.addEventListener('keydown',event=>{
    if(commands.has(key(event))&&!typingOutsideEditor(event)&&!window.ViewerDialogs?.active())event.preventDefault();
  },true);
  window.ViewerShortcuts={key,typingOutsideEditor};
})();
