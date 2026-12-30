package fr.cyril.calendrierconges;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.time.LocalDate;

/**
 * Widget « 4 semaines » : congés et rendez-vous à venir, bouton micro et bouton mise à jour.
 * La page écrit la liste dans le fichier widget.json à chaque enregistrement ; le widget n'en garde
 * que les quatre prochaines semaines, ce qui reste juste même si l'appli n'est pas rouverte.
 */
public class WidgetProvider extends AppWidgetProvider {
    static final String FILE = "widget.json";
    static final String ACTION_VOICE = "fr.cyril.calendrierconges.VOICE";
    static final String ACTION_UPDATE = "fr.cyril.calendrierconges.UPDATE";
    private static final int WEEKS = 4;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, views(context));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String a = intent.getAction();
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) refresh(context);
    }

    /** Redessine tous les widgets posés sur l'écran d'accueil. */
    static void refresh(Context context) {
        AppWidgetManager m = AppWidgetManager.getInstance(context);
        if (m == null) return;
        for (int id : m.getAppWidgetIds(new ComponentName(context, WidgetProvider.class)))
            m.updateAppWidget(id, views(context));
    }

    private static RemoteViews views(Context context) {
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget);
        String conges = "Ouvre l’appli une fois pour remplir le widget", rdv = conges;
        try {
            File f = new File(context.getFilesDir(), FILE);
            if (f.exists()) {
                JSONObject data;
                try (InputStream in = new FileInputStream(f)) { data = new JSONObject(MainActivity.read(in)); }
                conges = summary(data.optJSONArray("conges"), "Aucun congé à venir");
                rdv = summary(data.optJSONArray("rdv"), "Aucun rendez-vous à venir");
            }
        } catch (Exception ignored) { }
        v.setTextViewText(R.id.conges_texte, conges);
        v.setTextViewText(R.id.rdv_texte, rdv);
        v.setOnClickPendingIntent(R.id.conges_zone, open(context, null, 1));
        v.setOnClickPendingIntent(R.id.rdv_zone, open(context, null, 1));
        v.setOnClickPendingIntent(R.id.micro, open(context, ACTION_VOICE, 2));
        v.setOnClickPendingIntent(R.id.maj, open(context, ACTION_UPDATE, 3));
        return v;
    }

    /** Éléments qui touchent la période [aujourd'hui, aujourd'hui + 4 semaines[. */
    private static String summary(JSONArray items, String empty) {
        LocalDate today = LocalDate.now();
        String from = today.toString(), to = today.plusDays(7 * WEEKS - 1).toString();
        StringBuilder out = new StringBuilder();
        for (int i = 0; items != null && i < items.length(); i++) {
            JSONObject e = items.optJSONObject(i);
            if (e == null || e.optString("b").compareTo(from) < 0 || e.optString("a").compareTo(to) > 0) continue;
            if (out.length() > 0) out.append("  •  ");
            out.append(e.optString("s"));
        }
        return out.length() == 0 ? empty : out.toString();
    }

    private static PendingIntent open(Context context, String action, int code) {
        Intent i = new Intent(context, MainActivity.class);
        i.setAction(action == null ? Intent.ACTION_MAIN : action);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
