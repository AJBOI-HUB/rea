package com.ajstudios.ajscanpro.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import com.ajstudios.ajscanpro.data.SettingsStore

private val Midnight = Color(0xFF08111F)
private val MidnightSurface = Color(0xFF101D2E)
private val RaisedSurface = Color(0xFF172840)
private val ElectricBlue = Color(0xFF4DA3FF)
private val SoftBlue = Color(0xFF83C0FF)
private val Ink = Color(0xFF142235)
private val Muted = Color(0xFF9BAEC3)

private val DarkColors = darkColorScheme(
    primary = ElectricBlue,
    onPrimary = Color(0xFF001A32),
    secondary = SoftBlue,
    onSecondary = Color(0xFF05203A),
    background = Midnight,
    onBackground = Color(0xFFF5F8FC),
    surface = MidnightSurface,
    onSurface = Color(0xFFF5F8FC),
    surfaceVariant = RaisedSurface,
    onSurfaceVariant = Muted,
    outline = Color(0xFF344A63),
    error = Color(0xFFFF7B78),
)

private val LightColors = lightColorScheme(
    primary = Color(0xFF176FC1),
    onPrimary = Color.White,
    secondary = Color(0xFF386D9F),
    background = Color(0xFFF3F7FC),
    onBackground = Ink,
    surface = Color.White,
    onSurface = Ink,
    surfaceVariant = Color(0xFFE6EEF7),
    onSurfaceVariant = Color(0xFF52677E),
    outline = Color(0xFFBACBDD),
    error = Color(0xFFBA1A1A),
)

@Composable
fun AJScanTheme(themeMode: String, content: @Composable () -> Unit) {
    val dark = when (themeMode) {
        SettingsStore.THEME_LIGHT -> false
        SettingsStore.THEME_SYSTEM -> isSystemInDarkTheme()
        else -> true
    }
    MaterialTheme(
        colorScheme = if (dark) DarkColors else LightColors,
        content = content,
    )
}
