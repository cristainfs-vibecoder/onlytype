/* Screen-only document grid for ONLYOFFICE Docs 10.0.0-169.
 * Private drawing names are guarded by the installer's SDK hashes. */
(function () {
    'use strict';
    var storageKey = 'onlyoffice-local-document-grid-v1';
    var defaults = Object.freeze({ enabled: false, horizontal: 9, vertical: 9,
        useMargins: true, originX: 0, originY: 0, showVertical: true, verticalEvery: 1, horizontalEvery: 1 });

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
                    input > (interval ? 100 : 2000) || (interval && !Number.isInteger(input))) {
                    throw new Error('Valor inválido. Use espaçamentos de 0,5 a 2000 pt e intervalos inteiros de 1 a 100.');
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
        for (var yy = startY + Math.max(0, Math.ceil((y1 - startY) / dy)) * dy; yy <= y2; yy += dy) {
            var py = Math.floor(yy) + 0.5;
            context.moveTo(x1, py); context.lineTo(x2, py);
        }
        context.stroke();
        context.restore();
    }

    function connect(api) {
        var control = api.wa, page = control && control.Fc && control.Fc.cl[0];
        if (!page || typeof page.ti !== 'function' || typeof control.FPf !== 'function') {
            throw new Error('Grade indisponível: versão do editor incompatível.');
        }
        var prototype = Object.getPrototypeOf(page), original = prototype.ti;
        var options = Object.assign({}, defaults);
        try { options = validate(Object.assign({}, defaults, JSON.parse(window.localStorage.getItem(storageKey) || '{}'))); }
        catch (_) { /* Invalid or unavailable browser storage must not affect the editor. */ }
        function screenPainter(context, x, y, width, height, owner) {
            var result = original.apply(this, arguments);
            if (owner === api) draw(context, this, x, y, width, height, options, api.pca);
            return result;
        }
        function paint() {
            prototype.ti = options.enabled ? screenPainter : original;
            control.FPf();
        }
        paint();
        return {
            getOptions: function () { return Object.assign({}, options); },
            apply: function (value) {
                options = validate(value);
                try { window.localStorage.setItem(storageKey, JSON.stringify(options)); } catch (_) {}
                paint();
            },
            destroy: function () {
                if (prototype.ti === screenPainter) prototype.ti = original;
            }
        };
    }

    function openSettings(connection, checkbox) {
        var values = connection.getOptions();
        function number(key, label, min, max, step) {
            return '<label for="local-grid-' + key + '" style="display:flex;align-items:center;justify-content:space-between;gap:16px;margin:10px 0">' + label +
                '<input class="form-control" style="width:110px" id="local-grid-' + key + '" name="' + key +
                '" type="number" min="' + min + '" max="' + max + '" step="' + step + '" required></label>';
        }
        function check(key, label) {
            return '<label style="display:flex;gap:8px;align-items:center;margin:12px 0"><input type="checkbox" name="' + key + '">' + label + '</label>';
        }
        var content = '<form id="local-grid-settings" style="padding:18px 24px;font-size:13px">' +
            '<p style="margin-bottom:16px">Grade de referência exibida somente na tela.</p>' +
            '<strong>Configurações da grade</strong>' +
            number('horizontal', 'Espaçamento horizontal (pt)', 0.5, 2000, 0.5) +
            number('vertical', 'Espaçamento vertical (pt)', 0.5, 2000, 0.5) +
            '<hr><strong>Origem da grade</strong>' + check('useMargins', 'Usar margens da página') +
            number('originX', 'Origem horizontal (pt)', 0, 2000, 0.05) +
            number('originY', 'Origem vertical (pt)', 0, 2000, 0.05) +
            '<hr><strong>Mostrar grade</strong>' + check('enabled', 'Exibir linhas de grade na tela') +
            check('showVertical', 'Exibir linhas verticais') +
            number('verticalEvery', 'Vertical a cada', 1, 100, 1) +
            number('horizontalEvery', 'Horizontal a cada', 1, 100, 1) +
            '<p role="alert" class="local-grid-error" style="color:var(--text-negative,#d33);margin-top:8px"></p></form>';
        var win = new Common.UI.Window({ title: 'Opções da grade', width: 440, height: 'auto',
            cls: 'modal-dlg local-grid-window', tpl: content,
            buttons: [{ value: 'default', caption: 'Padrão' }, 'cancel', 'ok'],
            onprimary: function () { save(); return false; } });
        win.show();
        var form = win.getChild().find('#local-grid-settings')[0];
        function origins() {
            form.elements.originX.disabled = form.elements.originY.disabled = form.elements.useMargins.checked;
        }
        function fill(settings) {
            Object.keys(defaults).forEach(function (key) {
                var field = form.elements[key];
                if (typeof defaults[key] === 'boolean') field.checked = settings[key];
                else field.value = settings[key];
            });
            origins();
        }
        fill(values);
        form.elements.useMargins.addEventListener('change', origins);
        function save() {
            if (!form.reportValidity()) return;
            var result = {};
            Object.keys(defaults).forEach(function (key) {
                result[key] = typeof defaults[key] === 'boolean' ? form.elements[key].checked : Number(form.elements[key].value);
            });
            try {
                connection.apply(result);
                checkbox.setValue(result.enabled, true);
                win.close();
            } catch (error) { form.querySelector('.local-grid-error').textContent = error.message; }
        }
        form.addEventListener('submit', function (event) { event.preventDefault(); save(); });
        win.getChild().find('.dlg-btn').on('click', function (event) {
            var action = event.currentTarget.getAttribute('result');
            if (action === 'ok') save();
            else if (action === 'default') fill(defaults);
            else win.close();
        });
    }

    function install(controller) {
        if (controller.localDocumentGrid || !controller.view || !controller.api) return;
        try {
            var connection = connect(controller.api);
            var group = $('<div class="group small local-document-grid"><div class="elset"><span class="btn-slot text local-grid-toggle"></span></div>' +
                '<div class="elset"><span class="btn-slot text local-grid-settings"></span></div></div>');
            controller.view.$el.find('.separator-rulers').before('<div class="separator long local-grid-separator"></div>', group);
            var checkbox = new Common.UI.CheckBox({ el: group.find('.local-grid-toggle'), labelText: 'Exibir linhas de grade', value: connection.getOptions().enabled });
            var settings = new Common.UI.Button({ cls: 'btn-toolbar', caption: 'Configurações da grade…' });
            settings.render(group.find('.local-grid-settings'));
            checkbox.on('change', function (_, state) {
                connection.apply(Object.assign(connection.getOptions(), { enabled: state === 'checked' }));
            });
            settings.on('click', function () { openSettings(connection, checkbox); });
            controller.localDocumentGrid = connection;
        } catch (error) { console.warn(error.message); }
    }

    window.OnlyofficeLocalGrid = { defaults: defaults, validate: validate, draw: draw, connect: connect, install: install };
}());
