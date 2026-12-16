// SPDX-FileCopyrightText: 2026 Z-Order Alt-Tab contributors
//
// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {FALLBACK_ICON, THUMB_HEIGHT, THUMB_WIDTH} from './constants.js';
import {getWindowRect, getWindowTitle} from './utils.js';

export const SwitcherItem = GObject.registerClass(
class SwitcherItem extends St.BoxLayout {
    _init(window, settings) {
        super._init({
            style_class: 'z-order-switcher-item',
            orientation: Clutter.Orientation.VERTICAL,
            y_align: Clutter.ActorAlign.START,
            reactive: true,
        });

        const iconSize = settings.get_int('icon-size');
        const scale = settings.get_int('preview-size') / 100;
        const thumbWidth = Math.round(THUMB_WIDTH * scale);
        const thumbHeight = Math.round(THUMB_HEIGHT * scale);

        this._thumbBox = new St.Widget({
            style_class: 'z-order-switcher-thumb',
            width: thumbWidth,
            height: thumbHeight,
            layout_manager: new Clutter.BinLayout(),
        });

        const preview = this._createPreview(window, iconSize, thumbWidth, thumbHeight);
        preview.x_align = Clutter.ActorAlign.CENTER;
        preview.y_align = Clutter.ActorAlign.CENTER;
        this._thumbBox.add_child(preview);
        this.add_child(this._thumbBox);

        const caption = new St.BoxLayout({
            style_class: 'z-order-switcher-caption',
            orientation: Clutter.Orientation.HORIZONTAL,
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });

        const app = Shell.WindowTracker.get_default().get_window_app(window);
        const icon = new St.Icon({
            style_class: 'z-order-switcher-app-icon',
            icon_size: iconSize,
            fallback_icon_name: FALLBACK_ICON,
            gicon: app?.get_icon() ?? null,
            y_align: Clutter.ActorAlign.CENTER,
        });
        caption.add_child(icon);

        this._label = new St.Label({
            style_class: 'z-order-switcher-title',
            text: getWindowTitle(window),
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this._label.clutter_text.line_wrap = false;
        this._label.set_width(Math.max(1, thumbWidth - iconSize));
        this._label.set_style(
            `font-size: ${settings.get_int('title-font-size')}pt; ` +
            `padding-left: ${settings.get_int('caption-spacing')}px;`);
        caption.add_child(this._label);

        this.add_child(caption);
    }

    _createPreview(window, iconSize, thumbWidth, thumbHeight) {
        const windowActor = window.get_compositor_private();

        if (!windowActor) {
            const app = Shell.WindowTracker.get_default().get_window_app(window);
            return new St.Icon({
                style_class: 'z-order-switcher-icon',
                icon_size: Math.max(iconSize, 48),
                fallback_icon_name: FALLBACK_ICON,
                gicon: app?.get_icon() ?? null,
            });
        }

        const rect = getWindowRect(window);
        const scale = Math.min(thumbWidth / rect.width, thumbHeight / rect.height);

        return new Clutter.Clone({
            source: windowActor,
            width: Math.max(1, Math.round(rect.width * scale)),
            height: Math.max(1, Math.round(rect.height * scale)),
        });
    }

    setSelected(selected) {
        this.set_style_class_name(selected
            ? 'z-order-switcher-item z-order-switcher-item-selected'
            : 'z-order-switcher-item');
    }
});
