// SPDX-FileCopyrightText: 2026 Z-Order Alt-Tab contributors
//
// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

export function getWindowApp(window) {
    const app = Shell.WindowTracker.get_default().get_window_app(window);
    return app ?? null;
}

export function getWindowTitle(window) {
    const title = window.get_title();
    if (title?.trim())
        return title;

    return getWindowApp(window)?.get_name() ?? 'Untitled window';
}

export function activateWindow(window, timestamp) {
    Main.activateWindow(window, timestamp);
}

/**
 * Modifier the switcher was summoned with, so releasing it can commit.
 *
 * @param {number} mask Clutter modifier state from the triggering event
 * @returns {number}
 */
export function primaryModifier(mask) {
    if (mask & Clutter.ModifierType.MOD1_MASK)
        return Clutter.ModifierType.MOD1_MASK;
    if (mask & Clutter.ModifierType.SUPER_MASK)
        return Clutter.ModifierType.SUPER_MASK;
    if (mask & Clutter.ModifierType.CONTROL_MASK)
        return Clutter.ModifierType.CONTROL_MASK;
    return 0;
}

/**
 * The windows of the given workspace in stacking order, topmost first.
 *
 * @param {Meta.Workspace|null} workspace null for every workspace
 * @returns {Meta.Window[]}
 */
export function getStackedWindows(workspace) {
    const windows = global.display.get_tab_list(Meta.TabList.NORMAL_ALL, workspace);
    if (windows.length === 0)
        return [];

    // sort_windows_by_stacking() lists bottom to top; the switcher shows the
    // topmost window first.
    return global.display.sort_windows_by_stacking(windows)
        .filter(window => window.get_window_type() !== Meta.WindowType.DESKTOP)
        .reverse();
}

/**
 * Frame geometry of a window, used to scale its preview.
 *
 * @param {Meta.Window} window
 * @returns {{width: number, height: number}}
 */
export function getWindowRect(window) {
    return window.get_frame_rect();
}
