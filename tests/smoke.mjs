import { chromium } from "@playwright/test";
import { zipSync, strToU8 } from "fflate";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
  headless: true,
});
const url = process.env.BASE_URL || "http://127.0.0.1:3211";
try {
  const page = await browser.newPage({
    viewport: { width: 1320, height: 870 },
  });
  page.setDefaultTimeout(9000);
  page.on("pageerror", (e) => console.error(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 150));
  });
  const click = (s) => page.getByText(s, { exact: true }).first().click();
  const wait = (s) => page.getByText(s, { exact: true }).first().waitFor();
  const shot = async (name) => {
    if (process.env.SHOT)
      await page.screenshot({
        path: process.env.SHOT.replace(".png", name + ".png"),
        fullPage: true,
      });
  };
  const data = async () =>
    (await (await page.request.get(url + "/api")).json()).data;
  await page.goto(url);
  await click("岗位库")
  const library=page.locator('.jobImport button.primary')
  if(await library.count()){
    assert(await library.isDisabled())
    await page.locator('textarea').first().fill('算法工程师')
    assert(await library.isEnabled())
  }
  await click("工作台")
  await shot("home");await click("新建候选人");await wait("从一份简历开始");
  assert.equal((await data()).apps.length, 0);
  await shot("start");
  const resume =
    "姓名：许宁\n求职意向：产品经理\n邮箱：test@example.invalid\n本科\n主导 RAG 项目建设，检索准确率提升30%。";
  const filePage = await browser.newPage({
    viewport: { width: 1000, height: 420 },
  });
  await filePage.setContent(
    '<pre style="font:32px/2 Microsoft YaHei;margin:30px">' + resume + "</pre>",
  );
  const pdf = await filePage.pdf(),
    png = await filePage.screenshot();
  const docx = Buffer.from(
    zipSync({
      "word/document.xml": strToU8(
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
          resume
            .split("\n")
            .map((s) => "<w:p><w:r><w:t>" + s + "</w:t></w:r></w:p>")
            .join("") +
          "</w:body></w:document>",
      ),
    }),
  );
  for (const [ext, buffer] of [
    ["docx", docx],
    ["txt", Buffer.from(resume)],
    ["pdf", pdf],
    ["png", png],
  ]) {
    await page
      .locator("input[type=file]")
      .setInputFiles({
        name: "resume." + ext,
        mimeType: ext === "png" ? "image/png" : "application/octet-stream",
        buffer,
      });
    await page.locator(".overlay").waitFor({ state: "hidden", timeout: 45000 });
    if (await page.locator(".err").count())
      throw Error(await page.locator(".err").innerText());
    const values = await page
      .locator(".fields input")
      .evaluateAll((els) => els.map((el) => el.value));
    console.log(ext, values.slice(0, 4));
    if (ext !== "png") {
      assert.equal(values[0], "许宁");
      assert.equal(values[1], "产品经理");
    } else {
      assert(values.filter(Boolean).length >= 1);
    }
    await click("换一份简历");
  }
  await click("粘贴文本");
  await page.locator("textarea").fill(resume);
  await page.locator(".paste button").click();
  await page
    .locator('textarea[placeholder^="粘贴岗位职责"]')
    .fill("熟悉检索系统的实现和测试");
if(await page.locator('label').filter({hasText:'使用 DeepSeek'}).count())await page.locator('label').filter({hasText:'使用 DeepSeek'}).locator('input').uncheck()
const header=page.locator('.jobImport')
if(await header.locator('button.primary').count()){
    await header.locator('input[type=file]').setInputFiles({name:'招聘要求.docx',mimeType:'application/octet-stream',buffer:docx})
    await page.waitForFunction(()=>document.querySelector('.jobImport textarea')?.value.includes("许宁"))
    await header.locator('textarea').fill('算法工程师（校招）\n负责大模型应用开发，熟悉向量检索。')
  for(const width of [1320,390]){
    await page.setViewportSize({width,height:920})
    const title=await header.locator('h3').boundingBox(),button=await header.locator('button').boundingBox()
    assert(button.y>title.y)
    assert(await header.locator('button').isEnabled())
    assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
    if(process.env.SHOT)await header.locator('..').screenshot({path:process.env.SHOT.replace('.png','job'+width+'.png')})
  }
  await page.setViewportSize({width:1320,height:870})
}
await page.locator('select[aria-label=面试轮次]').selectOption('1');await page.locator('.primary.full').click()
await page.locator('.transcript').waitFor()
if(await page.locator('.recorder input[type=checkbox]').count())await page.locator('.recorder input[type=checkbox]').uncheck()
await shot('workspace')
await page.locator('.transcript').fill('未保存的笔记')
await click('简历与岗位');await click('修改简历与岗位')
await page.locator('fieldset').waitFor()
await page.locator('main>.steps button').first().click()
assert.equal(await page.locator('.transcript').inputValue(),'未保存的笔记')
await page.locator('.transcript').fill('面试官：你负责了什么？\n候选人：我负责检索模块。\n候选人：用户问题经向量检索和重排后交给模型生成答案。')
await click('逐题分析')
await wait('反馈草稿')
await page.locator('.disclosure').filter({has:page.locator('.quote')}).first().locator(':scope > summary').click()
await page.locator('.quote summary').first().click()
await page.locator('.highlight').first().waitFor()
await shot('review')
assert.equal(await page.locator('.highlight').first().innerText().then(s=>s.includes('候选人')),true)
for(const d of ['专业能力','潜力素质','价值观']){await page.locator('.dimTabs button').filter({hasText:d}).click();await page.locator('.anchors button').nth(2).click()};await page.getByLabel('结论',{exact:true}).selectOption('待定');await click('确认反馈');await wait('已确认反馈')
await page.reload();await click('候选人');await click('许宁');await wait('已确认反馈')
await page.setViewportSize({width:390,height:844})
assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
await page.setViewportSize({width:1320,height:950})
await click('面试与记录')
await click('会议笔记')
if(await page.locator('.recorder input[type=checkbox]').count())await page.locator('.recorder input[type=checkbox]').uncheck()
await page.locator('.transcript').fill('用户问题经向量检索和重排后交给模型生成答案。\n我负责检索模块。\n检索准确率提升10%。\n与产品团队存在分歧，组织沟通后达成共识。\n发生故障立即通知客户并回滚。')
page.once('dialog',d=>d.accept())
await click('逐题分析')
await wait('反馈草稿')
await shot('notes')
await page.locator('.scorecard').screenshot({path:process.env.SHOT?.replace('.png','scores.png')})
await page.locator('.dashboard').screenshot({path:process.env.SHOT?.replace('.png','overview.png')})
await click('存在疑点 1')
assert.equal(await page.locator('.question').count(),1)
assert((await page.locator('.quote').textContent()).includes('会议笔记 · 第 3 行'))
await click('面试与记录')
await click('简历与岗位');await click('修改简历与岗位')
await page.locator('label').filter({hasText:'使用 DeepSeek 分析岗位与简历正文'}).locator('input').uncheck({timeout:1000}).catch(()=>{})
page.once('dialog',d=>d.accept())
await click('更新资料并重新出题')
await page.locator('fieldset').waitFor({state:'hidden'})
assert((await page.locator('.transcript').inputValue()).includes('提升10%'))
assert.equal((await data()).apps.length,1)
console.log('PASS four formats, interview, quote, confirm, persistence, mobile')
}finally{await browser.close()}