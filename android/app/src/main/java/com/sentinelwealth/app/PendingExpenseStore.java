package com.sentinelwealth.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Coda locale persistente unidirezionale per le spese rapide inserite dal widget
 * (funziona anche con Master Password attiva / caveau bloccato).
 */
public final class PendingExpenseStore {

    private static final String PREFS_NAME = "sentinel_pending_queue";
    private static final String KEY_ITEMS = "items";

    private PendingExpenseStore() {}

    public static synchronized JSONArray readAll(Context context) {
        final SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        final String raw = prefs.getString(KEY_ITEMS, "[]");
        try {
            return new JSONArray(raw == null ? "[]" : raw);
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    public static synchronized int count(Context context) {
        return readAll(context).length();
    }

    public static synchronized String readAllJson(Context context) {
        return readAll(context).toString();
    }

    public static synchronized boolean append(
            Context context,
            long amountCents,
            String payee,
            String note,
            String isoDate,
            String createdAtIso) {
        if (amountCents <= 0L) return false;
        try {
            final JSONArray arr = readAll(context);
            final JSONObject item = new JSONObject();
            item.put("id", UUID.randomUUID().toString());
            item.put("amountCents", amountCents);
            item.put("payee", payee == null ? "" : payee.trim());
            item.put("note", note == null ? "" : note.trim());
            item.put("date", isoDate == null ? "" : isoDate.trim());
            item.put("createdAt", createdAtIso == null ? "" : createdAtIso.trim());
            arr.put(item);

            final SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_ITEMS, arr.toString()).commit();
            refreshWidgets(context);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static synchronized void acknowledge(Context context, String idsJson) {
        if (idsJson == null || idsJson.trim().isEmpty()) return;
        try {
            final JSONArray idsArr = new JSONArray(idsJson);
            if (idsArr.length() == 0) return;
            final Set<String> toRemove = new HashSet<>();
            for (int i = 0; i < idsArr.length(); i++) {
                final String id = idsArr.optString(i, "").trim();
                if (!id.isEmpty()) toRemove.add(id);
            }
            if (toRemove.isEmpty()) return;

            final JSONArray current = readAll(context);
            final JSONArray remaining = new JSONArray();
            for (int i = 0; i < current.length(); i++) {
                final JSONObject obj = current.optJSONObject(i);
                if (obj == null) continue;
                final String id = obj.optString("id", "").trim();
                if (!toRemove.contains(id)) {
                    remaining.put(obj);
                }
            }

            final SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_ITEMS, remaining.toString()).commit();
            refreshWidgets(context);
        } catch (Exception ignored) {
            // Non fatale: l'importazione lato app è idempotente via ID deterministico.
        }
    }

    public static void refreshWidgets(Context context) {
        try {
            final AppWidgetManager manager = AppWidgetManager.getInstance(context);
            final ComponentName cn = new ComponentName(context, QuickExpenseWidgetProvider.class);
            final int[] ids = manager.getAppWidgetIds(cn);
            if (ids != null && ids.length > 0) {
                QuickExpenseWidgetProvider.updateAll(context, manager, ids);
            }
        } catch (Exception ignored) {
            // Ignora se nessun widget è presente sulla home.
        }
    }
}
