import { t } from './shared/i18n/index.js';
import { AppSelect, Button, NumericStepper } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { Island } from './Island.jsx';
import { baseChoices, styleTypes } from './general.js';

export function GeneralPanel({ snapshot, draft, error, onChange, creating = false, copying = false, disabled = false, onTypeChange, onNewStyle, onStyleChange }) {
  const base = snapshot.catalog.find(item => item.id === snapshot.base);
  const meta = { ...snapshot.general, ...draft.styleMeta };
  const next = meta.next && typeof meta.next === 'object' ? meta.next.self ? snapshot.id : meta.next.id : meta.next;
  const nextValue = !next || next === snapshot.id ? 'self' : 'id:' + next;
  const paragraphs = snapshot.catalog.filter(item => item.type === 'paragraph');
  const nextOptions = [{ value: 'self', label: t('editor.general.sameStyle') }, ...paragraphs.filter(item => item.id !== snapshot.id).map(item => ({ value: 'id:' + item.id, label: item.name }))];
  if (nextValue !== 'self' && !nextOptions.some(option => option.value === nextValue)) nextOptions.push({ value: nextValue, label: t('editor.general.unavailableLinked'), disabled: true });
  const changeMeta = patch => onChange({ styleMeta: patch });
  const gallery = meta.forcedGallery || meta.qFormat === true;
  return <div className="sd-general-groups">
    <Island title={t('editor.general.identification')} className="sd-general-identification">
      <PropertyRow label={t('editor.name')} className="sd-style-field"><input className="sd-text-input" aria-label={t('editor.general.name')} aria-invalid={error ? true : undefined} aria-describedby={error ? 'style-name-error' : undefined} value={draft.name ?? snapshot.name} maxLength={128} disabled={disabled || !creating && !snapshot.canRename} onChange={event => onChange({ name: event.target.value })} /></PropertyRow>
      {error && <p id="style-name-error" className="sd-field-error" role="alert">{error}</p>}
      <PropertyRow label={t('editor.type')}><AppSelect label={t('editor.general.type')} value={draft.type || snapshot.type} options={styleTypes} onValueChange={onTypeChange} /></PropertyRow>
      <div className="sd-section-actions"><Button disabled={disabled} onClick={onNewStyle}>{t('editor.newStyle')}</Button></div>
      {snapshot.linked && <p className="sd-info">{t('editor.general.linkedHelp')}</p>}
      {creating && <p className="sd-info">{copying ? t('editor.general.copyHelp') : t('editor.general.newHelp')}</p>}
    </Island>
    <Island title={t('editor.numbering.relationships')}>
      <PropertyRow label={t('editor.general.basedOn')}><AppSelect label={t('editor.general.basedOn')} value={'base' in draft ? draft.base ?? '' : base?.name ?? ''} options={[{ value: '', label: t('editor.noBase') }, ...baseChoices(snapshot)]} onValueChange={next => onChange({ base: next || null })} /></PropertyRow>
      {snapshot.type === 'paragraph' && <PropertyRow label={t('editor.general.nextParagraph')}><AppSelect label={t('editor.general.nextParagraph')} disabled={!meta.capabilities?.next} value={nextValue} options={nextOptions} onValueChange={value => changeMeta({ next: value === 'self' ? { self: true } : { id: value.slice(3) } })} /></PropertyRow>}
    </Island>
    <Island title={t('editor.general.gallery')} className="sd-general-gallery">
      <PropertyRow label={t('editor.general.showInGallery')}><input type="checkbox" aria-label={t('editor.general.showInGallery')} checked={Boolean(gallery)} disabled={meta.forcedGallery || !meta.capabilities?.gallery} onChange={event => changeMeta({ qFormat: event.target.checked })} /></PropertyRow>
      <PropertyRow label={t('editor.priority')}><NumericStepper label={t('editor.general.galleryPriority')} value={meta.uiPriority ?? undefined} inherited={meta.uiPriority == null} placeholder="—" emptyValue={0} min={-2147483648} max={2147483647} step={1} unit="" disabled={!meta.capabilities?.priority} onValueChange={uiPriority => changeMeta({ uiPriority })} onInherit={() => changeMeta({ uiPriority: null })} /></PropertyRow>
      <div className="sd-section-actions"><Button disabled={meta.forcedGallery || !meta.capabilities?.gallery || meta.qFormat == null} onClick={() => changeMeta({ qFormat: null })}>{t('editor.general.galleryDefault')}</Button><Button disabled={meta.uiPriority == null || !meta.capabilities?.priority} onClick={() => changeMeta({ uiPriority: null })}>{t('editor.general.priorityDefault')}</Button></div>
      {meta.forcedGallery && <p className="sd-info">{t('editor.general.forcedGallery')}</p>}
    </Island>
  </div>;
}
