package com.sentinelwealth.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/**
 * Widget home screen 1x1 minimalista: apre direttamente l'app sulla schermata "Nuova spesa".
 */
public class QuickExpenseWidgetProvider extends AppWidgetProvider {

    public static final String EXTRA_QUICK_ACTION = "quick_action";
    public static final String ACTION_EXPENSE = "expense";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int widgetId : appWidgetIds) {
            final RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_quick_expense);

            final Intent intent = new Intent(context, MainActivity.class);
            intent.setAction(Intent.ACTION_VIEW);
            intent.putExtra(EXTRA_QUICK_ACTION, ACTION_EXPENSE);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);

            final PendingIntent pendingIntent = PendingIntent.getActivity(
                    context,
                    2001,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

            views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);
            views.setOnClickPendingIntent(R.id.widget_expense_btn, pendingIntent);

            appWidgetManager.updateAppWidget(widgetId, views);
        }
    }
}
