/**
 * verify.cjs —— 端到端自检：生成圆形 + 400m 操场 FIT，校验 FIT 文件头/CRC/RECORD 数量/ZIP 结构。
 * 运行：node verify.cjs
 */
const fs = require("fs");
const path = require("path");
global.window = globalThis;
require("./fit-batch.js");
const Core = globalThis.FitBatchCore;

function assert(cond, msg) {
  if (!cond) throw new Error("断言失败：" + msg);
  console.log("  ✓ " + msg);
}

// FIT 文件的 CRC-16：与 @garmin/fitsdk 内部 CrcCalculator 算法一致（16 项半字节表）
const fitCrcTable = [
  0, 52225, 55297, 5120, 61441, 15360, 10240, 58369,
  40961, 27648, 30720, 46081, 20480, 39937, 34817, 17408
];
function fitCrc(buf, end) {
  let crc = 0;
  for (let i = 0; i < end; i++) {
    const v = buf[i];
    let tmp = fitCrcTable[crc & 15];
    crc = ((crc >> 4) & 4095) ^ tmp ^ fitCrcTable[v & 15];
    tmp = fitCrcTable[crc & 15];
    crc = ((crc >> 4) & 4095) ^ tmp ^ fitCrcTable[(v >> 4) & 15];
  }
  return crc & 0xFFFF;
}

/** 极简 FIT 解码：统计各 global message number 的数据记录数 */
function countMessages(buf) {
  const headerSize = buf[0];
  assert(headerSize === 12 || headerSize === 14, "FIT 文件头长度 = " + headerSize);
  assert(String.fromCharCode(buf[8], buf[9], buf[10], buf[11]) === ".FIT", "FIT 文件头包含 .FIT 标记");
  const counts = {};
  let pos = headerSize;
  const end = buf.length - 2;
  const defs = {};
  while (pos < end) {
    const h = buf[pos++];
    if (h & 0x40) {
      // definition message
      pos++; // reserved
      const arch = buf[pos++];
      const global = buf[pos] | (buf[pos + 1] << 8); pos += 2;
      const local = h & 0x0F; // local message number 在定义头字节里
      const nFields = buf[pos++];
      const fields = [];
      for (let i = 0; i < nFields; i++) {
        const num = buf[pos++];
        const size = buf[pos++];
        const base = buf[pos++];
        fields.push({ num, size, base });
      }
      defs[local] = { global, fields, little: arch === 0 };
      counts["def_" + global] = (counts["def_" + global] || 0) + 1;
    } else if (h & 0x80) {
      // compressed timestamp: local id in bits 5..6
      const local = (h >> 5) & 0x03;
      const d = defs[local];
      if (d) counts[d.global] = (counts[d.global] || 0) + 1;
    } else {
      const local = h & 0x0F;
      const d = defs[local];
      if (d) {
        counts[d.global] = (counts[d.global] || 0) + 1;
        pos += d.fields.reduce((a, f) => a + f.size, 0);
      }
    }
  }
  return counts;
}

function makeCfg(shape) {
  return {
    shape,
    coordSystem: "gcj02",
    center: { lat: 26.399, lng: 106.675 },
    radiusM: shape === "circle" ? 100 : 36.5,
    straightM: 84.39,
    pointsPerLap: 200,
    startDeg: 0,
    clockwise: false,
    laps: 2,
    hrRest: 60,
    hrMax: 180,
    filePrefix: "test",
    dynamics: { mode: "auto", cadence: 180, strideCm: 90, stanceMs: 245 },
    exports: [
      { time: "2026-12-05T07:00", paceSecondsPerKm: 360 },
      { time: "2026-12-06T07:00", paceSecondsPerKm: 365 }
    ]
  };
}

function checkFit(buf, label) {
  console.log("\n[校验 FIT] " + label + "  " + buf.length + " bytes");
  const storedCrc = buf[buf.length - 2] | (buf[buf.length - 1] << 8);
  const calcCrc = fitCrc(buf, buf.length - 2);
  assert(storedCrc === calcCrc, "FIT 文件 CRC 正确 (0x" + calcCrc.toString(16) + ")");
  const counts = countMessages(buf);
  assert((counts[20] || 0) > 100, "RECORD 消息数 = " + counts[20]);
  assert((counts[18] || 0) >= 1, "SESSION 消息存在");
  assert((counts[34] || 0) >= 1, "ACTIVITY 消息存在");
  assert((counts[0] || 0) >= 1, "FILE_ID 消息存在（本 SDK 中 FILE_ID=0）");
  return counts[20];
}

