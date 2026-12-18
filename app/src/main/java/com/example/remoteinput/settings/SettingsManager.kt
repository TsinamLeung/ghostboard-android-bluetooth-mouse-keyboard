package com.example.remoteinput.settings

import android.content.Context
import android.content.SharedPreferences

class SettingsManager(context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("ghostboard_settings", Context.MODE_PRIVATE)

    var themeName: String
        get() = prefs.getString(KEY_THEME, "Midnight") ?: "Midnight"
        set(value) = prefs.edit().putString(KEY_THEME, value).apply()

    var trackpadOnLeft: Boolean
        get() = prefs.getBoolean(KEY_TRACKPAD_LEFT, false)
        set(value) = prefs.edit().putBoolean(KEY_TRACKPAD_LEFT, value).apply()

    var useBuiltInKeyboard: Boolean
        get() = prefs.getBoolean(KEY_BUILTIN_KB, false)
        set(value) = prefs.edit().putBoolean(KEY_BUILTIN_KB, value).apply()

    var magicPadMode: Boolean
        get() = prefs.getBoolean(KEY_MAGIC_PAD, true)
        set(value) = prefs.edit().putBoolean(KEY_MAGIC_PAD, value).apply()

    var naturalScroll: Boolean
        get() = prefs.getBoolean(KEY_NATURAL_SCROLL, true)
        set(value) = prefs.edit().putBoolean(KEY_NATURAL_SCROLL, value).apply()

    var momentumScroll: Boolean
        get() = prefs.getBoolean(KEY_MOMENTUM_SCROLL, true)
        set(value) = prefs.edit().putBoolean(KEY_MOMENTUM_SCROLL, value).apply()

    var hapticFeedback: Boolean
        get() = prefs.getBoolean(KEY_HAPTIC_FEEDBACK, true)
        set(value) = prefs.edit().putBoolean(KEY_HAPTIC_FEEDBACK, value).apply()

    var zoomMethod: String
        get() = prefs.getString(KEY_ZOOM_METHOD, ZOOM_CMD_KEYS) ?: ZOOM_CMD_KEYS
        set(value) = prefs.edit().putString(KEY_ZOOM_METHOD, value).apply()

    var threeFingerGestures: Boolean
        get() = prefs.getBoolean(KEY_THREE_FINGER, true)
        set(value) = prefs.edit().putBoolean(KEY_THREE_FINGER, value).apply()

    var sensitivity: Float
        get() = prefs.getFloat(KEY_SENSITIVITY, 1.5f).coerceIn(0.5f, 3.0f)
        set(value) = prefs.edit().putFloat(KEY_SENSITIVITY, value.coerceIn(0.5f, 3.0f)).apply()

    var scrollSpeed: Float
        get() = prefs.getFloat(KEY_SCROLL_SPEED, 1.0f).coerceIn(0.5f, 2.5f)
        set(value) = prefs.edit().putFloat(KEY_SCROLL_SPEED, value.coerceIn(0.5f, 2.5f)).apply()

    var showMouseButtons: Boolean
        get() = prefs.getBoolean(KEY_SHOW_MOUSE_BUTTONS, true)
        set(value) = prefs.edit().putBoolean(KEY_SHOW_MOUSE_BUTTONS, value).apply()

    val currentTheme: AppTheme
        get() = AppTheme.fromName(themeName)

    companion object {
        const val ZOOM_CMD_KEYS = "cmd_keys"
        const val ZOOM_CTRL_SCROLL = "ctrl_scroll"

        private const val KEY_THEME = "theme"
        private const val KEY_TRACKPAD_LEFT = "trackpad_on_left"
        private const val KEY_BUILTIN_KB = "use_builtin_keyboard"
        private const val KEY_MAGIC_PAD = "magic_pad_mode"
        private const val KEY_NATURAL_SCROLL = "natural_scroll"
        private const val KEY_MOMENTUM_SCROLL = "momentum_scroll"
        private const val KEY_HAPTIC_FEEDBACK = "haptic_feedback"
        private const val KEY_ZOOM_METHOD = "zoom_method"
        private const val KEY_THREE_FINGER = "three_finger_gestures"
        private const val KEY_SENSITIVITY = "trackpad_sensitivity"
        private const val KEY_SCROLL_SPEED = "scroll_speed"
        private const val KEY_SHOW_MOUSE_BUTTONS = "show_mouse_buttons"
    }
}
