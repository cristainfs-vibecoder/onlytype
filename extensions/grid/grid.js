/* Screen-only document grid for ONLYOFFICE Docs 10.0.0-169.
 * Private drawing names are guarded by the installer's SDK hashes. */
(function () {
    'use strict';
    var storageKey = 'onlyoffice-local-document-grid-v1';
    var defaults = Object.freeze({ enabled: false, horizontal: 9, vertical: 9,
        useMargins: true, originX: 0, originY: 0, showVertical: true, showHorizontal: true, verticalEvery: 1, horizontalEvery: 1 });

    function readPreferences() {
        try { return validate(Object.assign({}, defaults, JSON.parse(window.localStorage.getItem(storageKey) || '{}'))); }
        catch (_) { return Object.assign({}, defaults); }
    }

    function validate(value) {
        var result = {};
        Object.keys(defaults).forEach(function (key) {
            var input = value[key];
            if (typeof defaults[key] === 'boolean') {
                if (typeof input !== 'boolean') throw new Error('Configuração de grade inválida.');
            } else {
                var origin = key === 'originX' || key === 'originY';
                var interval = key === 'verticalEvery' || key === 'horizontalEvery';
                if (!Number.isFinite(input) || input < (origin ? 0 : interval ? 1 : 0.5) ||
                    input > (interval ? 127 : 2000) || (interval && !Number.isInteger(input))) {
                    throw new Error('Valor inválido. Use espaçamentos de 0,5 a 2000 pt e intervalos inteiros de 1 a 127.');
                }
            }
            result[key] = input;
        });
        return result;
    }

    function draw(context, page, x, y, width, height, options, dark) {
        if (!options.enabled || context.canvas.id !== 'id_viewer' || !(page.Cw > 0 && page.mz > 0)) return;
        var sx = width / page.Cw, sy = height / page.mz, pt = 25.4 / 72;
        var left = options.useMargins ? page.tbf : 0;
        var top = options.useMargins ? page.vbf : 0;
        var right = options.useMargins ? page.ubf : page.Cw;
        var bottom = options.useMargins ? page.sbf : page.mz;
        if (![left, top, right, bottom, sx, sy].every(Number.isFinite) || right <= left || bottom <= top) return;
        var ox = options.useMargins ? left : options.originX * pt;
        var oy = options.useMargins ? top : options.originY * pt;
        var dx = options.horizontal * pt * sx * options.verticalEvery;
        var dy = options.vertical * pt * sy * options.horizontalEvery;
        // Retain the grid phase while omitting lines too close to distinguish at this zoom.
        dx *= Math.max(1, Math.ceil(3 / dx));
        dy *= Math.max(1, Math.ceil(3 / dy));
        var x1 = x + left * sx, x2 = x + right * sx;
        var y1 = y + top * sy, y2 = y + bottom * sy;
        var startX = x + ox * sx, startY = y + oy * sy;
        context.save();
        context.beginPath();
        context.rect(x1, y1, x2 - x1, y2 - y1);
        context.clip();
        context.lineWidth = 1;
        context.strokeStyle = dark ? 'rgba(160,170,185,0.3)' : 'rgba(110,120,135,0.3)';
        context.globalCompositeOperation = dark ? 'screen' : 'multiply';
        context.beginPath();
        if (options.showVertical) {
            for (var xx = startX + Math.max(0, Math.ceil((x1 - startX) / dx)) * dx; xx <= x2; xx += dx) {
                var px = Math.floor(xx) + 0.5;
                context.moveTo(px, y1); context.lineTo(px, y2);
            }
        }
        if (options.showHorizontal !== false) {
            for (var yy = startY + Math.max(0, Math.ceil((y1 - startY) / dy)) * dy; yy <= y2; yy += dy) {
                var py = Math.floor(yy) + 0.5;
                context.moveTo(x1, py); context.lineTo(x2, py);
            }
        }
        context.stroke();
        context.restore();
    }

    function connect(api, onVisibilityChange) {
        var maintained = !!api.WordControl;
        var control = maintained ? api.WordControl : api.wa;
        var drawing = control && (maintained ? control.m_oDrawingDocument : control.Fc);
        var page = drawing && (maintained ? drawing.m_arrPages[0] : drawing.cl[0]);
        var painter = maintained ? 'Draw' : 'ti', repaint = maintained ? 'OnRePaintAttack' : 'FPf';
        if (!page || typeof page[painter] !== 'function' || typeof control[repaint] !== 'function') {
            throw new Error('Grade indisponível: versão do editor incompatível.');
        }
        var prototype = Object.getPrototypeOf(page), original = prototype[painter];
        function geometry(page) {
            return maintained
                ? { Cw: page.width_mm, mz: page.height_mm, tbf: page.margin_left, vbf: page.margin_top, ubf: page.margin_right, sbf: page.margin_bottom }
                : { Cw: page.Cw, mz: page.mz, tbf: page.tbf, vbf: page.vbf, ubf: page.ubf, sbf: page.sbf };
        }
        var prefs = readPreferences();
        var documentGrid = readDocument(), options, gridRevision = 0;
        function readDocument() {
            return typeof api.asc_getDrawingGrid === 'function' ? api.asc_getDrawingGrid() : null;
        }
        function updateOptions() {
            var previous = options, value = documentGrid || {};
            options = Object.assign({}, prefs);
            [['hSpacing', 'horizontal'], ['vSpacing', 'vertical']].forEach(function (pair) {
                var spacing = value[pair[0]];
                if (Number.isFinite(spacing) && spacing >= 10 && spacing <= 40000) options[pair[1]] = spacing / 20;
            });
            // Word's horizontal interval controls vertical lines, and vice versa.
            [['hEvery', 'verticalEvery', 'showVertical'], ['vEvery', 'horizontalEvery', 'showHorizontal']].forEach(function (pair) {
                var every = value[pair[0]];
                if (!Number.isInteger(every) || every < 0 || every > 127) return;
                options[pair[2]] = every !== 0;
                if (every) options[pair[1]] = every;
            });
            if (onVisibilityChange && previous && previous.enabled !== options.enabled) onVisibilityChange(options.enabled);
        }
        function documentValues(value) {
            return { hSpacing: Math.round(value.horizontal * 20), vSpacing: Math.round(value.vertical * 20),
                hEvery: value.showVertical ? value.verticalEvery : 0, vEvery: value.showHorizontal ? value.horizontalEvery : 0 };
        }
        function setPreferences(values, expected) {
            Object.keys(values).forEach(function (key) {
                if (!expected || expected[key] === prefs[key]) prefs[key] = values[key];
            });
        }
        updateOptions();
        function screenPainter(context, x, y, width, height, owner) {
            var result = original.apply(this, arguments);
            if (owner === api) {
                draw(context, maintained ? geometry(this) : this, x, y, width, height, options, maintained ? api.isDarkMode : api.pca);
            }
            return result;
        }
        function updatePainter() {
            prototype[painter] = options.enabled ? screenPainter : original;
        }
        function onDrawingGridChange(localPreferences, previousPreferences) {
            gridRevision++;
            documentGrid = readDocument();
            // Undo/redo should not erase a later choice made only in the view.
            if (localPreferences) setPreferences(localPreferences, previousPreferences);
            updateOptions();
            // The SDK emits this synchronously before repainting the native grid.
            updatePainter();
        }
        if (typeof api.asc_registerCallback === 'function') api.asc_registerCallback('asc_onDrawingGridChange', onDrawingGridChange);
        if (options.enabled) {
            updatePainter();
            control[repaint]();
        }
        return {
            getOptions: function () { return Object.assign({}, options); },
            getPage: function () {
                return geometry(maintained ? drawing.m_arrPages[0] : drawing.cl[0]);
            },
            apply: function (value) {
                var before = options, nativePaint = false;
                var input = validate(value), previous = documentValues(options), next = documentValues(input), current = documentGrid || {};
                // Only fields the user changed become local defaults; values shown from the document stay in it.
                var previousPrefs = {}, nextPrefs = {};
                Object.keys(input).forEach(function (key) {
                    if (input[key] === before[key]) return;
                    previousPrefs[key] = prefs[key];
                    nextPrefs[key] = input[key];
                });
                setPreferences(nextPrefs);
                if (Object.keys(nextPrefs).length) {
                    // Only Apply updates defaults shared by future editors. History is local to this one.
                    try { window.localStorage.setItem(storageKey, JSON.stringify(Object.assign(readPreferences(), nextPrefs))); }
                    catch (_) { /* The current editor can still use the settings. */ }
                }
                if (typeof api.asc_setDrawingGrid === 'function' &&
                    Object.keys(next).some(function (key) { return next[key] !== previous[key]; })) {
                    // Phase 1 never creates or edits origins; preserve values already transported by the converter.
                    ['hOrigin', 'vOrigin'].forEach(function (key) { if (current[key] !== undefined) next[key] = current[key]; });
                    var revision = gridRevision;
                    api.asc_setDrawingGrid(next, [previousPrefs, nextPrefs]);
                    documentGrid = readDocument();
                    // A read-only or locked document refuses the change: show it on screen only.
                    if (Object.keys(next).some(function (key) { return !documentGrid || documentGrid[key] !== next[key]; })) documentGrid = next;
                    else nativePaint = gridRevision !== revision;
                }
                updateOptions();
                updatePainter();
                if (!nativePaint && (before.enabled !== options.enabled ||
                    (options.enabled && Object.keys(options).some(function (key) { return before[key] !== options[key]; })))) control[repaint]();
            },
            destroy: function () {
                if (typeof api.asc_unregisterCallback === 'function') api.asc_unregisterCallback('asc_onDrawingGridChange', onDrawingGridChange);
                if (prototype[painter] === screenPainter) prototype[painter] = original;
            }
        };
    }

    function install(controller) {
        if (controller.localDocumentGrid || !controller.view || !controller.api) return;
        try {
            var connection = connect(controller.api, function (enabled) { checkbox.setValue(enabled, true); });
            var group = $('<div class="group small local-document-grid"><div class="elset"><span class="btn-slot text local-grid-toggle"></span></div>' +
                '<div class="elset"><span class="btn-slot text local-grid-settings"></span></div></div>');
            controller.view.$el.find('.separator-rulers').before('<div class="separator long local-grid-separator"></div>', group);
            var checkbox = new Common.UI.CheckBox({ el: group.find('.local-grid-toggle'), labelText: 'Exibir linhas de grade', value: connection.getOptions().enabled });
            var settings = new Common.UI.Button({ cls: 'btn-toolbar', caption: 'Configurações da grade…' });
            settings.render(group.find('.local-grid-settings'));
            checkbox.on('change', function (_, state) {
                connection.apply(Object.assign(connection.getOptions(), { enabled: state === 'checked' }));
            });
            settings.on('click', function () { window.OnlyofficeLocalGridDialog.open(connection); });
            controller.localDocumentGrid = connection;
        } catch (error) { console.warn(error.message); }
    }

    window.OnlyofficeLocalGrid = { defaults: defaults, validate: validate, draw: draw, connect: connect, install: install };
}());
