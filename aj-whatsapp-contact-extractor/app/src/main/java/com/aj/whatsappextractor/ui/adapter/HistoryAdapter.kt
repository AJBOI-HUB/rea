package com.aj.whatsappextractor.ui.adapter

import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.recyclerview.widget.RecyclerView
import com.aj.whatsappextractor.data.local.ScanHistoryEntity
import com.aj.whatsappextractor.databinding.ItemHistoryBinding
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class HistoryAdapter(
    private val onItemClick: (ScanHistoryEntity) -> Unit
) : RecyclerView.Adapter<HistoryAdapter.VH>() {

    private val items = mutableListOf<ScanHistoryEntity>()

    fun submit(list: List<ScanHistoryEntity>) {
        items.clear()
        items.addAll(list)
        notifyDataSetChanged()
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val binding = ItemHistoryBinding.inflate(LayoutInflater.from(parent.context), parent, false)
        return VH(binding)
    }

    override fun onBindViewHolder(holder: VH, position: Int) {
        val e = items[position]
        val fmt = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US)
        holder.binding.tvDate.text = fmt.format(Date(e.timestamp))
        holder.binding.tvSummary.text = buildString {
            append("Confirmed: ${e.confirmed}   ")
            append("Unverified: ${e.unverified}   ")
            append("Duplicates: ${e.duplicatesRemoved}")
            append("\nScanned: ${e.totalScanned} contacts")
        }
        holder.binding.root.setOnClickListener { onItemClick(e) }
    }

    override fun getItemCount(): Int = items.size

    class VH(val binding: ItemHistoryBinding) : RecyclerView.ViewHolder(binding.root)
}
