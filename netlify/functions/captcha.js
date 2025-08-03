const crypto = require("crypto");
const fetch = require("node-fetch");

const store = {};

exports.handler = async function(event) {
  const secret = "hmac_dummy_secret";
  const method = event.httpMethod;
  const url = new URL(event.rawUrl || "http://dummy" + event.path);
  const pathname = url.pathname;
  const params = url.searchParams;

  function splitTextLines(text, maxLen) {
    const words = text.split(" ");
    const lines = [];
    let currentLine = "";
    for (const w of words) {
      if ((currentLine + " " + w).trim().length <= maxLen) {
        currentLine = (currentLine + " " + w).trim();
      } else {
        lines.push(currentLine);
        currentLine = w;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines;
  }

  // === Существующие маршруты капчи ===

  if (method === "GET" && pathname.startsWith("/api/captcha/link/")) {
    const id = pathname.split("/").pop();
    const data = store[id];
    if (!data) return { statusCode: 404, body: "Not found" };

    const html = `
<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<title>fenst4r.life CAPTCHA</title>
<style>
  body { background: #111; color: #fff; font-family: monospace, monospace; text-align: center; margin-top: 40px; }
  button, select { font-size: 16px; padding: 8px 12px; margin: 8px; }
  img { max-width: 90%; height: auto; }
</style>
</head>
<body>
  <h1>🧠 Подтверждение CAPTCHA</h1>
  <img src="/api/captcha/image/${id}/question.png" alt="Вопрос" /><br/>
  <select id="answer">${data.options.map(opt => `<option>${opt}</option>`).join("")}</select><br>
  <button onclick="submitCaptcha()">Подтвердить</button>
  <div id="status"></div>

  <script>
    async function submitCaptcha() {
      const res = await fetch("/api/captcha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "${id}",
          token: "${data.token}",
          timestamp: ${data.timestamp},
          correct_hash: "${data.correct_hash}",
          answer: document.getElementById("answer").value
        })
      });
      const json = await res.json();
      if(json.success) {
        if(json.correct) {
          document.getElementById("status").innerHTML = "<span style='color:lime'>✅ Верно!</span>";
        } else {
          document.getElementById("status").innerHTML = "<span style='color:red'>❌ Неверно!</span>";
        }
      } else {
        document.getElementById("status").innerHTML = "<span style='color:orange'>Ошибка: " + (json.reason || "unknown") + "</span>";
      }
    }
  </script>
</body>
</html>`;

    return {
      statusCode: 200,
      headers: { "Content-Type": "text/html" },
      body: html
    };
  }

  if (method === "GET" && pathname.startsWith("/api/captcha/result/")) {
    const id = pathname.split("/").pop();
    if (!store[id]) return { statusCode: 404, body: JSON.stringify({ error: "not found" }) };
    return {
      statusCode: 200,
      body: JSON.stringify({ id, status: store[id].status })
    };
  }

  if (method === "GET" && pathname.match(/\/api\/captcha\/image\/(.+?)\/question\.png/)) {
    const id = pathname.split("/")[4];
    const data = store[id];
    if (!data) return { statusCode: 404, body: "Not found" };

    const maxLineLen = 35; // макс длина строки для переноса
    const lines = splitTextLines(data.question, maxLineLen);
    const fontSize = 28;
    const lineHeight = fontSize + 10;
    const svgHeight = lineHeight * lines.length + 40;

    const encodedLines = lines.map(line =>
      line.replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]))
    );

    const textLinesSvg = encodedLines.map((line, i) =>
      `<text x="20" y="${40 + i * lineHeight}" font-family="Courier New, monospace" font-size="${fontSize}" fill="#fff" filter="url(#glitch)" user-select="none">${line}</text>`
    ).join("\n");

    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${svgHeight}" viewBox="0 0 800 ${svgHeight}">
  <defs>
    <filter id="glitch" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="3" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="15" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
  </defs>
  <rect width="100%" height="100%" fill="#111"/>
  ${textLinesSvg}
</svg>`.trim();

    return {
      statusCode: 200,
      headers: { "Content-Type": "image/svg+xml" },
      body: svg
    };
  }

  if (method === "GET") {
    // === Новый маршрут для демо страницы ===
    if (pathname === "/api/captcha/demo") {
      const origin = event.headers?.origin || `https://${event.headers.host || "fenst4r.life"}`;
      const baseUrl = origin.endsWith("/") ? origin.slice(0, -1) : origin;

      const html = `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>fenst4r.life CAPTCHA Demo & API</title>
  <style>
    body { background: #111; color: #eee; font-family: monospace, monospace; padding: 20px; max-width: 900px; margin: auto; }
    h1, h2 { color: #ff55cc; }
    button { cursor: pointer; padding: 8px 16px; font-size: 16px; background: #222; color: #fff; border: none; border-radius: 4px; }
    select, input[type=text] { font-size: 16px; padding: 6px; }
    pre { background: #222; padding: 12px; border-radius: 6px; overflow-x: auto; }
    #captcha-block { border: 1px solid #444; padding: 15px; border-radius: 6px; margin-bottom: 20px; }
    #status { margin-top: 10px; font-weight: bold; min-height: 24px; }
    label { display: block; margin-top: 12px; }
    img { max-width: 100%; }
    a { color: #ff88cc; }
  </style>
</head>
<body>
  <h1>fenst4r.life CAPTCHA Demo & API</h1>

  <section id="captcha-block">
    <h2>1. Генерация новой CAPTCHA</h2>
    <button id="btn-gen">Сгенерировать капчу</button>
    <div id="captcha-info" style="margin-top: 16px;"></div>
    <div id="captcha-visual" style="margin-top: 12px;"></div>
  </section>

  <section id="answer-block" style="display:none;">
    <h2>2. Проверка ответа</h2>
    <label>Выберите ответ:
      <select id="answer-select"></select>
    </label>
    <button id="btn-check">Проверить</button>
    <div id="status"></div>
  </section>

  <section id="api-info" style="margin-top:40px;">
    <h2>API капчи</h2>
    <h3>Генерация капчи (GET /api/captcha)</h3>
    <pre>{
  "id": "...",
  "timestamp": 1689999999999,
  "token": "...",
  "question": "...",
  "options": ["...", "...", "..."],
  "correct_hash": "...",
  "link": "https://fenst4r.life/api/captcha/link/...",
  "image_question": "https://fenst4r.life/api/captcha/image/.../question.png"
}</pre>

    <h3>Проверка ответа (POST /api/captcha)</h3>
    <pre>{
  "id": "...",
  "token": "...",
  "timestamp": 1689999999999,
  "correct_hash": "...",
  "answer": "выбранный вариант"
}</pre>

    <h3>Получение статуса (GET /api/captcha/result/{id})</h3>
    <pre>{
  "id": "...",
  "status": "pending|success|fail"
}</pre>
  </section>

<script>
  const baseUrl = "${baseUrl}";

  let currentCaptcha = null;

  async function generateCaptcha() {
    document.getElementById("captcha-info").textContent = "Загрузка...";
    document.getElementById("captcha-visual").innerHTML = "";
    document.getElementById("status").textContent = "";
    document.getElementById("answer-block").style.display = "none";

    try {
      const res = await fetch(baseUrl + "/api/captcha?link=false");
      const json = await res.json();

      currentCaptcha = json;

      let infoHtml = "<b>Вопрос:</b> " + json.question + "<br>";
      infoHtml += "<b>Варианты ответа:</b> " + json.options.join(", ") + "<br>";
      infoHtml += \`<b>SVG вопрос:</b> <a href="\${json.image_question}" target="_blank">\${json.image_question}</a><br>\`;
      infoHtml += \`<b>Ссылка с формой:</b> <a href="\${json.link || json.iframe_url}" target="_blank">\${json.link || json.iframe_url}</a>\`;
      document.getElementById("captcha-info").innerHTML = infoHtml;

      document.getElementById("captcha-visual").innerHTML = '<img src="' + json.image_question + '" alt="Вопрос капчи" />';

      const select = document.getElementById("answer-select");
      select.innerHTML = "";
      json.options.forEach(opt => {
        const option = document.createElement("option");
        option.value = opt;
        option.textContent = opt;
        select.appendChild(option);
      });

      document.getElementById("answer-block").style.display = "block";
    } catch (e) {
      document.getElementById("captcha-info").textContent = "Ошибка при загрузке капчи: " + e.message;
    }
  }

  async function checkAnswer() {
    if (!currentCaptcha) return alert("Сначала сгенерируйте капчу");

    const answer = document.getElementById("answer-select").value;

    document.getElementById("status").textContent = "Проверка...";
    try {
      const res = await fetch(baseUrl + "/api/captcha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: currentCaptcha.id,
          token: currentCaptcha.token,
          timestamp: currentCaptcha.timestamp,
          correct_hash: currentCaptcha.correct_hash,
          answer: answer
        })
      });
      const json = await res.json();
      if(json.success) {
        document.getElementById("status").innerHTML = json.correct
          ? "<span style='color:lime'>✅ Ответ верный!</span>"
          : "<span style='color:red'>❌ Ответ неверный.</span>";
      } else {
        document.getElementById("status").innerHTML = "<span style='color:orange'>Ошибка: " + (json.reason || "unknown") + "</span>";
      }
    } catch (e) {
      document.getElementById("status").textContent = "Ошибка сети: " + e.message;
    }
  }

  document.getElementById("btn-gen").addEventListener("click", generateCaptcha);
  document.getElementById("btn-check").addEventListener("click", checkAnswer);
</script>

</body>
</html>`;

      return {
        statusCode: 200,
        headers: { "Content-Type": "text/html" },
        body: html
      };
    }

    // === обычная генерация капчи GET /api/captcha ===

    const callback = params.get("callback") || null;
    const useLink = params.get("link") === "true";
    const useClassic = params.get("mode") === "classic";

    let replyObj;
    if (useClassic) {
      replyObj = {
        question: "Сколько будет 2 + 3?",
        options: ["4", "5", "6"],
        correct: "5"
      };
    } else {
      const prompt = `
Ты — генератор капч. Придумай вопрос, который сложно понять ИИ, но просто человеку. Ни в коем случае не используй капчи с прочим фото (по типу "цвет того-то на фото") 
Формат строго JSON:
{
  "question": "текст вопроса",
  "options": ["вариант 1", "вариант 2", "вариант 3", "вариант 4"],
  "correct": "правильный вариант"
}
Без дополнительных комментариев и текста.
`;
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

    const origin = event.headers?.origin || `https://${event.headers.host || "fenst4r.life"}`;
    const baseUrl = origin.endsWith("/") ? origin.slice(0, -1) : origin;

    return {
      statusCode: 200,
      body: JSON.stringify({
        id,
        timestamp,
        token,
        question: replyObj.question,
        options: replyObj.options,
        correct_hash,
        link: useLink ? `${baseUrl}/api/captcha/link/${id}` : null,
        image_question: `${baseUrl}/api/captcha/image/${id}/question.png`
      })
    };
  }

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
    const correct = hash === correct_hash;

    if (store[id]) {
      store[id].status = correct ? "success" : "fail";
      if (store[id].callback) {
        fetch(store[id].callback, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, success: correct })
        }).catch(() => {});
      }
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ success: true, correct })
    };
  }

  return { statusCode: 404, body: "Not found" };
};
