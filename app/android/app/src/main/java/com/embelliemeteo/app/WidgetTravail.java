package com.embelliemeteo.app;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.util.Calendar;
import java.util.concurrent.TimeUnit;

/**
 * Météo du widget relue toutes les 15 min environ (1/1/2027, Raph), le minimum d'Android ; le téléphone peut décaler pour économiser la batterie.
 * Existe seulement tant qu'un widget est posé. La nuit (0 h à 6 h), une lecture sur deux suffit.
 * Le rythme de 30 min de widget_meteo_info.xml reste en secours.
 */
public class WidgetTravail extends Worker {

    static final String NOM = "embellie-widget-15min";
    private static final long NUIT = 25 * 60_000L;

    public WidgetTravail(@NonNull Context c, @NonNull WorkerParameters p) {
        super(c, p);
    }

    /** à appeler dès qu'un widget est posé ou mis à jour : sans effet si c'est déjà programmé */
    static void programme(Context c) {
        try {
            PeriodicWorkRequest r = new PeriodicWorkRequest.Builder(WidgetTravail.class, 15, TimeUnit.MINUTES)
                .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build();
            WorkManager.getInstance(c.getApplicationContext()).enqueueUniquePeriodicWork(NOM, ExistingPeriodicWorkPolicy.KEEP, r);
        } catch (Throwable e) {}
    }

    static void arrete(Context c) {
        try {
            WorkManager.getInstance(c.getApplicationContext()).cancelUniqueWork(NOM);
        } catch (Throwable e) {}
    }

    /** la nuit, on saute la lecture si la précédente a moins de 25 min */
    static boolean saute(int heure, long depuis) {
        return heure < 6 && depuis >= 0 && depuis < NUIT;
    }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        try {
            if (WidgetMeteo.nombre(c) == 0) {
                arrete(c);
                return Result.success();
            }
            long depuis = System.currentTimeMillis() - WidgetMeteo.prefs(c).getLong("quand", 0);
            if (saute(Calendar.getInstance().get(Calendar.HOUR_OF_DAY), depuis)) return Result.success();
            WidgetMeteo.charge(c, false);
            WidgetMeteo.dessine(c); // même sans nouvelle réponse : l'heure et le jour affichés restent justes
        } catch (Throwable e) {}
        return Result.success();
    }
}
