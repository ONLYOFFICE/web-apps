// SPDX-License-Identifier: AGPL-3.0-or-later
define(['common/main/lib/component/CommandSearch', 'common/main/lib/view/CommandSearchDialog'], function (Search, Dialog) {
    function equal(value, expected) {
        if (JSON.stringify(value) !== JSON.stringify(expected)) throw Error(JSON.stringify({value, expected}));
    }

    describe('Command search', function () {
        it('matches localized prefixes, plural context labels and tooltip aliases', function () {
            var commands = [{id: 'row', label: 'Insérer ligne', aliases: ['Insert row(s) above']},
                {id: 'lock', label: 'Insérer ligne', disabled: 'Protected'}];
            equal(Search.search(commands, 'ins lig').map(c => c.id), ['row', 'lock']);
            equal(Search.search(commands, 'above row').map(c => c.id), ['row']);
        });
        it('ignores composing input and AltGraph and accepts a layout-generated slash', function () {
            var event = {altKey: true, key: '/', shiftKey: true, getModifierState: () => false};
            equal(Search.isShortcut(event), true);
            equal(Search.isShortcut({...event, isComposing: true}), false);
            equal(Search.isShortcut({...event, getModifierState: () => true}), false);
            equal(Search.isShortcut({...event, ctrlKey: true}), false);
            equal(Search.isShortcut({...event, key: ':', code: 'Slash', shiftKey: false}), false);
        });
        it('rechecks the provider and selection before execution and releases providers', function () {
            var state = {valid: true, locked: false}, calls = 0, registry = new Search.Registry();
            var unregister = registry.register(() => [{id: 'x', label: 'Action', disabled: state.locked,
                run: () => calls++}]);
            var dlg = new Dialog(registry, {title: 'Search', results: '%1', unavailable: 'Unavailable'});
            var previous = document.createElement('button');
            document.body.append(previous);
            previous.focus();
            try {
                var session = {valid: () => state.valid, restore: () => previous.focus()};
                dlg.show(session);
                if (document.activeElement !== dlg.input) throw Error('Search did not take focus');
                dlg.close(true);
                if (document.activeElement !== previous) throw Error('Focus did not return');
                dlg.show(session);
                equal(dlg.input.getAttribute('aria-activedescendant'), dlg.list.firstChild.id);
                state.locked = true;
                dlg.execute();
                equal(calls, 0);
                state.locked = false;
                session.restore = () => { state.valid = false; };
                dlg.execute();
                equal(calls, 0);
                equal(dlg.el.open, false);
                unregister();
                equal(registry.commands(), []);
            } finally { dlg.remove(); previous.remove(); }
        });
    });
});
