package com.aj.whatsappextractor.ui.adapter

import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.recyclerview.widget.RecyclerView
import com.aj.whatsappextractor.databinding.ItemContactBinding
import com.aj.whatsappextractor.domain.model.ScannedContact
import com.aj.whatsappextractor.domain.model.VerificationStatus

class ContactAdapter : RecyclerView.Adapter<ContactAdapter.VH>() {

    private val items = mutableListOf<ScannedContact>()

    fun submit(list: List<ScannedContact>) {
        items.clear()
        items.addAll(list)
        notifyDataSetChanged()
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val binding = ItemContactBinding.inflate(LayoutInflater.from(parent.context), parent, false)
        return VH(binding)
    }

    override fun onBindViewHolder(holder: VH, position: Int) {
        val c = items[position]
        holder.binding.tvName.text =
            if (c.displayName.isNullOrBlank()) c.normalizedPhone else c.displayName
        holder.binding.tvPhone.text = c.normalizedPhone
        val tag = buildString {
            append(c.kind.name.lowercase().replaceFirstChar { it.uppercase() })
            if (c.status == VerificationStatus.MANUAL) append(" • manual")
        }
        holder.binding.tvKind.text = tag
    }

    override fun getItemCount(): Int = items.size

    class VH(val binding: ItemContactBinding) : RecyclerView.ViewHolder(binding.root)
}
