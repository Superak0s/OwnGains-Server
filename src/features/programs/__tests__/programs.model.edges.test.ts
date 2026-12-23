// The model's rejections and odd shapes, called directly so no validator
// stands in front of them.
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest"
import { signup, internalId } from "../../../tests/helpers.js"
import { pool } from "../../../config/database.js"
import * as p from "../programs.model.js"
import type { ProgramData } from "../programs.types.js"
import type { RowDataPacket } from "mysql2"

const ex = (name: string, extra: Record<string, unknown> = {}) => ({ name, sets: 2, ...extra })
const plan = (days: unknown[], split?: string[]) => ({ days, split }) as unknown as ProgramData

/**
 * Fails the next statement that contains `match`, once, whether it runs on the
 * pool or on a transaction's connection.
 */
const realExecute = pool.execute.bind(pool)
const realGetConnection = pool.getConnection.bind(pool)
const connExecute = new WeakMap<object, (...a: unknown[]) => unknown>()

function failOn(match: string, err: object) {
  vi.restoreAllMocks()
  let armed = true
  const wrap = (real: (...a: unknown[]) => unknown) =>
    ((sql: string, ...rest: unknown[]) => {
      if (armed && sql.includes(match)) {
        armed = false
        return Promise.reject(Object.assign(new Error("injected"), err))
      }
      return real(sql, ...rest)
    }) as never
  vi.spyOn(pool, "execute").mockImplementation(wrap(realExecute as never))
  // The pool hands the same connection back out, so keep each one's real
  // execute from before it was first spied on.
  vi.spyOn(pool, "getConnection").mockImplementation(async () => {
    const conn = await realGetConnection()
    if (!connExecute.has(conn)) connExecute.set(conn, conn.execute.bind(conn) as never)
    vi.spyOn(conn, "execute").mockImplementation(wrap(connExecute.get(conn)!))
    return conn
  })
}

afterEach(() => vi.restoreAllMocks())

describe("programs model edges", () => {
  let userId: number

  beforeAll(async () => {
    userId = await internalId((await signup("progedge")).user.id)
  })

  it("orders unlisted splits last, merges a repeated name, and keeps an empty day", async () => {
    await p.upsertProgram(
      userId,
      plan(
        [
          {
            dayNumber: 1,
            split: {
              Zed: { exercises: [ex("Row", { reps: " ", sets: 0 })] },
              Beta: { exercises: [ex("Row")] },
              A: { exercises: [ex("Row")] },
              Listed: {},
            },
          },
          { dayNumber: 2 },
        ],
        ["Listed", "A"],
      ),
      "edge.csv",
    )
    const days = (await p.getProgramByUserId(userId))!.programData.days
    expect(Object.keys(days[0].split)).toEqual(["A", "Beta", "Zed"])
    expect(days[0].exercises[0].setsBySplit).toEqual({ A: 2, Beta: 2, Zed: 0 })
    expect(days[0].dayTitle).toBe("")
    expect(days[1].split).toEqual({})
  })

  it("accepts an upload with no days or split at all", async () => {
    await p.upsertProgram(userId, {} as ProgramData, "empty.csv")
    expect((await p.getProgramByUserId(userId))!.programData).toMatchObject({ split: [], days: [] })
  })

  it.each([
    [ex(" "), "Every exercise needs a name"],
    [ex("Row", { sets: "many" }), "sets must be a number"],
  ])("rejects %o", async (bad, message) => {
    await expect(p.upsertProgram(userId, plan([{ dayNumber: 1, split: { A: { exercises: [bad] } } }]), "x")).rejects.toThrow(message)
  })

  describe("edits", () => {
    beforeAll(async () => {
      await p.upsertProgram(userId, plan([{ dayNumber: 1, dayTitle: "D", split: { A: { exercises: [ex("Row")] } } }], ["A"]), "e.csv")
    })

    it("404s a missing slot or day", async () => {
      await expect(p.renameExercise(userId, 1, "A", 9, { newName: "X" })).rejects.toThrow("Exercise")
      await expect(p.addExercise(userId, 9, "A", ex("X"))).rejects.toThrow("Day 9")
    })

    it("sets or clears the catalog id on rename", async () => {
      await p.renameExercise(userId, 1, "A", 0, { newName: "Row", newExerciseId: " Cable_Row " })
      await p.renameExercise(userId, 1, "A", 0, { newName: "Row", newExerciseId: " " })
      const day = (await p.getProgramByUserId(userId))!.programData.days[0]
      expect(day.split.A.exercises[0].exerciseId).toBeNull()
    })

    it.each([
      [{ sets: 2 }, "Exercise name and sets are required"],
      [{ name: "X", sets: 1.5 }, "sets must be a non-negative integer"],
      [{ name: "X", sets: -1 }, "sets must be a non-negative integer"],
    ])("rejects an added exercise %o", async (bad, message) => {
      await expect(p.addExercise(userId, 1, "A", bad)).rejects.toThrow(message)
    })

    it("retries an add that lost the position race, and rethrows anything else", async () => {
      failOn("INSERT INTO program_exercises", { code: "ER_DUP_ENTRY" })
      expect((await p.addExercise(userId, 1, "A", ex("Curl"))).exerciseIndex).toBe(1)

      failOn("INSERT INTO program_exercises", { code: "ER_LOCK_DEADLOCK" })
      await expect(p.addExercise(userId, 1, "A", ex("Curl"))).rejects.toThrow("injected")
    })

    it("rolls the exercise back when the split_order append fails", async () => {
      failOn("UPDATE programs SET split_order", { code: "ER_LOCK_DEADLOCK" })
      await expect(p.addExercise(userId, 1, "Orphan", ex("Curl"))).rejects.toThrow("injected")
      const [[{ n }]] = await pool.execute<RowDataPacket[]>(
        "SELECT COUNT(*) AS n FROM program_exercises WHERE split_name = 'Orphan'",
      )
      expect(n).toBe(0)
    })

    it("keeps given reps and drops blank ones", async () => {
      expect((await p.addExercise(userId, 1, "B", ex("Dip", { reps: " 8-12 " }))).exercise.reps).toBe("8-12")
      expect((await p.addExercise(userId, 1, "B", ex("Dip", { reps: " " }))).exercise).not.toHaveProperty("reps")
    })

    it("clears a machine field passed as undefined", async () => {
      await p.patchExerciseMachine(userId, 1, "A", 0, { selectedMachine: "Rack" })
      await p.patchExerciseMachine(userId, 1, "A", 0, { selectedMachine: undefined })
      const row = (await p.getProgramByUserId(userId))!.programData.days[0].split.A.exercises[0]
      expect(row.selectedMachine).toBeUndefined()
    })

    it.each([
      [1.5, "additionalSets must be an integer"],
      [-100, "fewer than 0 sets"],
      [3e9, "That many sets is out of range"],
    ])("rejects %d more sets", async (added, message) => {
      await expect(p.patchExerciseSets(userId, 1, "A", 0, added)).rejects.toThrow(message)
    })
  })
})

