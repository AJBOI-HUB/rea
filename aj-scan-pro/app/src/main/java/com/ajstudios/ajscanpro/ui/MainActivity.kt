package com.ajstudios.ajscanpro.ui

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.remember
import com.ajstudios.ajscanpro.data.DocumentDatabase
import com.ajstudios.ajscanpro.data.DocumentRepository
import com.ajstudios.ajscanpro.data.SettingsStore
import com.ajstudios.ajscanpro.security.VaultManager

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val database = DocumentDatabase.get(applicationContext)
        val vaultManager = VaultManager(applicationContext)
        val settings = SettingsStore(applicationContext)
        setContent {
            val repository = remember {
                DocumentRepository(
                    applicationContext,
                    database.documents(),
                    database.vault(),
                    vaultManager,
                )
            }
            AJScanApplication(repository, vaultManager, settings)
        }
    }
}
