/**
 * smoke.cjs —— 用 jsdom 跑一遍真实 DOM，验证界面初始化、随机生成、预览与打包不报错。
 * 仅开发调试用，不参与线上部署。
 */
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const core = fs.readFileSync(path.join(__dirname, "fit-batch.js"), "utf8");
// 内联时转义 </script>，避免核心文件头部注释提前闭合标签
const inlineCore = core.replace(/<\/script/gi, "<\\/script");
const page = html.replace(
  '<script src="fit-batch.js"></script>',
  "<script>\n" + inlineCore + "\n</script>"
);

const errors = [];
const vc = new VirtualConsole();
vc.on("jsdomError", (e) => errors.push("jsdomError: " + e.message));
vc.on("error", (m) => errors.push("console.error: " + m));

const dom = new JSDOM(page, {
  runScripts: "dangerously",
  pretendToBeVisual: true,
  url: "https://example.com/",
  virtualConsole: vc,
  beforeParse(window) {
    window.TextEncoder = TextEncoder;
    window.TextDecoder = TextDecoder;
    window.devicePixelRatio = 1;
    window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    window.scrollTo = () => {};
    window.URL.createObjectURL = () => "blob:test";
    window.URL.revokeObjectURL = () => {};
    window.HTMLAnchorElement.prototype.click = function () {};
    const ctx = new Proxy({}, {
      get(target, prop) {
        if (prop === "canvas") return { width: 1200, height: 720 };
        if (prop === "measureText") return () => ({ width: 10 });
        if (prop === "createLinearGradient") return () => ({ addColorStop() {} });
        return typeof target[prop] === "function" ? target[prop] : (() => {});
      },
      set(target, prop, value) { target[prop] = value; return true; }
    });
    window.HTMLCanvasElement.prototype.getContext = () => ctx;
  }
});

const w = dom.window;
const d = w.document;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function assert(cond, msg) {
  if (!cond) throw new Error("断言失败：" + msg);
  console.log("  ✓ " + msg);
}

(async () => {
  await wait(300);
  console.log("[smoke] 初始化");
  assert(!d.getElementById("log").textContent.includes("加载失败"), "核心模块加载成功");
  assert(d.getElementById("shapeStats").textContent.includes("一圈长度"), "轨迹统计已渲染");
  assert(d.querySelectorAll("#exportRows tr").length === 3, "默认生成 3 行导出清单");
  assert(d.getElementById("trackCanvas").width > 0, "Canvas 已初始化");

  console.log("[smoke] 随机生成");
  d.getElementById("exportCount").value = "6";
  d.getElementById("randomFill").click();
  await wait(120);
  assert(d.querySelectorAll("#exportRows tr").length === 6, "随机清单生成 6 行");
  assert(d.getElementById("log").textContent.includes("随机生成 6 份"), "随机生成日志正常");
  const firstKm = d.querySelector("#exportRows .row-km").value;
  assert(Number(firstKm) >= 3 && Number(firstKm) <= 10, "目标公里数在 3–10 范围内");

  console.log("[smoke] 预览");
  d.getElementById("previewBtn").click();
  await wait(120);
  assert(d.getElementById("log").textContent.includes("预览已更新"), "预览刷新成功");

  console.log("[smoke] 生成 ZIP");
  d.getElementById("generateBtn").click();
  await wait(1200);
  const log = d.getElementById("log").textContent;
  assert(log.includes("生成完成"), "生成流程完成");
  assert(d.getElementById("shareZipBtn").disabled === false, "生成后分享按钮启用");
  assert(!d.querySelector(".busy"), "忙碌遮罩已移除");

  if (errors.length) {
    console.log("\n捕获到的运行时错误：\n" + errors.join("\n"));
    process.exit(1);
  }
  console.log("\n全部界面冒烟测试通过。");
  dom.window.close();
})().catch((err) => {
  console.error("\n" + err.message);
  if (errors.length) console.error("运行时错误：\n" + errors.join("\n"));
  process.exit(1);
});
