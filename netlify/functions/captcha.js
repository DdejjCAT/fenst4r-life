const crypto = require("crypto");
const fetch = require("node-fetch");
const fs = require("fs");
const path = require("path");

// Примитивное in-memory хранилище капч (для продакшена — БД или Redis)
const store = {};

exports.handler = async function(event) {
  const secret = "hmac_dummy_secret";
  const method = event.httpMethod;
  const url = new URL(event.rawUrl || ("http://dummy" + event.path));
  const pathname = url.pathname;
  const params = url.searchParams;

  // ==== Страница с капчей (html) по ссылке /api/captcha/link/:id
  if (method === "GET" && pathname.startsWith("/api/captcha/link/")) {
    const id = pathname.split("/").pop();
    const data = store[id];
    if (!data) return { statusCode: 404, body: "Not found" };

    // Загрузка HTML-шаблона из /netlify/functions/public/captcha_page.html
    let html = fs.readFileSync(path.join(__dirname, "public/captcha_page.html"), "utf8");
    html = html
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

  // ==== Статус результата проверки капчи
  if (method === "GET" && pathname.startsWith("/api/captcha/result/")) {
    const id = pathname.split("/").pop();
    if (!store[id]) return { statusCode: 404, body: JSON.stringify({ error: "not found" }) };
    return {
      statusCode: 200,
      body: JSON.stringify({ id, status: store[id].status || "pending" })
    };
  }

  // ==== SVG с вопросом капчи с глитчами и странным текстом
  if (method === "GET" && pathname.match(/\/api\/captcha\/image\/(.+?)\/question\.png/)) {
    const id = pathname.split("/")[4];
    const data = store[id];
    if (!data) return { statusCode: 404, body: "Not found" };

    const encodedText = data.question.replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));

    // Вариативный поворот для "странности"
    const rotateDeg = (Math.random() * 40 - 20).toFixed(2);

    // SVG с глитчами и онлайн-шрифтами
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="120">
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Rubik+Doodle+Shadow&family=Orbitron:wght@900&display=swap');
    .glitched {
      font-family: 'Rubik Doodle Shadow', cursive;
      font-size: 32px;
      fill: #fff;
      filter: url(#glitch);
      transform-origin: center;
      transform-box: fill-box;
      transform: rotate(${rotateDeg}deg);
    }
    .overlay {
      fill: rgba(255, 0, 255, 0.15);
      animation: pulse 2s infinite alternate;
    }
    .censored {
      fill: black;
      font-family: 'Orbitron', monospace;
      font-weight: 900;
    }
    @keyframes pulse {
      0% { opacity: 0.1; }
      100% { opacity: 0.3; }
    }
  </style>
  <defs>
    <filter id="glitch" x="0" y="0" width="200%" height="200%">
      <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" result="noise" />
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="8" xChannelSelector="R" yChannelSelector="G" />
    </filter>
  </defs>
  <rect width="100%" height="100%" fill="#111" />
  <rect x="50" y="20" width="700" height="45" class="overlay" />
  <text x="400" y="60" text-anchor="middle" class="glitched">${encodedText}</text>
  <!-- Цензурные полосы -->
  <rect x="200" y="40" width="80" height="25" class="censored" />
  <rect x="550" y="40" width="100" height="25" class="censored" />
</svg>`.trim();

    return {
      statusCode: 200,
      headers: { "Content-Type": "image/svg+xml" },
      body: svg
    };
  }

  // ==== Генерация новой капчи (GET /api/captcha?link=true)
  if (method === "GET") {
    const callback = params.get("callback") || null;
    const useLink = params.get("link") === "true";
    const useClassic = params.get("mode") === "classic";

    // Для классической капчи (пример) или запрос к ИИ
    let replyObj;
    if (useClassic) {
      replyObj = {
        question: "Сколько будет 2 + 3?",
        options: ["4", "5", "6", "7"],
        correct: "5"
      };
    } else {
      // Реальный вызов ИИ, можно менять prompt на более подходящий
      const prompt = `
Ты — генератор капч. Придумай вопрос, который сложно понять нейросети, но просто человеку. Формат строго JSON:
{"question":"...","options":["...","...","..."],"correct":"..."}
Без лишних объяснений, только JSON!`;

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
        return {
          statusCode: 500,
          body: JSON.stringify({ error: "AI parse fail", raw: json.reply })
        };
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

  // ==== Проверка ответа капчи (POST /api/captcha)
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
    if (Date.now() - parseInt(timestamp) > 2 * 60 * 1000) {
      return { statusCode: 400, body: JSON.stringify({ success: false, reason: "expired" }) };
    }

    const hash = crypto.createHash("sha1").update(answer.toLowerCase()).digest("hex");
    const success = hash === correct_hash;

    if (store[id]) {
      store[id].status = success ? "success" : "fail";
      if (store[id].callback) {
        // Уведомляем внешний сервис о результате проверки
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
