const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const demo = path.resolve(__dirname, "../examples/sonda/index.html");

async function verify(browser, width, height) {
  const mobile = width < 700;
  const page = await browser.newPage({
    viewport: { width, height },
    offline: true,
    hasTouch: mobile,
    reducedMotion: "no-preference",
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => {
    if (!r.url().startsWith("file:")) errors.push(r.url());
  });
  await page.goto(pathToFileURL(demo).href);
  const click = (selector) =>
    mobile ? page.tap(selector) : page.click(selector);
  const matrix = (selector, pseudo = null) =>
    page
      .locator(selector)
      .evaluate(
        (element, pseudo) => getComputedStyle(element, pseudo).transform,
        pseudo,
      );
  const canvas = () => page.locator("canvas").evaluate((c) => c.toDataURL());
  const start = await canvas();
  await page.waitForTimeout(155);
  assert.notEqual(await canvas(), start);
  if (width === 1280 && process.argv.includes("--preview")) {
    await page.reload();
    await page.screenshot({ path: path.join(path.dirname(demo), "sonda.png") });
  }
  await click("#motion");
  const paused = await canvas();
  await page.waitForTimeout(155);
  assert.equal(await canvas(), paused);
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(
    () => getComputedStyle(document.activeElement).outlineStyle,
  );
  assert.equal(focused, "solid");
  if (!mobile) {
    await page.hover("#listen");
    await page.waitForTimeout(270);
    assert.equal(
      await matrix("#listen", "::before"),
      "matrix(1, 0, 0, 1, 0, 0)",
    );
    await page.hover("#next");
    await page.waitForTimeout(190);
    assert.equal(await matrix("#next svg"), "matrix(1, 0, 0, 1, 3, 0)");
  }
  await click("#listen");
  await page.waitForFunction(() =>
    document.querySelector("#listen").textContent.includes("Pausar"),
  );
  assert.equal(await page.evaluate(() => audio.state), "running");
  await click("#next");
  assert.equal(await page.innerText("h1"), "Bruma");
  assert.notEqual(await canvas(), paused);
  await click("#prev");
  assert.equal(await page.innerText("h1"), "Marea");
  await click("#listen");
  await page.waitForFunction(() => audio.state === "suspended");
  await click("#motion");
  await page.evaluate(() => {
    for (const i of [1, 0, 1, 2])
      document.querySelectorAll(".track")[i].click();
  });
  assert.equal(await page.innerText("h1"), "Duna");
  assert.equal(await page.locator(".track[aria-current=true]").count(), 1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForSelector("#motion.stopped");
  await click("#next");
  const still = await canvas();
  await page.waitForTimeout(170);
  assert.equal(await canvas(), still);
  assert.equal(
    await page
      .locator("#listen")
      .evaluate((el) => getComputedStyle(el, "::before").transitionDuration),
    "0s",
  );
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  await page.focus("#about");
  await page.keyboard.press("Enter");
  await page.waitForSelector("dialog[open]");
  await page.keyboard.press("Escape");
  await page.waitForSelector("dialog[open]", { state: "hidden" });
  assert.equal(await page.evaluate(() => document.activeElement.id), "about");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  await page.close();
  console.log(width, "OK");
}
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const [w, h] of [
      [1280, 800],
      [768, 1024],
      [390, 844],
      [320, 640],
    ])
      await verify(browser, w, h);
  } finally {
    await browser.close();
  }
})();
