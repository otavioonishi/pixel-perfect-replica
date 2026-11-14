package dev.remotecontrol.agent

import android.util.Base64
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Mirror of `src/lib/signal-cipher.ts`: the signaling payload is encrypted with
 * AES-GCM using a key derived from `sessions.session_token`, so the Supabase
 * project key alone is not enough to read SDP/ICE contents.
 */
object SignalCipher {
    private const val PREFIX = "remotecontrol:"
    private const val IV_BYTES = 12
    private const val TAG_BITS = 128

    private fun keyFor(token: String): SecretKeySpec {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest("$PREFIX$token".toByteArray(Charsets.UTF_8))
        return SecretKeySpec(digest, "AES")
    }

    fun seal(token: String, payload: JSONObject): JSONObject {
        if (token.isEmpty()) {
            return JSONObject().put("enc", false).put("data", payload)
        }
        return try {
            val iv = ByteArray(IV_BYTES)
            SecureRandom().nextBytes(iv)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, keyFor(token), GCMParameterSpec(TAG_BITS, iv))
            val encrypted = cipher.doFinal(payload.toString().toByteArray(Charsets.UTF_8))
            JSONObject()
                .put("enc", true)
                .put("iv", Base64.encodeToString(iv, Base64.NO_WRAP))
                .put("data", Base64.encodeToString(encrypted, Base64.NO_WRAP))
        } catch (_: Exception) {
            JSONObject().put("enc", false).put("data", payload)
        }
    }

    fun open(token: String, envelope: JSONObject?): JSONObject? {
        if (envelope == null) return null
        if (!envelope.optBoolean("enc", false)) return envelope.optJSONObject("data")
        if (token.isEmpty()) return null
        return try {
            val iv = Base64.decode(envelope.getString("iv"), Base64.NO_WRAP)
            val data = Base64.decode(envelope.getString("data"), Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, keyFor(token), GCMParameterSpec(TAG_BITS, iv))
            val plain = String(cipher.doFinal(data), Charsets.UTF_8)
            val parsed = JSONObject(plain)
            if (parsed.optString("kind").isEmpty()) null else parsed
        } catch (_: Exception) {
            null
        }
    }
}
