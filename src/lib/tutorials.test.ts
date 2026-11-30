import { test } from "node:test";
import assert from "node:assert/strict";
import { embedUrl, INTRO_ID, tutorialsFor } from "./tutorials";

const ids = (roles: string[]) => tutorialsFor(roles).map((t) => t.id);

test("還沒登入只看得到整體介紹", () => {
  assert.deepEqual(ids([]), [INTRO_ID]);
});

test("學員看得到介紹、回報、工作卡、公告，看不到關懷長頁", () => {
  assert.deepEqual(ids(["學員"]), [INTRO_ID, "report", "hours", "announcements"]);
});

test("關懷長頁只給關懷長、大隊長、管理員", () => {
  for (const r of ["外送關懷長", "大隊長", "管理員"]) assert.ok(ids([r]).includes("team"), r);
  assert.ok(!ids(["學員"]).includes("team"));
});

test("回報一筆、今天工作卡：學員、關懷長、大隊長都看得到", () => {
  for (const r of ["學員", "外送關懷長", "大隊長"]) for (const v of ["report", "hours"]) assert.ok(ids([r]).includes(v), r + v);
  assert.ok(!ids([]).includes("report"));
  assert.ok(!ids([]).includes("hours"));
});

test("嵌入用 embed 網址，不用 shorts", () => {
  const u = embedUrl("DEMO_VIDEO");
  assert.ok(u.startsWith("https://www.youtube.com/embed/DEMO_VIDEO?"));
  assert.ok(!u.includes("shorts"));
});

test("打卡、補貼影片跟著功能開關", () => {
  const on = (punch: boolean, extra: boolean) => tutorialsFor(["學員"], { punch, extra }).map((t) => t.id);
  assert.ok(!on(false, false).includes("punch"));
  assert.ok(!on(false, false).includes("extra"));
  assert.ok(on(true, false).includes("punch") && !on(true, false).includes("extra"));
  assert.ok(on(false, true).includes("extra") && !on(false, true).includes("punch"));
  for (const r of ["學員", "外送關懷長", "大隊長"]) {
    const v = tutorialsFor([r], { punch: true, extra: true }).map((t) => t.id);
    assert.ok(v.includes("punch") && v.includes("extra"), r);
  }
  assert.ok(!tutorialsFor([], { punch: true, extra: true }).some((t) => t.id === "punch" || t.id === "extra"));
});

test("今天工作卡換新版影片", () => {
  assert.equal(tutorialsFor(["學員"]).find((t) => t.id === "hours")?.youtube, "DEMO_VIDEO");
});

test("編號照看得到的順序，不留空號", () => {
  for (const f of [{ punch: false, extra: false }, { punch: true, extra: false }, { punch: true, extra: true }])
    for (const r of [[], ["學員"], ["外送關懷長"]]) tutorialsFor(r, f).forEach((t, i) => assert.equal(t.no, i));
});
