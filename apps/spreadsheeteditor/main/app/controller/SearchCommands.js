// SPDX-License-Identifier: AGPL-3.0-or-later
define(['common/main/lib/component/CommandItems'], function (Items) {
    'use strict';

    function commands(main, reason, labels) {
        var app = main.getApplication(), holder = app.getController('DocumentHolder'),
            view = holder.documentHolder, items = new Items(main, reason, labels),
            info = main.api.asc_getCellInfo(), type = info.asc_getSelectionType(), menu;
        items.common();
        var protectedFormat = holder._state.wsProps && holder._state.wsProps.FormatCells || info.asc_getUserProtected();
        [['decrease-decimal', 'btnDecDecimal', 'tipDecDecimal'], ['increase-decimal', 'btnIncDecimal', 'tipIncDecimal'],
            ['percent', 'btnPercentStyle', 'tipDigStylePercent'], ['comma', 'btnCommaStyle', 'tipDigStyleComma'],
            ['accounting', 'btnCurrencyStyle', 'tipDigStyleAccounting']].forEach(function (entry) {
            items.button(entry[0], entry[1], entry[2], false, undefined, protectedFormat);
        });
        items.button('wrap', 'btnWrap', 'tipWrap', true);
        items.button('link', 'btnInsertHyperlink', 'tipInsertHyperlink');
        if (!reason && holder.permissions.isEdit) {
            view.createDelayedElements();
            if (view.ssMenu) menu = holder.prepareEditMenu(info, true);
        }
        ['Insert', 'Delete'].forEach(function (verb) {
            var insert = verb === 'Insert', enums = insert ? Asc.c_oAscInsertOptions : Asc.c_oAscDeleteOptions,
                group = insert ? view.pmiInsertCells : view.pmiDeleteCells,
                entire = insert ? view.pmiInsertEntire : view.pmiDeleteEntire,
                parts = insert ? ['Rows', 'Columns', 'CellsAndShiftRight', 'CellsAndShiftDown'] :
                    ['Rows', 'Columns', 'CellsAndShiftLeft', 'CellsAndShiftTop'];
            if (!group) return;
            parts.forEach(function (part) {
                var row = part === 'Rows', col = part === 'Columns',
                    item = group.menu.items.find(child => child.value === enums[verb + part]),
                    header = row && type === Asc.c_oAscSelectionType.RangeRow || col && type === Asc.c_oAscSelectionType.RangeCol,
                    id = verb.toLowerCase() + '-' + part.toLowerCase(), active = menu === view.ssMenu,
                    label = insert && (row || col) ? holder[row ? 'textInsertTop' : 'textInsertLeft'] : undefined;
                if (header) items.menuItem(id, entire, active);
                else items.child(id, group, item, active, label);
            });
        });
        if (main.api.asc_getActiveRangeStr(undefined, false, false, true))
            items.commands.forEach(command => { if (command.checked !== undefined) command.activeCell = true; });
        return items.commands;
    }
    function selection(api) {
        return JSON.stringify([api.asc_getActiveWorksheetIndex(), api.asc_getActiveRangeStr(),
            api.asc_getActiveRangeStr(undefined, true), api.asc_getCellInfo().asc_getSelectionType()]);
    }
    return {commands, selection, selectionEvent: 'asc_onSelectionNameChanged'};
});
