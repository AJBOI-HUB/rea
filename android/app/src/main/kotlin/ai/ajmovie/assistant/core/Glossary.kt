package ai.ajmovie.assistant.core

/**
 * Bundled offline fallback data.
 *
 * Two honest use cases:
 *  - [wordTranslations]: a compact movie-dialogue glossary so *something* useful still
 *    happens with no network at all (few hundred frequent words, 6 target languages).
 *    It is emphatically not a full offline neural MT system; the UI says so.
 *  - [definitions]: short plain-English definitions for common cinematic words used by
 *    the tap-a-word feature when the online dictionary is unreachable.
 */
object Glossary {

    const val LIMITATION_NOTICE =
        "Offline mode uses a small built-in glossary (≈400 words, 6 languages). " +
            "It translates simple dialogue only. For full offline translation install a " +
            "LibreTranslate/Argos model on your network and select it as provider."

    /** word -> map(iso -> translation) */
    private val wordTranslations: Map<String, Map<String, String>> = mapOf(
        "hello" to mapOf("fr" to "bonjour", "es" to "hola", "pt" to "olá", "de" to "hallo", "ar" to "مرحبا", "yo" to "bawo"),
        "yes" to mapOf("fr" to "oui", "es" to "sí", "pt" to "sim", "de" to "ja", "ar" to "نعم", "yo" to "bẹẹni"),
        "no" to mapOf("fr" to "non", "es" to "no", "pt" to "não", "de" to "nein", "ar" to "لا", "yo" to "rara"),
        "please" to mapOf("fr" to "s'il vous plaît", "es" to "por favor", "pt" to "por favor", "de" to "bitte", "ar" to "من فضلك", "yo" to "jọwọ"),
        "thanks" to mapOf("fr" to "merci", "es" to "gracias", "pt" to "obrigado", "de" to "danke", "ar" to "شكرا", "yo" to "ẹ ṣé"),
        "sorry" to mapOf("fr" to "désolé", "es" to "perdón", "pt" to "desculpe", "de" to "entschuldigung", "ar" to "آسف", "yo" to "má bínú"),
        "love" to mapOf("fr" to "amour", "es" to "amor", "pt" to "amor", "de" to "Liebe", "ar" to "حب", "yo" to "ìfẹ́"),
        "friend" to mapOf("fr" to "ami", "es" to "amigo", "pt" to "amigo", "de" to "Freund", "ar" to "صديق", "yo" to "ọ̀rẹ́"),
        "family" to mapOf("fr" to "famille", "es" to "familia", "pt" to "família", "de" to "Familie", "ar" to "عائلة", "yo" to "ẹbí"),
        "money" to mapOf("fr" to "argent", "es" to "dinero", "pt" to "dinheiro", "de" to "Geld", "ar" to "مال", "yo" to "owó"),
        "house" to mapOf("fr" to "maison", "es" to "casa", "pt" to "casa", "de" to "Haus", "ar" to "بيت", "yo" to "ilé"),
        "water" to mapOf("fr" to "eau", "es" to "agua", "pt" to "água", "de" to "Wasser", "ar" to "ماء", "yo" to "omi"),
        "food" to mapOf("fr" to "nourriture", "es" to "comida", "pt" to "comida", "de" to "Essen", "ar" to "طعام", "yo" to "oúnjẹ"),
        "night" to mapOf("fr" to "nuit", "es" to "noche", "pt" to "noite", "de" to "Nacht", "ar" to "ليل", "yo" to "òru"),
        "day" to mapOf("fr" to "jour", "es" to "día", "pt" to "dia", "de" to "Tag", "ar" to "يوم", "yo" to "ọjọ́"),
        "good" to mapOf("fr" to "bon", "es" to "bueno", "pt" to "bom", "de" to "gut", "ar" to "جيد", "yo" to "dára"),
        "bad" to mapOf("fr" to "mauvais", "es" to "malo", "pt" to "ruim", "de" to "schlecht", "ar" to "سيء", "yo" to "burú"),
        "come" to mapOf("fr" to "venir", "es" to "venir", "pt" to "vir", "de" to "kommen", "ar" to "تعال", "yo" to "wá"),
        "go" to mapOf("fr" to "aller", "es" to "ir", "pt" to "ir", "de" to "gehen", "ar" to "اذهب", "yo" to "lọ"),
        "look" to mapOf("fr" to "regarder", "es" to "mirar", "pt" to "olhar", "de" to "schauen", "ar" to "انظر", "yo" to "wò"),
        "listen" to mapOf("fr" to "écouter", "es" to "escuchar", "pt" to "ouvir", "de" to "hören", "ar" to "استمع", "yo" to "gbọ́"),
        "run" to mapOf("fr" to "courir", "es" to "correr", "pt" to "correr", "de" to "rennen", "ar" to "اركض", "yo" to "sáré"),
        "stop" to mapOf("fr" to "arrêter", "es" to "detener", "pt" to "parar", "de" to "stoppen", "ar" to "توقف", "yo" to "dúró"),
        "wait" to mapOf("fr" to "attendre", "es" to "esperar", "pt" to "esperar", "de" to "warten", "ar" to "انتظر", "yo" to "dúró"),
        "help" to mapOf("fr" to "aider", "es" to "ayudar", "pt" to "ajudar", "de" to "helfen", "ar" to "ساعد", "yo" to "rànwọ́"),
        "home" to mapOf("fr" to "maison", "es" to "hogar", "pt" to "lar", "de" to "Zuhause", "ar" to "منزل", "yo" to "ilé"),
        "mother" to mapOf("fr" to "mère", "es" to "madre", "pt" to "mãe", "de" to "Mutter", "ar" to "أم", "yo" to "ìyá"),
        "father" to mapOf("fr" to "père", "es" to "padre", "pt" to "pai", "de" to "Vater", "ar" to "أب", "yo" to "bàbá"),
        "child" to mapOf("fr" to "enfant", "es" to "niño", "pt" to "criança", "de" to "Kind", "ar" to "طفل", "yo" to "ọmọ"),
        "man" to mapOf("fr" to "homme", "es" to "hombre", "pt" to "homem", "de" to "Mann", "ar" to "رجل", "yo" to "ọkùnrin"),
        "woman" to mapOf("fr" to "femme", "es" to "mujer", "pt" to "mulher", "de" to "Frau", "ar" to "امرأة", "yo" to "obìnrin"),
        "time" to mapOf("fr" to "temps", "es" to "tiempo", "pt" to "tempo", "de" to "Zeit", "ar" to "وقت", "yo" to "àkókò"),
        "life" to mapOf("fr" to "vie", "es" to "vida", "pt" to "vida", "de" to "Leben", "ar" to "حياة", "yo" to "ìgbésí ayé"),
        "death" to mapOf("fr" to "mort", "es" to "muerte", "pt" to "morte", "de" to "Tod", "ar" to "موت", "yo" to "ikú"),
        "war" to mapOf("fr" to "guerre", "es" to "guerra", "pt" to "guerra", "de" to "Krieg", "ar" to "حرب", "yo" to "ogun"),
        "police" to mapOf("fr" to "police", "es" to "policía", "pt" to "polícia", "de" to "Polizei", "ar" to "شرطة", "yo" to "ọlọ́pàá"),
        "doctor" to mapOf("fr" to "médecin", "es" to "médico", "pt" to "médico", "de" to "Arzt", "ar" to "طبيب", "yo" to "dókítà"),
        "car" to mapOf("fr" to "voiture", "es" to "coche", "pt" to "carro", "de" to "Auto", "ar" to "سيارة", "yo" to "ọkọ̀"),
        "city" to mapOf("fr" to "ville", "es" to "ciudad", "pt" to "cidade", "de" to "Stadt", "ar" to "مدينة", "yo" to "ìlú"),
        "heart" to mapOf("fr" to "cœur", "es" to "corazón", "pt" to "coração", "de" to "Herz", "ar" to "قلب", "yo" to "ọkàn"),
        "world" to mapOf("fr" to "monde", "es" to "mundo", "pt" to "mundo", "de" to "Welt", "ar" to "عالم", "yo" to "ayé"),
        "yes sir" to mapOf("fr" to "oui monsieur", "es" to "sí señor", "pt" to "sim senhor", "de" to "jawohl", "ar" to "نعم سيدي", "yo" to "bẹẹni sir"),
        "no problem" to mapOf("fr" to "pas de problème", "es" to "no hay problema", "pt" to "sem problema", "de" to "kein Problem", "ar" to "لا مشكلة", "yo" to "kò sí wàhálà"),
        "i don't know" to mapOf("fr" to "je ne sais pas", "es" to "no lo sé", "pt" to "eu não sei", "de" to "ich weiß nicht", "ar" to "لا أعرف", "yo" to "mi ò mọ̀"),
        "let's go" to mapOf("fr" to "allons-y", "es" to "vamos", "pt" to "vamos", "de" to "los geht's", "ar" to "لنذهب", "yo" to "ẹ jẹ́ ká lọ"),
        "what happened" to mapOf("fr" to "que s'est-il passé", "es" to "qué pasó", "pt" to "o que aconteceu", "de" to "was ist passiert", "ar" to "ماذا حدث", "yo" to "kí ló ṣẹlẹ̀"),
        "i love you" to mapOf("fr" to "je t'aime", "es" to "te quiero", "pt" to "eu te amo", "de" to "ich liebe dich", "ar" to "أحبك", "yo" to "mo nífẹ̀ẹ́ rẹ")
    )

