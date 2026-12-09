import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { inheritancePresentation, originControlLabel, characterDefinitionSummary } from '../extensions/style-editor/ui/src/inheritance-presentation.js';
test('only paragraph and character adopt approved presentation; numbering/table retain legacy',()=>{
 assert.equal(inheritancePresentation('paragraph','font'),'paragraph');
 assert.equal(inheritancePresentation('paragraph','numbering'),'legacy');
 assert.equal(inheritancePresentation('character','font'),'character');
 assert.equal(inheritancePresentation('table','font'),'legacy');
 assert.equal(inheritancePresentation('numbering','numbering'),'legacy');
});
test('origin labels keep paragraph distinct from actual character base',()=>{
 assert.equal(originControlLabel({kind:'paragraph',name:'Corpo'}),'Do parágrafo');
 assert.equal(originControlLabel({kind:'base',name:'Ênfase'}),'“Ênfase” (base)');
 assert.equal(originControlLabel({kind:'document'}),'Padrão do documento');
});
test('definition summary uses own presence including false, zero and automatic',()=>{
 assert.equal(characterDefinitionSummary({Color:{kind:'rgb',hex:'#ff0000'}}),'Define: cor');
 assert.equal(characterDefinitionSummary({Bold:false,Spacing:0,Color:{kind:'auto'}}),'Define: negrito, espaçamento, cor');
 assert.equal(characterDefinitionSummary({}),'Acompanha a origem');
});

test('summary includes native dotted font/language paths without inventing effective definitions',()=>{
 assert.equal(characterDefinitionSummary({'RFonts.Ascii':{name:'Georgia'},'RFonts.HAnsi':{name:'Georgia'},HighLight:'none','Lang.Val':1046}),'Define: família, realce, idioma');
});