console.log("FitBatchCore version:", Core.version);
const basePoints = Core.makeBasePoints(makeCfg("oval400"));
assert(basePoints.length === 200, "400m 操场底图点数 = 200");
assert(Math.abs(Core.lapLengthMeters(makeCfg("oval400")) - 398.1) < 1, "400m 操场一圈约 398.1 m");

for (const shape of ["oval400", "circle"]) {
  const cfg = makeCfg(shape);
  const result = Core.buildBatch(cfg);
  assert(result.files.length === 2, shape + " 生成 2 份 FIT");
  assert(result.manifest.length === 2, shape + " 清单有 2 行");
  checkFit(result.files[0].data, shape + " / run_01");
  checkFit(result.files[1].data, shape + " / run_02");

  const items = result.files.slice();
  items.push({ name: "manifest.csv", data: Core.manifestCsv(result.manifest) });
  const zip = Core.makeZip(items);
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  console.log("\n[校验 ZIP] " + shape + "  " + zip.length + " bytes");
  assert(dv.getUint32(0, true) === 0x04034b50, "ZIP 本地文件头签名正确");
  assert(dv.getUint32(zip.length - 22, true) === 0x06054b50, "ZIP EOCD 签名正确");
  assert(dv.getUint16(zip.length - 12, true) === 3, "ZIP 包含 3 个文件");
  const nameLen = dv.getUint16(26, true);
  const extraLen = dv.getUint16(28, true);
  const dataLen = dv.getUint32(18, true);
  const firstStart = 30 + nameLen + extraLen;
  const firstFit = zip.subarray(firstStart, firstStart + dataLen);
  assert(firstFit.length === result.files[0].data.length &&
    firstFit.every((b, i) => b === result.files[0].data[i]), "ZIP 内 FIT 与原始字节一致");
  fs.writeFileSync(path.join(__dirname, "sample_" + shape + ".zip"), zip);
}

const circleCfg = makeCfg("circle");
circleCfg.laps = 1;
circleCfg.exports = [{ time: "2026-12-07T08:00", paceSecondsPerKm: 330 }];
const one = Core.buildBatch(circleCfg);
fs.writeFileSync(path.join(__dirname, "sample_circle.fit"), one.files[0].data);
// ---------- 随机模式自检 ----------
console.log("\n[校验 随机模式] 数量 + 日期范围 + 公里数范围");
const rc = {
  count: 12, shape: "oval400", radiusM: 36.5, straightM: 84.39,
  dateStart: "2026-08-01", dateEnd: "2026-10-31",
  timeStart: "06:00", timeEnd: "20:00",
  minKm: 3, maxKm: 10, minPace: 5.5, maxPace: 7,
  minLaps: 5, maxLaps: 15, seed: 20260801
};
const rowsA = Core.randomExports(rc);
const rowsB = Core.randomExports(rc);
assert(rowsA.length === 12, "随机清单数量 = 12");
assert(rowsA.every((r, i) => r.time === rowsB[i].time && r.targetKm === rowsB[i].targetKm),
  "相同种子结果可复现");
assert(rowsA.every(r => r.time.slice(0, 10) >= "2026-08-01" && r.time.slice(0, 10) <= "2026-10-31"),
  "全部日期落在 8-10 月范围内");
