import { useState } from 'react';
import { Island } from './Island.jsx';
import { AppSelect, Button } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { NativeColorPicker } from './shared/components/NativeColorPicker.jsx';
import { CatalogPicker } from './shared/components/CatalogPicker.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { mmToPoints } from './paragraph-properties.js';

export const tableAreas = [['wholeTable', 'Tabela inteira'], ['firstRow', 'Primeira linha'], ['lastRow', 'Última linha'], ['firstColumn', 'Primeira coluna'], ['lastColumn', 'Última coluna'], ['bandedRow', 'Linhas alternadas ímpares'], ['bandedRowEven', 'Linhas alternadas pares'], ['bandedColumn', 'Colunas alternadas ímpares'], ['bandedColumnEven', 'Colunas alternadas pares'], ['topLeftCell', 'Canto superior esquerdo'], ['topRightCell', 'Canto superior direito'], ['bottomLeftCell', 'Canto inferior esquerdo'], ['bottomRightCell', 'Canto inferior direito']];
const properties = ['background', 'textColor', 'fontFamily', 'bold', 'margins', 'borders'];

export function TablePanel({ state, fonts, themeColors, onChange, section = 'all', area: controlledArea, onAreaChange }) {
  const [localArea, setLocalArea] = useState('wholeTable');
  const area = controlledArea ?? localArea, setArea = onAreaChange || setLocalArea;
  if (!state?.regions) return <p className="sd-info" role="status">As áreas nativas deste estilo de tabela não estão disponíveis.</p>;
  const { values, own } = state.regions[area];
  const change = patch => onChange({ tableChanges: { [area]: patch } });
  const inherited = key => !(key in own);
  const source = key => ({ kind: inherited(key) ? 'base' : 'self', name: area === 'wholeTable' ? 'Estilo base' : 'Tabela inteira' });
  const origin = key => inherited(key) ? area === 'wholeTable' ? 'Padrão do estilo base' : 'Padrão da tabela' : 'Definido nesta área';
  const field = (key, label, children) => <PropertyOptions label={label} source={source(key)} inheritedSource={area === 'wholeTable' ? { kind: 'document' } : { kind: 'base', name: 'Tabela inteira' }} originLabel={origin(key)} inheritDisabled={inherited(key)} onInherit={() => change({ [key]: null })} resetLabel={area === 'wholeTable' ? 'Restaurar do estilo base' : 'Restaurar padrão da tabela'}>{children}</PropertyOptions>;
  const borders = Object.values(values.borders || {});
  const borderValue = borders.length === 4 && borders.every(value => value.type === 'single') ? 'single' : !borders.length || borders.every(value => value.type === 'none') ? 'none' : 'preserved';
  const margin = values.margins?.Left;
  const marginValue = margin?.type === 1 && values.margins?.Right?.type === 1 && Math.abs(margin.value - values.margins.Right.value) < .001 ? Number(mmToPoints(margin.value).toFixed(3)) : undefined;
  const colors = <>
      <PropertyRow label="Fundo" stacked>{field('background', 'Fundo da área', <NativeColorPicker label="Fundo da área" value={values.background?.base} none={!values.background || values.background.none} themeColors={themeColors} onNone={() => change({ background: { none: true } })} onChange={base => change({ background: { base } })} />)}</PropertyRow>
      <PropertyRow label="Cor do texto" stacked>{field('textColor', 'Cor do texto da área', <NativeColorPicker label="Cor do texto da área" value={values.textColor} allowAutomatic themeColors={themeColors} onChange={textColor => change({ textColor })} />)}</PropertyRow>
  </>;
  if (section === 'color') return <Island title={'Área da tabela · ' + tableAreas.find(([key]) => key === area)[1]}>{colors}</Island>;
  return <div className="sd-table-editor">
    <Island title="Área em edição"><PropertyRow label="Área"><AppSelect label="Área em edição" value={area} options={tableAreas.map(([value, label]) => ({ value, label }))} onValueChange={setArea} /></PropertyRow></Island>
    <Island title="Aparência"><div className="sd-table-appearance">
      {section === 'all' && colors}
      <PropertyRow label="Família" stacked>{field('fontFamily', 'Família da área', <CatalogPicker appearance="search" label="Família da área" value={values.mixedFonts ? null : values.fontFamily || ''} placeholder={values.mixedFonts ? 'Fontes distintas' : 'Padrão'} options={[...new Set([...fonts, ...(values.fontFamily ? [values.fontFamily] : [])])].sort((a,b) => a.localeCompare(b)).map(name => ({ value: name, label: name }))} onValueChange={fontFamily => change({ fontFamily })} />)}</PropertyRow>
      <PropertyRow label="Negrito" stacked>{field('bold', 'Negrito da área', <AppSelect label="Negrito da área" value={Boolean(values.bold)} options={[{ value: false, label: 'Normal' }, { value: true, label: 'Negrito' }]} onValueChange={bold => change({ bold })} />)}</PropertyRow>
    </div></Island>
    <Island title="Espaçamento e bordas"><div className="sd-table-spacing">
      {field('margins', 'Margens laterais', <NumberField label="Margens laterais" value={marginValue} min={0} max={1584} step={.5} onValueChange={margins => change({ margins })} />)}
      <PropertyRow label="Bordas" stacked>{field('borders', 'Bordas da área', <AppSelect label="Bordas da área" value={borderValue} options={[{ value: 'none', label: 'Sem bordas' }, { value: 'single', label: 'Grade' }, ...(borderValue === 'preserved' ? [{ value: 'preserved', label: 'Bordas importadas', disabled: true }] : [])]} onValueChange={borders => change({ borders })} />)}</PropertyRow>
      <Button onClick={() => change(Object.fromEntries(properties.map(key => [key, null])))} disabled={properties.every(inherited)}>{area === 'wholeTable' ? 'Restaurar padrão' : 'Restaurar área'}</Button>
    </div></Island>
  </div>;
}
