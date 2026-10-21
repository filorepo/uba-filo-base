const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const context={window:{},document:{addEventListener(){}}};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../static/shortcuts.js'),'utf8'),context);
const {key}=context.window.ViewerShortcuts;
const option=(code,keyValue)=>({code,key:keyValue,altKey:true});
test('Option resolves Mac symbols and dead keys via code',()=>{
 assert.equal(key(option('KeyZ','Ω')),'z');assert.equal(key(option('KeyE','Dead')),'e');assert.equal(key(option('KeyH','˙')),'h');
});
test('punctuation and number commands use the same Option rule',()=>{
 for(const [code,value] of Object.entries({Quote:"'",Slash:'/',Backquote:'`',Backslash:'\\',Minus:'-',Digit8:'8',Digit1:'1'}))assert.equal(key(option(code,'different')),value);
});
test('plain typing and native combinations are not commands',()=>{
 for(const event of [{code:'KeyZ',key:'z'},{...option('KeyZ','z'),ctrlKey:true},{...option('KeyZ','z'),metaKey:true},{...option('KeyZ','z'),shiftKey:true}])assert.equal(key(event),'');
});
test('composition, AltGraph and repeats do not activate commands',()=>{
 for(const extra of [{isComposing:true},{repeat:true},{getModifierState:name=>name==='AltGraph'}])assert.equal(key({...option('KeyZ','z'),...extra}),'');
});
