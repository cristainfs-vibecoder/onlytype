import { t, getUILanguage } from '../i18n/index.js';
import { InheritanceProperty, useInheritanceScope } from './InheritanceContext.jsx';
import { Menu } from '@base-ui/react/menu';
import { Tooltip } from '@base-ui/react/tooltip';
import { MoreHorizontalRegular, ChevronRightRegular } from '@fluentui/react-icons';
import { useId, useState } from 'react';
import { sourceLabel } from '../../character-inheritance.js';

export function PropertyOptions({ label, source, inheritedSource, onInherit, children, disabled = false, inheritDisabled = false, originLabel, menuChildren, resetLabel, actions, scopeLabel, group = false, functionalMenu = false, hideMenu = false }) {
  const { presentation, enabled } = useInheritanceScope();
  const showMenu = !hideMenu && (functionalMenu || enabled && (presentation === 'legacy' || (['character', 'marker'].includes(presentation) && group)));
  const origin = originLabel || sourceLabel(source);
  const tooltipId = useId();
  const [tooltipOpen, setTooltipOpen] = useState(false);
  return <div className="sd-property-options">
    <div className="sd-property-control"><InheritanceProperty label={label} scopeLabel={scopeLabel} source={source} inheritedSource={inheritedSource} onInherit={onInherit} disabled={disabled || inheritDisabled}>{children}</InheritanceProperty></div>
    {showMenu && <Menu.Root><Tooltip.Root onOpenChange={setTooltipOpen}>
      <Tooltip.Trigger aria-describedby={tooltipOpen ? tooltipId : undefined} render={<Menu.Trigger className="icon-button" aria-label={t('common.optionsFor', [label.toLocaleLowerCase(getUILanguage())])} disabled={disabled} />}><MoreHorizontalRegular aria-hidden="true" /></Tooltip.Trigger>
      <Tooltip.Portal container={document.getElementById('root')}><Tooltip.Positioner sideOffset={6}><Tooltip.Popup id={tooltipId} role="tooltip" className="sd-origin-tooltip">{label}: {origin}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal>
    </Tooltip.Root>
      <Menu.Portal><Menu.Positioner className="font-menu-positioner" sideOffset={4} align={presentation === 'legacy' ? undefined : 'end'} collisionPadding={presentation === 'legacy' ? 12 : 8}><Menu.Popup className="font-menu-popup">
        {presentation !== 'paragraph' && <div className="sd-property-menu-origin">{origin}</div>}
        {menuChildren}
        {presentation === 'paragraph' ? null : actions ? actions.map(action => ['character', 'marker'].includes(presentation) && action.choices ? <Menu.SubmenuRoot key={action.label}>
          <Menu.SubmenuTrigger className="style-item-context-action sd-property-submenu">{action.name}<ChevronRightRegular aria-hidden="true" /></Menu.SubmenuTrigger>
          <Menu.Portal><Menu.Positioner className="font-menu-positioner" side="right" align="start" sideOffset={4} collisionPadding={8}><Menu.Popup className="font-menu-popup"><Menu.RadioGroup value={action.state} onValueChange={action.onStateChange}>{action.choices.map(choice => <Menu.RadioItem key={choice.value} value={choice.value} className="style-item-context-action" disabled={disabled || action.disabled}><Menu.RadioItemIndicator>✓ </Menu.RadioItemIndicator>{choice.label}</Menu.RadioItem>)}</Menu.RadioGroup></Menu.Popup></Menu.Positioner></Menu.Portal>
        </Menu.SubmenuRoot> : <Menu.Item key={action.label} className="style-item-context-action" disabled={disabled || action.disabled || action.source?.kind !== 'self'} onClick={action.onInherit}>{action.label}</Menu.Item>) : <Menu.Item className="style-item-context-action" disabled={disabled || inheritDisabled || source?.kind !== 'self'} onClick={onInherit}>{resetLabel || t('common.inheritProperty', [label.toLocaleLowerCase(getUILanguage())])}</Menu.Item>}
      </Menu.Popup></Menu.Positioner></Menu.Portal>
    </Menu.Root>}
  </div>;
}
