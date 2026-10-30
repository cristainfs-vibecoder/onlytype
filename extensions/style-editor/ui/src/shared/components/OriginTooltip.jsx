import { useInheritanceScope } from './InheritanceContext.jsx';
import { cloneElement, useId, useState } from 'react';
import { LinkRegular } from '@fluentui/react-icons';
import { Tooltip } from '@base-ui/react/tooltip';
import { sourceLabel } from '../../character-inheritance.js';

export function OriginTooltip({ label, value, source, description, children }) {
  const { presentation } = useInheritanceScope();
  const id = useId();
  const [open, setOpen] = useState(false);
  const control = !['paragraph', 'character', 'marker', 'level'].includes(presentation) && source && source.kind !== 'self' && children?.props && 'aria-pressed' in children.props ? cloneElement(children, { 'data-inherited': true }, <>{children.props.children}<LinkRegular className="sd-inheritance-badge" aria-hidden="true" /></>) : children;
  return <Tooltip.Root onOpenChange={setOpen}>
    <Tooltip.Trigger aria-describedby={open ? id : undefined} render={control} />
    <Tooltip.Portal container={document.getElementById('root')}><Tooltip.Positioner sideOffset={6}>
      <Tooltip.Popup id={id} role="tooltip" className="sd-origin-tooltip">{description || label + (value ? ' · ' + value : '') + ' / ' + sourceLabel(source)}</Tooltip.Popup>
    </Tooltip.Positioner></Tooltip.Portal>
  </Tooltip.Root>;
}
