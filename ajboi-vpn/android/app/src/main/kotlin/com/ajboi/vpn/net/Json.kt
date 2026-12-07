package com.ajboi.vpn.net

/**
 * A deliberately small JSON reader/writer for the AJBOI control-plane protocol.
 *
 * Why not kotlinx.serialization: it pulls a compiler plugin and codegen into the APK for a
 * handful of flat DTOs. This client talks to one server we also own, with a fixed, tiny
 * schema, so a ~150-line strict parser is less attack surface and one less build variable.
 *
 * Properties that matter here:
 *  - strict: rejects trailing garbage, unterminated strings and absurd nesting
 *  - bounded: refuses payloads deeper than [MAX_DEPTH] or longer than [MAX_INPUT]
 *  - never throws on missing fields; accessors return null so callers choose defaults
 */
sealed interface JsonValue {
    fun string(key: String): String? = null
    fun int(key: String): Int? = null
    fun long(key: String): Long? = null
    fun bool(key: String): Boolean? = null
    fun obj(key: String): JsonValue? = null
    fun array(key: String): List<JsonValue>? = null

    data object Null : JsonValue
    data class Str(val value: String) : JsonValue
    data class Num(val value: Double) : JsonValue
    data class Bool(val value: Boolean) : JsonValue
    data class Arr(val items: List<JsonValue>) : JsonValue
    data class Obj(val fields: Map<String, JsonValue>) : JsonValue {
        override fun string(key: String): String? = (fields[key] as? Str)?.value
        override fun int(key: String): Int? = (fields[key] as? Num)?.value?.toInt()
        override fun long(key: String): Long? = (fields[key] as? Num)?.value?.toLong()
        override fun bool(key: String): Boolean? = (fields[key] as? Bool)?.value
        override fun obj(key: String): JsonValue? = fields[key]
        override fun array(key: String): List<JsonValue>? = (fields[key] as? Arr)?.items
    }
}

object Json {
    private const val MAX_DEPTH = 32
    private const val MAX_INPUT = 1 shl 20 // 1 MiB: the directory is well under this

    fun parse(text: String): JsonValue {
        require(text.length <= MAX_INPUT) { "response too large" }
        val parser = Parser(text)
        val value = parser.value(depth = 0)
        parser.skipWhitespace()
        require(parser.atEnd()) { "trailing data after JSON value" }
        return value
    }

    /** Serialise a flat map of primitives; nested values are not used by this protocol. */
    fun obj(vararg pairs: Pair<String, Any?>): String = pairs
        .filter { it.second != null }
        .joinToString(prefix = "{", postfix = "}", separator = ",") { (k, v) ->
            "${quote(k)}:${render(v!!)}"
        }

    private fun render(value: Any): String = when (value) {
        is String -> quote(value)
        is Boolean -> value.toString()
        is Int, is Long -> value.toString()
        is Double -> if (value % 1.0 == 0.0) value.toLong().toString() else value.toString()
        is List<*> -> value.joinToString(prefix = "[", postfix = "]", separator = ",") {
            if (it == null) "null" else render(it)
        }
        else -> error("unsupported JSON value: ${value::class.simpleName}")
    }

    private fun quote(raw: String): String {
        val out = StringBuilder(raw.length + 2).append('"')
        for (c in raw) {
            when (c) {
                '"' -> out.append("\\\"")
                '\\' -> out.append("\\\\")
                '\n' -> out.append("\\n")
                '\r' -> out.append("\\r")
                '\t' -> out.append("\\t")
                else -> if (c < ' ') out.append("\\u%04x".format(c.code)) else out.append(c)
            }
        }
        return out.append('"').toString()
    }

    private class Parser(private val src: String) {
        private var i = 0

        fun atEnd(): Boolean = i >= src.length
        fun skipWhitespace() {
            while (i < src.length && src[i].isWhitespace()) i++
        }

        fun value(depth: Int): JsonValue {
            require(depth <= MAX_DEPTH) { "JSON nested too deeply" }
            skipWhitespace()
            require(i < src.length) { "unexpected end of JSON" }
            return when (val c = src[i]) {
                '{' -> obj(depth)
                '[' -> arr(depth)
                '"' -> JsonValue.Str(string())
                't' -> literal("true", JsonValue.Bool(true))
                'f' -> literal("false", JsonValue.Bool(false))
                'n' -> literal("null", JsonValue.Null)
                else -> if (c == '-' || c.isDigit()) number() else error("unexpected '$c' at $i")
            }
        }

        private fun literal(word: String, value: JsonValue): JsonValue {
            require(src.startsWith(word, i)) { "invalid literal at $i" }
            i += word.length
            return value
        }

        private fun obj(depth: Int): JsonValue {
            i++ // '{'
            val fields = LinkedHashMap<String, JsonValue>()
            skipWhitespace()
            if (i < src.length && src[i] == '}') { i++; return JsonValue.Obj(fields) }
            while (true) {
                skipWhitespace()
                require(i < src.length && src[i] == '"') { "expected key at $i" }
                val key = string()
                skipWhitespace()
                require(i < src.length && src[i] == ':') { "expected ':' at $i" }
                i++
                fields[key] = value(depth + 1)
                skipWhitespace()
                require(i < src.length) { "unterminated object" }
                when (src[i]) {
                    ',' -> i++
                    '}' -> { i++; return JsonValue.Obj(fields) }
                    else -> error("expected ',' or '}' at $i")
                }
            }
        }

