import { t } from './shared/i18n/index.js';
export function fontPickerRecords(options, catalog, id) {
  const previews = new Map(catalog.filter(font => !font.cloneid).map(font => [font.name, font]));
  return options.map((option, index) => {
    const preview = option.nonFont ? undefined : previews.get(option.label);
    return {
      ...preview,
      id: id + '-' + index,
      name: option.label,
      value: option.value,
      imgidx: preview?.imgidx ?? -1,
      disabled: Boolean(option.disabled)
    };
  });
}

export function fontPickerChoice(records, record) {
  if (!record || record.isNewFont) return undefined;
  const choice = records.find(item => item.id === record.id);
  return choice && !choice.disabled ? choice.value : undefined;
}

export function selectFontCandidate(combo, nativeSelect, full) {
  const input = combo.getRawValue();
  const query = input.trim().toLowerCase();
  // An empty prefix matches the first row. Exact matching clears that candidate.
  nativeSelect(full || !query);
  if (!query || combo.getSelectedRecord()) return false;

  const match = combo.store.find(font => !font.get('disabled') && font.get('name').toLowerCase().includes(query));
  if (!match) return false;

  // Let the native control highlight and scroll to the actual record.
  combo._input.val(match.get('name'));
  try {
    nativeSelect(true);
  } finally {
    combo._input.val(input);
  }
  return true;
}

export function nativeFontSource(view = typeof window === 'undefined' ? null : window) {
  if (!view || new URLSearchParams(view.location.search).get('nativeFonts') !== '1') return null;
  const { Common, DE } = view.parent;
  const toolbar = DE?.getController?.('Toolbar')?.toolbar?.cmbFontName;
  if (!Common?.UI?.ComboBoxFonts || !Common?.Collections?.Fonts || !toolbar?.store?.length || !toolbar.spriteThumbs?.getImage)
    return null;
  return { Common, toolbar };
}

const tokens = ['--ui-control', '--ui-border', '--ui-text', '--ui-text-muted', '--ui-page-shadow',
  '--ui-accent-soft', '--ui-selection-ink', '--font-ui-text', '--focus-ring-color'];
const popupCss = `
.advanced-native-font { position: absolute; z-index: 3; color: var(--ui-text); font: 13px/1.4 var(--font-ui-text); }
.advanced-native-font .combobox.fonts { display: flex; width: 100%; height: 32px; border: 1px solid var(--ui-border); border-radius: 6px; background: var(--ui-control); }
.advanced-native-font .combobox.fonts:focus-within { outline: 2px solid var(--focus-ring-color); outline-offset: 2px; }
.advanced-native-font .combobox.fonts > .form-control { flex: 1 1 auto; min-width: 0; height: 30px; padding: 0 8px; color: inherit; background: transparent; border: 0; box-shadow: none; font: inherit; }
.advanced-native-font .combobox.fonts > .dropdown-toggle { flex: 0 0 28px; height: 30px; border: 0; border-radius: 0 6px 6px 0; box-shadow: none; color: var(--ui-text-muted); background: transparent; }
.advanced-native-font .combobox.fonts > .dropdown-menu { left: var(--font-menu-offset); box-sizing: border-box; padding: 4px; margin: 4px 0; border: 1px solid var(--ui-border); border-radius: 8px; background: var(--ui-control); color: inherit; box-shadow: var(--ui-page-shadow); font: inherit; }
.advanced-native-font .combobox.fonts > .dropdown-menu.show-top { margin-top: 0; }
.advanced-native-font .dropdown-menu > li > .font-item { display: flex; align-items: center; position: relative; overflow: hidden; padding: 0 8px; border: 0; border-radius: 4px; background: transparent; color: inherit; font: inherit; }
.advanced-native-font .dropdown-menu > li > .font-item:is(:hover,:focus) { background: var(--ui-accent-soft); outline: none; }
.advanced-native-font .dropdown-menu > li.selected > .font-item { background: var(--ui-accent-soft); }
.advanced-native-font .dropdown-menu > li.selected > .font-item::after { content: '✓'; position: absolute; right: 8px; color: var(--ui-selection-ink); }
.advanced-native-font .dropdown-menu > li.disabled > .font-item { color: var(--ui-text-muted); pointer-events: none; }
.advanced-native-font .dropdown-menu > li > .font-item > canvas { max-width: 100%; object-fit: contain; object-position: left; }
`;