describe("programs model, bug fixes", () => {
  it("matches an exercise name the catalog holds under another accent", async () => {
    const a = await internalId((await signup("progacc1")).user.id)
    const b = await internalId((await signup("progacc2")).user.id)
    const day = (name: string) => [{ dayNumber: 1, dayTitle: "D", split: { A: { exercises: [ex(name)] } } }]
    await p.upsertProgram(a, plan(day("Café Squat Fix"), ["A"]), "a.csv")
    await p.upsertProgram(b, plan(day("Cafe Squat Fix"), ["A"]), "b.csv")
    const got = (await p.getProgramByUserId(b))!.programData.days[0].split.A.exercises[0]
    expect(got.name.toLowerCase()).toContain("squat fix")
  })

  it("serves splits named like Object.prototype members", async () => {
    const u = await internalId((await signup("progproto")).user.id)
    const split = { constructor: { exercises: [ex("Row")] }, toString: { exercises: [ex("Dip")] } }
    await p.upsertProgram(u, plan([{ dayNumber: 1, dayTitle: "D", split }], ["constructor", "toString"]), "p.csv")
    const d = (await p.getProgramByUserId(u))!.programData.days[0]
    expect(Object.keys(d.split)).toEqual(["constructor", "toString"])
    expect(Object.values(d.split)[0].exercises[0].name).toBe("Row")
  })

  it("counts concurrent set changes and stops growth at the ceiling", async () => {
    const u = await internalId((await signup("progsets")).user.id)
    await p.upsertProgram(u, plan([{ dayNumber: 1, dayTitle: "D", split: { A: { exercises: [ex("Row")] } } }], ["A"]), "s.csv")
    await Promise.all(Array.from({ length: 5 }, () => p.patchExerciseSets(u, 1, "A", 0, 1)))
    expect((await p.patchExerciseSets(u, 1, "A", 0, 0)).newSetCount).toBe(7)
    await expect(p.patchExerciseSets(u, 1, "A", 0, 94)).rejects.toThrow("out of range")
    await expect(p.patchExerciseSets(u, 1, "A", 0, -8)).rejects.toThrow("fewer than 0")
    expect((await p.patchExerciseSets(u, 1, "A", 0, 93)).newSetCount).toBe(100)
  })

  it("adds a trainer's machine list to the stored one", async () => {
    const u = await internalId((await signup("progmach")).user.id)
    await p.upsertProgram(u, plan([{ dayNumber: 1, dayTitle: "D", split: { A: { exercises: [ex("Row")] } } }], ["A"]), "m.csv")
    await p.patchExerciseMachine(u, 1, "A", 0, { machines: ["Cable", "Smith"] })
    await p.patchExerciseMachine(u, 1, "A", 0, { machines: [] }, true)
    await p.patchExerciseMachine(u, 1, "A", 0, { machines: ["Rack"] }, true)
    const got = (await p.getProgramByUserId(u))!.programData.days[0].split.A.exercises[0]
    expect(got.machines).toEqual(["Cable", "Smith", "Rack"])
  })
})
