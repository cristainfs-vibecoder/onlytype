import { t, getUILanguage } from '../i18n/index.js';
import { InheritanceMark, InheritanceTooltip, inheritanceLabel, inheritedProperty, useInheritance, useControlInheritance } from './InheritanceContext.jsx';
import { Combobox } from '@base-ui/react/combobox';
import { CheckmarkRegular, ChevronDownRegular, SearchRegular } from '@fluentui/react-icons';

export function CatalogPicker({ label, value, options, onValueChange, disabled = false, renderOption, placeholder, preservedValueLabel, appearance = 'select', inheritance: explicitInheritance }) {
  const context = useInheritance();
  const property = useControlInheritance(explicitInheritance, context);
  const items = property ? [{ value: '__inherit__', label: inheritanceLabel(property), disabled: property.disabled || inheritedProperty(property) }, ...options] : options;
  const selected = ['character', 'marker', 'level'].includes(property?.presentation) && inheritedProperty(property) ? items[0] : options.find(item => Object.is(item.value, value)) || (preservedValueLabel ? { value, label: preservedValueLabel } : null);
  return <Combobox.Root items={items} value={selected} disabled={disabled} autoHighlight
    isItemEqualToValue={(item, current) => item?.value === current?.value}
    onValueChange={next => { if (next?.value === '__inherit__') property.onInherit(); else if (next) onValueChange(next.value); }}>
    <div className={"sd-catalog-control" + (appearance === 'search' ? ' sd-catalog-search' : '') + (inheritedProperty(property) ? " has-inheritance" : "")}><InheritanceMark property={property} />
      <InheritanceTooltip property={property}><Combobox.Input aria-label={label} className="sd-catalog-input" placeholder={placeholder} /></InheritanceTooltip>
      <Combobox.Trigger aria-label={t('common.open', [label.toLocaleLowerCase(getUILanguage())])} className="sd-catalog-trigger">{appearance === 'search' ? <SearchRegular aria-hidden="true" /> : <ChevronDownRegular aria-hidden="true" />}</Combobox.Trigger>
    </div>
    <Combobox.Portal><Combobox.Positioner align={property?.presentation === 'marker' ? 'end' : undefined} sideOffset={4} collisionPadding={property?.presentation === 'marker' ? 8 : 12} className="app-select-positioner">
      <Combobox.Popup className="sd-catalog-popup">
        <Combobox.Empty className="sd-info">{t('common.noOptions')}</Combobox.Empty>
        <Combobox.List>{(item, index) => <Combobox.Item className="sd-catalog-item" key={item.value} value={item} index={index} disabled={item.disabled}>
          <span>{renderOption && (!['character', 'marker', 'level'].includes(property?.presentation) || item.value !== '__inherit__') ? renderOption(item) : item.label}</span><Combobox.ItemIndicator><CheckmarkRegular aria-hidden="true" /></Combobox.ItemIndicator>
        </Combobox.Item>}</Combobox.List>
      </Combobox.Popup>
    </Combobox.Positioner></Combobox.Portal>
  </Combobox.Root>;
}
