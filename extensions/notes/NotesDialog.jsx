import { useState, useEffect, useRef } from 'react';
import { flushSync } from '../style-editor/ui/node_modules/react-dom/index.js';
import { createRoot } from 'react-dom/client';
import { DismissRegular, ChevronUpRegular, ChevronDownRegular } from '../style-editor/ui/node_modules/@fluentui/react-icons/lib/index.js';
import { AppSelect, NumericStepper, Button } from '../style-editor/ui/src/shared/components/ui.jsx';
import { t, getUILanguage, setTranslations } from '../style-editor/ui/src/shared/i18n/index.js';
import { createTranslator } from '../../locales/runtime.js';
import { noteDraft, changeNoteDraft, tabDisplay, tabMillimeters, validateNote, initialNoteType } from './model.js';
import '../style-editor/ui/src/tokens.css';
import '../style-editor/ui/src/controls.css';
import './notes.css';

function NotesDialog({ api, activeType, portal, formatter, close, notify, startDrag }) {
  const formats = [['Decimal','1, 2, 3, ...'],['LowerLetter','a, b, c, ...'],['UpperLetter','A, B, C, ...'],['LowerRoman','i, ii, iii, ...'],['UpperRoman','I, II, III, ...']].map(([key,label])=>({value:Asc.c_oAscNumberingFormat[key],label}));
  const initial = useRef(null);
  const applied = useRef({});
  const pending = useRef(false);
  const [busy,setBusy] = useState(false);
  if (!initial.current) initial.current = Object.fromEntries(['footnote','endnote'].map(type=>{
    const props = type === 'endnote' ? api.asc_GetEndnoteProps() : api.asc_GetFootnoteProps();
    return [type,noteDraft({...api.asc_GetLocalNotePreferences(type === 'endnote'),position:props.get_Pos(),format:props.get_NumFormat(),start:props.get_NumStart(),restart:props.get_NumRestart(),applyToAll:true})];
  }));
  const [drafts,setDrafts] = useState(initial.current), [active,setActive] = useState(activeType), [changed,setChanged] = useState({});
  const [theme,setTheme] = useState(Common.UI.Themes.isDarkTheme()?'dark':'light'), [message,setMessage] = useState('');
  const unit = Common.Utils.Metric.getCurrentMetric() === Common.Utils.Metric.c_MetricUnits.pt ? 'pt' : 'cm';
  const reference = t('notes.reference').split('{0}');
  const value = drafts[active], custom = value.format === 'custom';
  const update = patch => {if(pending.current)return;setDrafts(current=>changeNoteDraft(current,active,patch));setChanged(current=>({...current,[active]:true}));setMessage('');};
  const bounds = setting => api.asc_GetLocalNoteBounds(active === 'endnote',setting);
  const errors = Object.fromEntries(Object.entries(drafts).map(([type,setting])=>[type,t(validateNote(setting,api.asc_GetLocalNoteBounds(type === 'endnote',setting)))]));
  const error = errors[active] || Object.entries(errors).find(([type,error])=>changed[type] && error)?.[1] || '';
  useEffect(()=>{ const listener=()=>{const next=Common.UI.Themes.isDarkTheme()?'dark':'light';portal.dataset.theme=next;setTheme(next);};listener(); Common.NotificationCenter.on('uitheme:changed',listener); return ()=>Common.NotificationCenter.off('uitheme:changed',listener); },[]);
  const formatStart = (number, format=value.format) => formatter.format(number,format);
  const select = (label,key,options,disabled=false) => <label className="notes-field"><span>{label}</span><AppSelect label={label} value={value[key]} options={options} disabled={disabled || busy} portalContainer={portal} onValueChange={next=>update({[key]:next})}/></label>;
  const finish = async action => {
    if (error || pending.current) return;
    pending.current=true;setBusy(true);setMessage(t('common.wait'));
    const insert = action === 'insert';
    const settings = Object.fromEntries(Object.entries(drafts).filter(([type,value])=>(changed[type] || type === active) && (insert || applied.current[type] !== JSON.stringify(value))));
    try {
      if (insert || Object.keys(settings).length) {
        if (!await api.asc_ApplyLocalNoteSettings(settings,active,insert)) {setMessage(t('notes.applyFailed'));return;}
        for (const [type,value] of Object.entries(settings)) applied.current[type]=JSON.stringify(value);
        notify();
      }
      Common.Utils.InternalSettings.set('de-settings-note-last',active === 'endnote');
      setChanged({});setMessage('');
      if (action !== 'apply') close();
    } catch(error) {setMessage(t(error.message));}
    finally {pending.current=false;setBusy(false);}
  };
  return <section className="notes-dialog app-shell" data-theme={theme} role="dialog" aria-modal="true" aria-busy={busy} aria-labelledby="notes-title" onKeyDown={event=>{if(event.key==='Escape'&&!event.defaultPrevented){event.preventDefault();event.stopPropagation();if(!pending.current)close();}if(event.key==='Tab'&&!event.defaultPrevented){event.stopPropagation();const focusable=[...portal.querySelectorAll('button,input,[tabindex]')].filter(e=>!e.disabled&&e.tabIndex>=0&&e.getClientRects().length);const current=portal.getRootNode().activeElement,index=focusable.indexOf(current),next=event.shiftKey?(index-1+focusable.length)%focusable.length:(index+1)%focusable.length;if(index===0&&event.shiftKey||index===focusable.length-1&&!event.shiftKey){event.preventDefault();focusable[next]?.focus();}}}}>
    <header onMouseDown={startDrag}><h2 id="notes-title">{t('notes.title')}</h2><button type="button" aria-label={t('common.close')} className="icon-button" disabled={busy} onClick={close}><DismissRegular/></button></header>
    <div className="notes-tabs" role="tablist" aria-label={t('notes.type')} onKeyDown={event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();if(pending.current)return;const next=event.key==='Home'?'footnote':event.key==='End'?'endnote':active==='footnote'?'endnote':'footnote';setActive(next);event.currentTarget.querySelector('[data-type='+next+']').focus();}}}>{[['footnote',t('notes.footnotes')],['endnote',t('notes.endnotes')]].map(([type,label])=><button data-type={type} key={type} id={'notes-'+type} type="button" role="tab" disabled={busy} aria-selected={active===type} tabIndex={active===type?0:-1} onClick={()=>setActive(type)}>{label}</button>)}</div>
    <div className="notes-body" role="tabpanel" aria-labelledby={'notes-'+active}>
      <div className="notes-settings">
        {select(t('notes.location'),'position',active==='footnote'?[{value:Asc.c_oAscFootnotePos.PageBottom,label:t('notes.pageBottom')},{value:Asc.c_oAscFootnotePos.BeneathText,label:t('notes.beneathText')}]:[{value:Asc.c_oAscEndnotePos.DocEnd,label:t('notes.documentEnd')},{value:Asc.c_oAscEndnotePos.SectEnd,label:t('notes.sectionEnd')}])}
        <div className="notes-format-grid">{select(t('notes.format'),'format',[...formats,...(!custom&&!formats.some(option=>option.value===value.format)?[{value:value.format,label:t('notes.importedFormat')}]:[]),{value:'custom',label:t('notes.customMark')}])}
          <label className="notes-field"><span>{t('notes.startAt')}</span><StartField key={active+':'+value.format} value={value.start} disabled={custom || busy} format={formatStart} parse={text=>formatter.parse(text,value.format)} onChange={start=>update({start})}/></label>
          {select(t('notes.numbering'),'restart',[{value:Asc.c_oAscFootnoteRestart.Continuous,label:t('notes.continuous')},{value:Asc.c_oAscFootnoteRestart.EachSect,label:t('notes.eachSection')},...(active==='footnote'?[{value:Asc.c_oAscFootnoteRestart.EachPage,label:t('notes.eachPage')}]:[])],custom)}
          <label className="notes-field"><span>{t('notes.mark')}</span><input aria-label={t('notes.mark')} type="text" placeholder="—" value={value.mark} disabled={!custom || busy} onChange={event=>update({mark:event.target.value})}/></label>
        </div>
        <div className="notes-separator"><h3>{t('notes.afterMark')}</h3><div className="notes-two-columns">
          {select(t('notes.punctuation'),'punctuation',[{value:'',label:t('common.noneFeminine')},{value:'.',label:t('notes.period')},{value:')',label:t('notes.rightParenthesis')},{value:'-',label:t('notes.hyphen')}])}
          {select(t('notes.spacing'),'spacing',[{value:'none',label:t('common.none')},{value:'space',label:t('notes.space')},{value:'tab',label:t('notes.tab')}])}
        </div><div className="notes-tab-row"><label className="notes-field"><span>{t('notes.tabPosition')}</span><NumericStepper label={t('notes.tabPosition')} value={Number(tabDisplay(value.tabMm,unit).toFixed(2))} unit={unit} min={0} max={tabDisplay(bounds(value).widthMm,unit)} step={unit==='cm'?.01:1} disabled={busy || value.spacing!=='tab'} onValueChange={number=>update({tabMm:tabMillimeters(number,unit)})}/></label></div>
        </div>
      </div>
      <aside className="notes-preview"><h3>{t('notes.preview')}</h3><div className="notes-paper"><p className="notes-caption">{t('notes.inText')}</p><p>{reference[0]}<sup>{custom?value.mark:formatStart(value.start)}</sup>{reference[1]}</p><hr/><p className="notes-caption">{t(active==='footnote'?'notes.inFootnote':'notes.inEndnote')}</p><div className="notes-ruler"><span>0</span>{value.spacing==='tab'&&<span>{new Intl.NumberFormat(getUILanguage(),{maximumFractionDigits:2}).format(tabDisplay(value.tabMm,unit))} {unit}<i/></span>}</div>
      {[0,1,2].map(index=><div className="notes-preview-row" key={index} style={{columnGap:value.spacing==='space'?'4px':0,gridTemplateColumns:value.spacing==='tab'?`${Math.min(150,Math.max(8,value.tabMm*3))}px 1fr`:'auto 1fr'}}><span><sup>{custom?value.mark:formatStart(value.start+index)}</sup>{value.punctuation}</span><span>{t('notes.noteText')}</span></div>)}</div></aside>
    </div>
    <div className="notes-scope">{select(t('notes.applyTo'),'applyToAll',[{value:true,label:t('notes.wholeDocument')},{value:false,label:t('notes.currentSection')}])}</div>
    <footer><span className="notes-error" role="status">{message||error}</span><Button disabled={busy} onClick={close}>{t('common.cancel')}</Button><Button disabled={busy || Boolean(error)} onClick={()=>finish('insert')}>{t('notes.insert')}</Button><Button disabled={busy || Boolean(error)} onClick={()=>finish('apply')}>{t('common.apply')}</Button><Button variant="primary" disabled={busy || Boolean(error)} onClick={()=>finish('ok')}>{t('common.ok')}</Button></footer>
  </section>;
}
function StartField({value,disabled,format,parse,onChange}) {
  const [text,setText] = useState(format(value));
  useEffect(()=>setText(format(value)),[value]);
  return <div className="numeric-stepper notes-start"><input aria-label={t('notes.startAt')} value={text} disabled={disabled} onChange={event=>{setText(event.target.value);onChange(parse(event.target.value));}}/><span className="numeric-stepper-actions">{[[1,ChevronUpRegular,t('notes.increaseStart')],[-1,ChevronDownRegular,t('notes.decreaseStart')]].map(([direction,Icon,label])=><button type="button" key={direction} aria-label={label} disabled={disabled||direction<0&&value<=1||direction>0&&value>=16383} onClick={()=>onChange(Math.min(16383,Math.max(1,(Number.isFinite(value)?value:1)+direction)))}><Icon/></button>)}</span></div>;
}
export function installNotesDialog(assets) {
  const Original = DE.Views.NoteSettingsDialog;
  DE.Views.NoteSettingsDialog = function(options) {
    const i18n=createTranslator(assets.translations,Common.Locale.getCurrentLanguage());
    setTranslations(i18n.dict,i18n.language);
    const returnFocus=document.activeElement;
    // Pinned SDK 10.0.0-169 has no public note-count API. Read the native
    // lists once on opening; the engine still owns all document state.
    const documentModel=options.api.WordControl.m_oLogicDocument;
    const currentType=options.api.asc_IsCursorInEndnote()?'endnote':options.api.asc_IsCursorInFootnote()?'footnote':null;
    const activeType=currentType || initialNoteType(options.isEndNote?'endnote':'footnote',{
      footnote:documentModel.GetFootnotesList(null,null).length,endnote:documentModel.GetEndnotesList(null,null).length
    });
    const win=new Common.UI.Window({title:t('notes.title'),width:760,height:579,header:true,buttons:[],cls:'modal-dlg local-notes-window',tpl:'<div class="local-notes-shadow"></div>'});
    win.render();
    win.getChild().children('.header').hide();
    win.getChild().css({border:0,background:'transparent',padding:0,boxShadow:'none'}).hide();
    win.getChild().find('.body').css({top:0,padding:0,margin:0});
    const host=win.getChild().find('.local-notes-shadow')[0], shadow=host.attachShadow({mode:'open'});
    const style=document.createElement('style');style.textContent=assets.css;shadow.append(style);
    const mount=document.createElement('div');shadow.append(mount);
    const root=createRoot(mount);
    const native=Original.prototype;
    const format=(number,kind)=>{ if(!Number.isFinite(number)) return ''; if(kind===Asc.c_oAscNumberingFormat.LowerRoman||kind===Asc.c_oAscNumberingFormat.UpperRoman){const result=native._10toRome(number);return kind===Asc.c_oAscNumberingFormat.LowerRoman?result.toLowerCase():result;} if(kind===Asc.c_oAscNumberingFormat.LowerLetter||kind===Asc.c_oAscNumberingFormat.UpperLetter){const result=native._10toS(number);return kind===Asc.c_oAscNumberingFormat.LowerLetter?result.toLowerCase():result;} return String(number);};
    const parse=(text,kind)=>{text=text.trim();if(!text)return NaN;if(kind===Asc.c_oAscNumberingFormat.LowerRoman||kind===Asc.c_oAscNumberingFormat.UpperRoman)return /^[ivxlcdm]+$/i.test(text)?native._Rometo10(text.toUpperCase()):NaN;if(kind===Asc.c_oAscNumberingFormat.LowerLetter||kind===Asc.c_oAscNumberingFormat.UpperLetter)return /^[a-z]+$/i.test(text)?native._Sto10(text.toUpperCase()):NaN;return /^\d+$/.test(text)?Number(text):NaN;};
    const close=()=>win.close();
    let completionPending=false;
    const startDrag=event=>{
      if(event.button!==0 || event.target.closest('button')) return;
      win.binding.dragStart($.Event(event.nativeEvent));
      event.preventDefault();
    };
    flushSync(()=>root.render(<NotesDialog api={options.api} activeType={activeType} portal={mount} formatter={{format,parse}} close={close} notify={()=>{completionPending=true;}} startDrag={startDrag}/>));
    const nativeShow=win.show;
    win.show=function(...args){nativeShow.apply(this,args);this.onAppRepaint();shadow.querySelector('[role=tab][aria-selected=true]')?.focus();return this;};
    win.on('close:before',()=>{
      if(win.dragging.enabled)win.binding.dragStop();
      if(completionPending){completionPending=false;options.handler?.('applied');}
    });
    win.on('close',()=>{root.unmount();if(returnFocus?.isConnected)returnFocus.focus();});
    return win;
  };
}
