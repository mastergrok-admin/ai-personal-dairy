import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../app.js";
import { prisma } from "../models/prisma.js";

const PASSWORD = "Test1234!";
const emailOf = (name: string) => `household-${name}@diary.app`;
const NAMES = ["owner", "editor", "viewer", "stranger"] as const;
type Name = (typeof NAMES)[number];
const cookies = {} as Record<Name, string[]>;
const ids = {} as Record<Name, string>;

const call = (who: Name, method: "get" | "post" | "put" | "delete", path: string, body?: object) =>
  request(app)[method](`/api${path}`).set("Cookie", cookies[who]).send(body);

async function inviteToken(who: Name, role: "editor" | "viewer") {
  const res = await call("owner", "post", "/household/invites", { email: emailOf(who).toUpperCase(), role });
  expect(res.status).toBe(201);
  return new URL(res.body.data.link).searchParams.get("token")!;
}

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: NAMES.map(emailOf) } } });
  for (const name of NAMES) {
    await request(app).post("/api/auth/register").send({ name, email: emailOf(name), password: PASSWORD });
    const login = await request(app).post("/api/auth/login").send({ email: emailOf(name), password: PASSWORD });
    cookies[name] = [login.headers["set-cookie"]].flat() as string[];
    ids[name] = login.body.data.user.id;
  }
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: NAMES.map(emailOf) } } });
});

describe("Shared family access", () => {
  let memberId: string;

  it("lets invited people in, but only with the invited email", async () => {
    memberId = (await call("owner", "post", "/family-members", { name: "Owner", relationship: "self" })).body.data.id;
    const editorToken = await inviteToken("editor", "editor");
    const preview = await request(app).get(`/api/household/invites/preview?token=${editorToken}`);
    expect(preview.body.data).toEqual({ email: emailOf("editor"), role: "editor", ownerName: "owner" });

    expect((await call("stranger", "post", "/household/invites/accept", { token: editorToken })).status).toBe(403);
    expect((await call("editor", "post", "/household/invites/accept", { token: editorToken })).status).toBe(200);
    expect((await call("editor", "post", "/household/invites/accept", { token: editorToken })).status).toBe(404);
    const viewerToken = await inviteToken("viewer", "viewer");
    expect((await call("viewer", "post", "/household/invites/accept", { token: viewerToken })).status).toBe(200);
  });

  it("gives editors the owner's records and remembers who added them", async () => {
    const added = await call("editor", "post", "/expenses", {
      familyMemberId: memberId, category: "fuel", amount: 500, date: "2026-05-05T00:00:00.000Z",
    });
    expect(added.status).toBe(201);
    const seen = (await call("owner", "get", "/expenses?month=5&year=2026")).body.data;
    expect(seen).toHaveLength(1);
    expect(seen[0].addedBy).toEqual({ id: ids.editor, name: "editor" });
  });

  it("lets viewers read everything and change nothing", async () => {
    const list = await call("viewer", "get", "/expenses?month=5&year=2026");
    expect(list.body.data).toHaveLength(1);
    const id = list.body.data[0].id;
    for (const [method, path] of [
      ["post", "/expenses"], ["put", `/expenses/${id}`], ["delete", `/expenses/${id}`],
      ["post", "/loans"], ["put", "/gst/profile"], ["delete", "/family-members/x"], ["post", "/recurring"],
    ] as const) {
      expect((await call("viewer", method, path, { amount: 1 })).status, path).toBe(403);
    }
    expect((await call("owner", "get", "/expenses?month=5&year=2026")).body.data).toHaveLength(1);
  });

  it("keeps personal settings personal, even for viewers", async () => {
    const res = await call("viewer", "get", "/reminders/email-settings");
    expect(res.body.data.email).toBe(emailOf("viewer"));
    expect((await call("viewer", "put", "/reminders/email-settings", { enabled: false, daysBefore: 5 })).status).toBe(200);
    expect((await call("owner", "get", "/reminders/email-settings")).body.data.daysBefore).toBe(3);
  });

  it("shows strangers nothing", async () => {
    expect((await call("stranger", "get", "/expenses?month=5&year=2026")).body.data).toHaveLength(0);
    expect((await request(app).get("/api/expenses")).status).toBe(401);
  });

  it("lets only the owner manage access", async () => {
    expect((await call("editor", "post", "/household/invites", { email: "x@y.com", role: "viewer" })).status).toBe(403);
    expect((await call("editor", "put", `/household/members/${ids.viewer}`, { role: "editor" })).status).toBe(404);
    expect((await call("editor", "delete", `/household/members/${ids.viewer}`)).status).toBe(404);
    expect((await call("owner", "put", `/household/members/${ids.viewer}`, { role: "editor" })).status).toBe(200);
    const people = (await call("viewer", "get", "/household")).body.data.people;
    expect(people.map((p: { role: string }) => p.role)).toEqual(["owner", "editor", "editor"]);
  });

  it("tells the client whose finances these are", async () => {
    expect((await call("editor", "get", "/auth/me")).body.data.household).toEqual({ role: "editor", ownerName: "owner" });
    expect((await call("owner", "get", "/auth/me")).body.data.household).toBeNull();
  });

  it("stops access at once on leaving or removal", async () => {
    expect((await call("viewer", "delete", `/household/members/${ids.viewer}`)).status).toBe(200);
    expect((await call("owner", "delete", `/household/members/${ids.editor}`)).status).toBe(200);
    for (const who of ["viewer", "editor"] as const) {
      expect((await call(who, "get", "/expenses?month=5&year=2026")).body.data).toHaveLength(0);
    }
  });
});
