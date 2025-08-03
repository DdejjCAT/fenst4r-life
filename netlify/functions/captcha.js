// ✅ Netlify-style handler for full fenst4r.life CAPTCHA API
const crypto = require("crypto");
const fetch = require("node-fetch");
const { createCanvas, registerFont } = require("canvas");
const fs = require("fs");
const path = require("path");

const FONT_DIR = path.join(__dirname, "fonts");
registerFont(path.join(FONT_DIR, "1.ttf"), { family: "Font1" });
registerFont(path.join(FONT_DIR, "2.ttf"), { family: "Font2" });

// In-memory store (use DB or Redis in prod)
const store = {};

exports.handler = async function(event) {
  const secret = "hmac_dummy_secret";
  const method = event.httpMethod;
  const url = new URL(event.rawUrl || "http://dummy" + event.path);
  const pathname = url.pathname;
  const params = url.searchParams;

  // Route: GET /api/captcha/link/:id → HTML page
  if (method === "GET" && pathname.startsWith("/api/captcha/link/")) {
    const id = pathname.split("/").pop();
    const data = store[id];
    if (!data) return { statusCode: 404, body: "Not found" };

    const html = fs.readFileSync(path.join(__dirname, "public/captcha_page.html"), "utf8")
      .replace(/__QUESTION__/g, data.question)
      .replace(/__OPTIONS__/g, data.options.map(opt => `<option>${opt}</option>`).join(""))
      .replace(/__ID__/g, id)
      .replace(/__TOKEN__/g, data.token)
      .replace(/__TIMESTAMP__/g, data.timestamp)
      .replace(/__CORRECT_HASH__/g, data.correct_hash);

    return {
      statusCode: 200,
      headers: { "Content-Type": "text/html" },
      body: html
    };
  }

  // Route: GET /api/captcha/result/:id
  if (method === "GET" && pathname.startsWith("/api/captcha/result/")) {
    const id = pathname.split("/").pop();
    if (!store[id]) return { statusCode: 404, body: JSON.stringify({ error: "not found" }) };
    return {
      statusCode: 200,
      body: JSON.stringify({ id, status: store[id].status })
    };
  }

  // Route: GET /api/captcha/image/:id/question.png
  if (method === "GET" && pathname.match(/\/api\/captcha\/image\/(.+?)\/question\.png/)) {
    const id = pathname.split("/")[4];
    const data = store[id];
    if (!data) return { statusCode: 404, body: "Not found" };

    const canvas = createCanvas(800, 100);
    const ctx = canvas.getContext("2d");
    const font = Math.random() < 0.5 ? "Font1" : "Font2";
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, 800, 100);
    ctx.fillStyle = "#fff";
    ctx.font = `30px ${font}`;
    ctx.fillText(data.question, 20, 60);

    return {
      statusCode: 200,
      headers: { "Content-Type": "image/png" },
      body: canvas.toBuffer("image/png").toString("base64"),
      isBase64Encoded: true
    };
  }

  // Route: GET /api/captcha — generate new captcha
  if (method === "GET") {
    const callback = params.get("callback") || null;
    const useLink = params.get("link") === "true";
    const useClassic = params.get("mode") === "classic";

    const prompt = useClassic
      ? `{"question":"Сколько будет 2 + 3?","options":["4","5","6"],"correct":"5"}`
      : `Ты — генератор капч. Придумай вопрос, сложный для ИИ, но простой человеку.\n{"question":"...","options":[...],"correct":"..."}`;

    let replyObj;
    if (useClassic) {
      replyObj = JSON.parse(prompt);
    } else {
      const res = await fetch("https://fenst4r.life/api/ai_v3", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile: "custom",
          message: prompt,
          need_search: false,
          flags: { raw: true, clean: true, string: false }
        })
      });

      const json = await res.json();
      try {
        replyObj = JSON.parse(json.reply);
      } catch {
        return { statusCode: 500, body: JSON.stringify({ error: "AI parse fail", raw: json.reply }) };
      }
    }

    const id = crypto.randomUUID();
    const timestamp = Date.now();
    const token = crypto.createHmac("sha256", secret).update(id + "." + timestamp).digest("hex");
    const correct_hash = crypto.createHash("sha1").update(replyObj.correct.toLowerCase()).digest("hex");

    store[id] = {
      id,
      question: replyObj.question,
      options: replyObj.options,
      correct_hash,
      timestamp,
      token,
      callback,
      status: "pending"
    };

    return {
      statusCode: 200,
      body: JSON.stringify({
        id,
        timestamp,
        token,
        question: replyObj.question,
        options: replyObj.options,
        correct_hash,
        link: useLink ? `https://fenst4r.life/api/captcha/link/${id}` : null,
        image_question: `https://fenst4r.life/api/captcha/image/${id}/question.png`
      })
    };
  }

  // Route: POST /api/captcha — check answer
  if (method === "POST") {
    let body;
    try {
      body = JSON.parse(event.body);
    } catch {
      return { statusCode: 400, body: JSON.stringify({ success: false, reason: "bad JSON" }) };
    }

    const { id, token, timestamp, correct_hash, answer } = body;
    if (!id || !token || !timestamp || !correct_hash || !answer) {
      return { statusCode: 400, body: JSON.stringify({ success: false, reason: "missing fields" }) };
    }

    const validToken = crypto.createHmac("sha256", secret).update(id + "." + timestamp).digest("hex");
    if (token !== validToken) {
      return { statusCode: 400, body: JSON.stringify({ success: false, reason: "invalid token" }) };
    }
    if (Date.now() - parseInt(timestamp) > 120000) {
      return { statusCode: 400, body: JSON.stringify({ success: false, reason: "expired" }) };
    }

    const hash = crypto.createHash("sha1").update(answer.toLowerCase()).digest("hex");
    const success = hash === correct_hash;

    if (store[id]) {
      store[id].status = success ? "success" : "fail";
      if (store[id].callback) {
        fetch(store[id].callback, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, success })
        }).catch(() => {});
      }
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ success })
    };
  }

  return { statusCode: 404, body: "Not found" };
};
