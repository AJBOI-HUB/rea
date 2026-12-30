package com.aj.videoplayer.vault;

import android.content.Context;
import android.content.ContentResolver;
import android.net.Uri;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import com.aj.videoplayer.data.ThumbnailLoader;
import com.aj.videoplayer.model.Video;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Genuine encrypted private vault.
 *
 * Android Keystore holds a non-extractable AES-256-GCM master key. Each imported video is
 * encrypted with its own random 256-bit content key using chunked AES-256-GCM (1 MiB chunks,
 * unique IV per chunk, chunk index bound via AAD to prevent reordering). Content keys are
 * wrapped by the Keystore master key and stored alongside ciphertext in app-private storage.
 * PIN is verified with PBKDF2-HMAC-SHA256 and unlocks a Keystore-encrypted token; a failed
 * Keystore check means the vault cannot be decrypted.
 */
public class VaultManager {
    private static final String ALIAS = "aj_vault_master_v1";
    private static final String MAGIC = "AJVAULT1";
    private static final int VERSION = 1;
    private static final int HEADER_LEN = 24;
    private static final int CHUNK = 1024 * 1024;
    private static final int IV_LEN = 12;
    private static final int TAG_BITS = 128;
    private static final int ITERATIONS = 150_000;

    private static VaultManager sInstance;

    private final Context ctx;
    private final File root;
    private final File dataDir;
    private final File metaFile;
    private final SecureRandom rng = new SecureRandom();
    private JSONObject meta;
    private boolean unlocked;

    public static synchronized VaultManager get() {
        if (sInstance == null) sInstance = new VaultManager(com.aj.videoplayer.App.get());
        return sInstance;
    }

    private VaultManager(Context ctx) {
        this.ctx = ctx.getApplicationContext();
        this.root = new File(this.ctx.getFilesDir(), "aj_private_vault");
        this.dataDir = new File(root, "data");
        this.metaFile = new File(root, "vault.json");
        root.mkdirs();
        dataDir.mkdirs();
        loadMeta();
    }

    private void loadMeta() {
        try {
            if (metaFile.exists()) {
                meta = new JSONObject(new String(readAll(metaFile), StandardCharsets.UTF_8));
            }
        } catch (Exception e) {
            meta = null;
        }
        if (meta == null) meta = new JSONObject();
    }

    private void saveMeta() throws Exception {
        File tmp = new File(root, "vault.json.tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(meta.toString().getBytes(StandardCharsets.UTF_8));
        }
        if (!tmp.renameTo(metaFile)) throw new IOException("Cannot persist vault metadata");
    }

