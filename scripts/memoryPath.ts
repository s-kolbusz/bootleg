/**
 * Where the local enrichment memory lives, and the lock every script that
 * writes or reads it as a whole takes (memory:build, memory:compact, local-queue).
 */
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

/** --db, then BOOTLEG_MEMORY, then ~/.local/share/bootleg/memory.sqlite. */
export function memoryPath(argv: string[], env: Record<string, string | undefined> = process.env, home = homedir()): string {
  const i = argv.indexOf("--db");
  if (i >= 0 && argv[i + 1]) return argv[i + 1];
  return env.BOOTLEG_MEMORY || join(home, ".local/share/bootleg/memory.sqlite");
}

function alive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * Runs fn holding memory.lock (a file with the PID) next to the database; a lock of a dead process is taken over.
 * A child run by the holder (memory:compact's deploy runs memory:build) gets BOOTLEG_LOCK_HOLDER and goes in under its lock.
 */
export async function withLock<T>(dbPath: string, fn: () => Promise<T>, env: Record<string, string | undefined> = process.env): Promise<T> {
  const lock = join(dirname(dbPath), "memory.lock");
  if (env.BOOTLEG_LOCK_HOLDER) {
    let held = "";
    try {
      held = readFileSync(lock, "utf8").trim();
    } catch {
      // no lock: take it as usual
    }
    if (held === env.BOOTLEG_LOCK_HOLDER) return fn();
  }
  for (let attempt = 0; ; attempt++) {
    try {
      writeFileSync(lock, String(process.pid), { flag: "wx" });
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST" || attempt > 0) throw e;
      let pid = NaN;
      try {
        pid = Number(readFileSync(lock, "utf8").trim());
      } catch {
        // gone in the meantime: try again
      }
      if (alive(pid)) throw new Error(`pamięć zajęta: ${lock} trzyma proces ${pid}`);
      try {
        unlinkSync(lock);
      } catch {
        // someone else removed it
      }
    }
  }
  try {
    return await fn();
  } finally {
    try {
      if (readFileSync(lock, "utf8").trim() === String(process.pid)) unlinkSync(lock);
    } catch {
      // already gone
    }
  }
}
