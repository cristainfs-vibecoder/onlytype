import {panelStyles} from './panel-model.js';
import {defaultOrganization,organizationLimit,parseOrganization,reconcileOrganization} from './panel-organization.js';

export async function retryStyleLock(write) {
  for (let delay = 125; delay <= 4000; delay *= 2) {
    const result = await write();
    if (!result?.locked) return result;
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  const result = await write();
  if (result?.locked) throw Error('Os estilos estão em uso em outra janela. Tente aplicar novamente.');
  return result;
}

export function runStyleCommand(api, command, scope, locks) {
  return new Promise((resolve, reject) => {
    const document = api?.GetDocument();
    if (typeof document?.RunStyleCommand !== 'function') {
      reject(Error('O editor não disponibilizou o bloqueio dos estilos.'));
      return;
    }
    let expired = false;
    const timeout = 'O editor não confirmou a alteração de estilos.';
    const timer = setTimeout(() => {
      expired = true;
      reject(Error(timeout));
    }, 15000);
    try {
      document.RunStyleCommand(() => {
        if (expired) return {error: timeout};
        clearTimeout(timer);
        return command(api, scope, true);
      }, result => {
        clearTimeout(timer);
        if (!result || result.error) reject(Error(result?.error || 'O editor não retornou os dados.'));
        else resolve(result);
      }, locks);
    } catch (error) {
      clearTimeout(timer);
      reject(error);
    }
  });
}

// The native custom property is authoritative. Local preferences are read only
// as a migration source; selection/catalog reads never write organization data.
export function createOrganizationStore({legacy,read,write,onChange=()=>{},onError=()=>{}}) {
  let value=defaultOrganization(), initialized=false, lastRaw, blocked=false, message='';
  const report=text=>{message=text;onError(text);};
  let queue = Promise.resolve(), pending = 0;
  const present=next=>{value=next;onChange(next);return next;};
  const load=(force=false)=>{
    if(pending && !force)return value;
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
    pending++;
    const operation = queue.then(async () => {
      let previous = lastRaw;
      let current = value;
      try {
        let conflicts = 0;
        while (conflicts < 3) {
          const next = parseOrganization(JSON.stringify(transform(current)));
          const raw = JSON.stringify(next);
          if (!force && raw === JSON.stringify(current)) return true;
          const result = await retryStyleLock(() => write(raw, {onlyIfMissing:force, previous}));
          if (!result?.conflict) {
            load(true);
            if (!blocked) report('');
            return true;
          }
          conflicts++;
          // Reapply the requested operation to the document's newer state.
          previous = result.current;
          current = previous === null ? defaultOrganization() : parseOrganization(previous);
        }
        throw Error('A organização mudou em outra janela. Tente novamente.');
      } catch (error) {
        load(true);
        report('Não foi possível gravar a organização: ' + error.message);
        return false;
      } finally {
        pending--;
      }
    });
    queue = operation;
    return operation;
  };
  return {load,update,present,get message(){return message;},get value(){return value;},idle:()=>queue};
}

export const affectsStyleOrganization = (changes = {}) => 'name' in changes || 'base' in changes || Object.hasOwn(changes.paragraphNative || {}, 'OutlineLvl');

// Attaches the panel organization only when the write changes it.
export function withStyleOrganization(api, scope, prepare = prepareStyleOrganization) {
  const organization = prepare(api, scope.styleName, scope.styleChanges);
  const changesOrganization = Boolean(organization && (organization.before !== organization.after || 'name' in (scope.styleChanges || {})));
  return { scope: changesOrganization ? { ...scope, stylePanelOrganization: organization } : scope, changesOrganization };
}

export function prepareStyleOrganization(api, name, changes = {}) {
  if (!name || !affectsStyleOrganization(changes)) return null;
  const outline = changes.paragraphNative;
  const document = api.GetDocument();
  const raw = document.GetCustomProperties().Get('Scopel.StylePanel.Organization');
  let organization;
  try { organization = raw === null ? defaultOrganization() : parseOrganization(raw); } catch { return null; }
  const data = { defaults: { text: {}, paragraph: JSON.parse(document.GetDefaultParaPr().ToJSON()) }, styles: document.GetAllStyles().map(style => {
    const definition = JSON.parse(style.ToJSON());
    return { id: definition.styleId, name: style.GetName(), type: style.GetType() === 'run' ? 'character' : style.GetType(), base: definition.basedOn, hidden: definition.hidden, text: {}, paragraph: definition.pPr || {} };
  }).filter(style => !style.hidden && ['paragraph', 'character', 'numbering', 'table'].includes(style.type)) };
  const target = data.styles.find(style => style.name === name);
  if (!target) return null;
  const before = panelStyles(data);
  const updated = { ...target, paragraph: { ...target.paragraph } };
  if (typeof changes.name === 'string' && changes.name.trim()) updated.name = changes.name.trim();
  if ('base' in changes) updated.base = data.styles.find(style => style.name === changes.base)?.id;
  if (outline && 'OutlineLvl' in outline) {
    if (outline.OutlineLvl === null) delete updated.paragraph.outlineLvl;
    else updated.paragraph.outlineLvl = outline.OutlineLvl;
  }
  const after = panelStyles({ ...data, styles: data.styles.map(style => style === target ? updated : style) });
  const next = reconcileOrganization(organization, before, after, target.id);
  if (raw === null && next === organization) return null;
  const serialized = JSON.stringify(next);
  if (serialized.length > organizationLimit) throw Error('A organização dos estilos excede o limite de gravação.');
  return { before: raw, after: serialized };
}
