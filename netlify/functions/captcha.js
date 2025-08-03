const crypto = require("crypto");
const fetch = require("node-fetch");

const store = {}; // В памяти, замените на БД для продакшна
const secret = "hmac_dummy_secret";

exports.handler = async function(event) {
  const method = event.httpMethod;
  const url = new URL(event.rawUrl || ("http://dummy" + event.path));
  const pathname = url.pathname;
  const params = url.searchParams;

  // ======== HTML страница с капчей ========
  if (method === "GET" && pathname.startsWith("/api/captcha/link/")) {
    const id = pathname.split("/").pop();
    const data = store[id];
    if (!data) return { statusCode: 404, body: "Not found" };

    // Простая HTML-страница с вопросом и вариантами
    const html = `
      <!DOCTYPE html>
      <html lang="ru">
      <head>
        <meta charset="UTF-8" />
        <title>fenst4r.life CAPTCHA</title>
        <style>
          body { background: #111; color: #fff; font-family: monospace, Courier New, monospace; text-align: center; padding: 40px; }
          select, button { font-size: 18px; padding: 10px 15px; margin: 10px; }
        </style>
      </head>
      <body>
        <h1>🧠 CAPTCHA Проверка</h1>
        <img src="/api/captcha/image/${id}/question.png" alt="Вопрос" style="max-width:90%; margin-bottom:20px;" />
        <br />
        <select id="answer">
          ${data.options.map(opt => `<option>${opt}</option>`).join("")}
        </select>
        <br />
        <button onclick="submitCaptcha()">Подтвердить</button>
        <div id="status" style="margin-top:20px; font-weight:bold;"></div>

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
              ? '<span style="color:lime">✅ Правильно!</span>'
              : '<span style="color:red">❌ Неверно, попробуйте снова.</span>';
          }
        </script>
      </body>
      </html>
    `;

    return {
      statusCode: 200,
      headers: { "Content-Type": "text/html" },
      body: html
    };
  }

  // ======== SVG с вопросом ========
  if (method === "GET" && pathname.match(/^\/api\/captcha\/image\/([^/]+)\/question\.png$/)) {
    const id = pathname.split("/")[4];
    const data = store[id];
    if (!data) return { statusCode: 404, body: "Not found" };

    const encodedText = data.question.replace(/[&<>"']/g, c => ({
      '&': "&amp;",
      '<': "&lt;",
      '>': "&gt;",
      '"': "&quot;",
      "'": "&apos;"
    }[c]));

    // Случайный угол поворота от -25 до +25
    const rotateDeg = (Math.random() * 50 - 25).toFixed(2);

    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="800" height="120" viewBox="0 0 800 120" >
        <style>
          text {
            font-family: "Courier New", Courier, monospace;
            font-size: 36px;
            fill: white;
            filter: url(#glitch);
            transform-origin: 400px 60px;
            transform-box: fill-box;
            transform: rotate(${rotateDeg}deg);
          }
          rect.overlay {
            fill: rgba(255, 0, 255, 0.1);
            animation: pulse 2s infinite alternate;
          }
          @keyframes pulse {
            0% { opacity: 0.1; }
            100% { opacity: 0.3; }
          }
        </style>
        <defs>
          <filter id="glitch" x="0" y="0" width="200%" height="200%">
            <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" result="noise"/>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="8" xChannelSelector="R" yChannelSelector="G"/>
          </filter>
        </defs>
        <rect width="100%" height="100%" fill="#111"/>
        <rect x="50" y="30" width="700" height="60" class="overlay" />
        <text x="400" y="80" text-anchor="middle">${encodedText}</text>
      </svg>
    `.trim();

    return {
      statusCode: 200,
      headers: { "Content-Type": "image/svg+xml" },
      body: svg
    };
  }

  // ======== Генерация капчи GET /api/captcha ========
  if (method === "GET" && pathname === "/api/captcha") {
    const callback = params.get("callback") || null;
    // Пример классической капчи для упрощения, можно интегрировать AI-запрос
    const replyObj = {
      question: "Какой из этих объектов является живым?",
      options: ["Камень", "Дерево", "Стул", "Часы"],
      correct: "Дерево"
    };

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
        link: `https://fenst4r.life/api/captcha/link/${id}`,
        image_question: `https://fenst4r.life/api/captcha/image/${id}/question.png`
      }),
      headers: { "Content-Type": "application/json" }
    };
  }

  // ======== Проверка ответа POST /api/captcha ========
  if (method === "POST" && pathname === "/api/captcha") {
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

    // Проверка токена и времени
    const validToken = crypto.createHmac("sha256", secret).update(id + "." + timestamp).digest("hex");
    if (token !== validToken) {
      return { statusCode: 400, body: JSON.stringify({ success: false, reason: "invalid token" }) };
    }
    if (Date.now() - parseInt(timestamp) > 120000) { // 2 минуты
      return { statusCode: 400, body: JSON.stringify({ success: false, reason: "expired" }) };
    }

    const answerHash = crypto.createHash("sha1").update(answer.toLowerCase()).digest("hex");
    const success = answerHash === correct_hash;

    if (store[id]) {
      store[id].status = success ? "success" : "fail";
      if (store[id].callback) {
        // Отправляем результат на callback
        fetch(store[id].callback, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, success })
        }).catch(() => {});
      }
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ success }),
      headers: { "Content-Type": "application/json" }
    };
  }

  return { statusCode: 404, body: "Not found" };
};
