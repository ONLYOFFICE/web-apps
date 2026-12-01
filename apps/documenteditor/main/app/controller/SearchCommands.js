// SPDX-License-Identifier: AGPL-3.0-or-later
define(['common/main/lib/component/CommandItems'], function (Items) {
    'use strict';

    function commands(main, reason, labels) {
        var app = main.getApplication(), holder = app.getController('DocumentHolder'),
            view = holder.documentHolder, items = new Items(main, reason, labels), menu;
        var text = !reason && main.api.get_TextProps().get_TextPr();
        items.common(text && {bold: text.get_Bold(), italic: text.get_Italic(),
            underline: text.get_Underline(), strike: text.get_Strikeout()});
        items.button('superscript', 'btnSuperscript', 'textSuperscript', true);
        items.button('subscript', 'btnSubscript', 'textSubscript', true);
        items.button('clear-style', 'btnClearStyle', 'tipClearStyle');
        items.button('blank-page', 'btnBlankPage', 'tipBlankPage');
        var toolbar = items.toolbar, controller = app.getController('Toolbar');
        items.menuItem('horizontal-line', toolbar.horizontalLine,
            toolbar.btnBorders && !toolbar.btnBorders.isDisabled());
        if (toolbar.mnuLineSpaceAfter) {
            controller.onLineSpaceShow(toolbar.mnuLineSpace);
            [toolbar.mnuLineSpaceBefore, toolbar.mnuLineSpaceAfter].forEach(function (item) {
                items.add(item.options.action + '-space-' + item.value, item.caption, item,
                    () => toolbar.mnuLineSpace.trigger('item:click', toolbar.mnuLineSpace, item),
                    toolbar.btnLineSpace.isDisabled());
            });
        }
        if (!reason && holder.mode.isEdit) {
            view.createDelayedElements();
            if (view.textMenu) {
                var context = holder.fillMenuProps(main.api.getSelectedElements());
                menu = context && context.menu_to_show;
                if (menu && menu.options.initMenu) menu.options.initMenu(context.menu_props);
            }
        }
        items.menuItem('keep-lines', view.menuParagraphKeepLines, menu === view.textMenu, true);
        items.menuItem('page-break-before', view.menuParagraphBreakBefore, menu === view.textMenu, true);
        var table = menu && menu === view.tableMenu;
        items.menuItem('paragraph-settings', table ? view.menuParagraphAdvancedInTable : view.menuParagraphAdvanced,
            table || menu === view.textMenu);
        items.menuItem('table-settings', view.menuTableAdvanced, table);
        items.menuItem('distribute-rows', view.menuTableDistRows, table);
        items.menuItem('distribute-columns', view.menuTableDistCols, table);
        [['select', view.menuTableSelectText, 3], ['insert', view.menuTableInsertText, 4],
            ['delete', view.menuTableDeleteText, 3]].forEach(function (entry) {
            var group = entry[1];
            if (group) group.menu.items.forEach(function (item) {
                if (Number.isInteger(item.value) && item.value >= 0 && item.value <= entry[2])
                    items.child('table-' + entry[0] + '-' + item.value, group, item, table);
            });
        });
        return items.commands;
    }
    function selection(api) {
        return JSON.stringify([api.getCurrentPage(), api.asc_GetSelectionBounds()]);
    }
    return {commands, selection};
});