assert(rowsA.every(r => r.targetKm >= 3 && r.targetKm <= 10), "全部公里数落在 3-10 km 范围内");
assert(rowsA.every(r => r.laps >= 5 && r.laps <= 15), "全部圈数落在 5-15 圈范围内");
const randomCfg = makeCfg("oval400");
randomCfg.exports = rowsA;
randomCfg.filePrefix = "rnd";
const randomOut = Core.buildBatch(randomCfg);
const maxErr = Math.max(...randomOut.manifest.map((m, i) => Math.abs(m.distanceKm - rowsA[i].targetKm)));
assert(maxErr < 0.3, "每份实际距离命中目标（漂移误差 <3%），最大误差 " + maxErr.toFixed(3) + " km");
assert(new Set(rowsA.map(r => r.time)).size === 12, "12 份开始时间互不重复");
const randomZip = Core.makeZip(randomOut.files.concat([{ name: "manifest.csv", data: Core.manifestCsv(randomOut.manifest) }]));
assert(new DataView(randomZip.buffer, randomZip.byteOffset, randomZip.byteLength).getUint16(randomZip.length - 12, true) === 13,
  "随机模式 ZIP 含 12 份 FIT + 清单");
fs.writeFileSync(path.join(__dirname, "sample_random12.zip"), randomZip);
checkFit(randomOut.files[0].data, "随机模式 / 第 1 份");

// ---------- 严格贴操场模式自检 ----------
console.log("\n[校验 严格贴操场] 尺寸固定 + 圈数命中距离");
const strictCfg = Object.assign({}, rc, { count: 10, minKm: 3, maxKm: 6, minLaps: 3, maxLaps: 20, seed: 99, strictTrack: true });
const strictRows = Core.randomExports(strictCfg);
assert(strictRows.every(r => Math.abs(r.radiusM - 36.5) < 1e-9 && Math.abs(r.straightM - 84.39) < 1e-9),
  "严格模式下所有半径/直道都等于真实 400m 操场尺寸");
assert(strictRows.every(r => r.targetKm >= 3 && r.targetKm <= 6), "标称公里数落在 3-6 km");
const strictOut = Core.buildBatch(Object.assign({}, randomCfg, { exports: strictRows, filePrefix: "strict" }));
assert(strictOut.manifest.every(m => m.distanceKm >= 3 && m.distanceKm <= 6),
  "实际距离也全部落在 3-6 km（已留 3% 漂移余量）");
assert(strictOut.manifest.every(m => m.laps >= 3 && m.laps <= 20), "圈数落在 3-20 圈");
const strictZip = Core.makeZip(strictOut.files.concat([{ name: "manifest.csv", data: Core.manifestCsv(strictOut.manifest) }]));
fs.writeFileSync(path.join(__dirname, "sample_strict10.zip"), strictZip);
checkFit(strictOut.files[0].data, "严格贴操场 / 第 1 份");

// ---------- Keep 兼容格式自检 ----------
console.log("\n[校验 Keep 兼容] FIT + TCX + GPX");
const keepCfg = makeCfg("oval400");
keepCfg.extraFormats = true;
keepCfg.filePrefix = "keep";
keepCfg.exports = [{ time: "2026-09-01T07:00", paceSecondsPerKm: 360 }];
const keepOut = Core.buildBatch(keepCfg);
assert(keepOut.files.map(f => f.name).join(",") === "keep_01.fit,keep_01.tcx,keep_01.gpx", "每份同时产出 FIT/TCX/GPX 三种格式");
assert((keepOut.files[1].data.match(/<Trackpoint>/g) || []).length > 100, "TCX 含完整 Trackpoint");
assert((keepOut.files[2].data.match(/<trkpt /g) || []).length > 100, "GPX 含完整 trkpt");
assert(keepOut.files[2].data.includes("gpxtpx:hr"), "GPX 带心率扩展");
checkFit(keepOut.files[0].data, "Keep 兼容 / FIT");
fs.writeFileSync(path.join(__dirname, "sample_keep_01.tcx"), keepOut.files[1].data);
fs.writeFileSync(path.join(__dirname, "sample_keep_01.gpx"), keepOut.files[2].data);
const keepZip = Core.makeZip(keepOut.files.concat([{ name: "manifest.csv", data: Core.manifestCsv(keepOut.manifest) }]));
fs.writeFileSync(path.join(__dirname, "sample_keep.zip"), keepZip);

console.log("\n全部校验通过。样例文件：sample_oval400.zip / sample_circle.zip / sample_random12.zip / sample_strict10.zip / sample_keep.zip / sample_circle.fit");
