// SPDX-License-Identifier: AGPL-3.0-or-later
define(['underscore', 'common/main/lib/component/CommandSearch'], function (_, Search) {
    'use strict';

    function CommandSearchDialog(registry, labels) {
        this.registry = registry;
        this.labels = labels;
        this.el = document.createElement('dialog');
        this.el.className = 'command-search-dialog';
        this.el.setAttribute('aria-label', labels.title);
        this.input = document.createElement('input');
        this.input.type = 'text';
        this.input.autocomplete = 'off';
        this.input.spellcheck = false;
        this.input.placeholder = labels.title;
        this.input.setAttribute('aria-label', labels.title);
        this.input.setAttribute('role', 'combobox');
        this.input.setAttribute('aria-autocomplete', 'list');
        this.input.setAttribute('aria-expanded', 'true');
        this.list = document.createElement('div');
        this.list.setAttribute('role', 'listbox');
        this.list.setAttribute('aria-label', labels.title);
        this.list.id = _.uniqueId('command-search-list-');
        this.input.setAttribute('aria-controls', this.list.id);
        this.status = document.createElement('div');
        this.status.setAttribute('role', 'status');
        this.el.append(this.input, this.list, this.status);
        document.body.appendChild(this.el);
        this.input.addEventListener('input', () => this.render());
        this.input.addEventListener('keydown', event => {
            if (event.isComposing || event.keyCode === 229) return;
            switch (event.key) {
            case 'ArrowDown': case 'ArrowUp':
                if (this.results.length)
                    this.select((this.index + this.results.length + (event.key === 'ArrowDown' ? 1 : -1)) % this.results.length);
                break;
            case 'Enter': this.execute(); break;
            case 'Escape': this.close(true); break;
            case 'Tab': break; // sole focusable control
            default: return;
            }
            event.preventDefault();
            event.stopPropagation();
        });
        this.el.addEventListener('cancel', event => { event.preventDefault(); this.close(true); });
        this.list.addEventListener('mousedown', event => event.preventDefault());
        this.list.addEventListener('click', event => {
            var row = event.target.closest('[role=option]');
            if (row) { this.select(Number(row.dataset.index)); this.execute(); }
        });
    }

    CommandSearchDialog.prototype.show = function (session) {
        if (this.el.open || !session.valid()) return;
        this.session = session;
        this.input.value = '';
        this.render();
        this.el.showModal();
        this.input.focus();
    };
    CommandSearchDialog.prototype.render = function () {
        this.results = Search.search(this.registry.commands(), this.input.value);
        this.list.replaceChildren();
        this.results.forEach((command, index) => {
            var row = document.createElement('div'), title = document.createElement('span'), detail = document.createElement('small');
            row.id = this.list.id + '-' + index;
            row.dataset.index = index;
            row.dataset.command = command.id;
            row.setAttribute('role', 'option');
            row.setAttribute('aria-disabled', String(!!command.disabled));
            title.textContent = command.label;
            detail.textContent = command.disabled || (command.checked === undefined ? '' :
                command.checked === 'mixed' ? this.labels.mixed : command.checked ? this.labels.on : this.labels.off);
            if (!command.disabled && command.activeCell && command.checked !== undefined)
                detail.textContent = this.labels.activeCell.replace('%1', detail.textContent);
            row.append(title, detail);
            this.list.appendChild(row);
        });
        this.status.textContent = this.results.length ? this.labels.results.replace('%1', this.results.length) : this.labels.empty;
        this.select(0);
    };
    CommandSearchDialog.prototype.select = function (index) {
        var previous = this.list.children[this.index], next = this.list.children[index];
        if (previous) previous.setAttribute('aria-selected', 'false');
        this.index = index;
        if (next) {
            next.setAttribute('aria-selected', 'true');
            this.input.setAttribute('aria-activedescendant', next.id);
            if (this.el.open) next.scrollIntoView({block: 'nearest'});
        } else this.input.removeAttribute('aria-activedescendant');
    };
    CommandSearchDialog.prototype.execute = function () {
        var session = this.session, hit = this.results[this.index];
        if (!session || !session.valid()) { this.close(true); return; }
        if (!hit) return;
        var lookup = () => this.registry.commands().find(command => command.id === hit.id);
        var command = lookup();
        if (!command || command.disabled) {
            this.render();
            this.status.textContent = command && command.disabled || this.labels.unavailable;
            return;
        }
        this.close(true);
        if (session.valid()) {
            command = lookup();
            if (command && !command.disabled) command.run();
        }
    };
    CommandSearchDialog.prototype.close = function (restore) {
        var session = this.session;
        this.session = null;
        if (this.el.open) this.el.close();
        this.results = [];
        if (session && restore) session.restore();
    };
    CommandSearchDialog.prototype.remove = function () {
        this.close(false);
        this.el.remove();
    };
    return CommandSearchDialog;
});
