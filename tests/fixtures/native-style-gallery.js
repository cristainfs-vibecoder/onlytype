// ONLYOFFICE 10.0.0-169 Toolbar excerpt, upstream SHA-256 079f0c1bbb746767a43d9cd30c9f33af05da575034d2b084487e4ae0e358a120
({
        _onInitEditorStyles: function(styles) {
            window.styles_loaded = false;
            this.toolbar.lockToolbar(Common.enumLock.noStyles, !window.styles_loaded, {array: [this.toolbar.listStyles]});

            var self = this,
                listStyles = self.toolbar.listStyles;

            window.styles = styles;
            if (!listStyles) {
                self.styles = styles;
                return;
            }

            var arr = [];
            var mainController = this.getApplication().getController('Main');
            _.each(styles.get_MergedStyles(), function(style){
                arr.push({
                    imageUrl: style.asc_getImage(),
                    title   : style.get_Name(),
                    tip     : mainController.translationTable[style.get_Name()] || style.get_Name(),
                    id      : Common.UI.getId()
                });
            });
            listStyles.menuPicker.store.reset(arr); // remove all

            if (listStyles.menuPicker.store.length > 0 && listStyles.rendered){
                var styleRec;
                if (self._state.prstyle) styleRec = listStyles.menuPicker.store.findWhere({title: self._state.prstyle});
                listStyles.fillComboView((styleRec) ? styleRec : listStyles.menuPicker.store.at(0), true);
                Common.NotificationCenter.trigger('edit:complete', this);
            } else if (listStyles.rendered)
                listStyles.clearComboView();
            window.styles_loaded = true;
            this.toolbar.lockToolbar(Common.enumLock.noStyles, !window.styles_loaded, {array: [this.toolbar.listStyles]});
        },
 menu: function() { var menu = this.toolbar.styleMenu; menu.items[1].setVisible(!isDefault); }
})
