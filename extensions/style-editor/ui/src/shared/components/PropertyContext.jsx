import { t, getUILanguage } from '../i18n/index.js';
import { InheritanceProperty, useInheritanceScope } from './InheritanceContext.jsx';
import { ContextMenu } from '@base-ui/react/context-menu';
import { useRef, useState } from 'react';
import { sourceLabel } from '../../character-inheritance.js';

// Retains the existing contextual reset on controls whose approved composition
// has no visible options button. It does not add an inline action or tab stop.
export function PropertyContext({ label, source, inheritedSource, onInherit, children, allowParagraph = false, disabled = false }) {
  const { presentation, enabled } = useInheritanceScope();
  const origin = sourceLabel(source);
  const [open, setOpen] = useState(false);
  const [keyboardAnchor, setKeyboardAnchor] = useState(null);
  const returnFocus = useRef(null);
  if (!enabled || presentation === 'paragraph' && !allowParagraph) return children;
  return <InheritanceProperty label={label} source={source} inheritedSource={inheritedSource} onInherit={onInherit}><ContextMenu.Root open={open} onOpenChange={next => setOpen(next)}>
    <ContextMenu.Trigger render={<div role="group" />} className="sd-property-context" tabIndex={-1} aria-label={label + ': ' + origin} title={origin}
      onContextMenu={() => { setKeyboardAnchor(null); returnFocus.current = document.activeElement; }}
      onKeyDown={event => {
        if (event.defaultPrevented || !(event.key === 'ContextMenu' || event.shiftKey && event.key === 'F10')) return;
        event.preventDefault(); event.stopPropagation();
        returnFocus.current = event.target; setKeyboardAnchor(event.target); setOpen(true);
      }}>{children}</ContextMenu.Trigger>
    <ContextMenu.Portal><ContextMenu.Positioner anchor={keyboardAnchor || undefined} className="font-menu-positioner" sideOffset={4} collisionPadding={12}><ContextMenu.Popup className="font-menu-popup" finalFocus={returnFocus}>
      <div className="sd-property-menu-origin">{origin}</div>
      <ContextMenu.Item className="style-item-context-action" disabled={disabled || source?.kind !== 'self'} onClick={onInherit}>{t('common.inheritProperty', [label.toLocaleLowerCase(getUILanguage())])}</ContextMenu.Item>
    </ContextMenu.Popup></ContextMenu.Positioner></ContextMenu.Portal>
  </ContextMenu.Root></InheritanceProperty>;
}
