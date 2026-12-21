package com.aj.whatsappextractor.ui

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import com.aj.whatsappextractor.databinding.ActivityManualVerifyBinding
import com.aj.whatsappextractor.di.AppModule
import com.aj.whatsappextractor.domain.model.ScannedContact
import com.aj.whatsappextractor.domain.model.WhatsAppKind
import com.aj.whatsappextractor.util.ExportHelper
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.launch

/**
 * Fallback verification workflow.
 *
 * Android does NOT expose every WhatsApp number through the Contacts Provider,
 * and the app must never claim a number is registered without proof. This
 * screen lets the user open each unverified number inside WhatsApp (via the
 * official wa.me deep link) to check it themselves, then *attest* it manually.
 * Manual attestations are clearly labelled as such and are only included in
 * exports when the user enables "Include manual verifications" in Settings.
 */
class ManualVerifyActivity : AppCompatActivity() {

    private lateinit var binding: ActivityManualVerifyBinding
    private val gson = Gson()
    private val adapter = UnverifiedAdapter(
        onOpen = { openInWhatsApp(it) },
        onMark = { markVerified(it) }
    )
    private val verified = mutableListOf<ScannedContact>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityManualVerifyBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.toolbar.title = "Manual Verification"
        binding.toolbar.setNavigationOnClickListener { finishWithResult() }

        binding.recycler.layoutManager = LinearLayoutManager(this)
        binding.recycler.adapter = adapter

        val json = intent.getStringExtra(EXTRA_UNVERIFIED_JSON)
        val type = object : TypeToken<List<ScannedContact>>() {}.type
        val list: List<ScannedContact> = gson.fromJson(json, type) ?: emptyList()
        adapter.submit(list)

        binding.tvHint.text = buildString {
            append("${list.size} contacts are not exposed by Android as WhatsApp-linked. ")
            append("Open a number in WhatsApp to check it, then tap \"Mark verified\" ")
            append("to attest it. Manual attestations are labelled separately in exports.")
        }

        binding.btnDone.setOnClickListener { finishWithResult() }
    }

    private fun openInWhatsApp(contact: ScannedContact) {
        val uri = ExportHelper.whatsAppVerifyUri(contact.normalizedPhone)
        val intent = Intent(Intent.ACTION_VIEW, uri)
        try {
            startActivity(intent)
        } catch (_: Exception) {
            Toast.makeText(this, "WhatsApp is not installed", Toast.LENGTH_SHORT).show()
        }
    }

    private fun markVerified(contact: ScannedContact) {
        val already = verified.any { it.normalizedPhone == contact.normalizedPhone }
        if (!already) {
            val attested = contact.copy(status = com.aj.whatsappextractor.domain.model.VerificationStatus.MANUAL)
            verified.add(attested)
            adapter.markVerified(contact.normalizedPhone)
            lifecycleScope.launch {
                runCatching {
                    AppModule.repository(this@ManualVerifyActivity)
                        .saveManualVerification(
                            phone = contact.normalizedPhone,
                            name = contact.displayName,
                            kind = WhatsAppKind.UNKNOWN.name
                        )
                }
            }
        }
    }

    private fun finishWithResult() {
        val intent = Intent()
        intent.putExtra(EXTRA_VERIFIED_JSON, gson.toJson(verified))
        setResult(RESULT_OK, intent)
        finish()
    }

    companion object {
        const val EXTRA_UNVERIFIED_JSON = "unverified_json"
        const val EXTRA_VERIFIED_JSON = "verified_json"
    }
}
