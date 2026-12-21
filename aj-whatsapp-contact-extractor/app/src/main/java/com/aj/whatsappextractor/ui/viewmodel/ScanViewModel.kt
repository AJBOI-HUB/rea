package com.aj.whatsappextractor.ui.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.LiveData
import androidx.lifecycle.MutableLiveData
import androidx.lifecycle.viewModelScope
import com.aj.whatsappextractor.data.local.ScanHistoryEntity
import com.aj.whatsappextractor.di.AppModule
import com.aj.whatsappextractor.domain.model.ScanProgress
import com.aj.whatsappextractor.domain.model.ScanResult
import com.aj.whatsappextractor.util.Preferences
import kotlinx.coroutines.launch

/**
 * Drives the contact scan and exposes progress / result / error to the UI.
 */
class ScanViewModel(application: Application) : AndroidViewModel(application) {

    private val repo = AppModule.repository(application)
    private val prefs = Preferences(application)

    private val _progress = MutableLiveData(ScanProgress(0, 1))
    val progress: LiveData<ScanProgress> = _progress

    private val _result = MutableLiveData<ScanResult?>(null)
    val result: LiveData<ScanResult?> = _result

    private val _scanning = MutableLiveData(false)
    val scanning: LiveData<Boolean> = _scanning

    private val _error = MutableLiveData<String?>(null)
    val error: LiveData<String?> = _error

    fun scan() {
        if (_scanning.value == true) return
        viewModelScope.launch {
            _scanning.value = true
            _error.value = null
            try {
                val includeManual = prefs.includeManualVerified
                val res = repo.scan(includeManual) { p -> _progress.postValue(p) }
                _result.postValue(res)
            } catch (e: Exception) {
                _error.postValue(e.message ?: "Scan failed unexpectedly.")
            } finally {
                _scanning.value = false
            }
        }
    }

    fun reloadLatest(): ScanHistoryEntity? = runCatching {
        // Lightweight blocking read is fine for a single row on the main thread.
        kotlinx.coroutines.runBlocking { repo.getLatest() }
    }.getOrNull()

    fun clearHistory() {
        viewModelScope.launch { repo.clearHistory() }
    }
}
