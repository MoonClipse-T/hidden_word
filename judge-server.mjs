// 히든 워드 · 유사도 판정 도우미
// 이 노트북에서만 돈다(127.0.0.1). 게임 화면이 보낸 판정 요청을 이 노트북의 Claude Code 로 넘겨 답을 돌려준다.
// 켜기: "AI 판정 켜기.bat" 을 두 번 누른다. 끄기: 검은 창을 닫는다.
import http from "node:http";
import os from "node:os";
import { spawn } from "node:child_process";

const PORT = 8765;
const MODEL = process.env.HW_MODEL || "sonnet";
const ALLOWED = [/^https:\/\/moonclipse-t\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const okOrigin = (o) => !!o && ALLOWED.some((r) => r.test(o));

function ask(prompt) {
  return new Promise((resolve, reject) => {
    const p = spawn(
      "claude",
      ["-p", "--model", MODEL, "--tools", "", "--strict-mcp-config", "--no-session-persistence",
       "--system-prompt", "너는 단어 유사도 판정기다. 요청받은 JSON 한 줄만 출력한다."],
      { cwd: os.tmpdir(), windowsHide: true }
    );
    let out = "", err = "";
    const timer = setTimeout(() => { p.kill(); reject(new Error("시간 초과")); }, 40000);
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => { clearTimeout(timer); reject(e); });
    p.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 && out.trim()) resolve(out.trim());
      else reject(new Error((out + err).trim().slice(0, 300) || "응답 없음"));
    });
    p.stdin.end(prompt);
  });
}

let ready = null; // null 확인 중 · true 됨 · 문자열 = 안 되는 까닭
async function selfTest() {
  try { await ask('{"ok":true} 를 그대로 출력해.'); ready = true; console.log("  준비 끝. 게임 화면에서 [유사도 판정 인공 지능 연결됨] 이 보이면 됩니다."); }
  catch (e) {
    ready = String(e.message || e);
    console.log("  Claude 를 부르지 못했습니다: " + ready);
    if (/authenticate|login|OAuth/i.test(ready)) console.log("  → 새 터미널에서  claude  를 실행하고  /login  으로 로그인한 뒤 이 창을 다시 켜 주세요.");
  }
}

http.createServer(async (req, res) => {
  const origin = req.headers.origin || "";
  const head = {
    "Access-Control-Allow-Origin": okOrigin(origin) ? origin : "null",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Private-Network": "true",
    "Vary": "Origin",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  };
  const send = (code, obj) => { res.writeHead(code, head); res.end(JSON.stringify(obj)); };
  if (req.method === "OPTIONS") return send(204, {});
  if (!okOrigin(origin)) return send(403, { error: "허용되지 않은 곳" });
  if (req.method === "GET" && req.url.startsWith("/ping")) return send(200, { ok: ready === true, why: ready === true ? "" : ready || "확인 중" });
  if (req.method === "POST" && req.url === "/judge") {
    let body = "";
    for await (const c of req) { body += c; if (body.length > 20000) return send(413, { error: "너무 김" }); }
    let prompt = "";
    try { prompt = String(JSON.parse(body).prompt || ""); } catch { return send(400, { error: "형식" }); }
    if (!prompt || prompt.length > 8000) return send(400, { error: "형식" });
    const t = Date.now();
    try { const text = await ask(prompt); console.log(`  판정 ${((Date.now() - t) / 1000).toFixed(1)}초`); return send(200, { text }); }
    catch (e) { console.log("  실패: " + e.message); return send(502, { error: String(e.message || e) }); }
  }
  send(404, { error: "없음" });
}).listen(PORT, "127.0.0.1", () => {
  console.log(`\n  히든 워드 · 유사도 판정 도우미 (127.0.0.1:${PORT}, 모델 ${MODEL})`);
  console.log("  이 창을 켜 둔 채로 게임을 여세요. 끝나면 창을 닫으면 됩니다.\n  Claude 연결을 확인하는 중…");
  selfTest();
}).on("error", (e) => { console.log(e.code === "EADDRINUSE" ? "  이미 켜져 있습니다. 이 창은 닫아도 됩니다." : "  오류: " + e.message); });
