import { readFile } from 'node:fs/promises';
const pt=JSON.parse(await readFile(new URL('../locales/pt-BR.json',import.meta.url)));
import test from 'node:test';
import assert from 'node:assert/strict';
import { noteDraft, tabDisplay, tabMillimeters, separatorText, validateNote, changeNoteDraft, initialNoteType } from '../extensions/notes/model.js';
test('opening note settings targets the existing note class instead of silently applying to an empty class',()=>{
 const cases=[
  ['footnote',{footnote:0,endnote:23},null,'endnote'],
  ['endnote',{footnote:3,endnote:0},null,'footnote'],
  ['footnote',{footnote:3,endnote:23},null,'footnote'],
  ['endnote',{footnote:3,endnote:23},null,'endnote'],
  ['footnote',{footnote:0,endnote:0},null,'footnote'],
  ['endnote',{footnote:0,endnote:0},null,'endnote'],
  ['footnote',{footnote:3,endnote:23},'endnote','endnote'],
  ['endnote',{footnote:3,endnote:23},'footnote','footnote']
 ];
 for(const [requested,counts,current,want] of cases)
  assert.equal(initialNoteType(requested,counts,current),want,JSON.stringify({requested,counts,current}));
});
test('drafts are independent; toggling spacing preserves tab precision and unit conversion is physical',()=>{
 const a=noteDraft({tabMm:7.512345}), b=noteDraft();
 const tabs={footnote:a,endnote:b};
 const next=changeNoteDraft(tabs,'footnote',{punctuation:'.',spacing:'tab'});
 assert.equal(next.endnote,b);assert.equal(tabs.footnote.punctuation,'');
 assert.ok(Math.abs(tabMillimeters(tabDisplay(a.tabMm,'pt'),'pt')-a.tabMm)<1e-10);
 assert.equal(changeNoteDraft(next,'footnote',{spacing:'none'}).footnote.tabMm,a.tabMm);
});
test('punctuation and spacing are independent and native tab is not spaces',()=>{
 assert.equal(separatorText({punctuation:')',spacing:'tab'}),')\t');
 assert.equal(separatorText({punctuation:'',spacing:'space'}),' ');
 assert.equal(separatorText({punctuation:'-',spacing:'none'}),'-');
});
test('validation uses native start range, editable mark and measured document tab bounds',()=>{
 assert.equal(validateNote(noteDraft({start:16383}),{widthMm:160,markWidthMm:2}),'');
 assert.equal(pt[validateNote(noteDraft({start:16384}),{})],pt['notes.invalidStart']);
 assert.equal(validateNote(noteDraft({format:'custom',mark:'Marca livre †',start:0}),{}),'');
 assert.equal(pt[validateNote(noteDraft({format:'custom',mark:''}),{})],pt['notes.customMarkRequired']);
 assert.equal(pt[validateNote(noteDraft({spacing:'tab',tabMm:0}),{widthMm:160,markWidthMm:2})],pt['notes.invalidTab']);
 assert.equal(pt[validateNote(noteDraft({spacing:'tab',tabMm:161}),{widthMm:160,markWidthMm:2})],pt['notes.invalidTab']);
 assert.equal(validateNote(noteDraft({spacing:'none',tabMm:0}),{widthMm:160,markWidthMm:2}),'');
});
test('start and restart retain the native interaction while unrelated edits preserve imported combinations',()=>{
 const drafts={footnote:noteDraft({start:12,restart:0}),endnote:noteDraft()};
 const section=changeNoteDraft(drafts,'footnote',{restart:1});assert.equal(section.footnote.start,1);
 const numbered=changeNoteDraft(section,'footnote',{start:5});assert.equal(numbered.footnote.restart,0);
 const imported={...drafts,footnote:noteDraft({start:12,restart:1})};assert.equal(changeNoteDraft(imported,'footnote',{punctuation:'.'}).footnote.start,12);
});
