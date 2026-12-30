package com.aj.videoplayer.vault;

import android.media.MediaDataSource;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.security.GeneralSecurityException;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Seekable MediaDataSource that decrypts AES-GCM chunks on demand from an encrypted vault file.
 * Plaintext video bytes are NEVER written to storage during playback (low memory, one chunk cached).
 */
public class EncryptedMediaDataSource extends MediaDataSource {
    private static final int TAG_BITS = 128;
    private static final int IV_LEN = 12;
    private static final int LEN_LEN = 4;
    private static final int OVERHEAD = IV_LEN + LEN_LEN + TAG_BITS / 8;

    private final RandomAccessFile raf;
    private final byte[] key;
    private final byte[] aadPrefix;
    private final long dataOffset;
    private final int chunkSize;
    private final long plainSize;

    private int cachedIndex = -1;
    private byte[] cachedChunk;
    private boolean closed;

    public EncryptedMediaDataSource(File file, byte[] contentKey, String vaultId,
                                    long dataOffset, int chunkSize, long plainSize) throws IOException {
        this.raf = new RandomAccessFile(file, "r");
        this.key = contentKey.clone();
        this.aadPrefix = vaultId.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        this.dataOffset = dataOffset;
        this.chunkSize = chunkSize;
        this.plainSize = plainSize;
    }

    @Override
    public synchronized long getSize() {
        return plainSize;
    }

    @Override
    public synchronized int readAt(long position, byte[] buffer, int offset, int size) throws IOException {
        if (closed) return -1;
        if (position < 0) throw new IOException("Negative read position");
        if (position >= plainSize) return -1;
        int toRead = (int) Math.min(size, plainSize - position);
        if (toRead <= 0) return -1;

        int written = 0;
        while (written < toRead) {
            long abs = position + written;
            int index = (int) (abs / chunkSize);
            int inChunk = (int) (abs % chunkSize);
            if (cachedIndex != index) {
                cachedChunk = loadChunk(index);
                cachedIndex = index;
            }
            int available = cachedChunk.length - inChunk;
            int n = Math.min(available, toRead - written);
            System.arraycopy(cachedChunk, inChunk, buffer, offset + written, n);
            written += n;
        }
        return written;
    }

    private byte[] loadChunk(int index) throws IOException {
        long recordOffset = dataOffset + (long) index * (chunkSize + OVERHEAD);
        raf.seek(recordOffset);
        byte[] iv = new byte[IV_LEN];
        raf.readFully(iv);
        byte[] lenBytes = new byte[LEN_LEN];
        raf.readFully(lenBytes);
        int len = ByteBuffer.wrap(lenBytes).order(ByteOrder.BIG_ENDIAN).getInt();
        if (len <= 0 || len > chunkSize) throw new IOException("Corrupt encrypted chunk " + index);
        byte[] ct = new byte[len + TAG_BITS / 8];
        raf.readFully(ct);
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(TAG_BITS, iv));
            c.updateAAD(aad(index));
            return c.doFinal(ct);
        } catch (GeneralSecurityException e) {
            throw new IOException("Failed to decrypt chunk " + index, e);
        }
    }

    private byte[] aad(int index) {
        byte[] idx = ByteBuffer.allocate(8).order(ByteOrder.BIG_ENDIAN).putLong(index).array();
        byte[] aad = new byte[aadPrefix.length + 8];
        System.arraycopy(aadPrefix, 0, aad, 0, aadPrefix.length);
        System.arraycopy(idx, 0, aad, aadPrefix.length, 8);
        return aad;
    }

    @Override
    public synchronized void close() throws IOException {
        if (closed) return;
        closed = true;
        cachedChunk = null;
        Arrays.fill(key, (byte) 0);
        raf.close();
    }
}
