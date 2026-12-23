import { describe, it, expect } from "vitest"
import request from "supertest"
import { app, signup, auth, internalId } from "../../../tests/helpers.js"
import type { RowDataPacket } from "mysql2"
import { pool } from "../../../config/database.js"
import { endStaleSessions } from "../workouts.model.js"

// Data-loss audit: each case fails while the loss it describes is possible.
describe("workout data loss", () => {
  it("keeps a set logged offline that replays after the auto-end sweep", async () => {
    const u = await signup("dlate")
    const start = await request(app)
      .post("/api/sessions/start")
      .set(auth(u.token))
      .send({ dayNumber: 1, dayTitle: "Push", split: "push" })
    const id = start.body.session.id

    // The phone lost signal 40 minutes ago and kept logging locally. The
    // server last saw the start, so the next sweep closes the workout.
    await pool.execute(
      "UPDATE workouts SET start_time = NOW() - INTERVAL 40 MINUTE WHERE id = ?",
      [id],
    )
    await endStaleSessions(30)

    // Signal is back and the offline queue replays the set. The app's queue
    // drops it for good on SESSION_ALREADY_ENDED (useSyncManager isSessionGone).
    const now = Date.now()
    const set = await request(app)
      .post(`/api/sessions/${id}/set`)
      .set(auth(u.token))
      .set("Idempotency-Key", `late-${id}`)
      .send({
        exerciseName: "Bench Press",
        setIndex: 0,
        startTime: new Date(now - 60_000).toISOString(),
        endTime: new Date(now - 20_000).toISOString(),
        weight: 80,
        reps: 8,
      })
    expect(set.status).toBe(200)
    const [rows] = await pool.execute<(RowDataPacket & { n: number })[]>(
      "SELECT COUNT(*) AS n FROM workout_sets WHERE workout_id = ?",
      [id],
    )
    expect(Number(rows[0]!.n)).toBe(1)
  })

  it("removing demo data keeps a height the user set after the fill", async () => {
    const u = await signup("ddmo")
    const fill = await request(app)
      .post("/api/sessions/demo")
      .set(auth(u.token))
      .send({
        days: [
          { dayNumber: 1, dayTitle: "Push", exercises: [{ name: "Bench Press", sets: 2 }] },
        ],
      })
    expect(fill.status).toBe(200)

    // The user enters their real height while the demo is still loaded.
    const put = await request(app)
      .put("/api/auth/profile")
      .set(auth(u.token))
      .send({ heightCm: 182 })
    expect(put.status).toBe(200)

    await request(app).delete("/api/sessions/demo").set(auth(u.token)).expect(200)

    const [rows] = await pool.execute<(RowDataPacket & { height_cm: number | null })[]>(
      "SELECT height_cm FROM users WHERE id = ?",
      [await internalId(u.user.id)],
    )
    expect(Number(rows[0]!.height_cm)).toBe(182)
  })
  it("keeps the closing note sent after the sweep ended the workout", async () => {
    const u = await signup("dlnote")
    const id = (await request(app).post("/api/sessions/start").set(auth(u.token)).send({ dayNumber: 1, dayTitle: "Push", split: "push" })).body.session.id
    // As the sweep would, without racing other files for its lock.
    await pool.execute("UPDATE workouts SET end_time = NOW() WHERE id = ?", [id])
    const end = await request(app).post(`/api/sessions/${id}/end`).set(auth(u.token)).send({ note: "felt strong" })
    expect(end.body.alreadyEnded).toBe(true)
    expect(end.body.session.note).toBe("felt strong")
    // A replay never overwrites a note set since.
    const again = await request(app).post(`/api/sessions/${id}/end`).set(auth(u.token)).send({ note: "older" })
    expect(again.body.session.note).toBe("felt strong")
  })

  it("counts a doubled set delete once", async () => {
    const u = await signup("dldel")
    const id = (await request(app).post("/api/sessions/start").set(auth(u.token)).send({ dayNumber: 1, dayTitle: "Push", split: "push" })).body.session.id
    const now = Date.now()
    for (const setIndex of [0, 1])
      await request(app).post(`/api/sessions/${id}/set`).set(auth(u.token)).send({
        exerciseName: "Row", setIndex, startTime: new Date(now - 60_000).toISOString(), endTime: new Date(now - 30_000).toISOString(), weight: 50, reps: 5,
      })
    const del = () => request(app).delete(`/api/sessions/${id}/sets?exerciseName=Row&setIndex=1`).set(auth(u.token))
    const counts = (await Promise.all([del(), del()])).map((r) => r.body.deletedCount)
    expect(counts.sort()).toEqual([0, 1])
    const [rows] = await pool.execute<RowDataPacket[]>("SELECT completed_sets FROM workouts WHERE id = ?", [id])
    expect(rows[0].completed_sets).toBe(1)
  })

  it("moves a finished workout's end when a set's end is edited past it", async () => {
    const u = await signup("dlend")
    const id = (await request(app).post("/api/sessions/start").set(auth(u.token)).send({ dayNumber: 1, dayTitle: "Push", split: "push" })).body.session.id
    await pool.execute("UPDATE workouts SET start_time = NOW() - INTERVAL 5 MINUTE WHERE id = ?", [id])
    const now = Date.now()
    const set = await request(app).post(`/api/sessions/${id}/set`).set(auth(u.token)).send({
      exerciseName: "Row", setIndex: 0, startTime: new Date(now - 120_000).toISOString(), endTime: new Date(now - 90_000).toISOString(), weight: 50, reps: 5,
    })
    await request(app).post(`/api/sessions/${id}/end`).set(auth(u.token)).send({ endTime: new Date(now - 60_000).toISOString() })
    const setId = set.body.timing?.id ?? set.body.set?.id
    const [[row]] = await pool.execute<RowDataPacket[]>("SELECT id FROM workout_sets WHERE workout_id = ?", [id])
    const later = new Date(now - 10_000)
    later.setMilliseconds(0)
    const patch = await request(app).patch(`/api/sessions/${id}/sets/${setId ?? row.id}`).set(auth(u.token)).send({ exerciseName: " Row ", endTime: later.toISOString() })
    expect(patch.status).toBe(200)
    const [[w]] = await pool.execute<RowDataPacket[]>("SELECT end_time >= (SELECT end_time FROM workout_sets WHERE workout_id = ?) AS ok FROM workouts WHERE id = ?", [id, id])
    expect(Number(w.ok)).toBe(1)
    const [[ex]] = await pool.execute<RowDataPacket[]>("SELECT e.name FROM workout_sets ws JOIN exercises e ON e.id = ws.exercise_id WHERE ws.workout_id = ?", [id])
    expect(ex.name).toBe("Row")
  })
})
