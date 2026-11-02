import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';

test('native PDF grouping preserves the emitted cursor instead of accumulating discarded per-glyph residuals',()=>{
 const folder=mkdtempSync(join(tmpdir(),'onlyoffice-pdf-position-'));
 try{
  const target=join(folder,'PdfFile/SrcWriter/Pages.cpp');mkdirSync(join(folder,'PdfFile/SrcWriter'),{recursive:true});
  copyFileSync('tests/fixtures/optical/pdf-word-original.cpp',target);
  const helper=resolve('tests/fixtures/optical/check-pdf-word-position.py');
  const original=spawnSync('python3',[helper,target],{encoding:'utf8'});
  assert.equal(original.status,1,original.stderr||original.stdout);
  const patch=spawnSync('git',['apply',resolve('extensions/paragraph-composer/core.patch')],{cwd:folder,encoding:'utf8'});
  assert.equal(patch.status,0,patch.stderr);
  const repaired=spawnSync('python3',[helper,target],{encoding:'utf8'});
  assert.equal(repaired.status,0,repaired.stderr||repaired.stdout);
 }finally{rmSync(folder,{recursive:true,force:true});}
});
