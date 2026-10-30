/* Native style rule, SDK 10.0.0-169. Only compiled layout is projected;
 * DOCX keeps original spacing and transports the rule as document metadata. */
(function (window) {
  'use strict';
  var name = 'ScopelNoSpacingAfterStyles';
  function property(doc) {
    var all = doc.CustomProperties.getAllProperties();
    for (var i = 0; i < all.length; i++) if (all[i].asc_getName() === name) return all[i].asc_getValue();
    return null;
  }
  function enabled(doc, id) {
    var styles = doc.GetStyles(), seen = new Set();
    while (id && !seen.has(id)) {
      seen.add(id);
      var style = styles.Get(id);
      if (!style) return false;
      if (typeof style.NoSpacingAfter === 'boolean') return style.NoSpacingAfter;
      id = style.BasedOn;
    }
    return false;
  }
  function set(doc, id, value) {
    var style = doc.GetStyles().Get(id);
    if (!style || style.Get_Type() !== 1 || value !== null && typeof value !== 'boolean') throw Error('Invalid contextual spacing rule');
    style.Set_NoSpacingAfter(value === null ? undefined : value);
    return true;
  }
  function project(paragraph, copy, previous) {
    var doc = paragraph.GetLogicDocument();
    if (!doc) return copy;
    var styles = doc.GetStyles();
    if (enabled(doc, paragraph.Style_Get() || styles.Get_Default_Paragraph())) copy.Spacing.After = 0;
    // Previous is resolved by the native layout, respecting frames and stories.
    if (previous instanceof AscWord.Paragraph && enabled(doc, previous.Style_Get() || styles.Get_Default_Paragraph())) copy.Spacing.Before = 0;
    return copy;
  }
  function withoutHistory(fn) {
    AscCommon.History.TurnOff();
    try { fn(); } finally { AscCommon.History.TurnOn(); }
  }
  function prepare(doc) {
    if (!doc.CustomProperties) return;
    var styles = doc.GetStyles().Style;
    var entries = Object.keys(styles).filter(function (id) { return styles[id].Get_Type() === 1 && typeof styles[id].NoSpacingAfter === 'boolean'; }).sort().map(function (id) { return { id: id, value: styles[id].NoSpacingAfter }; });
    if (!entries.length && property(doc) === null) return;
    withoutHistory(function () { doc.CustomProperties.AddProperty(name, AscCommon.c_oVariantTypes.vtLpwstr, JSON.stringify({ version: 1, styles: entries })); });
  }
  function restore(doc, sourceStyles) {
    if (!doc.CustomProperties) return;
    var data;
    try { data = JSON.parse(property(doc)); } catch (error) { return; }
    if (!data || data.version !== 1 || !Array.isArray(data.styles) || data.styles.length > 10000) return;
    var seen = new Set();
    if (data.styles.some(function (entry) {
      if (!entry || typeof entry.id !== 'string' || !entry.id || entry.id.length > 256 || typeof entry.value !== 'boolean' || seen.has(entry.id)) return true;
      seen.add(entry.id);
      return false;
    })) return;
    withoutHistory(function () {
      Object.keys(sourceStyles).forEach(function (id) {
        var style = sourceStyles[id] && sourceStyles[id].style;
        if (style && doc.GetStyles().Get(style.Get_Id()) === style && style.Get_Type() === 1) style.Set_NoSpacingAfter(undefined);
      });
      data.styles.forEach(function (entry) {
        var style = sourceStyles[entry.id] && sourceStyles[entry.id].style;
        if (style && doc.GetStyles().Get(style.Get_Id()) === style && style.Get_Type() === 1) style.Set_NoSpacingAfter(entry.value);
      });
    });
  }
  window.AscWord.ContextualParagraphSpacing = { name: name, enabled: enabled, set: set, project: project, prepare: prepare, restore: restore };
})(window);
