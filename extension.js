// SPDX-FileCopyrightText: 2026 Z-Order Alt-Tab contributors
//
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Alt-Tab replacement that walks the window stack (z order) instead of the
// most-recently-used order. See lib/switcher.js for the switcher itself.

import Meta from 'gi://Meta';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {ACTION_MODES, KEYBINDINGS} from './lib/constants.js';
import {SwitcherPopup} from './lib/switcher.js';

export default class ZOrderAltTabExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._popup = null;

        // The handler the shell installed for its own switcher, restored on
        // disable so the stock Alt-Tab comes back.
        this._stockHandler = Main.wm._startSwitcher.bind(Main.wm);

        for (const [name, direction] of Object.entries(KEYBINDINGS)) {
            Main.wm.setCustomKeybindingHandler(
                name, ACTION_MODES,
                (display, window, event) => this._onKeybinding(direction, event));
        }
    }

    disable() {
        for (const name of Object.keys(KEYBINDINGS)) {
            Main.wm.setCustomKeybindingHandler(name, ACTION_MODES, this._stockHandler);
        }

        if (this._popup) {
            this._popup._finish(null);
            this._popup = null;
        }

        this._stockHandler = null;
        this._settings = null;
    }

    _onKeybinding(direction, event) {
        if (this._popup) {
            this._popup.select(direction);
            return;
        }

        const popup = new SwitcherPopup(this._settings);
        popup.connect('switcher-closed', () => {
            if (this._popup === popup)
                this._popup = null;
        });

        if (!popup.show(direction, event.get_state())) {
            popup.destroy();
            return;
        }

        this._popup = popup;
    }
}