    // ---- Keystore ----
    private SecretKey masterKey() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) {
            return (SecretKey) ks.getKey(ALIAS, null);
        }
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build();
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        kg.init(spec);
        return kg.generateKey();
    }

    private byte[] encryptWithMaster(byte[] plain) throws Exception {
        byte[] iv = new byte[IV_LEN];
        rng.nextBytes(iv);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, masterKey(), new GCMParameterSpec(TAG_BITS, iv));
        byte[] ct = c.doFinal(plain);
        byte[] out = new byte[IV_LEN + ct.length];
        System.arraycopy(iv, 0, out, 0, IV_LEN);
        System.arraycopy(ct, 0, out, IV_LEN, ct.length);
        return out;
    }

    private byte[] decryptWithMaster(byte[] wrapped) throws Exception {
        byte[] iv = Arrays.copyOfRange(wrapped, 0, IV_LEN);
        byte[] ct = Arrays.copyOfRange(wrapped, IV_LEN, wrapped.length);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, masterKey(), new GCMParameterSpec(TAG_BITS, iv));
        return c.doFinal(ct);
    }

    // ---- PIN ----
    public boolean hasPin() {
        return meta.has("pinHash") && meta.has("salt");
    }

    public boolean isUnlocked() {
        return unlocked;
    }

    public void lock() {
        unlocked = false;
    }

    public void setupPin(String pin) throws Exception {
        if (pin == null || pin.length() < 4) throw new IllegalArgumentException("PIN must be at least 4 digits");
        byte[] salt = new byte[16];
        rng.nextBytes(salt);
        byte[] hash = derivePin(pin, salt, ITERATIONS);
        byte[] token = new byte[32];
        rng.nextBytes(token);
        byte[] wrapped = encryptWithMaster(token);
        meta.put("salt", b64(salt));
        meta.put("iterations", ITERATIONS);
        meta.put("pinHash", b64(hash));
        meta.put("token", new JSONObject().put("iv", b64(Arrays.copyOfRange(wrapped, 0, IV_LEN)))
                .put("ct", b64(Arrays.copyOfRange(wrapped, IV_LEN, wrapped.length))));
        saveMeta();
        Arrays.fill(token, (byte) 0);
        unlocked = true;
    }

    public boolean verifyPin(String pin) {
        try {
            if (!hasPin() || pin == null) return false;
            byte[] salt = Base64.getDecoder().decode(meta.getString("salt"));
            int iter = meta.optInt("iterations", ITERATIONS);
            byte[] expected = Base64.getDecoder().decode(meta.getString("pinHash"));
            byte[] actual = derivePin(pin, salt, iter);
            boolean match = MessageDigest.isEqual(expected, actual);
            Arrays.fill(actual, (byte) 0);
            if (!match) return false;
            // Confirm the Android Keystore master key can still decrypt the unlock token.
            JSONObject tok = meta.getJSONObject("token");
            byte[] wrapped = concat(Base64.getDecoder().decode(tok.getString("iv")),
                    Base64.getDecoder().decode(tok.getString("ct")));
            byte[] decrypted = decryptWithMaster(wrapped);
            Arrays.fill(decrypted, (byte) 0);
            unlocked = true;
            return true;
        } catch (Exception e) {
            unlocked = false;
            return false;
        }
    }

    public void changePin(String oldPin, String newPin) throws Exception {
        if (!verifyPin(oldPin)) throw new SecurityException("Incorrect current PIN");
        setupPin(newPin);
    }

    private static byte[] derivePin(String pin, byte[] salt, int iterations) throws GeneralSecurityException {
        PBEKeySpec spec = new PBEKeySpec(pin.toCharArray(), salt, iterations, 256);
        try {
            SecretKeyFactory f = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
            return f.generateSecret(spec).getEncoded();
        } finally {
            spec.clearPassword();
        }
    }

    // ---- Vault entries ----
    private JSONArray entries() {
        JSONArray a = meta.optJSONArray("entries");
        if (a == null) {
            a = new JSONArray();
            try {
                meta.put("entries", a);
            } catch (Exception ignored) {
            }
        }
        return a;
    }

    private JSONObject findEntry(String id) throws Exception {
        JSONArray a = entries();
        for (int i = 0; i < a.length(); i++) {
            JSONObject e = a.getJSONObject(i);
            if (id.equals(e.getString("id"))) return e;
        }
        throw new IOException("Vault video not found");
    }

    public List<Video> listVideos() {
        List<Video> out = new ArrayList<>();
        JSONArray a = entries();
        for (int i = 0; i < a.length(); i++) {
            try {
                JSONObject e = a.getJSONObject(i);
                Video v = new Video();
                String id = e.getString("id");
                v.vault = true;
                v.vaultId = id;
                v.thumbKey = id;
                v.id = Math.abs(id.hashCode());
                v.name = e.optString("name", "Private Video");
                v.folder = "Private Vault";
                v.sizeBytes = e.optLong("size", 0);
                v.durationMs = e.optLong("duration", 0);
                v.width = e.optInt("width", 0);
                v.height = e.optInt("height", 0);
                v.dateAdded = e.optLong("dateAdded", 0);
                v.mime = e.optString("mime", "video/mp4");
                out.add(v);
            } catch (Exception ignored) {
            }
        }
        return out;
    }

    public File encryptedFile(String vaultId) {
        return new File(dataDir, vaultId + ".enc");
    }

    /** Imports a video from a library Uri, encrypting it chunk-by-chunk before persisting. */
    public Video importVideo(Uri sourceUri, Video sourceInfo) throws Exception {
        if (!unlocked) throw new SecurityException("Vault is locked");
        String id = UUID.randomUUID().toString();
        File finalFile = encryptedFile(id);
        File tmpFile = new File(dataDir, id + ".tmp");
        byte[] contentKey = new byte[32];
        rng.nextBytes(contentKey);

        InputStream in = ctx.getContentResolver().openInputStream(sourceUri);
        if (in == null) throw new IOException("Cannot read source video");
        RandomAccessFile out = new RandomAccessFile(tmpFile, "rw");
        long total;
        try {
            out.setLength(HEADER_LEN);
            writeHeader(out, 0);
            byte[] plainBuf = new byte[CHUNK];
            total = 0;
            int index = 0;
            int n;
            while ((n = readFully(in, plainBuf)) > 0) {
                byte[] chunk = n == CHUNK ? plainBuf : Arrays.copyOf(plainBuf, n);
                byte[] record = encryptChunk(contentKey, id, index, chunk);
                out.write(record);
                total += n;
                index++;
            }
            out.seek(0);
            writeHeader(out, total);
        } finally {
            try {
                in.close();
            } catch (Exception ignored) {
            }
            try {
                out.close();
            } catch (Exception ignored) {
            }
        }
        if (!tmpFile.renameTo(finalFile)) {
            tmpFile.delete();
            throw new IOException("Cannot store encrypted video");
        }

        String name = sourceInfo != null && sourceInfo.name != null
                ? sourceInfo.name : queryDisplayName(sourceUri);
        JSONObject entry = new JSONObject();
        entry.put("id", id);
        entry.put("name", name);
        entry.put("size", finalFile.length());
        entry.put("plainSize", total);
        entry.put("duration", sourceInfo != null ? sourceInfo.durationMs : 0);
        entry.put("width", sourceInfo != null ? sourceInfo.width : 0);
        entry.put("height", sourceInfo != null ? sourceInfo.height : 0);
        entry.put("dateAdded", System.currentTimeMillis());
        entry.put("mime", sourceInfo != null && sourceInfo.mime != null ? sourceInfo.mime : "video/mp4");
        byte[] wrapped = encryptWithMaster(contentKey);
        entry.put("key", new JSONObject()
                .put("iv", b64(Arrays.copyOfRange(wrapped, 0, IV_LEN)))
                .put("ct", b64(Arrays.copyOfRange(wrapped, IV_LEN, wrapped.length))));
        Arrays.fill(contentKey, (byte) 0);

        entries().put(entry);
        saveMeta();

        if (sourceInfo != null) {
            try {
                ThumbnailLoader loader = new ThumbnailLoader(ctx);
                loader.generateVaultThumb(id, sourceInfo);
            } catch (Exception ignored) {
            }
        }

        Video v = new Video();
        v.vault = true;
        v.vaultId = id;
        v.thumbKey = id;
        v.id = Math.abs(id.hashCode());
        v.name = name;
        v.folder = "Private Vault";
        v.sizeBytes = entry.optLong("size", 0);
        v.durationMs = entry.optLong("duration", 0);
        v.width = entry.optInt("width", 0);
        v.height = entry.optInt("height", 0);
        v.dateAdded = entry.optLong("dateAdded", 0);
        v.mime = entry.optString("mime", "video/mp4");
        return v;
    }

    /** Opens a seekable, on-the-fly decrypting MediaDataSource for the given vault item. */
    public EncryptedMediaDataSource openDataSource(String vaultId) throws Exception {
        if (!unlocked) throw new SecurityException("Vault is locked");
        JSONObject e = findEntry(vaultId);
        File f = encryptedFile(vaultId);
        if (!f.exists()) throw new IOException("Encrypted file missing");
        byte[] key = unwrapKey(e.getJSONObject("key"));
        try (RandomAccessFile raf = new RandomAccessFile(f, "r")) {
            verifyHeader(raf);
        }
        try {
            return new EncryptedMediaDataSource(f, key, vaultId, HEADER_LEN, CHUNK, e.optLong("plainSize", 0));
        } finally {
            Arrays.fill(key, (byte) 0);
        }
    }

    /** Decrypts a vault item to the given output stream (SAF export). */
    public void exportVideo(String vaultId, OutputStream out) throws Exception {
        if (!unlocked) throw new SecurityException("Vault is locked");
        JSONObject e = findEntry(vaultId);
        File f = encryptedFile(vaultId);
        if (!f.exists()) throw new IOException("Encrypted file missing");
        byte[] key = unwrapKey(e.getJSONObject("key"));
        try (RandomAccessFile raf = new RandomAccessFile(f, "r")) {
            long plainSize = verifyHeader(raf);
            long remaining = plainSize;
            int index = 0;
            while (remaining > 0) {
                raf.seek(HEADER_LEN + (long) index * (CHUNK + IV_LEN + 4 + TAG_BITS / 8));
                byte[] iv = new byte[IV_LEN];
                raf.readFully(iv);
                byte[] lenBytes = new byte[4];
                raf.readFully(lenBytes);
                int len = ByteBuffer.wrap(lenBytes).order(ByteOrder.BIG_ENDIAN).getInt();
                byte[] ct = new byte[len + TAG_BITS / 8];
                raf.readFully(ct);
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(TAG_BITS, iv));
                c.updateAAD(aad(vaultId, index));
                byte[] plain = c.doFinal(ct);
                out.write(plain);
                remaining -= plain.length;
                index++;
            }
            out.flush();
        } finally {
            Arrays.fill(key, (byte) 0);
        }
    }

    public void deleteVideo(String vaultId) throws Exception {
        if (!unlocked) throw new SecurityException("Vault is locked");
        JSONArray a = entries();
        for (int i = 0; i < a.length(); i++) {
            if (vaultId.equals(a.getJSONObject(i).getString("id"))) {
                a.remove(i);
                break;
            }
        }
        saveMeta();
        File f = encryptedFile(vaultId);
        if (f.exists()) f.delete();
        File thumb = new ThumbnailLoader(ctx).vaultThumbFile(vaultId);
        if (thumb.exists()) thumb.delete();
    }

    // ---- Chunk crypto helpers ----
    private void writeHeader(RandomAccessFile out, long plainSize) throws IOException {
        byte[] h = new byte[HEADER_LEN];
        System.arraycopy(MAGIC.getBytes(StandardCharsets.US_ASCII), 0, h, 0, 8);
        ByteBuffer.wrap(h).order(ByteOrder.BIG_ENDIAN)
                .putInt(8, VERSION)
                .putInt(12, CHUNK)
                .putLong(16, plainSize);
        out.seek(0);
        out.write(h);
    }

    private long verifyHeader(RandomAccessFile raf) throws IOException {
        byte[] h = new byte[HEADER_LEN];
        raf.readFully(h);
        if (!MAGIC.equals(new String(h, 0, 8, StandardCharsets.US_ASCII))) {
            throw new IOException("Invalid encrypted vault file header");
        }
        ByteBuffer bb = ByteBuffer.wrap(h).order(ByteOrder.BIG_ENDIAN);
        int version = bb.getInt(8);
        int chunk = bb.getInt(12);
        long size = bb.getLong(16);
        if (version != VERSION || chunk != CHUNK || size < 0) throw new IOException("Unsupported vault format");
        return size;
    }

    private byte[] encryptChunk(byte[] key, String vaultId, int index, byte[] plain) throws GeneralSecurityException {
        byte[] iv = new byte[IV_LEN];
        rng.nextBytes(iv);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(TAG_BITS, iv));
        c.updateAAD(aad(vaultId, index));
        byte[] ct = c.doFinal(plain);
        ByteBuffer rec = ByteBuffer.allocate(IV_LEN + 4 + ct.length).order(ByteOrder.BIG_ENDIAN);
        rec.put(iv).putInt(plain.length).put(ct);
        return rec.array();
    }

    private byte[] aad(String vaultId, int index) {
        byte[] p = vaultId.getBytes(StandardCharsets.UTF_8);
        byte[] idx = ByteBuffer.allocate(8).order(ByteOrder.BIG_ENDIAN).putLong(index).array();
        byte[] aad = new byte[p.length + 8];
        System.arraycopy(p, 0, aad, 0, p.length);
        System.arraycopy(idx, 0, aad, p.length, 8);
        return aad;
    }

    private byte[] unwrapKey(JSONObject wrapped) throws Exception {
        byte[] iv = Base64.getDecoder().decode(wrapped.getString("iv"));
        byte[] ct = Base64.getDecoder().decode(wrapped.getString("ct"));
        return decryptWithMaster(concat(iv, ct));
    }

    private String queryDisplayName(Uri uri) {
        try (android.database.Cursor c = ctx.getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int i = c.getColumnIndex(android.provider.MediaStore.MediaColumns.DISPLAY_NAME);
                if (i >= 0) return c.getString(i);
            }
        } catch (Exception ignored) {
        }
        return "Private Video";
    }

    private static int readFully(InputStream in, byte[] buf) throws IOException {
        int total = 0;
        while (total < buf.length) {
            int n = in.read(buf, total, buf.length - total);
            if (n < 0) break;
            total += n;
        }
        return total;
    }

    private static byte[] readAll(File f) throws IOException {
        try (java.io.FileInputStream in = new java.io.FileInputStream(f)) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[4096];
            int n;
            while ((n = in.read(b)) > 0) out.write(b, 0, n);
            return out.toByteArray();
        }
    }

    private static String b64(byte[] b) {
        return Base64.getEncoder().encodeToString(b);
    }

    private static byte[] concat(byte[] a, byte[] b) {
        byte[] out = new byte[a.length + b.length];
        System.arraycopy(a, 0, out, 0, a.length);
        System.arraycopy(b, 0, out, a.length, b.length);
        return out;
    }
}
