import { t } from '../i18n/index.js';
import { InheritanceMark, InheritanceTooltip, inheritanceLabel, inheritedProperty, useInheritance, useControlInheritance } from './InheritanceContext.jsx';
import { Popover } from '@base-ui/react/popover';
import { ChevronDownRegular } from '@fluentui/react-icons';
import { ShadingPanel } from '../../ShadingPanel.jsx';
import { shadingSample } from '../../paint-state.js';

export function ShadingPicker({ label, state, themeColors, onChange }) {
  const context = useInheritance();
  const property = useControlInheritance(undefined, context);
  const value = state?.values.Shd, none = !value || value.none;
  return <Popover.Root><InheritanceTooltip property={property}><Popover.Trigger className="sd-native-color-trigger" aria-label={label}>
    <InheritanceMark property={property} /><span className={'sd-native-color-chip' + (none ? ' is-empty' : '')} style={{ backgroundColor: none ? undefined : shadingSample(value, value.density) }} /><span>{property?.presentation === 'character' && inheritedProperty(property) ? inheritanceLabel(property) : none ? t('common.none') : value.density == null ? t('common.imported') : value.density + '%'}</span><ChevronDownRegular aria-hidden="true" />
  </Popover.Trigger></InheritanceTooltip><Popover.Portal><Popover.Positioner className="sd-native-color-positioner" side="bottom" align="end" sideOffset={6} collisionPadding={12}><Popover.Popup className="sd-shading-popup" aria-label={label}>
    {property && <button type="button" className="sd-native-color-special" disabled={property.disabled || inheritedProperty(property)} onClick={property.onInherit}>{inheritanceLabel(property)}</button>}
    <ShadingPanel title={label} state={state} themeColors={themeColors} onChange={onChange} changeKey="textShading" showOrigin={false} />
  </Popover.Popup></Popover.Positioner></Popover.Portal></Popover.Root>;
}
