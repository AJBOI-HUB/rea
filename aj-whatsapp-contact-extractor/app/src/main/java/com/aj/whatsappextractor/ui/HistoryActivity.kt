package com.aj.whatsappextractor.ui

import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import com.aj.whatsappextractor.data.local.ScanHistoryEntity
import com.aj.whatsappextractor.databinding.ActivityHistoryBinding
import com.aj.whatsappextractor.di.AppModule
import com.aj.whatsappextractor.domain.model.ScannedContact
import com.aj.whatsappextractor.domain.model.ScanResult
import com.aj.whatsappextractor.ui.adapter.HistoryAdapter
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.launch

class HistoryActivity : AppCompatActivity() {

    private lateinit var binding: ActivityHistoryBinding
    private val gson = Gson()
    private val adapter = HistoryAdapter { openResult(it) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityHistoryBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.toolbar.title = "Scan History"
        binding.toolbar.setNavigationOnClickListener { finish() }

        binding.recycler.layoutManager = LinearLayoutManager(this)
        binding.recycler.adapter = adapter

        load()
    }

    private fun load() {
        lifecycleScope.launch {
            runCatching {
                AppModule.repository(this@HistoryActivity).getHistory()
            }.onSuccess { list ->
                adapter.submit(list)
                binding.tvEmpty.visibility =
                    if (list.isEmpty()) android.view.View.VISIBLE else android.view.View.GONE
            }.onFailure {
                Toast.makeText(this@HistoryActivity, "Failed to load history", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun openResult(entity: ScanHistoryEntity) {
        val type = object : TypeToken<List<ScannedContact>>() {}.type
        val parsed: List<ScannedContact> = gson.fromJson(entity.contactsJson, type) ?: emptyList()
        val sr = ScanResult(
            totalScanned = entity.totalScanned,
            confirmed = entity.confirmed,
            unverified = entity.unverified,
            duplicatesRemoved = entity.duplicatesRemoved,
            confirmedContacts = parsed,
            unverifiedContacts = emptyList(),
            timestamp = entity.timestamp
        )
        val intent = Intent(this, ResultsActivity::class.java)
        intent.putExtra(ResultsActivity.EXTRA_SCAN_RESULT_JSON, gson.toJson(sr))
        startActivity(intent)
    }
}
