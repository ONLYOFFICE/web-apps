// SPDX-License-Identifier: AGPL-3.0-or-later
define(['common/main/lib/component/CommandSearch', 'common/main/lib/view/CommandSearchDialog'], function (Search, Dialog) {
    'use strict';

    function attach(main, provider) {
        var api = main.api, doc = main.document, alive = true;
        var labels = _.extend({
            title: 'Search commands', results: 'Results (%1)', empty: 'No matching commands',
            on: 'On', off: 'Off', mixed: 'Mixed', unavailable: 'Unavailable for this selection',
            readOnly: 'Editing is unavailable', activeCell: '%1 (active cell)'
        }, Common.CommandSearchText);
        var registry = new Search.Registry(), dialog = new Dialog(registry, labels);

        var selectionVersion = 0;
        function selectionChanged() { selectionVersion++; }
        if (provider.selectionEvent) api.asc_registerCallback(provider.selectionEvent, selectionChanged);

        function current() {
            return alive && main.api === api && main.document === doc && !main.isFrameClosed;
        }
        function blocked() {
            return !current() || main.isAppDisabled || Common.Utils.ModalWindow.isVisible() ||
                main.stackLongActions.get({type: Asc.c_oAscAsyncActionType.BlockInteraction}) ||
                api.isCellEdited || main.loadMask && main.loadMask.isVisible();
        }
        function readOnly() {
            var holder = main.getApplication().getController('DocumentHolder'),
                protection = holder.documentHolder._docProtection;
            return !main.appOptions.isEdit || main._state.isDisconnected || main._state.lostEditingRights ||
                main.stackDisableActions.length() > 0 || holder._isDisabled || api.isViewMode ||
                protection && (protection.isReadOnly || protection.isFormsOnly || protection.isCommentsOnly);
        }
        var unregister = registry.register(function () {
            var reason = blocked() ? labels.unavailable : readOnly() ? labels.readOnly : undefined;
            return provider.commands(main, reason, labels);
        });
        function open() {
            if (dialog.el.open || blocked() || document.querySelector('dialog[open]')) return false;
            var version = selectionVersion, selection = provider.selection(api), previous = document.activeElement, editable = !readOnly();
            dialog.show({
                valid: () => !blocked() && version === selectionVersion && editable === !readOnly() && provider.selection(api) === selection,
                restore: function () {
                    if (blocked()) return;
                    api.asc_enableKeyEvents(true);
                    if (previous && previous.isConnected && previous.id === 'area_id') previous.focus({preventScroll: true});
                }
            });
            if (dialog.el.open) api.asc_enableKeyEvents(false);
            return dialog.el.open;
        }
        function keydown(event) {
            if (!Search.isShortcut(event) || event.repeat || event.defaultPrevented) return;
            var target = event.target;
            if (target.id !== 'area_id' && target.closest &&
                target.closest('input,textarea,select,[contenteditable=true],.asc-window,.dropdown-menu')) return;
            if (open()) { event.preventDefault(); event.stopImmediatePropagation(); }
        }
        function pagehide(event) {
            if (event.persisted) dialog.close(true);
            else dispose();
        }
        function dispose() {
            if (dialog.el.open && main.api === api && !main.isFrameClosed) {
                dialog.close(false);
                api.asc_enableKeyEvents(true);
            }
            alive = false;
            unregister();
            if (provider.selectionEvent) api.asc_unregisterCallback(provider.selectionEvent, selectionChanged);
            dialog.remove();
            window.removeEventListener('keydown', keydown, true);
            window.removeEventListener('pagehide', pagehide);
        }
        window.addEventListener('keydown', keydown, true);
        window.addEventListener('pagehide', pagehide);
        return {open, dispose};
    }
    return {attach};
});
