package com.sentinelwealth.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.view.inputmethod.InputMethodManager;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.database.Cursor;
import android.graphics.Color;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final int CANVAS_DARK = Color.parseColor("#0E1114");
    private static final int CANVAS_LIGHT = Color.parseColor("#F4F3EF");
    private static final String VAULT_FOLDER = "SentinelWealth";
    private static final String DEFAULT_MIME = "application/octet-stream";
    private static final String UPDATES_DIR = "updates";
    private static final String UPDATE_APK_NAME = "SentinelWealth-update.apk";
    private static final String EXPECTED_CERT_SHA256 =
            "147e6cea6012a5ff530d9667aca5981332ea8681b736329eae164aaf60ea720f";
    private static boolean isAllowedReleaseUrl(String url) {
        if (url == null) return false;
        final String lower = url.toLowerCase(Locale.ROOT);
        return lower.startsWith("https://github.com/t0rmaid/sentinel-wealth/releases/");
    }

    private View contentRoot;
    private volatile String updateState = "idle";
    private volatile int updateProgress = 0;
    private volatile long updateDownloadedBytes = 0L;
    private volatile long updateTotalBytes = 0L;
    private volatile String updateError = "";
    private volatile File readyUpdateFile = null;
    private volatile String checkState = "idle";
    private volatile String checkBody = "";
    private volatile String checkError = "";
    private volatile String pendingQuickAction = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // ADR-047: impedisce screenshot/anteprime recenti del caveau finanziario.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);

        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        captureQuickAction(getIntent(), false);

        // Match dark canvas behind system bars so there is never a harsh white flash.
        contentRoot = findViewById(android.R.id.content);
        applyCanvasColor(CANVAS_DARK, false);

        // ADR-047: bridge minimo per sincronizzare il tema React con le system bar native.
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.setBackgroundColor(CANVAS_DARK);
            webView.addJavascriptInterface(new ThemeBridge(), "SentinelNative");
        }

        // Apply exact hardware safe-area insets (status bar, camera cutout, gesture bar, IME)
        // directly to the content root so WebView never draws under the Pixel 9 clock/icons.
        ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                            | WindowInsetsCompat.Type.displayCutout()
                            | WindowInsetsCompat.Type.ime()
            );
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureQuickAction(intent, true);
    }

    private void captureQuickAction(Intent intent, boolean dispatchEvent) {
        if (intent == null) return;
        final String action = intent.getStringExtra(QuickExpenseWidgetProvider.EXTRA_QUICK_ACTION);
        if (action == null || action.trim().isEmpty()) return;
        final String normalized = action.trim();
        if (!"expense".equals(normalized) && !"income".equals(normalized) && !"transfer".equals(normalized)) {
            return;
        }
        pendingQuickAction = normalized;
        intent.removeExtra(QuickExpenseWidgetProvider.EXTRA_QUICK_ACTION);
        if (dispatchEvent) {
            try {
                final WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null) {
                    webView.post(() -> webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('sentinel-quick-action', { detail: '" + normalized + "' }));",
                            null));
                }
            } catch (Exception ignored) {
                // Verrà consumato da finalizeLoadedState al caricamento/sblocco.
            }
        }
    }

    private void applyCanvasColor(int color, boolean dark) {
        if (contentRoot != null) {
            contentRoot.setBackgroundColor(color);
        }
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(color);
        }
        WindowInsetsControllerCompat controller =
                new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
        controller.setAppearanceLightStatusBars(!dark);
        controller.setAppearanceLightNavigationBars(!dark);
    }

    /**
     * ADR-048: salva un file (backup `.vault` o export investimenti `.json`) nella
     * cartella pubblica `Documents/SentinelWealth/` così è visibile in File e
     * sincronizzabile da Synology Drive.
     *
     * Da Android 10 (API 29) usa MediaStore.Files con RELATIVE_PATH: nessun permesso
     * richiesto e nessuna scrittura diretta bloccata dallo scoped storage.
     * Ritorna una stringa JSON: `{ ok, uri, displayName, relativePath, size }`
     * oppure `{ ok:false, error }`.
     */
    private final class ThemeBridge {

        @JavascriptInterface
        public void setTheme(final boolean dark) {
            runOnUiThread(() -> applyCanvasColor(dark ? CANVAS_DARK : CANVAS_LIGHT, dark));
        }

        // ADR-065: opzione anteprime multitasking (default OFF => FLAG_SECURE resta attivo).
        @JavascriptInterface
        public void setTaskSwitcherPreviewsEnabled(final boolean enabled) {
            runOnUiThread(() -> {
                if (enabled) {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                } else {
                    getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                }
            });
        }

        // ADR-056: legge e consuma un'eventuale azione rapida lanciata dal widget 1x1 o dallo shortcut.
        @JavascriptInterface
        public String consumePendingQuickAction() {
            final String action = pendingQuickAction;
            pendingQuickAction = "";
            return action == null ? "" : action;
        }

        // ADR-057: apre la tastiera di sistema sull'input Importo quando lanciato dal widget.
        @JavascriptInterface
        public void showKeyboard() {
            runOnUiThread(() -> {
                try {
                    final WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                    if (webView == null) return;
                    webView.requestFocus();
                    final InputMethodManager imm =
                            (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                    if (imm != null) {
                        imm.showSoftInput(webView, InputMethodManager.SHOW_IMPLICIT);
                    }
                } catch (Exception ignored) {
                    // Fallback silenzioso
                }
            });
        }

        @JavascriptInterface
        public String saveToDocuments(String filename, String base64, String mimeType) {
            final String safeName = sanitizeFilename(filename);
            final String mime = (mimeType == null || mimeType.trim().isEmpty()) ? DEFAULT_MIME : mimeType.trim();
            final byte[] bytes;
            try {
                bytes = Base64.decode(base64 == null ? "" : base64, Base64.DEFAULT);
            } catch (Exception e) {
                return errorJson("Dati del file non validi.");
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    return saveWithMediaStore(safeName, bytes, mime);
                }
                // Android 8/9: WRITE_EXTERNAL_STORAGE è un permesso runtime. Al primo
                // tentativo lo richiediamo; l'utente può riprovare subito dopo.
                if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                        != PackageManager.PERMISSION_GRANTED) {
                    runOnUiThread(() -> requestPermissions(
                            new String[] { Manifest.permission.WRITE_EXTERNAL_STORAGE },
                            4801));
                    return errorJson(
                            "Consenti l'accesso ad Archiviazione nella richiesta, poi tocca di nuovo Esporta. In alternativa usa «Condividi invece».");
                }
                return saveLegacy(safeName, bytes, mime);
            } catch (Exception e) {
                final String msg = e.getMessage();
                return errorJson(msg != null && !msg.trim().isEmpty() ? msg : "Salvataggio non riuscito nella cartella Documenti.");
            }
        }

        /**
         * ADR-060: elenca i file in `Documents/SentinelWealth/` per la rotazione dei
         * backup automatici. Ritorna `{ ok:true, files:[{ name, size, mtime }] }`.
         * MediaStore (API 29+) non richiede permessi; su Android 8/9 serve WRITE_EXTERNAL_STORAGE.
         */
        @JavascriptInterface
        public String listDocuments() {
            try {
                final JSONArray files = new JSONArray();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    final ContentResolver resolver = getContentResolver();
                    final String relativePath = Environment.DIRECTORY_DOCUMENTS + "/" + VAULT_FOLDER + "/";
                    final String relativeNoSlash = Environment.DIRECTORY_DOCUMENTS + "/" + VAULT_FOLDER;
                    final Uri collection = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    final String[] projection = new String[] {
                            MediaStore.MediaColumns.DISPLAY_NAME,
                            MediaStore.MediaColumns.SIZE,
                            MediaStore.MediaColumns.DATE_MODIFIED,
                    };
                    final String selection = MediaStore.MediaColumns.RELATIVE_PATH + " = ? OR "
                            + MediaStore.MediaColumns.RELATIVE_PATH + " = ?";
                    try (Cursor cursor = resolver.query(
                            collection,
                            projection,
                            selection,
                            new String[] { relativePath, relativeNoSlash },
                            null)) {
                        if (cursor != null) {
                            final int nameIdx = cursor.getColumnIndex(MediaStore.MediaColumns.DISPLAY_NAME);
                            final int sizeIdx = cursor.getColumnIndex(MediaStore.MediaColumns.SIZE);
                            final int mtimeIdx = cursor.getColumnIndex(MediaStore.MediaColumns.DATE_MODIFIED);
                            while (cursor.moveToNext()) {
                                if (nameIdx < 0 || cursor.isNull(nameIdx)) continue;
                                final String name = cursor.getString(nameIdx);
                                if (name == null || name.trim().isEmpty()) continue;
                                final JSONObject item = new JSONObject();
                                item.put("name", name);
                                if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
                                    item.put("size", cursor.getLong(sizeIdx));
                                }
                                if (mtimeIdx >= 0 && !cursor.isNull(mtimeIdx)) {
                                    item.put("mtime", cursor.getLong(mtimeIdx) * 1000L);
                                }
                                files.put(item);
                            }
                        }
                    }
                } else {
                    if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                            != PackageManager.PERMISSION_GRANTED) {
                        return errorJson("Consenti l'accesso ad Archiviazione per gestire i backup automatici.");
                    }
                    final File dir = new File(
                            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
                            VAULT_FOLDER);
                    final File[] entries = dir.exists() ? dir.listFiles() : null;
                    if (entries != null) {
                        for (File entry : entries) {
                            if (entry == null || !entry.isFile()) continue;
                            final JSONObject item = new JSONObject();
                            item.put("name", entry.getName());
                            item.put("size", entry.length());
                            item.put("mtime", entry.lastModified());
                            files.put(item);
                        }
                    }
                }
                final JSONObject json = new JSONObject();
                json.put("ok", true);
                json.put("files", files);
                return json.toString();
            } catch (Exception e) {
                final String msg = e.getMessage();
                return errorJson(msg != null && !msg.trim().isEmpty()
                        ? msg
                        : "Impossibile leggere la cartella Documenti.");
            }
        }

        /**
         * ADR-060: elimina un backup automatico da `Documents/SentinelWealth/`.
         * Per sicurezza il nome deve rispettare esattamente il formato dei backup
         * automatici: i backup manuali e qualsiasi altro file non sono eliminabili da qui.
         */
        @JavascriptInterface
        public String deleteDocument(String filename) {
            final String name = filename == null ? "" : filename.trim();
            if (!isAutoBackupFilename(name)) {
                return errorJson("Eliminazione consentita solo per i backup automatici.");
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    final ContentResolver resolver = getContentResolver();
                    final String relativePath = Environment.DIRECTORY_DOCUMENTS + "/" + VAULT_FOLDER + "/";
                    final String relativeNoSlash = Environment.DIRECTORY_DOCUMENTS + "/" + VAULT_FOLDER;
                    final Uri collection = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    final String selection = MediaStore.MediaColumns.DISPLAY_NAME + " = ? AND ("
                            + MediaStore.MediaColumns.RELATIVE_PATH + " = ? OR "
                            + MediaStore.MediaColumns.RELATIVE_PATH + " = ?)";
                    final List<Uri> targets = new ArrayList<>();
                    try (Cursor cursor = resolver.query(
                            collection,
                            new String[] { MediaStore.MediaColumns._ID },
                            selection,
                            new String[] { name, relativePath, relativeNoSlash },
                            null)) {
                        if (cursor != null) {
                            final int idIdx = cursor.getColumnIndex(MediaStore.MediaColumns._ID);
                            while (cursor.moveToNext()) {
                                if (idIdx < 0 || cursor.isNull(idIdx)) continue;
                                targets.add(ContentUris.withAppendedId(collection, cursor.getLong(idIdx)));
                            }
                        }
                    }
                    int deleted = 0;
                    for (Uri uri : targets) {
                        deleted += resolver.delete(uri, null, null);
                    }
                    if (deleted <= 0) {
                        return errorJson("File non trovato o già eliminato.");
                    }
                    return "{\"ok\":true}";
                }
                if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                        != PackageManager.PERMISSION_GRANTED) {
                    return errorJson("Consenti l'accesso ad Archiviazione per gestire i backup automatici.");
                }
                final File dir = new File(
                        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
                        VAULT_FOLDER);
                final File target = new File(dir, name);
                if (!target.exists() || !target.isFile()) {
                    return errorJson("File non trovato o già eliminato.");
                }
                final File canonicalDir = dir.getCanonicalFile();
                final File canonicalTarget = target.getCanonicalFile();
                if (canonicalTarget.getParentFile() == null
                        || !canonicalTarget.getParentFile().equals(canonicalDir)) {
                    return errorJson("Percorso non consentito.");
                }
                if (!canonicalTarget.delete()) {
                    return errorJson("Impossibile eliminare il file.");
                }
                return "{\"ok\":true}";
            } catch (Exception e) {
                final String msg = e.getMessage();
                return errorJson(msg != null && !msg.trim().isEmpty()
                        ? msg
                        : "Impossibile eliminare il file.");
            }
        }

        // ADR-053: informazioni versione corrente per l'updater GitHub Releases.
        @JavascriptInterface
        public String getAppVersion() {
            try {
                final PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                final long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                        ? info.getLongVersionCode()
                        : info.versionCode;
                final JSONObject json = new JSONObject();
                json.put("versionCode", code);
                json.put("versionName", info.versionName != null ? info.versionName : "0.0");
                json.put("packageName", getPackageName());
                return json.toString();
            } catch (Exception e) {
                return "{\"versionCode\":0,\"versionName\":\"0.0\",\"packageName\":\"com.sentinelwealth.app\"}";
            }
        }

        @JavascriptInterface
        public String startUpdateCheck(final String url) {
            if (!isAllowedReleaseUrl(url)) {
                return errorJson("URL aggiornamento non consentito.");
            }
            if ("checking".equals(checkState)) {
                return "{\"ok\":true}";
            }
            checkState = "checking";
            checkBody = "";
            checkError = "";
            new Thread(() -> {
                HttpURLConnection conn = null;
                try {
                    conn = openHttpsWithRedirects(url, 15000);
                    final int code = conn.getResponseCode();
                    if (code < 200 || code >= 300) {
                        checkError = "Impossibile leggere gli aggiornamenti (HTTP " + code + ").";
                        checkState = "error";
                        return;
                    }
                    final StringBuilder sb = new StringBuilder();
                    try (BufferedReader reader = new BufferedReader(
                            new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = reader.readLine()) != null) {
                            sb.append(line).append('\n');
                            if (sb.length() > 128 * 1024) {
                                checkError = "Manifest aggiornamento troppo grande.";
                                checkState = "error";
                                return;
                            }
                        }
                    }
                    checkBody = sb.toString();
                    checkState = "done";
                } catch (Exception e) {
                    final String msg = e.getMessage();
                    checkError = msg != null && !msg.trim().isEmpty()
                            ? "Errore di rete: " + msg
                            : "Nessuna connessione per controllare gli aggiornamenti.";
                    checkState = "error";
                } finally {
                    if (conn != null) conn.disconnect();
                }
            }, "sentinel-update-check").start();
            return "{\"ok\":true}";
        }

        @JavascriptInterface
        public String getUpdateCheckStatus() {
            try {
                final JSONObject json = new JSONObject();
                json.put("state", checkState);
                if ("done".equals(checkState)) {
                    json.put("ok", true);
                    json.put("body", checkBody);
                } else if ("error".equals(checkState)) {
                    json.put("ok", false);
                    json.put("error", checkError);
                }
                return json.toString();
            } catch (Exception e) {
                return "{\"state\":\"error\",\"ok\":false,\"error\":\"Stato controllo non disponibile.\"}";
            }
        }

        @JavascriptInterface
        public String fetchUpdateManifest(String url) {
            if (!isAllowedReleaseUrl(url)) {
                return errorJson("URL aggiornamento non consentito.");
            }
            HttpURLConnection conn = null;
            try {
                conn = openHttpsWithRedirects(url, 15000);
                final int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    return errorJson("Impossibile leggere gli aggiornamenti (HTTP " + code + ").");
                }
                final StringBuilder sb = new StringBuilder();
                try (BufferedReader reader = new BufferedReader(
                        new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null) {
                        sb.append(line).append('\n');
                        if (sb.length() > 128 * 1024) {
                            return errorJson("Manifest aggiornamento troppo grande.");
                        }
                    }
                }
                final JSONObject json = new JSONObject();
                json.put("ok", true);
                json.put("body", sb.toString());
                return json.toString();
            } catch (Exception e) {
                final String msg = e.getMessage();
                return errorJson(msg != null && !msg.trim().isEmpty()
                        ? "Errore di rete: " + msg
                        : "Nessuna connessione per controllare gli aggiornamenti.");
            } finally {
                if (conn != null) conn.disconnect();
            }
        }

        @JavascriptInterface
        public String startUpdateDownload(
                final String apkUrl,
                final String expectedSha256,
                final double expectedSizeDouble,
                final int expectedVersionCode) {
            if (!isAllowedReleaseUrl(apkUrl) || !apkUrl.endsWith(".apk")) {
                return errorJson("URL APK non consentito.");
            }
            if ("downloading".equals(updateState) || "verifying".equals(updateState)) {
                return errorJson("Download già in corso.");
            }
            final long expectedSize = Math.round(expectedSizeDouble);
            final String targetSha = expectedSha256 == null ? "" : expectedSha256.trim().toLowerCase(Locale.ROOT);
            updateState = "downloading";
            updateProgress = 0;
            updateDownloadedBytes = 0L;
            updateTotalBytes = Math.max(0L, expectedSize);
            updateError = "";
            readyUpdateFile = null;

            new Thread(() -> downloadAndVerifyUpdate(apkUrl, targetSha, expectedSize, expectedVersionCode),
                    "sentinel-updater").start();
            return "{\"ok\":true}";
        }

        @JavascriptInterface
        public String getUpdateStatus() {
            try {
                final JSONObject json = new JSONObject();
                json.put("state", updateState);
                json.put("progress", updateProgress);
                json.put("downloadedBytes", updateDownloadedBytes);
                json.put("totalBytes", updateTotalBytes);
                if (updateError != null && !updateError.isEmpty()) {
                    json.put("error", updateError);
                }
                return json.toString();
            } catch (Exception e) {
                return "{\"state\":\"error\",\"progress\":0,\"downloadedBytes\":0,\"totalBytes\":0,\"error\":\"Stato non disponibile.\"}";
            }
        }

        @JavascriptInterface
        public boolean canInstallPackages() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                return getPackageManager().canRequestPackageInstalls();
            }
            return true;
        }

        @JavascriptInterface
        public void openInstallPermissionSettings() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
            runOnUiThread(() -> {
                try {
                    final Intent intent = new Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + getPackageName()));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception ignored) {
                    // Fallback silenzioso se la schermata di sistema non è disponibile
                }
            });
        }

        @JavascriptInterface
        public String installDownloadedUpdate() {
            final File apk = readyUpdateFile;
            if (apk == null || !apk.exists()) {
                return errorJson("Nessun aggiornamento verificato pronto per l'installazione.");
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !getPackageManager().canRequestPackageInstalls()) {
                return errorJson("Consenti l'installazione da questa app prima di procedere.");
            }
            try {
                final Uri uri = FileProvider.getUriForFile(
                        MainActivity.this,
                        getPackageName() + ".fileprovider",
                        apk);
                final Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                runOnUiThread(() -> startActivity(intent));
                return "{\"ok\":true}";
            } catch (Exception e) {
                final String msg = e.getMessage();
                return errorJson(msg != null && !msg.trim().isEmpty()
                        ? msg
                        : "Impossibile avviare l'installer Android.");
            }
        }
    }

    private HttpURLConnection openHttpsWithRedirects(String startUrl, int timeoutMs) throws IOException {
        String current = startUrl;
        for (int i = 0; i < 6; i++) {
            final URL u = new URL(current);
            if (!"https".equalsIgnoreCase(u.getProtocol())) {
                throw new IOException("Solo connessioni HTTPS consentite.");
            }
            final HttpURLConnection conn = (HttpURLConnection) u.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(timeoutMs);
            conn.setReadTimeout(timeoutMs);
            conn.setRequestProperty("User-Agent", "SentinelWealth-Android-Updater");
            final int status = conn.getResponseCode();
            if (status == HttpURLConnection.HTTP_MOVED_PERM
                    || status == HttpURLConnection.HTTP_MOVED_TEMP
                    || status == HttpURLConnection.HTTP_SEE_OTHER
                    || status == 307
                    || status == 308) {
                final String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.trim().isEmpty()) {
                    throw new IOException("Redirect vuoto.");
                }
                current = new URL(u, location).toString();
                continue;
            }
            return conn;
        }
        throw new IOException("Troppi redirect durante il download.");
    }

    private void downloadAndVerifyUpdate(
            String apkUrl,
            String expectedSha256,
            long expectedSize,
            int expectedVersionCode) {
        final File dir = new File(getCacheDir(), UPDATES_DIR);
        if (!dir.exists() && !dir.mkdirs()) {
            failUpdate("Impossibile creare la cartella temporanea per l'aggiornamento.");
            return;
        }
        final File dest = new File(dir, UPDATE_APK_NAME);
        if (dest.exists()) dest.delete();

        HttpURLConnection conn = null;
        try {
            conn = openHttpsWithRedirects(apkUrl, 25000);
            final int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                failUpdate("Download non riuscito (HTTP " + code + ").");
                return;
            }
            final long contentLen = conn.getContentLengthLong();
            final long total = contentLen > 0 ? contentLen : expectedSize;
            updateTotalBytes = Math.max(0L, total);

            final MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long written = 0L;
            final byte[] buf = new byte[16 * 1024];
            try (InputStream in = conn.getInputStream();
                 FileOutputStream out = new FileOutputStream(dest)) {
                int read;
                while ((read = in.read(buf)) != -1) {
                    out.write(buf, 0, read);
                    digest.update(buf, 0, read);
                    written += read;
                    updateDownloadedBytes = written;
                    if (total > 0) {
                        updateProgress = (int) Math.min(99L, (written * 100L) / total);
                    }
                }
                out.flush();
            }

            updateState = "verifying";
            updateProgress = 100;

            if (expectedSize > 0 && written != expectedSize) {
                dest.delete();
                failUpdate("Dimensione dell'APK diversa dal manifest.");
                return;
            }

            final String actualSha = bytesToHex(digest.digest());
            if (!actualSha.equals(expectedSha256)) {
                dest.delete();
                failUpdate("Verifica SHA-256 fallita: file corrotto o non valido.");
                return;
            }

            // Verifica pacchetto, versione e firma APK
            final PackageManager pm = getPackageManager();
            final int archiveFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? PackageManager.GET_SIGNING_CERTIFICATES
                    : PackageManager.GET_SIGNATURES;
            final PackageInfo archiveInfo = pm.getPackageArchiveInfo(dest.getAbsolutePath(), archiveFlags);
            if (archiveInfo == null) {
                dest.delete();
                failUpdate("Impossibile leggere il pacchetto APK scaricato.");
                return;
            }
            if (!getPackageName().equals(archiveInfo.packageName)) {
                dest.delete();
                failUpdate("Pacchetto APK non corrispondente all'app.");
                return;
            }
            final long archiveCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? archiveInfo.getLongVersionCode()
                    : archiveInfo.versionCode;
            final PackageInfo installedInfo = pm.getPackageInfo(getPackageName(), archiveFlags);
            final long installedCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? installedInfo.getLongVersionCode()
                    : installedInfo.versionCode;
            if (archiveCode <= installedCode || (expectedVersionCode > 0 && archiveCode != expectedVersionCode)) {
                dest.delete();
                failUpdate("La versione dell'APK non è più recente di quella installata.");
                return;
            }

            final Set<String> archiveSigs = getSigningCertDigests(archiveInfo);
            final Set<String> installedSigs = getSigningCertDigests(installedInfo);
            if (archiveSigs.isEmpty() || !archiveSigs.contains(EXPECTED_CERT_SHA256)
                    || !installedSigs.equals(archiveSigs)) {
                dest.delete();
                failUpdate("Firma dell'APK non valida o diversa da quella installata.");
                return;
            }

            readyUpdateFile = dest;
            updateState = "ready";
            updateError = "";
        } catch (Exception e) {
            if (dest.exists()) dest.delete();
            final String msg = e.getMessage();
            failUpdate(msg != null && !msg.trim().isEmpty() ? msg : "Download o verifica non riusciti.");
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void failUpdate(String message) {
        readyUpdateFile = null;
        updateState = "error";
        updateError = message;
    }

    private static Set<String> getSigningCertDigests(PackageInfo info) throws Exception {
        final Set<String> out = new HashSet<>();
        Signature[] sigs = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && info.signingInfo != null) {
            sigs = info.signingInfo.hasMultipleSigners()
                    ? info.signingInfo.getApkContentsSigners()
                    : info.signingInfo.getSigningCertificateHistory();
        } else {
            sigs = info.signatures;
        }
        if (sigs == null) return out;
        final MessageDigest md = MessageDigest.getInstance("SHA-256");
        for (Signature sig : sigs) {
            md.reset();
            out.add(bytesToHex(md.digest(sig.toByteArray())));
        }
        return out;
    }

    private static String bytesToHex(byte[] data) {
        final char[] hex = "0123456789abcdef".toCharArray();
        final char[] out = new char[data.length * 2];
        for (int i = 0; i < data.length; i++) {
            final int v = data[i] & 0xFF;
            out[i * 2] = hex[v >>> 4];
            out[i * 2 + 1] = hex[v & 0x0F];
        }
        return new String(out);
    }

    private String saveWithMediaStore(String filename, byte[] bytes, String mime) throws Exception {
        final ContentResolver resolver = getContentResolver();
        final String relativePath = Environment.DIRECTORY_DOCUMENTS + "/" + VAULT_FOLDER + "/";
        final ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
        values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);

        final Uri collection = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        final Uri item = resolver.insert(collection, values);
        if (item == null) {
            return errorJson("Impossibile creare il file nella cartella Documenti.");
        }

        try (OutputStream out = resolver.openOutputStream(item, "w")) {
            if (out == null) {
                throw new IOException("Canale di scrittura non disponibile.");
            }
            out.write(bytes);
            out.flush();
        } catch (Exception e) {
            try {
                resolver.delete(item, null, null);
            } catch (Exception ignored) {
                // entry pending già rimossa o non eliminabile
            }
            final String msg = e.getMessage();
            return errorJson(msg != null && !msg.trim().isEmpty() ? msg : "Scrittura del file non riuscita.");
        }

        final ContentValues done = new ContentValues();
        done.put(MediaStore.MediaColumns.IS_PENDING, 0);
        try {
            final int published = resolver.update(item, done, null, null);
            if (published <= 0) {
                try {
                    resolver.delete(item, null, null);
                } catch (Exception ignored) {
                    // entry pending già rimossa o non eliminabile
                }
                return errorJson("Impossibile finalizzare il file nella cartella Documenti.");
            }
        } catch (Exception e) {
            try {
                resolver.delete(item, null, null);
            } catch (Exception ignored) {
                // entry pending già rimossa o non eliminabile
            }
            final String msg = e.getMessage();
            return errorJson(msg != null && !msg.trim().isEmpty() ? msg : "Scrittura del file non riuscita.");
        }

        String displayName = filename;
        String savedRelativePath = relativePath;
        long savedSize = bytes.length;
        try (Cursor cursor = resolver.query(
                item,
                new String[] {
                        MediaStore.MediaColumns.DISPLAY_NAME,
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        MediaStore.MediaColumns.SIZE,
                },
                null,
                null,
                null)) {
            if (cursor != null && cursor.moveToFirst()) {
                final int nameIdx = cursor.getColumnIndex(MediaStore.MediaColumns.DISPLAY_NAME);
                final int pathIdx = cursor.getColumnIndex(MediaStore.MediaColumns.RELATIVE_PATH);
                final int sizeIdx = cursor.getColumnIndex(MediaStore.MediaColumns.SIZE);
                if (nameIdx >= 0 && !cursor.isNull(nameIdx)) {
                    final String queriedName = cursor.getString(nameIdx);
                    if (queriedName != null && !queriedName.trim().isEmpty()) displayName = queriedName;
                }
                if (pathIdx >= 0 && !cursor.isNull(pathIdx)) {
                    final String queriedPath = cursor.getString(pathIdx);
                    if (queriedPath != null && !queriedPath.trim().isEmpty()) savedRelativePath = queriedPath;
                }
                if (sizeIdx >= 0 && !cursor.isNull(sizeIdx) && cursor.getLong(sizeIdx) > 0) {
                    savedSize = cursor.getLong(sizeIdx);
                }
            }
        } catch (Exception ignored) {
            // La query è solo di conferma: in caso di errore restano i dati noti.
        }
        return successJson(item.toString(), displayName, savedRelativePath, savedSize);
    }

    private String saveLegacy(String filename, byte[] bytes, String mime) throws Exception {
        if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            return errorJson("Permesso di scrittura su Documenti non concesso. Usa «Condividi file» per salvare il backup.");
        }
        final File dir = new File(
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
                VAULT_FOLDER);
        if (!dir.exists() && !dir.mkdirs()) {
            return errorJson("Impossibile creare la cartella Documenti/" + VAULT_FOLDER + ".");
        }
        final File outFile = new File(dir, filename);
        try (FileOutputStream out = new FileOutputStream(outFile)) {
            out.write(bytes);
            out.flush();
        }
        MediaScannerConnection.scanFile(this, new String[] { outFile.getAbsolutePath() }, new String[] { mime }, null);
        return successJson(
                Uri.fromFile(outFile).toString(),
                outFile.getName(),
                Environment.DIRECTORY_DOCUMENTS + "/" + VAULT_FOLDER + "/",
                outFile.length());
    }

    private static boolean isAutoBackupFilename(String name) {
        if (name == null) return false;
        return name.matches("^sentinel-wealth-auto-\\d{4}-\\d{2}-\\d{2}_\\d{6}( \\(\\d+\\))?\\.vault$")
                || name.matches("^sentinel-investimenti-auto-\\d{4}-\\d{2}-\\d{2}_\\d{6}( \\(\\d+\\))?\\.json$");
    }

    private static String sanitizeFilename(String filename) {
        if (filename == null) return "sentinel-wealth-export.vault";
        final String cleaned = filename
                .replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_")
                .trim();
        if (cleaned.isEmpty() || cleaned.equals(".") || cleaned.equals("..")) {
            return "sentinel-wealth-export.vault";
        }
        if (cleaned.length() > 120) {
            final int dot = cleaned.lastIndexOf('.');
            final String ext = dot > 0 && cleaned.length() - dot <= 12 ? cleaned.substring(dot) : "";
            return cleaned.substring(0, 120 - ext.length()) + ext;
        }
        return cleaned;
    }

    private static String successJson(String uri, String displayName, String relativePath, long size) {
        try {
            final JSONObject json = new JSONObject();
            json.put("ok", true);
            json.put("uri", uri);
            json.put("displayName", displayName);
            json.put("relativePath", relativePath);
            json.put("size", size);
            return json.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"Risposta non valida.\"}";
        }
    }

    private static String errorJson(String message) {
        try {
            final JSONObject json = new JSONObject();
            json.put("ok", false);
            json.put("error", message);
            return json.toString();
        } catch (Exception e) {
            return String.format(
                    Locale.ROOT,
                    "{\"ok\":false,\"error\":\"%s\"}",
                    (message == null ? "Salvataggio non riuscito." : message).replace("\\", "\\\\").replace("\"", "\\\""));
        }
    }
}
