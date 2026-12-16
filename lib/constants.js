// SPDX-FileCopyrightText: 2026 Z-Order Alt-Tab contributors
//
// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';

// Alt-Tab is bound to different actions depending on the distribution, so all
// four are taken over. The value is the direction to walk the stack.
export const KEYBINDINGS = {
    'switch-applications': 1,
    'switch-applications-backward': -1,
    'switch-windows': 1,
    'switch-windows-backward': -1,
};

export const ACTION_MODES = Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW;

export const POPUP_SHOW_DELAY = 150;
export const POPUP_FADE_TIME = 120;
export const POPUP_TOP_FACTOR = 0.24;
export const POPUP_MAX_WIDTH_FACTOR = 0.9;
export const POPUP_MAX_HEIGHT_FACTOR = 0.72;
export const POPUP_MARGIN = 24;

export const ITEM_SPACING = 8;
export const THUMB_WIDTH = 176;
export const THUMB_HEIGHT = 110;

// Horizontal room a card takes beyond its thumbnail: item padding (8) and
// border (1) plus margin (4) on both sides.
export const ITEM_CHROME_WIDTH = 26;
// Popup padding (10) and border (1) on both sides, plus slack.
export const POPUP_CHROME_WIDTH = 24;
// Room reserved for the scrollbar when the grid is taller than the work area.
export const SCROLLBAR_ALLOWANCE = 16;

export const FALLBACK_ICON = 'application-x-executable';

export const MODIFIER_KEYSYMS = new Set([
    Clutter.KEY_Alt_L,
    Clutter.KEY_Alt_R,
    Clutter.KEY_Meta_L,
    Clutter.KEY_Meta_R,
    Clutter.KEY_Super_L,
    Clutter.KEY_Super_R,
    Clutter.KEY_Control_L,
    Clutter.KEY_Control_R,
]);
