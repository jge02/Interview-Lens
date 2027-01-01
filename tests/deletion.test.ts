import test from "node:test"
import assert from "node:assert/strict"
import { empty, seed, type Session } from "../lib/domain"
import { deleteInterview, deleteTemplate, inHistory } from "../lib/deletion"

function sample() {
  const data = seed()
  const job = { title: "测试岗位", jd: "样例要求" }
  const sessions: Session[] = [0, 1].map((i) => ({
    points: [{ name: "考点", group: "专业能力", ask: "提问" + i, tip: "", source: "" }],
    mode: "本地",
    review: { text: "记录" + i, mode: "", items: [], confirmed: false, feedback: "评语" + i },
  }))
  data.jobs = [job, { ...job, title: "相似岗位" }]
  data.apps.push({
    id: "a",
    name: "示例",
    job: { ...job, points: sessions[0].points },
    resume: "",
    rounds: [empty(), empty(), empty()],
    sessions,
    mode: "本地",
    current: 0,
    review: sessions[0].review,
    profile: {
      name: "示例",
      phone: "",
      email: "",
      school: "",
      education: "",
      years: "",
      company: "",
      title: "",
    },
  })
  return data
}

test("按场次删除，旧轮次位置不变，最后一场删除后移除档案", () => {
  const data = sample()
  const second = structuredClone(data.apps[0].sessions![1])
  assert.equal(deleteInterview(data, "a", 2), false)
  assert.equal(deleteInterview(data, "a", 0), true)
  assert.equal(inHistory(data.apps[0].sessions![0]), false)
  assert.deepEqual(data.apps[0].sessions![1], second)
  assert.equal(data.apps[0].review?.text, "记录1")
  assert.equal(data.apps[0].job.points[0].ask, "提问1")
  assert.equal(deleteInterview(data, "a", 0), false)
  assert.equal(deleteInterview(data, "a", 1), true)
  assert.equal(data.apps.length, 0)
  assert.equal(data.jobs.length, 2)
})
test("删除模板不改变面试和相似岗位", () => {
  const data = sample()
  const previous = structuredClone(data.apps)
  assert.equal(deleteTemplate(data, "测试岗位"), true)
  assert.equal(deleteTemplate(data, "测试岗位"), false)
  assert.deepEqual(
    data.jobs.map((j) => j.title),
    ["相似岗位"],
  )
  assert.deepEqual(data.apps, previous)
})