        private fun arr(depth: Int): JsonValue {
            i++ // '['
            val items = ArrayList<JsonValue>()
            skipWhitespace()
            if (i < src.length && src[i] == ']') { i++; return JsonValue.Arr(items) }
            while (true) {
                items.add(value(depth + 1))
                skipWhitespace()
                require(i < src.length) { "unterminated array" }
                when (src[i]) {
                    ',' -> i++
                    ']' -> { i++; return JsonValue.Arr(items) }
                    else -> error("expected ',' or ']' at $i")
                }
            }
        }

        private fun string(): String {
            i++ // opening quote
            val out = StringBuilder()
            while (true) {
                require(i < src.length) { "unterminated string" }
                when (val c = src[i]) {
                    '"' -> { i++; return out.toString() }
                    '\\' -> {
                        i++
                        require(i < src.length) { "unterminated escape" }
                        when (val esc = src[i]) {
                            '"' -> out.append('"')
                            '\\' -> out.append('\\')
                            '/' -> out.append('/')
                            'b' -> out.append('\b')
                            'f' -> out.append('\u000C')
                            'n' -> out.append('\n')
                            'r' -> out.append('\r')
                            't' -> out.append('\t')
                            'u' -> {
                                require(i + 4 < src.length) { "truncated \\u escape" }
                                out.append(src.substring(i + 1, i + 5).toInt(16).toChar())
                                i += 4
                            }
                            else -> error("invalid escape \\$esc")
                        }
                        i++
                    }
                    else -> { out.append(c); i++ }
                }
            }
        }

        private fun number(): JsonValue {
            val start = i
            if (i < src.length && src[i] == '-') i++
            while (i < src.length && (src[i].isDigit() || src[i] in ".eE+-")) i++
            val raw = src.substring(start, i)
            return JsonValue.Num(raw.toDoubleOrNull() ?: error("invalid number '$raw'"))
        }
    }
}

/* ------------------------------- DTO mapping ------------------------------- */

/** The exact JSON bodies this client sends. Keeping them here makes the wire format auditable. */
fun RegisterDeviceRequest.toJson(): String = Json.obj(
    "deviceToken" to deviceToken,
    "appVersion" to appVersion,
    "platform" to platform,
)

fun PeerRequest.toJson(): String = Json.obj(
    "serverId" to serverId,
    "publicKey" to publicKey,
)

fun parseDirectory(root: JsonValue): DirectoryResponse {
    val servers = root.array("servers").orEmpty().mapNotNull { parseServer(it) }
    return DirectoryResponse(
        generatedAt = root.string("generatedAt").orEmpty(),
        servers = servers,
    )
}

private fun parseServer(node: JsonValue): ServerDto? {
    val id = node.string("id")?.takeIf { it.isNotBlank() } ?: return null
    val hostname = node.string("hostname")?.takeIf { it.isNotBlank() } ?: return null
    val publicKey = node.string("publicKey")?.takeIf { it.isNotBlank() } ?: return null
    return ServerDto(
        id = id,
        name = node.string("name") ?: id,
        country = node.string("country").orEmpty(),
        countryCode = node.string("countryCode").orEmpty(),
        city = node.string("city").orEmpty(),
        hostname = hostname,
        port = node.int("port") ?: 51820,
        publicKey = publicKey,
        subnet = node.string("subnet").orEmpty(),
        status = node.string("status") ?: "offline",
        loadPercent = node.int("loadPercent") ?: 0,
        capacity = node.int("capacity") ?: 0,
        peersActive = node.int("peersActive") ?: 0,
        ipv6Enabled = node.bool("ipv6Enabled") ?: false,
        dnsServers = node.array("dns").orEmpty().mapNotNull { (it as? JsonValue.Str)?.value },
        mtu = node.int("mtu") ?: 1380,
        lastHealthAt = node.string("lastHealthAt"),
    )
}

fun parseRegisterDevice(root: JsonValue): RegisterDeviceResponse = RegisterDeviceResponse(
    deviceId = root.string("deviceId")?.takeIf { it.isNotBlank() }
        ?: throw ApiException(0, "bad_response", "missing deviceId"),
    deviceToken = root.string("deviceToken").orEmpty(),
)

fun parsePeerConfig(root: JsonValue): PeerConfigResponse {
    fun required(key: String): String =
        root.string(key)?.takeIf { it.isNotBlank() }
            ?: throw ApiException(0, "bad_response", "peer response missing $key")
    return PeerConfigResponse(
        serverId = required("serverId"),
        interfaceAddress = required("interfaceAddress"),
        interfaceAddressV6 = root.string("interfaceAddressV6")?.takeIf { it.isNotBlank() },
        privateKey = root.string("privateKey").orEmpty(),
        peerPublicKey = required("peerPublicKey"),
        presharedKey = root.string("presharedKey")?.takeIf { it.isNotBlank() },
        endpoint = required("endpoint"),
        allowedIps = root.array("allowedIps").orEmpty().mapNotNull { (it as? JsonValue.Str)?.value },
        dns = root.array("dns").orEmpty().mapNotNull { (it as? JsonValue.Str)?.value },
        mtu = root.int("mtu") ?: 1380,
        persistentKeepalive = root.int("persistentKeepalive"),
        issuedAt = root.long("issuedAt") ?: 0L,
        expiresAt = root.long("expiresAt") ?: 0L,
        configId = root.string("configId").orEmpty(),
    )
}
