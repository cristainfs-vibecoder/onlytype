(function() {
    'use strict';
    var control = document.getElementById('enabled'), error = document.getElementById('error');
    var ready = false, busy = false;
    function result(value) {
        var data = typeof value === 'string' ? JSON.parse(value) : value;
        if (!data || data.error) throw Error(data && data.error || 'O editor não respondeu.');
        return data;
    }
    Asc.plugin.init = function() {
        Asc.plugin.callCommand(function() {
            try {
                if (!AscWord.ParagraphComposer) return {error:'O motor de composição não está disponível.'};
                return AscWord.ParagraphComposer.settings(Api.GetDocument().Document);
            } catch (e) { return {error:e.message}; }
        }, false, false, function(value) {
            try {
                var data = result(value);
                if (data.unsupported) throw Error('Este documento contém uma configuração de composição incompatível. Ela foi preservada.');
                control.checked = data.enabled; control.disabled = false; ready = true;
            } catch (e) { error.textContent = e.message; }
        });
    };
    Asc.plugin.button = function(id) {
        if (id !== 0) { if (!busy) Asc.plugin.executeCommand('close',''); return; }
        if (!ready || busy) return;
        busy = true; control.disabled = true; error.textContent = '';
        Asc.scope.paragraphComposerEnabled = control.checked;
        Asc.plugin.callCommand(function() {
            try {
                var doc = Api.GetDocument().Document;
                AscWord.ParagraphComposer.setEnabled(doc, Asc.scope.paragraphComposerEnabled);
                return AscWord.ParagraphComposer.settings(doc);
            } catch (e) { return {error:e.message}; }
        }, false, false, function(value) {
            busy = false;
            try {
                var data = result(value);
                if (data.enabled !== control.checked) throw Error('Não foi possível alterar a composição. Verifique a permissão de edição.');
                Asc.plugin.executeCommand('close','');
            } catch (e) { error.textContent = e.message; control.disabled = false; }
        });
    };
    Asc.plugin.onThemeChanged = function(theme) {
        if (Asc.plugin.onThemeChangedBase) Asc.plugin.onThemeChangedBase(theme);
        document.body.dataset.theme = theme && theme.type === 'dark' ? 'dark' : 'light';
    };
})();
