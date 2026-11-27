package com.islamify.prayer;

/** Astronomical prayer time calculation (same algorithm as PrayTimes.org / Aladhan). Works offline. */
final class PrayTimes {
    static final String[] METHOD_NAMES = {
            "Muslim World League",
            "Umm al-Qura, Makkah",
            "Egyptian General Authority",
            "Univ. of Islamic Sciences, Karachi",
            "ISNA (North America)",
            "Dubai",
            "Turkey (Diyanet)"
    };
    // {fajr angle, isha angle, isha minutes after maghrib (0 = use angle)}
    private static final double[][] M = {
            {18, 17, 0}, {18.5, 0, 90}, {19.5, 17.5, 0}, {18, 18, 0}, {15, 15, 0}, {18.2, 18.2, 0}, {18, 17, 0}
    };

    /** Returns local hours for {fajr, sunrise, dhuhr, asr, maghrib, isha}. NaN if not computable. */
    static double[] compute(int y, int mo, int d, double lat, double lng, double tz, int method, boolean hanafi) {
        if (method < 0 || method >= M.length) method = 0;
        double jd = julian(y, mo, d) - lng / (15.0 * 24.0);
        double[] m = M[method];
        double fajr = sunAngleTime(jd, lat, m[0], 5 / 24.0, true);
        double sunrise = sunAngleTime(jd, lat, 0.833, 6 / 24.0, true);
        double dhuhr = midDay(jd, 12 / 24.0);
        double asr = asrTime(jd, lat, hanafi ? 2 : 1, 13 / 24.0);
        double sunset = sunAngleTime(jd, lat, 0.833, 18 / 24.0, false);
        double isha = m[2] > 0 ? 0 : sunAngleTime(jd, lat, m[1], 18 / 24.0, false);
        double adj = tz - lng / 15.0;
        fajr += adj; sunrise += adj; dhuhr += adj; asr += adj; sunset += adj; isha += adj;
        if (m[2] > 0) isha = sunset + m[2] / 60.0;
        return new double[]{fajr, sunrise, dhuhr, asr, sunset, isha};
    }

    private static double julian(int y, int m, int d) {
        if (m <= 2) { y -= 1; m += 12; }
        double a = Math.floor(y / 100.0);
        double b = 2 - a + Math.floor(a / 4.0);
        return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
    }

    /** {declination, equation of time} */
    private static double[] sun(double jd) {
        double D = jd - 2451545.0;
        double g = fixA(357.529 + 0.98560028 * D);
        double q = fixA(280.459 + 0.98564736 * D);
        double L = fixA(q + 1.915 * sin(g) + 0.020 * sin(2 * g));
        double e = 23.439 - 0.00000036 * D;
        double ra = atan2(cos(e) * sin(L), cos(L)) / 15.0;
        double eqt = q / 15.0 - fixH(ra);
        double decl = asin(sin(e) * sin(L));
        return new double[]{decl, eqt};
    }

    private static double midDay(double jd, double t) {
        return fixH(12 - sun(jd + t)[1]);
    }

    private static double sunAngleTime(double jd, double lat, double angle, double t, boolean ccw) {
        double decl = sun(jd + t)[0];
        double noon = midDay(jd, t);
        double v = (-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat));
        if (v < -1 || v > 1) return Double.NaN;
        double T = acos(v) / 15.0;
        return noon + (ccw ? -T : T);
    }

    private static double asrTime(double jd, double lat, double factor, double t) {
        double decl = sun(jd + t)[0];
        double angle = -Math.toDegrees(Math.atan(1.0 / (factor + tan(Math.abs(lat - decl)))));
        return sunAngleTime(jd, lat, angle, t, false);
    }

    private static double sin(double x) { return Math.sin(Math.toRadians(x)); }
    private static double cos(double x) { return Math.cos(Math.toRadians(x)); }
    private static double tan(double x) { return Math.tan(Math.toRadians(x)); }
    private static double asin(double x) { return Math.toDegrees(Math.asin(x)); }
    private static double acos(double x) { return Math.toDegrees(Math.acos(x)); }
    private static double atan2(double y, double x) { return Math.toDegrees(Math.atan2(y, x)); }
    private static double fixA(double a) { return a - 360.0 * Math.floor(a / 360.0); }
    private static double fixH(double a) { return a - 24.0 * Math.floor(a / 24.0); }
}
