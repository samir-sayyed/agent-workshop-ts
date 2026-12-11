/** Makes visits.db, about four weeks of invented visits with one planted problem: node seed.ts */
import { rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

export const DB = "visits.db";
const START = Date.UTC(2026, 10, 9), DAYS = 26, BAD_DAY = "2026-12-01"; // the bad day is a Tuesday

export function seed() {
  let s = 7; // same data every time: a small seeded random number generator (mulberry32)
  const random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
  const pick = (weights: Record<string, number>) => {
    let r = random() * Object.values(weights).reduce((a, b) => a + b);
    return Object.keys(weights).find((key) => (r -= weights[key]) < 0)!;
  };

  rmSync(DB, { force: true });
  const db = new DatabaseSync(DB);
  db.exec("CREATE TABLE visits (id INTEGER PRIMARY KEY, day TEXT, service TEXT, status TEXT)");
  db.exec("CREATE TABLE video_sessions (visit_id INTEGER REFERENCES visits(id), platform TEXT, app_version TEXT, connected INTEGER)");
  const visit = db.prepare("INSERT INTO visits VALUES (?, ?, ?, ?)");
  const session = db.prepare("INSERT INTO video_sessions VALUES (?, ?, ?, ?)");
  db.exec("BEGIN");
  let visitId = 0;
  for (let offset = 0; offset < DAYS; offset++) {
    const date = new Date(START + offset * 86_400_000), day = date.toISOString().slice(0, 10);
    const weekday = date.getUTCDay() >= 1 && date.getUTCDay() <= 5;
    for (let n = weekday ? between(225, 245) : between(150, 170); n > 0; n--) {
      visitId++;
      const service = pick({ urgent_care: 6, primary_care: 2, mental_health: 2 });
      const platform = pick({ android: 45, ios: 40, web: 15 });
      let version = { android: "8.3.2", ios: "8.3.1", web: "web" }[platform]!;
      if (platform === "android" && day >= BAD_DAY && random() < 0.8) {
        version = day === BAD_DAY ? "8.4.0" : "8.4.1"; // 8.4.0 is broken, 8.4.1 fixes it
      }
      const connected = random() > (version === "8.4.0" ? 0.75 : 0.02);
      const status = !connected ? "failed" : random() < 0.06 ? "cancelled" : "completed";
      visit.run(visitId, day, service, status);
      session.run(visitId, platform, version, connected ? 1 : 0);
    }
  }
  db.exec("COMMIT");
  db.close();
}

if (import.meta.main) {
  seed();
  console.log("Wrote", DB);
}
