package com.embelliemeteo.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapRegionDecoder;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONObject;

/**
 * La carte de pluie des widgets (1/1/2027, Raph) : un fond de relief fixe (res/raw/widget_relief.webp, et widget_traits.webp pour les frontières et les
 * départements, mêmes couleurs que la carte du site), et par-dessus la dernière image du radar, en petites tuiles transparentes déjà coloriées
 * (d/w/radar.json et d/w/MM_c_l.webp, fabriquées par outils/widget_carte.py). Le téléphone ne lit que l'index et les tuiles autour de la ville
 * où il tombe quelque chose : quelques dizaines de ko au plus, presque rien par temps sec.
 */
final class CarteRadar {

    static final String BASE = "https://donnees.embelliemeteo.com/d/w/";
    /** emprise de la carte : longitude et latitude du coin haut gauche ; la largeur (24°) est celle du fond livré avec l'appli */
    private static final double LON0 = -12.6, LAT0 = 51.5, EMP = 24;
    /** largeur de la vue : 800 points de l'image (environ 400 km) pour un widget de 328 dp ; la ville un peu sous le milieu */
    private static final double VUE = 800.0 / 3750 / 328, VILLE_Y = 0.55;
    private static final long ECART = 4 * 60_000L;
    /** au-delà, l'image du radar n'a plus de sens : le fond seul, et on le dit */
    private static final long VIEUX = 75 * 60_000L;

    static final class Rendu {

        Bitmap image;
        String titre;
    }

    /* ----- où est la ville, que voit-on ----- */

    private static double merc(double la) {
        return Math.toDegrees(Math.log(Math.tan(Math.PI / 4 + Math.toRadians(la) / 2)));
    }

    /** partie de la carte montrée (parts de 0 à 1 de l'image entière) pour un widget de l x h dp */
    static RectF vue(double la, double lo, float l, float h) {
        double x = (lo - LON0) / EMP, y = (merc(LAT0) - merc(la)) / (EMP * .625);
        double w = Math.min(.9, VUE * l), t = Math.min(.9, w * h / l * 1.6);
        double g = Math.max(0, Math.min(1 - w, x - w / 2)), b = Math.max(0, Math.min(1 - t, y - t * VILLE_Y));
        return new RectF((float) g, (float) b, (float) (g + w), (float) (b + t));
    }

    /* ----- lecture ----- */

