const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const path = require("node:path");
const demo = path.resolve(__dirname, "../examples/rama/index.html");
const preview = process.argv.includes("--preview");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const [width, height] of [
      [1120, 760],
      [375, 812],
      [320, 640],
    ]) {
      const p = await browser.newPage({
        viewport: { width, height },
        offline: true,
        hasTouch: width < 400,
        reducedMotion: "reduce",
      });
      const errs = [];
      p.on("pageerror", (e) => errs.push(String(e)));
      p.on("request", (r) => {
        if (!r.url().startsWith("file:")) errs.push(r.url());
      });
      await p.goto(require("url").pathToFileURL(demo).href);
      const image = () => p.locator("canvas").evaluate((c) => c.toDataURL());
      const first = await image();
      const action = (s) => (width < 400 ? p.tap(s) : p.click(s));
      await action("#power");
      assert.notEqual(await image(), first);
      const lit = await image();
      await action("input[value=verde]");
      const green = await image();
      assert.notEqual(green, lit);
      if (preview && width === 1120)
        await p.screenshot({ path: path.join(path.dirname(demo), "rama.png") });
      await p.focus("#angle");
      await p.keyboard.press("ArrowRight");
      assert.equal(await p.inputValue("#angle"), "1");
      await p.mouse.move(135, 204);
      await p.mouse.down();
      await p.mouse.move(260, 204);
      await p.mouse.up();
      assert.notEqual(await p.inputValue("#angle"), "1");
      await p.waitForFunction(
        () =>
          document.getElementById("degrees").textContent ===
          document.getElementById("angle").value + "°",
      );
      assert.notEqual(await image(), green);
      await action("#reset");
      assert.equal(await p.inputValue("#angle"), "0");
      assert.equal(await image(), green);
      assert.equal(await p.getAttribute("#power", "data-on"), "true");
      assert(await p.isChecked("input[value=verde]"));
      await action("#power");
      assert.equal(await p.innerText("#power"), "Encender");
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      assert.deepEqual(errs, []);
      console.log(width, "ok");
      await p.close();
    }
  } finally {
    await browser.close();
  }
})();
