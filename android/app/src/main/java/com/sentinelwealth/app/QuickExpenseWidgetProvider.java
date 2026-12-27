package com.sentinelwealth.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

/**
 * Widget home screen per inserimento rapido spese in coda locale (funziona anche a caveau bloccato).
 */
public class QuickExpenseWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateAll(context, appWidgetManager, appWidgetIds);
    }

    public static void updateAll(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        final int pendingCount = PendingExpenseStore.count(context);

        for (int widgetId : appWidgetIds) {
            final RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_quick_expense);

            if (pendingCount > 0) {
                final String badge = pendingCount == 1
                        ? "1 in attesa"
                        : pendingCount + " in attesa";
                views.setTextViewText(R.id.widget_pending_badge, badge);
                views.setViewVisibility(R.id.widget_pending_badge, View.VISIBLE);
            } else {
                views.setViewVisibility(R.id.widget_pending_badge, View.GONE);
            }

            final Intent quickIntent = new Intent(context, QuickExpenseActivity.class);
            quickIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            final PendingIntent quickPending = PendingIntent.getActivity(
                    context,
                    1001,
                    quickIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            views.setOnClickPendingIntent(R.id.widget_btn_add_expense, quickPending);

            final Intent openAppIntent = new Intent(context, MainActivity.class);
            openAppIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            final PendingIntent openAppPending = PendingIntent.getActivity(
                    context,
                    1002,
                    openAppIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            views.setOnClickPendingIntent(R.id.widget_btn_open_app, openAppPending);
            views.setOnClickPendingIntent(R.id.widget_header, openAppPending);

            appWidgetManager.updateAppWidget(widgetId, views);
        }
    }
}
