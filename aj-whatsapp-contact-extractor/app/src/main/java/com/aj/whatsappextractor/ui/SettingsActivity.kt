package com.aj.whatsappextractor.ui

import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.aj.whatsappextractor.databinding.ActivitySettingsBinding
import com.aj.whatsappextractor.di.AppModule
import com.aj.whatsappextractor.util.Preferences
import kotlinx.coroutines.launch

class SettingsActivity : AppCompatActivity() {

    private lateinit var binding: ActivitySettingsBinding
    private val prefs by lazy { Preferences(this) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivitySettingsBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.toolbar.title = "Settings"
        binding.toolbar.setNavigationOnClickListener { finish() }

        binding.switchIncludeNames.isChecked = prefs.includeNames
        binding.switchIncludeNames.setOnCheckedChangeListener { _, checked ->
            prefs.includeNames = checked
        }

        binding.switchIncludeManual.isChecked = prefs.includeManualVerified
        binding.switchIncludeManual.setOnCheckedChangeListener { _, checked ->
            prefs.includeManualVerified = checked
        }

        binding.btnClear.setOnClickListener { confirmClear() }
    }

    private fun confirmClear() {
        AlertDialog.Builder(this)
            .setTitle("Clear history?")
            .setMessage(
                "This deletes all saved scan history and manual verifications from this device. " +
                    "Exported files you created with the Storage Access Framework remain in the " +
                    "location you chose and must be deleted manually from your file manager."
            )
            .setPositiveButton("Clear") { _, _ -> doClear() }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun doClear() {
        lifecycleScope.launch {
            runCatching { AppModule.repository(this@SettingsActivity).clearHistory() }
                .onSuccess {
                    Toast.makeText(this@SettingsActivity, "History cleared", Toast.LENGTH_SHORT).show()
                }
                .onFailure {
                    Toast.makeText(this@SettingsActivity, "Clear failed", Toast.LENGTH_SHORT).show()
                }
        }
    }
}
