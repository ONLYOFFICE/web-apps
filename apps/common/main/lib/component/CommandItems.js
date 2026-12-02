// SPDX-License-Identifier: AGPL-3.0-or-later
define(function () {
    'use strict';

    function captions(widget) {
        if (!widget) return [];
        var options = widget.options || {};
        return [widget.caption, options.label, options.labelText, options.hint, options.dataHintTitle].flat()
            .filter(value => typeof value === 'string')
            .map(value => value.replace(/<[^>]+>|&nbsp;/g, ' ').replace(/\s+/g, ' ').trim())
            .filter(value => value && value !== '--');
    }

    function hidden(item) {
        return !item || (item.hidden === undefined ? item.visible === false : item.hidden);
    }

    function Items(main, reason, labels) {
        this.commands = [];
        this.toolbar = main.getApplication().getController('Toolbar').toolbar;
        this.reason = reason;
        this.unavailable = labels.unavailable;
    }
    Items.prototype.add = function (id, label, widget, run, disabled, checked, aliases) {
        if (!label) return;
        this.commands.push({id, label, checked, run,
            aliases: captions(widget).concat(aliases || []),
            disabled: this.reason || ((disabled || !widget || widget.isDisabled()) ? this.unavailable : undefined)});
    };
    Items.prototype.button = function (id, key, labelKey, toggle, checked, blocked) {
        var bar = this.toolbar, button = bar[key];
        this.add(id, bar[labelKey] || captions(button)[0], button, function () {
            if (toggle) button.toggle(!button.pressed, true);
            button.trigger('click', button);
        }, blocked, toggle && button ? (checked === 'mixed' ? checked : !!button.pressed) : undefined);
    };
    Items.prototype.common = function (state) {
        this.button('undo', 'btnUndo', 'tipUndo');
        this.button('redo', 'btnRedo', 'tipRedo');
        this.button('increase-font', 'btnIncFontSize', 'tipIncFont');
        this.button('decrease-font', 'btnDecFontSize', 'tipDecFont');
        [['bold', 'Bold'], ['italic', 'Italic'], ['underline', 'Underline'], ['strike', 'Strikeout']].forEach(pair => {
            this.button(pair[0], 'btn' + pair[1], 'text' + pair[1], true,
                state && state[pair[0]] == null ? 'mixed' : undefined);
        });
    };
    Items.prototype.menuItem = function (id, item, active, checkable) {
        if (!item) return;
        this.add(id, item.caption, item, function () {
            if (checkable) item.setChecked(!item.checked, true);
            item.trigger('click', item);
        }, !active || hidden(item), checkable ? !!item.checked : undefined);
    };
    Items.prototype.child = function (id, group, item, active, label, aliases) {
        if (!item) return;
        this.add(id, label || group.caption + ' — ' + item.caption, item,
            () => group.menu.trigger('item:click', group.menu, item),
            !active || hidden(group) || group.isDisabled() || hidden(item), undefined, aliases);
    };
    return Items;
});
