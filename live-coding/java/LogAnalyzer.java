import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.Map;
import java.util.TreeMap;

/**
 * Log summary (interview exercise, reported from a real senior Java interview)
 *
 * Given one String with many log lines like
 *   2026-11-20T10:14:59Z ERROR payments Timeout calling provider
 * return how many ERROR lines there are, plus the earliest and the latest timestamp.
 *
 * Questions I asked first (and the answers):
 * - No ERROR lines?        errorCount = 0, timestamps still come from ALL lines.
 * - Only one line?         earliest and latest are the same timestamp.
 * - Empty or null input?   errorCount = 0, earliest and latest = null.
 * - Lines out of order?    Don't assume sorted: track min and max in one pass.
 * - Broken lines?          Skip them.
 *
 * Approach: split into lines, split each line by whitespace (limit 3: time, level, rest),
 * parse the time with Instant.parse, keep min/max, count ERROR.
 * Time O(n) over the characters, space O(1) extra (no list kept). No sorting needed.
 *
 * Run:  java LogAnalyzer.java
 */
public class LogAnalyzer {

    // In my first version the record was a separate public type in the same file:
    // Java allows only one public top-level type per file, so it lives inside the class.
    record Summary(long errorCount, Instant earliest, Instant latest) {}

    static Summary summarize(String logs) {
        if (logs == null || logs.isBlank()) {
            return new Summary(0L, null, null);   // records need `new`
        }

        long errorCount = 0;
        Instant earliest = null;
        Instant latest = null;

        for (String line : logs.lines().toList()) {
            if (line.isBlank()) continue;
            String[] parts = line.trim().split("\\s+", 3);
            if (parts.length < 2) continue;                 // malformed: no level

            Instant timestamp;
            try {
                timestamp = Instant.parse(parts[0]);
            } catch (DateTimeParseException e) {
                continue;                                    // malformed: bad timestamp
            }

            if (earliest == null || timestamp.isBefore(earliest)) earliest = timestamp;
            if (latest == null || timestamp.isAfter(latest)) latest = timestamp;

            // Constant first: no NullPointerException, and equals (content), not == (reference).
            if ("ERROR".equalsIgnoreCase(parts[1])) errorCount++;
        }

        return new Summary(errorCount, earliest, latest);
    }

    /** Part 2 follow-up: count per level -> {ERROR=2, INFO=2, WARN=1}. merge to count. */
    static Map<String, Integer> countByLevel(String logs) {
        Map<String, Integer> counts = new TreeMap<>();
        if (logs == null) return counts;
        for (String line : logs.lines().toList()) {
            String[] parts = line.trim().split("\\s+", 3);
            if (parts.length < 2) continue;
            try { Instant.parse(parts[0]); } catch (DateTimeParseException e) { continue; }
            counts.merge(parts[1].toUpperCase(), 1, Integer::sum);
        }
        return counts;
    }

    // ---- tiny test harness ----

    static int failures = 0;

    static void check(String name, Object actual, Object expected) {
        boolean ok = java.util.Objects.equals(actual, expected);
        if (!ok) failures++;
        System.out.println((ok ? "PASS " : "FAIL ") + name + " -> " + actual);
    }

    public static void main(String[] args) {
        String logs = """
                2026-11-20T10:15:03Z INFO payments Payment created id=1
                2026-11-20T10:14:59Z ERROR payments Timeout calling provider
                2026-11-20T10:16:10Z WARN wallet Slow query 1200ms
                garbage line
                2026-11-20T10:13:00Z ERROR wallet Insufficient funds
                not-a-date ERROR wallet Broken timestamp
                2026-11-20T10:17:45Z INFO payments Payment approved id=1
                """;

        check("example", summarize(logs),
                new Summary(2, Instant.parse("2026-11-20T10:13:00Z"), Instant.parse("2026-11-20T10:17:45Z")));
        check("no ERROR lines", summarize("2026-11-20T10:15:03Z INFO payments ok\n2026-11-20T09:00:00Z WARN wallet slow"),
                new Summary(0, Instant.parse("2026-11-20T09:00:00Z"), Instant.parse("2026-11-20T10:15:03Z")));
        Instant one = Instant.parse("2026-11-20T10:15:03Z");
        check("one line", summarize("2026-11-20T10:15:03Z error payments boom"), new Summary(1, one, one));
        check("empty", summarize(""), new Summary(0, null, null));
        check("null", summarize(null), new Summary(0, null, null));
        check("count by level", countByLevel(logs), Map.of("ERROR", 2, "INFO", 2, "WARN", 1));

        System.out.println(failures == 0 ? "All tests passed" : failures + " test(s) failed");
        if (failures > 0) System.exit(1);
    }
}