// Adapter for the editor's ComboBoxFonts and ComboBox in Docs 10.0.0-169.
export function openNativeFontPicker({ frame, anchor, source, options, value, label, placeholder, onValueChange, onClose }) {
  const host = frame.ownerDocument.defaultView;
  const doc = host.document;
  const body = frame.closest('.asc-window .body');
  if (!body) return null;

  const { Common, toolbar } = source;
  const slot = doc.createElement('div');
  slot.className = 'advanced-native-font';
  const box = body.getBoundingClientRect(), target = anchor.getBoundingClientRect(), base = frame.getBoundingClientRect();
  const left = base.left + target.left - box.left, top = base.top + target.top - box.top;
  const width = Math.min(360, box.width - 16);
  const below = box.height - top - target.height - 12;
  const above = top - 12;
  const upward = below < 240 && above > below;
  if (width < 80 || Math.max(above, below) < 70) return null;

  const theme = frame.contentWindow.getComputedStyle(anchor);
  for (const token of tokens) slot.style.setProperty(token, theme.getPropertyValue(token));
  slot.style.setProperty('--font-menu-offset', Math.min(0, box.width - left - width - 8) + 'px');
  Object.assign(slot.style, { left: left + 'px', top: top + 'px', width: target.width + 'px' });
  const css = doc.createElement('style');
  css.textContent = popupCss + (upward ? '.advanced-native-font .combobox.fonts > .dropdown-menu { top: auto; bottom: 100%; }' : '');
  slot.append(css);
  const mount = doc.createElement('div');
  slot.append(mount);
  body.append(slot);

  const id = Common.UI.getId();
  const records = fontPickerRecords(options, toolbar.store.toJSON(), id);
  const fonts = new Common.Collections.Fonts();
  fonts.add(records);
  const center = Common.NotificationCenter;
  const keys = ['fonts:load', 'menumanager:hideall'];
  const previous = keys.map(key => new Set(center._events?.[key] || []));
  const abort = new AbortController();
  let combo, owned = [], disposed = false;
  const dispose = (restoreFocus = false) => {
    if (disposed) return;
    disposed = true;
    abort.abort();
    if (combo) {
      host.clearInterval(combo._timerSelection);
      combo.scroller?.destroy();
      combo.remove();
    }
    for (const [key, fn] of owned) center.off(key, fn);
    slot.remove();
    onClose();
    if (restoreFocus && anchor.isConnected) anchor.focus({ preventScroll: true });
  };

  try {
    combo = new Common.UI.ComboBoxFonts({
      id, menuCls: 'scrollable-menu', restoreMenuHeight: false, focusWhenNoSelection: false,
      menuStyle: 'width:' + width + 'px;max-height:' + Math.min(340, upward ? above : below) + 'px;',
      recent: 0, store: new Common.Collections.Fonts()
    });
    const nativeSelect = combo.selectCandidate.bind(combo);
    const nativeKeyUp = combo.onInputKeyUp.bind(combo);
    let usedFragment = false;
    combo.selectCandidate = full => { usedFragment = selectFontCandidate(combo, nativeSelect, full); };
    combo.onInputKeyUp = event => {
      usedFragment = false;
      nativeKeyUp(event);
      // Native autocomplete assumes the typed text is a prefix.
      if (usedFragment) {
        host.clearInterval(combo._timerSelection);
        combo._timerSelection = undefined;
      }
    };
    combo.setElement(host.$(mount), false);
    // Use the toolbar's loaded sprite. Special rows render their actual labels.
    const previews = toolbar.spriteThumbs;
    combo.loadSprite = complete => {
      combo.spriteThumbs = {
        width: previews.width,
        getImage: index => index < 0 ? doc.createComment('font option') : previews.getImage(index)
      };
      complete();
    };
    combo.fillFonts(fonts);
    owned = keys.flatMap((key, i) => (center._events?.[key] || [])
      .filter(entry => !previous[i].has(entry))
      .map(entry => [key, entry.callback]));
    // A transient picker is populated from the verified toolbar each time it opens.
    for (const [key, fn] of owned) if (key === 'fonts:load') center.off(key, fn);

    const input = mount.querySelector('input');
    input.setAttribute('aria-label', label);
    input.placeholder = placeholder || t('editor.font.search');
    const toggle = mount.querySelector('button');
    toggle.setAttribute('aria-label', t('editor.font.closeList'));
    toggle.tabIndex = -1;
    const list = mount.querySelector('ul');
    const rows = list.querySelectorAll('.font-item');
    records.forEach((record, index) => {
      const row = rows[index];
      row.parentElement.setAttribute('role', 'none');
      row.setAttribute('aria-label', record.name);
      if (record.imgidx < 0) row.textContent = record.name;
      if (record.disabled) {
        row.parentElement.classList.add('disabled');
        row.setAttribute('aria-disabled', 'true');
      }
    });

    combo.on('hide:after', () => dispose(true));
    // Insertion without a keyup can leave the native candidate on the previous font.
    combo.on('changed:before', (_sender, { name }) => {
      if (name !== combo.getSelectedRecord()?.name) combo.selectCandidate(false);
    });
    combo.on('selected', (_sender, record) => {
      const next = fontPickerChoice(records, record);
      if (next !== undefined) onValueChange(next);
      dispose(true);
    });

    const listen = { capture: true, signal: abort.signal };
    slot.addEventListener('keydown', event => {
      if (event.key === 'Escape' || event.key === 'Tab') {
        if (event.key === 'Escape') event.preventDefault();
        event.stopPropagation();
        dispose(true);
      }
    }, listen);
    doc.addEventListener('pointerdown', event => { if (!slot.contains(event.target)) dispose(); }, listen);
    frame.contentDocument.addEventListener('pointerdown', () => dispose(), listen);
    frame.contentDocument.addEventListener('scroll', () => dispose(), listen);
    frame.contentWindow.addEventListener('resize', () => dispose(), listen);
    frame.contentWindow.addEventListener('pagehide', () => dispose(), listen);
    // Open at the top so inheritance and theme choices remain visible.
    toggle.click();
    list.querySelector('.divider')?.setAttribute('role', 'separator');
    for (const rail of list.querySelectorAll(':scope > [class^=ps-scrollbar-]')) rail.setAttribute('aria-hidden', 'true');
    combo.setValue(value, '');
    combo.updateVisibleFontsTiles(null, 0);
    input.focus({ preventScroll: true });
    input.select();
    return dispose;
  } catch (error) {
    if (!owned.length) owned = keys.flatMap((key, i) => (center._events?.[key] || [])
      .filter(entry => !previous[i].has(entry)).map(entry => [key, entry.callback]));
    dispose();
    throw error;
  }
}
