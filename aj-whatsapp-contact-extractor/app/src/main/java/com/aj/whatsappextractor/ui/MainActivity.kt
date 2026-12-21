package com.aj.whatsappextractor.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.ViewModelProvider
import com.aj.whatsappextractor.databinding.ActivityMainBinding
import com.aj.whatsappextractor.ui.viewmodel.ScanViewModel
import com.google.gson.Gson

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var viewModel: ScanViewModel
    private val gson = Gson()

    private val requestPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            enableScanning()
        } else {
            disableScanning("Contacts permission denied. Grant it in Settings to scan.")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        viewModel = ViewModelProvider(this)[ScanViewModel::class.java]

        binding.toolbar.title = getString(R.string.app_name)
        binding.btnResults.isEnabled = false

        binding.btnScan.setOnClickListener { onScanClicked() }
        binding.btnResults.setOnClickListener {
            viewModel.result.value?.let { res ->
                val intent = Intent(this, ResultsActivity::class.java)
                intent.putExtra(ResultsActivity.EXTRA_SCAN_RESULT_JSON, gson.toJson(res))
                startActivity(intent)
            } ?: Toast.makeText(this, "Run a scan first", Toast.LENGTH_SHORT).show()
        }
        binding.btnHistory.setOnClickListener {
            startActivity(Intent(this, HistoryActivity::class.java))
        }
        binding.btnSettings.setOnClickListener {
            startActivity(Intent(this, SettingsActivity::class.java))
        }

        observe()
        evaluatePermission()
    }

    override fun onResume() {
        super.onResume()
        // Refresh "last scan" summary if a previous scan exists.
        viewModel.reloadLatest()?.let { latest ->
            binding.tvLastScan.text = buildString {
                append("Last scan: ${latest.confirmed} confirmed, ")
                append("${latest.unverified} unverified, ")
                append("${latest.duplicatesRemoved} duplicates removed")
            }
        }
    }

    private fun evaluatePermission() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS)
            == PackageManager.PERMISSION_GRANTED
        ) {
            enableScanning()
        } else {
            disableScanning("Contacts permission is required to scan your address book.")
            requestPermission.launch(Manifest.permission.READ_CONTACTS)
        }
    }

    private fun onScanClicked() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS)
            != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermission.launch(Manifest.permission.READ_CONTACTS)
            return
        }
        binding.tvStatus.text = "Scanning…"
        viewModel.scan()
    }

    private fun enableScanning() {
        binding.btnScan.isEnabled = true
        binding.tvStatus.text = "Ready to scan. Tap below to begin."
    }

    private fun disableScanning(reason: String) {
        binding.btnScan.isEnabled = false
        binding.tvStatus.text = reason
    }

    private fun observe() {
        viewModel.progress.observe(this) { p ->
            binding.progressBar.progress = p.percent
            binding.tvPercent.text = "${p.percent}%"
        }
        viewModel.scanning.observe(this) { scanning ->
            binding.btnScan.isEnabled = !scanning &&
                ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS) ==
                PackageManager.PERMISSION_GRANTED
            binding.progressBar.visibility =
                if (scanning) android.view.View.VISIBLE else android.view.View.GONE
            binding.tvPercent.visibility =
                if (scanning) android.view.View.VISIBLE else android.view.View.GONE
        }
        viewModel.result.observe(this) { res ->
            if (res == null) return@observe
            binding.tvTotal.text = res.totalScanned.toString()
            binding.tvConfirmed.text = res.confirmed.toString()
            binding.tvUnverified.text = res.unverified.toString()
            binding.tvDuplicates.text = res.duplicatesRemoved.toString()
            binding.btnResults.isEnabled = res.confirmed > 0
            binding.tvStatus.text = if (res.confirmed > 0)
                "Done. ${res.confirmed} verified WhatsApp contacts found."
            else
                "Done. No WhatsApp-linked contacts detected."
        }
        viewModel.error.observe(this) { err ->
            if (!err.isNullOrBlank()) {
                binding.tvStatus.text = err
                Toast.makeText(this, err, Toast.LENGTH_LONG).show()
            }
        }
    }
}
