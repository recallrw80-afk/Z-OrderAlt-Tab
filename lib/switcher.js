// SPDX-FileCopyrightText: 2026 Z-Order Alt-Tab contributors
//
// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {
    ITEM_CHROME_WIDTH,
    ITEM_SPACING,
    MODIFIER_KEYSYMS,
    POPUP_CHROME_WIDTH,
    POPUP_FADE_TIME,
    POPUP_MARGIN,
    POPUP_MAX_HEIGHT_FACTOR,
    POPUP_MAX_WIDTH_FACTOR,
    POPUP_SHOW_DELAY,
    POPUP_TOP_FACTOR,
    SCROLLBAR_ALLOWANCE,
    THUMB_WIDTH,
} from './constants.js';
import {SwitcherItem} from './switcherItem.js';
import {
    activateWindow,
    clamp,
    getStackedWindows,
    primaryModifier,
} from './utils.js';

export const SwitcherPopup = GObject.registerClass({
    Signals: {
        'switcher-closed': {param_types: [GObject.TYPE_OBJECT]},
    },
}, class SwitcherPopup extends St.BoxLayout {
    _init(settings) {
        super._init({
            style_class: 'z-order-switcher',
            orientation: Clutter.Orientation.HORIZONTAL,
            reactive: true,
            can_focus: true,
        });

        this._settings = settings;
        this._windows = [];
        this._items = [];
        this._selectedIndex = -1;
        this._grab = null;
        this._showTimeoutId = 0;
        this._stageHandlers = [];
        this._screenshotCloseId = 0;
        this._minEventTime = 0;
        this._modifierMask = 0;

        this._scrollView = new St.ScrollView({
            style_class: 'z-order-switcher-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.NEVER,
            x_expand: true,
        });

        this._grid = new St.BoxLayout({
            style_class: 'z-order-switcher-box',
            orientation: Clutter.Orientation.VERTICAL,
            y_expand: true,
        });
        this._grid.layout_manager.spacing = ITEM_SPACING;

        this._scrollView.add_child(this._grid);
        this.add_child(this._scrollView);

        this.connect('destroy', this._onDestroy.bind(this));
    }

    /**
     * Show the switcher over the current workspace.
     *
     * @param {number} direction 1 to walk down the stack, -1 to walk up
     * @param {number} mask modifier state of the triggering key event
     * @returns {boolean} whether the switcher was shown
     */
    show(direction, mask) {
        const workspace = this._settings.get_boolean('current-workspace-only')
            ? global.workspace_manager.get_active_workspace()
            : null;

        this._windows = getStackedWindows(workspace);
        if (this._windows.length < 2)
            return false;

        // The event that opened the switcher may still be delivered once the
        // grab below is taken; ignore it.
        this._minEventTime = global.get_current_time();
        this._modifierMask = primaryModifier(mask);

        this._buildItems();
        this._selectInitial(direction);

        Main.uiGroup.add_child(this);
        Main.uiGroup.set_child_above_sibling(this, null);

        this._grab = Main.pushModal(this);
        if ((this._grab.get_seat_state() & Clutter.GrabState.KEYBOARD) === 0) {
            Main.popModal(this._grab);
            this._grab = null;
            return false;
        }

        this._connectStage();
        this._position();
        this.grab_key_focus();

        // If the modifier was released before the grab existed, no key release
        // will ever arrive; close without switching.
        if (this._modifierMask && !(global.get_pointer()[2] & this._modifierMask)) {
            this._finish(null);
            return true;
        }

        this._showTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, POPUP_SHOW_DELAY, () => {
            this._showTimeoutId = 0;
            this._ensureVisible();
            this.ease({
                opacity: 255,
                duration: POPUP_FADE_TIME,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            });
            return GLib.SOURCE_REMOVE;
        });

        return true;
    }

    /**
     * Move the selection, used when the keybinding fires while the popup is up.
     *
     * @param {number} delta direction to move in
     */
    select(delta) {
        this._select(delta);
    }

    _buildItems() {
        const perRow = this._columnCount();
        let row = null;

        this._windows.forEach((window, index) => {
            if (index % perRow === 0) {
                row = new St.BoxLayout({
                    style_class: 'z-order-switcher-row',
                    orientation: Clutter.Orientation.HORIZONTAL,
                    x_expand: true,
                });
                row.layout_manager.spacing = ITEM_SPACING;
                this._grid.add_child(row);
            }

            const item = new SwitcherItem(window, this._settings);
            const clickAction = new Clutter.ClickAction();
            clickAction.connect('clicked', () => this._finish(index));
            item.add_action(clickAction);

            this._items.push(item);
            row.add_child(item);
        });
    }

    _columnCount() {
        const width = Main.layoutManager.getWorkAreaForMonitor(this._monitorIndex()).width *
            POPUP_MAX_WIDTH_FACTOR;
        const size = Math.round(THUMB_WIDTH * this._settings.get_int('preview-size') / 100);

        return Math.max(1, Math.floor(
            (width - POPUP_CHROME_WIDTH - SCROLLBAR_ALLOWANCE + ITEM_SPACING) /
            (size + ITEM_CHROME_WIDTH + ITEM_SPACING)));
    }

    _selectInitial(direction) {
        const focused = global.display.get_focus_window();
        const focusedIndex = this._windows.indexOf(focused);
        const base = focusedIndex >= 0
            ? focusedIndex
            : (direction > 0 ? -1 : 0);

        this._selectedIndex = this._wrap(base + direction);
        this._syncSelection();
    }

    _select(delta) {
        const index = this._wrap(this._selectedIndex + delta);
        if (index === this._selectedIndex)
            return;

        this._selectedIndex = index;
        this._syncSelection();
        this._ensureVisible();
    }

    _wrap(index) {
        const count = this._windows.length;

        if (this._settings.get_boolean('wrap-around'))
            return ((index % count) + count) % count;

        return clamp(index, 0, count - 1);
    }

    _syncSelection() {
        this._items.forEach((item, index) => {
            item.setSelected(index === this._selectedIndex);
        });
    }

    _monitorIndex() {
        const focused = global.display.get_focus_window();
        const monitor = focused ? focused.get_monitor() : -1;
        const index = monitor >= 0 ? monitor : Main.layoutManager.primaryIndex;
        return clamp(index, 0, Main.layoutManager.monitors.length - 1);
    }

    _position() {
        this.ensure_style();

        const workArea = Main.layoutManager.getWorkAreaForMonitor(this._monitorIndex());
        const node = this.get_theme_node();
        const extraWidth = node.get_padding(St.Side.LEFT) + node.get_padding(St.Side.RIGHT) +
            node.get_border_width(St.Side.LEFT) + node.get_border_width(St.Side.RIGHT);
        const extraHeight = node.get_padding(St.Side.TOP) + node.get_padding(St.Side.BOTTOM) +
            node.get_border_width(St.Side.TOP) + node.get_border_width(St.Side.BOTTOM);

        let [, width] = this.get_preferred_width(-1);
        if (width > workArea.width * POPUP_MAX_WIDTH_FACTOR) {
            this._scrollView.set_width(
                Math.max(120, Math.round(workArea.width * POPUP_MAX_WIDTH_FACTOR - extraWidth)));
            [, width] = this.get_preferred_width(-1);
        }

        let [, height] = this.get_preferred_height(-1);
        if (height > workArea.height * POPUP_MAX_HEIGHT_FACTOR) {
            this._scrollView.set_height(
                Math.max(120, Math.round(workArea.height * POPUP_MAX_HEIGHT_FACTOR - extraHeight)));
            [, height] = this.get_preferred_height(-1);
        }

        const x = workArea.x + Math.round((workArea.width - width) / 2);
        const y = clamp(
            workArea.y + Math.round(workArea.height * POPUP_TOP_FACTOR),
            workArea.y + POPUP_MARGIN,
            workArea.y + workArea.height - height - POPUP_MARGIN);

        this.set_position(
            Math.max(x, workArea.x + POPUP_MARGIN),
            Math.max(y, workArea.y + POPUP_MARGIN));
    }

    _ensureVisible() {
        const item = this._items[this._selectedIndex];
        if (!item?.width)
            return;

        const [gridX, gridY] = this._grid.get_transformed_position();
        const [itemX, itemY] = item.get_transformed_position();

        this._scrollTo(this._scrollView.get_hadjustment(),
            itemX - gridX, itemX - gridX + item.width);
        this._scrollTo(this._scrollView.get_vadjustment(),
            itemY - gridY, itemY - gridY + item.height);
    }

    _scrollTo(adjustment, start, end) {
        if (!adjustment.page_size)
            return;

        if (start < adjustment.value)
            adjustment.set_value(start);
        else if (end > adjustment.value + adjustment.page_size)
            adjustment.set_value(end - adjustment.page_size);
    }

    // While the modal grab is held, key events go to the grab actor and never
    // reach the stage; the vfuncs below handle them. The stage handlers cover
    // the case where no grab was acquired.
    _connectStage() {
        this._stageHandlers.push(
            global.stage.connect('key-press-event', this._onStageKeyPress.bind(this)));
        this._stageHandlers.push(
            global.stage.connect('key-release-event', this._onStageKeyRelease.bind(this)));
    }

    _disconnectStage() {
        for (const id of this._stageHandlers)
            global.stage.disconnect(id);
        this._stageHandlers = [];
    }

    _onStageKeyPress(actor, event) {
        return this._grab ? Clutter.EVENT_PROPAGATE : this._keyPressHandler(event);
    }

    _onStageKeyRelease(actor, event) {
        return this._grab ? Clutter.EVENT_PROPAGATE : this._keyReleaseHandler(event);
    }

    vfunc_key_press_event(event) {
        return this._keyPressHandler(event);
    }

    vfunc_key_release_event(event) {
        return this._keyReleaseHandler(event);
    }

    _keyPressHandler(event) {
        if (event.get_time() <= this._minEventTime)
            return Clutter.EVENT_PROPAGATE;

        switch (event.get_key_symbol()) {
        case Clutter.KEY_Tab:
        case Clutter.KEY_KP_Tab:
        case Clutter.KEY_Down:
        case Clutter.KEY_Right:
        case Clutter.KEY_Page_Down:
            this._select(1);
            return Clutter.EVENT_STOP;

        case Clutter.KEY_ISO_Left_Tab:
        case Clutter.KEY_Up:
        case Clutter.KEY_Left:
        case Clutter.KEY_Page_Up:
            this._select(-1);
            return Clutter.EVENT_STOP;

        case Clutter.KEY_Print:
        case Clutter.KEY_Sys_Req:
            this._openScreenshotUI();
            return Clutter.EVENT_STOP;

        case Clutter.KEY_Escape:
            this._finish(null);
            return Clutter.EVENT_STOP;

        case Clutter.KEY_Return:
        case Clutter.KEY_KP_Enter:
        case Clutter.KEY_space:
            this._finish(this._selectedIndex);
            return Clutter.EVENT_STOP;

        default:
            return Clutter.EVENT_PROPAGATE;
        }
    }

    _keyReleaseHandler(event) {
        if (MODIFIER_KEYSYMS.has(event.get_key_symbol())) {
            this._finish(this._selectedIndex);
            return Clutter.EVENT_STOP;
        }

        return Clutter.EVENT_PROPAGATE;
    }

    // The shell's screenshot shortcut is filtered out while the grab is held,
    // so forward PrintScreen and keep the switcher on screen for the capture.
    _openScreenshotUI() {
        if (this._showTimeoutId) {
            GLib.source_remove(this._showTimeoutId);
            this._showTimeoutId = 0;
        }
        this.remove_all_transitions();
        this.opacity = 255;
        this._ensureVisible();

        if (!this._screenshotCloseId) {
            this._screenshotCloseId = Main.screenshotUI.connect('closed', () => {
                Main.screenshotUI.disconnect(this._screenshotCloseId);
                this._screenshotCloseId = 0;

                const mods = global.get_pointer()[2];
                if (this._modifierMask && !(mods & this._modifierMask))
                    this._finish(this._selectedIndex);
            });
        }

        Main.screenshotUI.open();
    }

    _finish(index) {
        const window = index === null ? null : this._windows[index];

        this._release();
        this.emit('switcher-closed', this);

        // Destroy from the fade-out callback, while the actor is still in the
        // stage: destroying or hiding it during a pending layout pass makes
        // Clutter allocate it afterwards, which warns and can stall the
        // compositor. Moving it off screen keeps rapid Alt+Tab from stacking
        // popups without taking the actor out of the stage.
        this.ease({
            opacity: 0,
            duration: POPUP_FADE_TIME,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => this.destroy(),
        });
        this.set_position(-this.width - 10000, -this.height - 10000);

        if (window)
            activateWindow(window, global.get_current_time());
    }

    // Everything that must happen while the actor is still in the stage.
    // Once destroy() runs, nothing here may be touched again.
    _release() {
        if (this._showTimeoutId) {
            GLib.source_remove(this._showTimeoutId);
            this._showTimeoutId = 0;
        }

        if (this._screenshotCloseId) {
            Main.screenshotUI.disconnect(this._screenshotCloseId);
            this._screenshotCloseId = 0;
        }

        this.remove_all_transitions();
        this._disconnectStage();
        this._popGrab();
    }

    _popGrab() {
        if (!this._grab)
            return;

        Main.popModal(this._grab);
        this._grab = null;
    }

    // The actor is destroyed after the fade-out completes, when nothing is
    // left to release. Only drop the references so the array contents go away.
    _onDestroy() {
        this._items = [];
        this._windows = [];
    }
});