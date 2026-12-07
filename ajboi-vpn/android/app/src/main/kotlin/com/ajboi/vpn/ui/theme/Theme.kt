package com.ajboi.vpn.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/* AJBOI brand palette: black/navy base, electric blue accent. */
val NavyDeep = Color(0xFF05070D)
val NavyPanel = Color(0xFF0B1220)
val NavyCard = Color(0xFF111A2B)
val ElectricBlue = Color(0xFF2F7BFF)
val ElectricGlow = Color(0xFF4D96FF)
val CyanConfirm = Color(0xFF39E0C4)
val AmberWarn = Color(0xFFFFB547)
val RoseError = Color(0xFFFF5C7A)
val TextPrimary = Color(0xFFF2F6FF)
val TextSecondary = Color(0xFF8FA0BF)
val HairlineBorder = Color(0xFF1D2A44)

private val DarkScheme = darkColorScheme(
    primary = ElectricBlue,
    onPrimary = Color.White,
    primaryContainer = Color(0xFF12244A),
    onPrimaryContainer = TextPrimary,
    secondary = CyanConfirm,
    onSecondary = NavyDeep,
    background = NavyDeep,
    onBackground = TextPrimary,
    surface = NavyPanel,
    onSurface = TextPrimary,
    surfaceVariant = NavyCard,
    onSurfaceVariant = TextSecondary,
    outline = HairlineBorder,
    error = RoseError,
)

private val LightScheme = lightColorScheme(
    primary = Color(0xFF1657D0),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFD8E4FF),
    onPrimaryContainer = Color(0xFF0A1B3D),
    secondary = Color(0xFF0E7F6C),
    background = Color(0xFFF6F8FC),
    onBackground = Color(0xFF0B1220),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF0B1220),
    surfaceVariant = Color(0xFFEAF0FA),
    onSurfaceVariant = Color(0xFF465470),
    outline = Color(0xFFC9D4E6),
    error = Color(0xFFB3261E),
)

private val AjboiTypography = Typography(
    displayLarge = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Bold, fontSize = 44.sp, letterSpacing = (-1).sp),
    headlineMedium = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.SemiBold, fontSize = 24.sp),
    titleLarge = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.SemiBold, fontSize = 19.sp),
    titleMedium = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Medium, fontSize = 16.sp),
    bodyLarge = TextStyle(fontFamily = FontFamily.SansSerif, fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontFamily = FontFamily.SansSerif, fontSize = 14.sp, lineHeight = 20.sp),
    labelLarge = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, letterSpacing = 0.2.sp),
    labelSmall = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Medium, fontSize = 11.sp, letterSpacing = 1.sp),
)

@Composable
fun AjboiTheme(themePreference: String = "dark", content: @Composable () -> Unit) {
    val dark = when (themePreference) {
        "light" -> false
        "system" -> isSystemInDarkTheme()
        else -> true
    }
    MaterialTheme(
        colorScheme = if (dark) DarkScheme else LightScheme,
        typography = AjboiTypography,
        content = content,
    )
}
