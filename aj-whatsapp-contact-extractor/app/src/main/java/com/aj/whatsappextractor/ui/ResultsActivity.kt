package com.aj.whatsappextractor.ui

import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.recyclerview.widget.LinearLayoutManager
import com.aj.whatsappextractor.databinding.ActivityResultsBinding
import com.aj.whatsappextractor.domain.model.ScannedContact
import com.aj.whatsappextractor.domain.model.ScanResult
import com.aj.whatsappextractor.domain.util.Exporter
import com.aj.whatsappextractor.util.ExportHelper
import com.aj.whatsappextractor.util.Preferences
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken

class ResultsActivity : AppCompatActivity() {

    private lateinit var binding: ActivityResultsBinding
    private val gson = Gson()
    private val prefs by lazy { Preferences(this) }
    private val adapter = ContactAdapter()
    private val exportRows = mutableListOf<ScannedContact>()
    private var result: ScanResult? = null
    private var pendingExport = ""

    private val exportLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { ar ->
        if (ar.resultCode == RESULT_OK && ar.data?.data != null) {
            val ok = ExportHelper.write(this, ar.data!!.data!!, pendingExport)
            Toast.makeText(this, if (ok) "File exported successfully" else "Export failed", Toast.LENGTH_LONG).show()
        }
    }

    private val manualLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { ar ->
        if (ar.resultCode == RESULT_OK) {
            ar.data?.getStringExtra(ManualVerifyActivity.EXTRA_VERIFIED_JSON)?.let { json ->
                val type = object : TypeToken<List<ScannedContact>>() {}.type
                val verified: List<ScannedContact> = gson.fromJson(json, type) ?: emptyList()
                mergeManual(verified)
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityResultsBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.toolbar.title = "Scan Results"
        binding.toolbar.setNavigationOnClickListener { finish() }

        result = gson.fromJson(
            intent.getStringExtra(EXTRA_SCAN_RESULT_JSON),
            ScanResult::class.java
        )

        binding.recycler.layoutManager = LinearLayoutManager(this)
        binding.recycler.adapter = adapter

        binding.switchNames.isChecked = prefs.includeNames
        binding.switchNames.setOnCheckedChangeListener { _, checked ->
            prefs.includeNames = checked
        }

        binding.btnExportCsv.setOnClickListener { export(ExportHelper.MIME_CSV, "csv") }
        binding.btnExportTxt.setOnClickListener { export(ExportHelper.MIME_TXT, "txt") }
        binding.btnExportVcf.setOnClickListener { export(ExportHelper.MIME_VCF, "vcf") }

        binding.btnManual.setOnClickListener {
            val unverified = result?.unverifiedContacts ?: emptyList<ScannedContact>()
            val intent = Intent(this, ManualVerifyActivity::class.java)
            intent.putExtra(ManualVerifyActivity.EXTRA_UNVERIFIED_JSON, gson.toJson(unverified))
            manualLauncher.launch(intent)
        }

        load()
    }

    private fun load() {
        exportRows.clear()
        exportRows.addAll(result?.confirmedContacts ?: emptyList())
        rebuild()
    }

    private fun rebuild() {
        adapter.submit(exportRows)
        binding.tvCount.text = "${exportRows.size} contacts ready to export"
    }

    private fun mergeManual(verified: List<ScannedContact>) {
        if (verified.isEmpty()) return
        val existing = exportRows.map { it.normalizedPhone }.toSet()
        var added = 0
        for (v in verified) {
            if (!existing.contains(v.normalizedPhone)) {
                exportRows.add(v)
                added++
            }
        }
        rebuild()
        Toast.makeText(this, "Added $added manual verification(s)", Toast.LENGTH_SHORT).show()
    }

    private fun export(mimeType: String, extension: String) {
        if (exportRows.isEmpty()) {
            Toast.makeText(this, "Nothing to export", Toast.LENGTH_SHORT).show()
            return
        }
        val includeNames = prefs.includeNames
        pendingExport = when (extension) {
            "csv" -> Exporter.toCsv(exportRows, includeNames)
            "txt" -> Exporter.toTxt(exportRows, includeNames)
            else -> Exporter.toVcf(exportRows, includeNames)
        }
        exportLauncher.launch(ExportHelper.buildIntent(mimeType, extension))
    }

    companion object {
        const val EXTRA_SCAN_RESULT_JSON = "scan_result_json"
    }
}
