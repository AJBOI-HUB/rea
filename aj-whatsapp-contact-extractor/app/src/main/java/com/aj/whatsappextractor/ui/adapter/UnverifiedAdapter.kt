package com.aj.whatsappextractor.ui.adapter

import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.recyclerview.widget.RecyclerView
import com.aj.whatsappextractor.databinding.ItemUnverifiedBinding
import com.aj.whatsappextractor.domain.model.ScannedContact

class UnverifiedAdapter(
    private val onOpen: (ScannedContact) -> Unit,
    private val onMark: (ScannedContact) -> Unit
) : RecyclerView.Adapter<UnverifiedAdapter.VH>() {

    private val items = mutableListOf<ScannedContact>()
    private val verified = mutableSetOf<String>()

    fun submit(list: List<ScannedContact>) {
        items.clear()
        verified.clear()
        items.addAll(list)
        notifyDataSetChanged()
    }

    fun markVerified(phone: String) {
        verified.add(phone)
        notifyDataSetChanged()
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val binding = ItemUnverifiedBinding.inflate(LayoutInflater.from(parent.context), parent, false)
        return VH(binding)
    }

    override fun onBindViewHolder(holder: VH, position: Int) {
        val c = items[position]
        val isVerified = verified.contains(c.normalizedPhone)
        holder.binding.tvName.text =
            if (c.displayName.isNullOrBlank()) c.normalizedPhone else c.displayName
        holder.binding.tvPhone.text = c.normalizedPhone
        holder.binding.btnMark.isEnabled = !isVerified
        holder.binding.btnMark.text = if (isVerified) "Verified" else "Mark verified"
        holder.binding.btnOpen.setOnClickListener { onOpen(c) }
        holder.binding.btnMark.setOnClickListener { onMark(c) }
    }

    override fun getItemCount(): Int = items.size

    class VH(val binding: ItemUnverifiedBinding) : RecyclerView.ViewHolder(binding.root)
}
