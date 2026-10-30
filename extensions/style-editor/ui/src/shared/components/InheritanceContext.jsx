import { createContext, useContext } from 'react';
import { LinkRegular } from '@fluentui/react-icons';
import { inheritanceChoice } from '../../inheritance-controls.js';
import { OriginTooltip } from './OriginTooltip.jsx';
import { originControlLabel } from '../../inheritance-presentation.js';

const Scope = createContext({ enabled: true, presentation: 'legacy', source: { kind: 'document' } });
const Property = createContext(null);
export const useInheritanceScope = () => useContext(Scope);
export function InheritanceScope({ enabled = true, source, presentation = 'legacy', children }) {
  return <Scope.Provider value={{ enabled, presentation, source: source || { kind: 'document' } }}>{children}</Scope.Provider>;
}
export function InheritanceProperty({ source, inheritedSource, onInherit, disabled, label, scopeLabel, children }) {
  const scope = useContext(Scope);
  const value = scope.enabled && scope.presentation !== 'paragraph' && onInherit ? { source, inheritedSource: inheritedSource || (source?.kind !== 'self' ? source : scope.source), onInherit, disabled, label, scopeLabel, presentation: scope.presentation } : null;
  return <Property.Provider value={value}>{children}</Property.Provider>;
}
export const useInheritance = () => useContext(Property);
export const inheritedProperty = property => Boolean(property?.source && property.source.kind !== 'self');
export const inheritanceLabel = property => (['character', 'marker', 'level'].includes(property?.presentation) ? originControlLabel(property?.inheritedSource, property?.presentation) : inheritanceChoice(property?.inheritedSource)) + (property?.scopeLabel ? ' · ' + property.scopeLabel : '');
export function useControlInheritance(explicit, contextual) {
  const scope = useInheritanceScope();
  if (explicit === false || scope.presentation === 'paragraph' || !scope.enabled) return null;
  const property = explicit || contextual;
  return property ? { ...property, presentation: scope.presentation } : null;
}
export function InheritanceMark({ property }) {
  return !['character', 'marker', 'level'].includes(property?.presentation) && inheritedProperty(property) ? <LinkRegular className="sd-inheritance-mark" aria-hidden="true" /> : null;
}
export function InheritanceTooltip({ property, children }) {
  return property ? <OriginTooltip label={property.label} source={property.source}>{children}</OriginTooltip> : children;
}
