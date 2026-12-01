import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Concurrency demo: why count++ loses updates, and three ways to fix it.
 *
 * count++ is three steps (read, add, write). Two threads can both read 5 and both write 6:
 * one increment is lost. That's a race condition.
 *
 * - synchronized:   a room with one key, returned automatically. Default choice.
 * - ReentrantLock:  same room, key with a timer (tryLock). Always unlock in finally.
 * - AtomicInteger:  no lock. Uses CAS (compare-and-swap): "change it only if nobody
 *                   touched it; otherwise read again and retry".
 * - Thread pool:    a few threads, reused, taking tasks from a queue. It does NOT fix a race;
 *                   it is what creates the concurrency (like Tomcat's request threads).
 *
 * Run:  java CounterRace.java
 */
public class CounterRace {
    static int unsafeCount = 0;
    static int syncCount = 0;
    static int lockCount = 0;
    static final Object LOCK = new Object();
    static final ReentrantLock rlock = new ReentrantLock();
    static final AtomicInteger atomicCount = new AtomicInteger();

    public static void main(String[] args) throws Exception {
        int threads = 4, perThread = 100_000;
        ExecutorService pool = Executors.newFixedThreadPool(threads);   // 4 workers, reused
        Runnable work = () -> {
            for (int i = 0; i < perThread; i++) {
                unsafeCount++;                                         // NOT atomic
                synchronized (LOCK) { syncCount++; }
                rlock.lock();
                try { lockCount++; } finally { rlock.unlock(); }
                atomicCount.incrementAndGet();                         // CAS
            }
        };
        for (int t = 0; t < threads; t++) pool.submit(work);
        pool.shutdown();
        pool.awaitTermination(30, TimeUnit.SECONDS);

        int expected = threads * perThread;
        System.out.println("expected      " + expected);
        System.out.println("unsafe        " + unsafeCount + "   <- usually lower, different every run");
        System.out.println("synchronized  " + syncCount);
        System.out.println("ReentrantLock " + lockCount);
        System.out.println("AtomicInteger " + atomicCount.get());
        boolean safeOk = syncCount == expected && lockCount == expected && atomicCount.get() == expected;
        System.out.println(safeOk ? "All safe counters are correct" : "A safe counter is wrong!");
        if (!safeOk) System.exit(1);
    }
}
