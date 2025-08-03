// ✅ fenst4r.life CAPTCHA API — Netlify function без canvas, с глитч-искажением текста и поворотом
const crypto = require("crypto");
const fetch = require("node-fetch");

// Простой in-memory стор (в продакшене замените на БД/Redis)
const store = {};

exports.handler = async function(event) {
  const secret = "hmac_dummy_secret";
  const method = event.httpMethod;
  const url = new URL(event.rawUrl || "http://dummy" + event.path);
  const pathname = url.pathname;
  const params = url.searchParams;

  // Генерация случайного поворота от -10 до +10 градусов для текста
  function getRandomRotation() {
    return (Math.random() * 20) - 10;
  }

  // HTML страница капчи по ссылке
  if (method === "GET" && pathname.startsWith("/api/captcha/link/")) {
    const id = pathname.split("/").pop();
    const data = store[id];
    if (!data) return { statusCode: 404, body: "Not found" };

    // Простая страница с вопросом, вариантами, кнопкой и статусом
    const html = `
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <title>fenst4r.life CAPTCHA</title>
  <style>
    body { background: #111; color: #eee; font-family: monospace, monospace; text-align: center; padding: 30px; }
    select, button { font-size: 18px; margin: 12px; padding: 10px 15px; font-family: monospace; }
    #status { margin-top: 15px; font-weight: bold; }
  </style>
</head>
<body>
  <h1>🧠 CAPTCHA проверка</h1>
  <img src="/api/captcha/image/${id}/question.png" alt="Вопрос капчи" width="800" height="120" />
  <br/>
  <select id="answer">
    ${data.options.map(opt => `<option>${opt}</option>`).join("")}
  </select>
  <br/>
  <button onclick="submitCaptcha()">Подтвердить</button>
  <div id="status"></div>

  <script>
    async function submitCaptcha() {
      const answer = document.getElementById("answer").value;
      const res = await fetch("/api/captcha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "${id}",
          token: "${data.token}",
          timestamp: ${data.timestamp},
          correct_hash: "${data.correct_hash}",
          answer
        })
      });
      const json = await res.json();
      document.getElementById("status").innerHTML = json.success
        ? "<span style='color:lime;'>✅ Правильно</span>"
        : "<span style='color:red;'>❌ Неправильно</span>";
    }
  </script>
</body>
</html>
`;

    return {
      statusCode: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
      body: html
    };
  }

  // Получение SVG с глитч-искажением вопроса
  if (method === "GET" && pathname.match(/\/api\/captcha\/image\/(.+?)\/question\.png/)) {
    const id = pathname.split("/")[4];
    const data = store[id];
    if (!data) return { statusCode: 404, body: "Not found" };

    const encodedText = data.question.replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));

    const rotateDeg = getRandomRotation();

    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="120" viewBox="0 0 800 120">
  <style>
    text {
      font-family: "Courier New", Courier, monospace;
      font-size: 36px;
      fill: white;
      filter: url(#glitch);
      transform-origin: 400px 60px;
      transform-box: fill-box;
      transform: rotate(${rotateDeg}deg);
      user-select: none;
    }
    @keyframes flicker {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.6; }
    }
  </style>
  <defs>
    <filter id="glitch" x="-20%" y="-20%" width="140%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.12" numOctaves="3" result="noise" />
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="18" xChannelSelector="R" yChannelSelector="G" />
    </filter>
  </defs>
  <rect width="100%" height="100%" fill="#111" />
  <text x="400" y="80" text-anchor="middle">${encodedText}</text>
</svg>`.trim();

    return {
      statusCode: 200,
      headers: { "Content-Type": "image/svg+xml" },
      body: svg
    };
  }

  // Генерация новой капчи
  if (method === "GET") {
    // Запрос к AI для генерации капчи с нужным форматом
    const prompt = `
Ты — генератор капчи. Выдай строго JSON с вопросом, вариантами и правильным ответом, например:
{
  "question": "Какой из этих предметов не живой?",
  "options": ["Кошка", "Стул", "Собака", "Птица"],
  "correct": "Стул"
}
Без всяких пояснений и доп. текста.
`;

    let replyObj;
    try {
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
      replyObj = JSON.parse(json.reply);
    } catch {
      return { statusCode: 500, body: JSON.stringify({ error: "AI parse fail" }) };
    }

    if (!replyObj.question || !replyObj.options || !replyObj.correct) {
      return { statusCode: 500, body: JSON.stringify({ error: "AI response invalid" }) };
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
        link: `https://fenst4r.life/api/captcha/link/${id}`,
        image_question: `https://fenst4r.life/api/captcha/image/${id}/question.png`
      })
    };
  }

  // Проверка ответа (POST)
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

    const expectedToken = crypto.createHmac("sha256", secret).update(id + "." + timestamp).digest("hex");
    if (token !== expectedToken) {
      return { statusCode: 400, body: JSON.stringify({ success: false, reason: "invalid token" }) };
    }

    if (Date.now() - parseInt(timestamp) > 120000) {
      return { statusCode: 400, body: JSON.stringify({ success: false, reason: "expired" }) };
    }

    const hash = crypto.createHash("sha1").update(answer.toLowerCase()).digest("hex");
    const success = hash === correct_hash;

    if (store[id]) {
      store[id].status = success ? "success" : "fail";
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ success })
    };
  }

  return { statusCode: 404, body: "Not found" };
};
