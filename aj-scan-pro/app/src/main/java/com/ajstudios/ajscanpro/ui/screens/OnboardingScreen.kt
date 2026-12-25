package com.ajstudios.ajscanpro.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.PictureAsPdf
import androidx.compose.material.icons.outlined.TextSnippet
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ajstudios.ajscanpro.ui.components.BrandMark

private data class IntroPage(val title: String, val body: String, val icon: ImageVector, val eyebrow: String)

@Composable
fun OnboardingScreen(onDone: () -> Unit) {
    val pages = listOf(
        IntroPage("Scan with clarity", "Capture paper documents with your camera, straighten the page and tune the image before you save.", Icons.Outlined.CameraAlt, "01  ·  CAPTURE"),
        IntroPage("Read text offline", "Extract and correct printed English text on this device. The bundled OCR model works without a network connection.", Icons.Outlined.TextSnippet, "02  ·  RECOGNIZE"),
        IntroPage("Make documents yours", "Create, combine, view and export local PDFs. Your library stays on this phone.", Icons.Outlined.PictureAsPdf, "03  ·  ORGANIZE"),
        IntroPage("Keep private files private", "Use a PIN-protected, Keystore-encrypted vault. No account, cloud upload or internet permission is required.", Icons.Outlined.Lock, "04  ·  PROTECT"),
    )
    var pageIndex by remember { mutableIntStateOf(0) }
    val page = pages[pageIndex]

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(horizontal = 24.dp, vertical = 22.dp),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            BrandMark(size = 42)
            Text("AJ STUDIOS", modifier = Modifier.padding(start = 12.dp), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant, letterSpacing = 1.4.sp)
            Spacer(Modifier.weight(1f))
            Text("OFFLINE FIRST", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelSmall, letterSpacing = 1.sp)
        }

        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
            Card(
                modifier = Modifier.size(112.dp),
                shape = RoundedCornerShape(32.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.13f)),
            ) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Icon(page.icon, null, modifier = Modifier.size(50.dp), tint = MaterialTheme.colorScheme.primary)
                }
            }
            Spacer(Modifier.height(32.dp))
            Text(page.eyebrow, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelMedium, letterSpacing = 1.8.sp)
            Spacer(Modifier.height(12.dp))
            Text(page.title, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
            Spacer(Modifier.height(14.dp))
            Text(page.body, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center, lineHeight = 27.sp)
            Spacer(Modifier.height(24.dp))
            Card(shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f))) {
                Text(
                    "Your files stay in app-private storage. File import and export use Android's system picker; the app does not upload documents.",
                    modifier = Modifier.padding(16.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                    textAlign = TextAlign.Center,
                )
            }
        }

        Column {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                pages.indices.forEach { index ->
                    Box(
                        Modifier
                            .padding(horizontal = 4.dp)
                            .size(if (index == pageIndex) 20.dp else 7.dp, 7.dp)
                            .background(
                                if (index == pageIndex) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline,
                                CircleShape,
                            ),
                    )
                }
            }
            Spacer(Modifier.height(20.dp))
            Button(onClick = { if (pageIndex < pages.lastIndex) pageIndex++ else onDone() }, modifier = Modifier.fillMaxWidth().height(54.dp)) {
                Text(if (pageIndex == pages.lastIndex) "Open AJ SCAN PRO" else "Continue")
            }
            if (pageIndex < pages.lastIndex) {
                OutlinedButton(onClick = onDone, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
                    Text("Skip introduction")
                }
            }
        }
    }
}
