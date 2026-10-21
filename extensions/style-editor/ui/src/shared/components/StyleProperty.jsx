/* Origem: SuperDoc/src/components/StyleProperty.jsx; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/components/StyleProperty.jsx; cópia local do SuperDoc. */
import { t, useUILanguage } from "../i18n/index.js";
import { ContextMenu } from "@base-ui/react/context-menu";

// Reuses the inspector controls and its menu. Inheritance is an operation on a
// property, including explicit false/zero, rather than a second editing form.
export function StyleProperty({ enabled, label, inherited, onInherit, children }) {
  useUILanguage();
  if (!enabled) return children;
  const button = children?.type === "button";
  return <ContextMenu.Root>
    <ContextMenu.Trigger render={button ? children : undefined}
      className={button ? children.props.className : "style-property"} tabIndex={button ? undefined : 0}
      aria-label={button ? children.props["aria-label"] : t("{0}: {1}. Opções de herança", [label, inherited ? t("herdado do parágrafo") : t("definido no estilo")])}
      title={t("{0}. Botão direito ou Shift+F10 para herdar.", [inherited ? t("Herdado do parágrafo") : t("Definido neste estilo")])}>
      {button ? children.props.children : children}
    </ContextMenu.Trigger>
    <ContextMenu.Portal><ContextMenu.Positioner className="font-menu-positioner" sideOffset={4} collisionPadding={12}>
      <ContextMenu.Popup className="font-menu-popup style-item-context-popup">
        <ContextMenu.Item className="style-item-context-action" disabled={inherited} onClick={onInherit}>{t("Herdar")}</ContextMenu.Item>
      </ContextMenu.Popup>
    </ContextMenu.Positioner></ContextMenu.Portal>
  </ContextMenu.Root>;
}
