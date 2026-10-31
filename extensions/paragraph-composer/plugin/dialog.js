(function() {
    'use strict';
    var control = document.getElementById('enabled'), optical = document.getElementById('optical'), error = document.getElementById('error');
    var ready = false, busy = false, incompatible = {composer:true,optical:true};
    function unlock() {control.disabled=incompatible.composer;optical.disabled=incompatible.optical;}
    function result(value) {
        var data = typeof value === 'string' ? JSON.parse(value) : value;
        if (!data || data.error) throw Error(data && data.error || 'O editor não respondeu.');
        return data;
    }
    Asc.plugin.init = function() {
        Asc.plugin.callCommand(function() {
            try {
                if (!AscWord.ParagraphComposer) return {error:'O motor de composição não está disponível.'};
                return AscWord.ParagraphComposer.configuration(Api.GetDocument().Document);
            } catch (e) { return {error:e.message}; }
        }, false, false, function(value) {
            try {
                var data = result(value);
                incompatible={composer:data.composer.unsupported,optical:data.optical.unsupported};
                control.checked = data.composer.enabled; optical.checked=data.optical.enabled;unlock();
                ready = !incompatible.composer || !incompatible.optical;
                if (incompatible.composer || incompatible.optical) error.textContent='A configuração incompatível foi preservada. Sua opção não pode ser alterada nesta versão.';
            } catch (e) { error.textContent = e.message; }
        });
    };
    Asc.plugin.button = function(id) {
        if (id !== 0) { if (!busy) Asc.plugin.executeCommand('close',''); return; }
        if (!ready || busy) return;
        busy = true; control.disabled = true; optical.disabled=true;error.textContent = '';
        Asc.scope.paragraphComposerEnabled = incompatible.composer ? undefined : control.checked;
        Asc.scope.opticalMarginEnabled = incompatible.optical ? undefined : optical.checked;
        Asc.plugin.callCommand(function() {
            try {
                var doc = Api.GetDocument().Document;
                AscWord.ParagraphComposer.applySettings(doc, Asc.scope.paragraphComposerEnabled,Asc.scope.opticalMarginEnabled);
                return AscWord.ParagraphComposer.configuration(doc);
            } catch (e) { return {error:e.message}; }
        }, false, false, function(value) {
            busy = false;
            try {
                var data = result(value);
                if (!incompatible.composer && data.composer.enabled !== control.checked
                    || !incompatible.optical && data.optical.enabled !== optical.checked) throw Error('Não foi possível alterar a composição. Verifique a permissão de edição.');
                Asc.plugin.executeCommand('close','');
            } catch (e) { error.textContent = e.message; unlock(); }
        });
    };
    Asc.plugin.onThemeChanged = function(theme) {
        if (Asc.plugin.onThemeChangedBase) Asc.plugin.onThemeChangedBase(theme);
        document.body.dataset.theme = theme && theme.type === 'dark' ? 'dark' : 'light';
    };
})();
