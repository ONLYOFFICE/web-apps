// SPDX-License-Identifier: AGPL-3.0-or-later
define(function () {
    'use strict';

    function words(value) {
        return value.normalize('NFKD').replace(/(\p{L})\(s\)/giu, '$1')
            .replace(/\b(rows|columns)\b/gi, term => term.slice(0, -1)).replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
    }

    function search(commands, query) {
        var terms = words(query), phrase = terms.join(' ');
        function score(command) {
            var best = Infinity;
            [command.label].concat(command.aliases || []).forEach(function (name, index) {
                var parts = words(name), text = parts.join(' ');
                if (terms.every(term => parts.some(part => part.startsWith(term)))) {
                    var match = text === phrase ? 0 : text.startsWith(phrase) ? 2 : 4;
                    best = Math.min(best, match + (index === 0 ? 0 : 1));
                }
            });
            return best;
        }
        return commands.map(command => ({command, score: score(command)}))
            .filter(hit => isFinite(hit.score))
            .sort((a, b) => Math.floor(a.score / 2) - Math.floor(b.score / 2) ||
                Number(!!a.command.disabled) - Number(!!b.command.disabled) ||
                a.score - b.score || a.command.label.localeCompare(b.command.label))
            .map(hit => hit.command);
    }

    function isShortcut(event) {
        return event.altKey && !event.ctrlKey && !event.metaKey && !event.isComposing &&
            event.keyCode !== 229 && !event.getModifierState('AltGraph') &&
            (event.key === '/' || (event.key === 'Unidentified' && event.code === 'Slash' && !event.shiftKey));
    }

    // Providers read the current editor state. Never keep an old execute closure.
    function Registry() {
        this.providers = new Set();
    }
    Registry.prototype.register = function (provider) {
        this.providers.add(provider);
        return () => this.providers.delete(provider);
    };
    Registry.prototype.commands = function () {
        return Array.from(this.providers).reduce((all, provider) => all.concat(provider()), []);
    };

    return {Registry, search, isShortcut};
});
