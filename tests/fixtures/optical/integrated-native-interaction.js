(async()=>{
 const api=Asc.editor,d=api.WordControl.m_oLogicDocument,probe=AscWord.ParagraphOptical,breaks=AscWord.ParagraphOptical;
 const authoring=()=>JSON.stringify(d.GetAllParagraphs({All:true}).map(p=>[p.GetText(),p.Pr]));
 const ps=d.Content.filter(p=>p.GetText),target=ps.find(p=>breaks.snapshot(p)?.changed)||ps.find(p=>probe.alignmentSnapshot(p)?.result.accepted);
 if(!target)throw Error('No adjusted paragraph');
 function glyphs(){const all=[];for(let page=0;page<d.GetPagesCount();page++)all.push(drawExperiment(page,96).glyphs);return JSON.stringify(all);}
 const original=authoring(),history=AscCommon.History.Index,before=glyphs(),actions=[];
 for(let i=0;i<10;i++){
  target.Document_SetThisElementCurrent(false);target.MoveCursorToStartPos(false);
  if(i%3===1)for(let j=0;j<Math.floor(target.GetText().length/2);j++)target.MoveCursorRight(false,false);
  if(i%3===2)target.MoveCursorToEndPos(false);
  api.asc_AddText('ensaio'+i+' ');await lab.settle();if(authoring()===original)throw Error('Lost edit');
  api.Undo();await lab.settle();if(authoring()!==original)throw Error('Undo mismatch');
  api.Redo();await lab.settle();if(authoring()===original)throw Error('Lost Redo');
  api.Undo();await lab.settle();if(authoring()!==original)throw Error('Second Undo mismatch');actions.push(true);
 }
 const incremental=glyphs();d.RecalculateFromStart(true);await lab.settle();const full=glyphs();
 const checks={authoringRestored:authoring()===original,historyRestored:AscCommon.History.Index===history,glyphPositionsRestored:before===incremental,incrementalEqualsFull:incremental===full,noReplayFailures:probe.stats().failures.length===0};
 const result={checks,edits:10,undoRedoActions:30,targetIndex:ps.indexOf(target),pages:d.GetPagesCount()};
 window.lastInteractionResult=result;if(!Object.values(checks).every(Boolean))throw Error(JSON.stringify(result));return result;
})()