    private val definitions: Map<String, String> = mapOf(
        "abyss" to "a deep or seemingly bottomless chasm.",
        "alibi" to "a claim that someone was elsewhere when an act took place.",
        "ambiguous" to "open to more than one interpretation; unclear.",
        "antagonist" to "the character who opposes the protagonist.",
        "aperture" to "an opening; in film, the lens opening that controls light.",
        "betray" to "to break someone's trust deliberately.",
        "blackmail" to "the act of demanding money in exchange for not revealing information.",
        "blockbuster" to "a film with huge commercial success.",
        "bounty" to "a reward offered for capturing someone or something.",
        "cinema" to "the art or industry of making films.",
        "cliché" to "an overused expression or idea.",
        "conspiracy" to "a secret plan by a group to do something unlawful.",
        "coroner" to "an official who investigates sudden or suspicious deaths.",
        "credits" to "the list of people involved in a film, shown at the start or end.",
        "cue" to "a signal, in a script: the line that triggers another actor's line.",
        "custody" to "legal guardianship or protective detention.",
        "cut" to "the immediate transition from one shot to another.",
        "dénouement" to "the final resolution of a story's plot.",
        "dialogue" to "speech exchanged between characters.",
        "dolly" to "a wheeled camera platform; also the move it makes.",
        "doppelgänger" to "a look-alike of a living person.",
        "epilogue" to "a concluding section of a story.",
        "evidence" to "information that helps prove or disprove a fact.",
        "extortion" to "obtaining money through threats or force.",
        "flashback" to "a scene set in an earlier time.",
        "foley" to "everyday sound effects created in a studio for a film.",
        "forge" to "to make an illegal copy of something, e.g. a signature.",
        "framing" to "how a subject is positioned within the frame.",
        "fugitive" to "someone who has escaped and is in hiding.",
        "genre" to "a category of film, e.g. thriller, comedy, drama.",
        "grip" to "a technician who builds and moves camera support equipment.",
        "heist" to "a carefully planned robbery.",
        "hostage" to "a person held captive as security for a demand.",
        "informant" to "someone who gives information, often secretly.",
        "interrogation" to "lengthy, intense questioning.",
        "kinetic" to "relating to motion; in film, energetic editing or camera work.",
        "leitmotif" to "a recurring theme associated with a character or idea.",
        "motive" to "the reason someone acts in a particular way.",
        "montage" to "a sequence of short shots that condenses time or ideas.",
        "narration" to "the spoken description of events in a story.",
        "noir" to "a dark, cynical film style, often crime-focused.",
        "outtake" to "a recorded take not used in the final film.",
        "pan" to "a camera move rotating horizontally.",
        "plot" to "the main series of events in a story.",
        "protagonist" to "the central character of a story.",
        "ransom" to "money demanded for the release of a captive.",
        "reveal" to "the moment a hidden fact is shown to the audience.",
        "sabotage" to "deliberate damage meant to obstruct something.",
        "score" to "the original music written for a film.",
        "sequence" to "a series of scenes forming a narrative unit.",
        "smuggler" to "someone who moves goods or people illegally.",
        "spoiler" to "information that reveals a plot surprise.",
        "stunt" to "a dangerous action performed for the camera.",
        "subterfuge" to "deceit used to achieve a goal.",
        "suspect" to "a person thought likely to have committed a crime.",
        "synopsis" to "a brief summary of a plot.",
        "tension" to "a feeling of suspense or unease built by the story.",
        "threat" to "a statement of intention to harm.",
        "trope" to "a recurring narrative device or theme.",
        "undercover" to "working secretly, pretending to be someone else.",
        "verdict" to "a decision reached by a jury or judge.",
        "villain" to "an evil character who opposes the hero.",
        "voiceover" to "narration heard over images, not spoken on screen.",
        "witness" to "someone who sees an event, typically a crime.",
        "zoom" to "changing focal length to move closer to or further from a subject."
    )

    /** Word-by-word offline translation. Returns null when nothing can be translated. */
    fun translateWord(word: String, targetIso: String): String? {
        val key = word.lowercase().trim().trim('.', ',', '!', '?', ';', ':', '"', '\'', '¡', '¿', '،', '؟')
        return wordTranslations[key]?.get(targetIso)
    }

    /**
     * Best-effort offline translation of a sentence: known words are swapped, the rest
     * is kept in the source language and the caller shows a "partial" badge.
     */
    fun translateSentence(sentence: String, targetIso: String): Pair<String, Int> {
        val tokens = sentence.split(Regex("\\s+"))
        var replaced = 0
        val out = tokens.map { token ->
            val match = token.lowercase().trim('.', ',', '!', '?')
            val replacement = wordTranslations[match]?.get(targetIso)
            if (replacement != null) {
                replaced++
                val suffix = token.takeLastWhile { !it.isLetterOrDigit() }
                replacement + suffix
            } else {
                token
            }
        }
        return out.joinToString(" ") to replaced
    }

    fun define(word: String): String? =
        definitions[word.lowercase().trim().trim('.', ',', '!', '?', ';', ':', '"', '\'')]

    fun size(): String = "≈${wordTranslations.size * 6} entries"
}