    private static byte[] lit(String u, int max) {
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL(u).openConnection();
            h.setConnectTimeout(4000);
            h.setReadTimeout(5000);
            h.setRequestProperty("User-Agent", "EmbellieWidget/2 (Android; " + BuildConfig.VERSION_NAME + ")");
            if (h.getResponseCode() != 200) return null;
            try (InputStream in = h.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] b = new byte[8192];
                int n;
                while ((n = in.read(b)) > 0) {
                    out.write(b, 0, n);
                    if (out.size() > max) return null;
                }
                return out.toByteArray();
            }
        } catch (Throwable e) {
            return null;
        } finally {
            if (h != null) try {
                h.disconnect();
            } catch (Throwable e) {}
        }
    }

    static File dossier(Context c) {
        File d = new File(c.getCacheDir(), "widget-carte");
        d.mkdirs();
        return d;
    }

    static JSONObject index(Context c) {
        try {
            String s = WidgetMeteo.prefs(c).getString("radar", null);
            return s == null ? null : new JSONObject(s);
        } catch (Throwable e) {
            return null;
        }
    }

    private static long instant(JSONObject o) {
        try {
            String t = o.getString("t"); // 2027-01-01T07:30Z
            java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm'Z'", java.util.Locale.US);
            f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
            return f.parse(t).getTime();
        } catch (Throwable e) {
            return 0;
        }
    }

    private static String nom(JSONObject o, String k) {
        return (o.optString("t") + "_" + k).replaceAll("[^0-9A-Za-z_]", "") + ".webp";
    }

    /** tuiles « c_l » de l'index où il tombe quelque chose, dans la vue */
    private static List<String> tuiles(JSONObject o, RectF v) {
        List<String> r = new ArrayList<>();
        JSONObject p = o.optJSONObject("p");
        int C = o.optInt("c"), L = o.optInt("l");
        if (p == null || C < 1 || L < 1 || C > 40 || L > 40) return r;
        for (int l = (int) (v.top * L); l <= Math.min(L - 1, (int) (v.bottom * L)); l++) for (int k = (int) (v.left * C); k <= Math.min(C - 1, (int) (v.right * C)); k++) if (
            p.has(k + "_" + l)
        ) r.add(k + "_" + l);
        return r;
    }

    /** lit l'index du radar et les tuiles nécessaires aux vues données ; vrai si quelque chose a changé */
    static synchronized boolean charge(Context c, List<RectF> vues, boolean force) {
        if (vues.isEmpty()) return false;
        SharedPreferences p = WidgetMeteo.prefs(c);
        long t = System.currentTimeMillis();
        boolean change = false;
        JSONObject o = index(c);
        if (force || o == null || Math.abs(t - p.getLong("radarEssai", 0)) >= ECART) {
            p.edit().putLong("radarEssai", t).apply();
            byte[] b = lit(BASE + "radar.json?t=" + t / 60_000L, 65536);
            try {
                JSONObject n = b == null ? null : new JSONObject(new String(b, "UTF-8"));
                if (n != null && instant(n) > 0 && Math.abs(n.optDouble("emp", 0) - EMP) < 1e-6 && n.optString("m").matches("\\d\\d")) {
                    change = o == null || !n.optString("t").equals(o.optString("t"));
                    // les tuiles d'abord : la carte ne montre jamais une nouvelle heure avec un trou
                    if (change && !telecharge(c, n, vues)) return false;
                    p.edit().putString("radar", n.toString()).apply();
                    o = n;
                }
            } catch (Throwable e) {
                change = false;
            }
        }
        if (o == null) return false;
        if (!change && manque(c, o, vues) && telecharge(c, o, vues)) change = true; // widget posé depuis, ou cache vidé par le téléphone
        try {
            String d = nom(o, "");
            d = d.substring(0, d.length() - 5);
            File[] F = dossier(c).listFiles();
            if (F != null) for (File f : F) if (!f.getName().startsWith(d)) f.delete();
        } catch (Throwable e) {}
        return change;
    }

    private static Set<String> besoins(JSONObject o, List<RectF> vues) {
        Set<String> s = new HashSet<>();
        for (RectF v : vues) s.addAll(tuiles(o, v));
        return s;
    }

    private static boolean manque(Context c, JSONObject o, List<RectF> vues) {
        for (String k : besoins(o, vues)) if (!new File(dossier(c), nom(o, k)).exists()) return true;
        return false;
    }

    private static boolean telecharge(Context c, JSONObject o, List<RectF> vues) {
        // les noms des tuiles reviennent toutes les heures : au-delà de 50 min, ce ne serait plus la bonne image
        boolean vieux = System.currentTimeMillis() - instant(o) > 50 * 60_000L;
        for (String k : besoins(o, vues)) {
            File f = new File(dossier(c), nom(o, k));
            if (f.exists()) continue;
            if (vieux) return false;
            byte[] b = lit(BASE + o.optString("m") + "_" + k + ".webp?t=" + o.optString("t").replaceAll("\\D", ""), 400_000);
            if (b == null) return false;
            File tmp = new File(dossier(c), f.getName() + ".tmp");
            try (FileOutputStream s = new FileOutputStream(tmp)) {
                s.write(b);
            } catch (Throwable e) {
                return false;
            }
            if (!tmp.renameTo(f)) return false;
        }
        return true;
    }

    /* ----- dessin ----- */

    /** une partie (en parts de 0 à 1) d'une grande image de l'appli, sans la décoder en entier */
    private static void pose(Context c, Canvas k, int res, RectF v, int W, int H, Paint p) throws Exception {
        try (InputStream in = c.getResources().openRawResource(res)) {
            BitmapRegionDecoder d = BitmapRegionDecoder.newInstance(in, false);
            int w = d.getWidth(), h = d.getHeight();
            Rect r = new Rect(Math.max(0, (int) Math.floor(v.left * w) - 1), Math.max(0, (int) Math.floor(v.top * h) - 1), Math.min(w, (int) Math.ceil(v.right * w) + 1), Math.min(h, (int) Math.ceil(v.bottom * h) + 1));
            Bitmap b = d.decodeRegion(r, null);
            d.recycle();
            float sx = W / (v.width() * w), sy = H / (v.height() * h);
            k.drawBitmap(b, null, new RectF((r.left - v.left * w) * sx, (r.top - v.top * h) * sy, (r.right - v.left * w) * sx, (r.bottom - v.top * h) * sy), p);
            b.recycle();
        }
    }

    /**
     * La carte pour un widget de l x h dp : image aux coins arrondis et titre (« Pluie et neige à 7 h 30 », « Pas de pluie à 7 h 30 »).
     * o : index du radar (null : pas encore lu) ; maintenant : pour écarter une image trop vieille.
     */
    static Rendu dessine(Context c, JSONObject o, File dossier, double la, double lo, String ville, float l, float h, float rayon, long maintenant) {
        Rendu r = new Rendu();
        float e = Math.min(c.getResources().getDisplayMetrics().density, 1080f / l);
        int W = Math.max(1, Math.round(l * e)), H = Math.max(1, Math.round(h * e));
        RectF v = vue(la, lo, l, h);
        Bitmap b = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        Canvas k = new Canvas(b);
        Paint p = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
        k.drawColor(0xFF0A1A24);
        try {
            pose(c, k, R.raw.widget_relief, v, W, H, p);
        } catch (Throwable x) {}
        long t = o == null ? 0 : instant(o);
        boolean bon = t > 0 && maintenant - t <= VIEUX && t - maintenant < 15 * 60_000L;
        int pluie = 0, neige = 0;
        boolean trou = false;
        if (bon) {
            int C = o.optInt("c"), L = o.optInt("l"), w = o.optInt("w"), ht = o.optInt("h");
            for (String n : tuiles(o, v)) {
                Bitmap u = BitmapFactory.decodeFile(new File(dossier, nom(o, n)).getPath());
                if (u == null) {
                    trou = true;
                    continue;
                }
                int i = Integer.parseInt(n.substring(0, n.indexOf('_'))), j = Integer.parseInt(n.substring(n.indexOf('_') + 1));
                float x0 = (float) (w * i / C) / w, x1 = (float) (w * (i + 1) / C) / w, y0 = (float) (ht * j / L) / ht, y1 = (float) (ht * (j + 1) / L) / ht;
                // bords au pixel entier : pas de fine ligne entre deux tuiles voisines
                k.drawBitmap(u, null, new Rect(Math.round((x0 - v.left) / v.width() * W), Math.round((y0 - v.top) / v.height() * H), Math.round((x1 - v.left) / v.width() * W), Math.round((y1 - v.top) / v.height() * H)), p);
                // ce qui tombe vraiment dans la vue, pour le titre : la neige est rose (plus de rouge que de vert, et plus de bleu que de vert)
                for (int a = 0; a < 48; a++) for (int m = 0; m < 32; m++) {
                    float fx = (v.left + v.width() * (a + .5f) / 48 - x0) / (x1 - x0), fy = (v.top + v.height() * (m + .5f) / 32 - y0) / (y1 - y0);
                    if (fx < 0 || fx >= 1 || fy < 0 || fy >= 1) continue;
                    int q = u.getPixel((int) (fx * u.getWidth()), (int) (fy * u.getHeight()));
                    if (Color.alpha(q) < 128) continue;
                    if (Color.red(q) > Color.green(q) && Color.blue(q) > Color.green(q) + 8) neige++; else pluie++;
                }
                u.recycle();
            }
        }
        try {
            pose(c, k, R.raw.widget_traits, v, W, H, p);
        } catch (Throwable x) {}
        // la ville : un point blanc et son nom
        float vx = (float) (((lo - LON0) / EMP - v.left) / v.width() * W), vy = (float) (((merc(LAT0) - merc(la)) / (EMP * .625) - v.top) / v.height() * H);
        Paint q = new Paint(Paint.ANTI_ALIAS_FLAG);
        q.setColor(0xFF0A1A24);
        k.drawCircle(vx, vy, 6.5f * e, q);
        q.setColor(Color.WHITE);
        k.drawCircle(vx, vy, 4.5f * e, q);
        q.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        q.setTextSize(14 * e);
        // à droite du point ; nom trop long : centré sous le point, un peu plus petit s'il le faut, coupé en dernier recours
        String s = ville == null ? "" : ville;
        float tx = vx + 10 * e, ty = vy + 5 * e;
        if (q.measureText(s) > W - vx - 18 * e) {
            for (float z = 14; z > 11.5f && q.measureText(s) > W - 20 * e; z -= .5f) q.setTextSize(z * e);
            while (s.length() > 3 && q.measureText(s) > W - 20 * e) s = s.substring(0, s.length() - 2).trim() + "…";
            float n = q.measureText(s);
            tx = Math.max(10 * e, Math.min(W - 10 * e - n, vx - n / 2));
            ty = vy + 20 * e;
        }
        q.setStyle(Paint.Style.STROKE);
        q.setStrokeJoin(Paint.Join.ROUND);
        q.setStrokeWidth(3.5f * e);
        q.setColor(0xD90A1A24);
        k.drawText(s, tx, ty, q);
        q.setStyle(Paint.Style.FILL);
        q.setColor(Color.WHITE);
        k.drawText(s, tx, ty, q);
        // coins arrondis
        Bitmap f = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        Paint z = new Paint(Paint.ANTI_ALIAS_FLAG);
        z.setShader(new BitmapShader(b, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        new Canvas(f).drawRoundRect(new RectF(0, 0, W, H), rayon * e, rayon * e, z);
        b.recycle();
        r.image = f;
        int tot = pluie + neige;
        String quoi = tot < 2 ? "Pas de pluie" : neige > .08 * tot && pluie > .08 * tot ? "Pluie et neige" : neige * 2 > tot ? "Neige" : "Pluie";
        r.titre = !bon || trou ? "Radar indisponible" : quoi + " à " + WidgetMeteo.heure(t);
        return r;
    }

    private CarteRadar() {}
}
