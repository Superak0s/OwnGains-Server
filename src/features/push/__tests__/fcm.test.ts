import { describe, it, expect, vi, beforeEach } from "vitest"

const model = vi.hoisted(() => ({ tokensFor: vi.fn(), forgetToken: vi.fn() }))
vi.mock("../push.model.js", () => model)
const auth = vi.hoisted(() => ({ getAccessToken: vi.fn() }))
vi.mock("google-auth-library", () => ({
  JWT: class {
    getAccessToken = auth.getAccessToken
  },
}))

const push = { title: "t", body: "b", channelId: "messages", tag: "tag", data: { type: "message" } }

describe("sendPush", () => {
  beforeEach(() => {
    vi.resetModules()
    model.tokensFor.mockReset().mockResolvedValue(["good", "gone", "bad"])
    model.forgetToken.mockReset()
    auth.getAccessToken.mockReset().mockResolvedValue({ token: "access" })
  })

  it("does nothing without a service account", async () => {
    vi.stubEnv("FCM_SERVICE_ACCOUNT", "")
    const fetchMock = vi.spyOn(globalThis, "fetch")
    const { sendPush, pushEnabled } = await import("../fcm.js")
    await sendPush(1, push)
    expect(pushEnabled()).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("sends to every token and forgets the unregistered ones", async () => {
    vi.stubEnv("FCM_SERVICE_ACCOUNT", JSON.stringify({ project_id: "p", client_email: "e", private_key: "k" }))
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const { token } = JSON.parse(String(init!.body)).message
      if (token === "gone")
        return new Response('{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}', { status: 404 })
      return new Response("{}", { status: token === "bad" ? 500 : 200 })
    })
    const { sendPush, pushEnabled } = await import("../fcm.js")
    await sendPush(1, push)
    expect(pushEnabled()).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[0][0]).toBe("https://fcm.googleapis.com/v1/projects/p/messages:send")
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]!.body)).message.android.notification).toEqual({
      channel_id: "messages",
      tag: "tag",
    })
    expect(model.forgetToken).toHaveBeenCalledExactlyOnceWith("gone")
  })

  it("forgets a token FCM refuses with SENDER_ID_MISMATCH or a bad-token 400, and keeps push on", async () => {
    vi.stubEnv("FCM_SERVICE_ACCOUNT", JSON.stringify({ project_id: "p", client_email: "e", private_key: "k" }))
    model.tokensFor.mockResolvedValue(["good", "foreign", "denied", "junk", "payload"])
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const { token } = JSON.parse(String(init!.body)).message
      if (token === "foreign")
        return new Response(
          '{"error":{"status":"PERMISSION_DENIED","details":[{"errorCode":"SENDER_ID_MISMATCH"}]}}',
          { status: 403 },
        )
      // A project setup 403 is not about the token, so it must be kept.
      if (token === "denied") return new Response('{"error":{"status":"PERMISSION_DENIED"}}', { status: 403 })
      if (token === "junk")
        return new Response('{"error":{"message":"The registration token is not a valid FCM registration token"}}', {
          status: 400,
        })
      if (token === "payload") return new Response('{"error":{"message":"Invalid JSON payload"}}', { status: 400 })
      return new Response("{}", { status: 200 })
    })
    const { sendPush, pushEnabled } = await import("../fcm.js")
    await sendPush(1, push)
    expect(pushEnabled()).toBe(true)
    expect(model.forgetToken.mock.calls.map((c) => c[0]).sort()).toEqual(["foreign", "junk"])
  })

  it("turns push off when Google refuses the key, and reads it again a minute later", async () => {
    vi.useFakeTimers()
    vi.stubEnv("FCM_SERVICE_ACCOUNT", JSON.stringify({ project_id: "p", client_email: "e", private_key: "k" }))
    auth.getAccessToken.mockRejectedValueOnce(new Error("invalid_grant: Invalid JWT Signature."))
    const { sendPush, pushEnabled } = await import("../fcm.js")
    await sendPush(1, push)
    expect(pushEnabled()).toBe(false)
    vi.advanceTimersByTime(60_000)
    expect(pushEnabled()).toBe(true)
    vi.useRealTimers()
  })

  it("keeps push on when the access token fails for a reason other than a refused key", async () => {
    vi.stubEnv("FCM_SERVICE_ACCOUNT", JSON.stringify({ project_id: "p", client_email: "e", private_key: "k" }))
    auth.getAccessToken.mockRejectedValueOnce(new Error("getaddrinfo ENOTFOUND oauth2.googleapis.com"))
    const fetchMock = vi.spyOn(globalThis, "fetch").mockClear()
    const { sendPush, pushEnabled } = await import("../fcm.js")
    await sendPush(1, push)
    expect(pushEnabled()).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
