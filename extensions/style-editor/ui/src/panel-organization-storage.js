import {panelStyles} from './panel-model.js';
import {defaultOrganization,parseOrganization,organizationForStyleEdit} from './panel-organization.js';

// The native custom property is authoritative. Local preferences are read only
// as a migration source; selection/catalog reads never write organization data.
export function createOrganizationStore({legacy,read,write,onChange=()=>{},onError=()=>{}}) {
  let value=defaultOrganization(), initialized=false, lastRaw, blocked=false, message='';
  const report=text=>{message=text;onError(text);};
  const pending=new Set();
  const present=next=>{value=next;onChange(next);return next;};
  const load=(force=false)=>{
    if(pending.size)return value;
    try {
      const raw=read();
      const first=!initialized;initialized=true;
      if(!force&&!first&&raw===lastRaw)return value;
      lastRaw=raw;blocked=false;
      if(raw!==null)return present(parseOrganization(raw));
      if(first&&legacy){
        let previous;
        try{previous=parseOrganization(legacy);}catch{return present(defaultOrganization());}
        present(previous);
        update(()=>previous,true);
        return previous;
      }
      return present(defaultOrganization());
    }catch(error){blocked=true;report(error.message);return value;}
  };
  const update=(transform,force=false)=>{
    if(!initialized)load();
    if(blocked){report('Não foi possível alterar a organização gravada neste arquivo.');return Promise.resolve(false);}
    let next,raw;
    try {
      next=transform(value);
      if(!force&&next===value)return Promise.resolve(true);
      raw=JSON.stringify(next);
      next=parseOrganization(raw);
      raw=JSON.stringify(next);
      if(!force&&raw===JSON.stringify(value))return Promise.resolve(true);
    }catch(error){report(error.message);return Promise.resolve(false);}
    present(next);
    const operation=Promise.resolve().then(()=>write(raw,{onlyIfMissing:force})).then(()=>({ok:true}),error=>({ok:false,error})).then(result=>{
      pending.delete(operation);
      if(!pending.size){load(true);if(result.ok&&!blocked)report('');}
      if(!result.ok)report('Não foi possível gravar a organização: '+result.error.message);
      return result.ok;
    });
    pending.add(operation);
    return operation;
  };
  return {load,update,present,get message(){return message;},get value(){return value;},async idle(){while(pending.size)await Promise.all(pending);}};
}

export function prepareStyleOrganization(api) {
  const document = api.GetDocument();
  const raw = document.GetCustomProperties().Get('Scopel.StylePanel.Organization');
  if (raw === null) return null;
  let organization;
  try { organization = parseOrganization(raw); } catch { return null; }
  const data = { defaults: { text: {}, paragraph: JSON.parse(document.GetDefaultParaPr().ToJSON()) }, styles: document.GetAllStyles().map(style => {
    const definition = JSON.parse(style.ToJSON());
    return { id: definition.styleId, name: style.GetName(), type: style.GetType() === 'run' ? 'character' : style.GetType(), base: definition.basedOn, hidden: definition.hidden, text: {}, paragraph: definition.pPr || {} };
  }).filter(style => !style.hidden && ['paragraph', 'character', 'numbering', 'table'].includes(style.type)) };
  const after = JSON.stringify(organizationForStyleEdit(organization, panelStyles(data)));
  if (after.length > 262144) throw Error('A organização dos estilos excede o limite de gravação.');
  return { before: raw, after };
}
