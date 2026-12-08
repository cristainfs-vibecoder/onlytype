import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { mergeLevelChanges } from '../extensions/style-editor/ui/src/numbering-draft-state.js';

// Exercise the actual React draft callbacks without opening/saving a document.
const app = await readFile(new URL('../extensions/style-editor/ui/src/App.jsx', import.meta.url), 'utf8');
const callbacks = app.slice(app.indexOf('  const withLevelChange ='), app.indexOf('  const prepareLevelTabs ='));
function selectOwnStyle(numbering) {
  const current = { name:'Retained draft', numbering };
  let result;
  vm.runInNewContext(callbacks + '\nupdateLevel({index:2,styleId:snapshot.id});', {
    mergeLevelChanges, selectedList:{id:numbering.id}, selectedLevel:0,
    snapshot:{id:'heading1'}, numbering:{current:{id:'existing',level:0}},
    setDraft: change => { result=change(current); }, setMessage() {},
  });
  return { current, result };
}

test('selecting the current style on a new list retains its required attachment instead of invalidating the draft', () => {
  const draft={id:'__new__',create:'numbered',level:0,levels:[],nativeLevels:Array.from({length:9},()=>({lvlText:'%1.'})),levelChanges:[{index:2,properties:{textNative:{Italic:true}}}]};
  const before=structuredClone(draft),{result}=selectOwnStyle(draft);
  assert.equal(result.numbering.attachToStyle,true);
  assert.equal(result.numbering.level,2);
  assert.equal(result.numbering.levelChanges[0].styleId,'heading1');
  assert.equal(result.numbering.levelChanges[0].properties.textNative.Italic,true);
  assert.equal(result.name,'Retained draft');
  assert.deepEqual(draft,before);
});

test('existing-list reassociation keeps its explicit per-level binding without requesting another automatic attachment', () => {
  const {result}=selectOwnStyle({id:'existing',level:0,levels:[],baseline:'original'});
  assert.equal(result.numbering.attachToStyle,false);
  assert.equal(result.numbering.level,2);
  assert.equal(result.numbering.baseline,'original');
});

test('opening a paragraph style does not read the numbering catalog before its section is used', () => {
  const effect = app.slice(app.indexOf('    const restoring = restoringEntry.current;'), app.indexOf('  const activate ='));
  let reads = 0;
  const context = { restoringEntry:{current:false}, editingType:'paragraph', creatingStyle:false, draft:{}, snapshot:{name:'Test'}, active:'general', numbering:null,
    readStyleData(){ reads++; return {lists:[],current:null}; }, window:{readNumbering(){}}, setNumbering(){}, setEditingLevel(){}, setMessage(){},
  };
  const body = effect.slice(0,effect.indexOf('  }, ['));
  vm.runInNewContext('(function(){'+body+'})()',context);
  assert.equal(reads,0);
  context.active='numbering'; vm.runInNewContext('(function(){'+body+'})()',context); assert.equal(reads,1);
  context.numbering={lists:[],current:null}; vm.runInNewContext('(function(){'+body+'})()',context); assert.equal(reads,1);
});
