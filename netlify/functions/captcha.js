const crypto = require("crypto");
const fetch = require("node-fetch");
const AUTOCHECK_INTERVAL = 10 * 60 * 1000; // 10 минут
const lastSuccessByIp = {};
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

  // --------------- Отдача страницы с инструкцией и примером ---------------
  if (method === "GET" && pathname === "/api/captcha/demo") {
    const origin = event.headers?.origin || `https://${event.headers.host || "fenst4r.life"}`;
    const baseUrl = origin.endsWith("/") ? origin.slice(0, -1) : origin;

    const html = `
<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>fenst4r.life CAPTCHA Demo</title>
<style>
  body { background: #111; color: #eee; font-family: Arial, sans-serif; max-width: 700px; margin: 40px auto; padding: 0 20px; }
  h1, h2 { color: #ff4fd8; }
  code { background: #222; padding: 3px 6px; border-radius: 4px; color: #0ff; }
  pre { background: #222; padding: 12px; border-radius: 6px; overflow-x: auto; }
  #captcha-container { margin-top: 20px; }
  button { background: #ff4fd8; border: none; color: white; padding: 8px 14px; border-radius: 5px; cursor: pointer; font-size: 16px; }
  button:hover { background: #e03fc2; }
  select { font-size: 16px; padding: 6px; margin-right: 10px; }
  a { color: #ff4fd8; text-decoration: none; }
  a:hover { text-decoration: underline; }
</style>
</head>
<body>
  <h1>fenst4r.life CAPTCHA Demo</h1>
  <p>Это демонстрационная страница капчи fenst4r.life с виджетом для быстрой интеграции на ваш сайт.</p>
  
  <h2>1. Как использовать API капчи напрямую</h2>
  <p>Чтобы получить новую капчу, сделайте GET-запрос на <code>/api/captcha</code>:</p>
  <pre>
GET ${baseUrl}/api/captcha
  </pre>
  <p>Пример ответа (JSON):</p>
  <pre>
{
  "id": "uuid",
  "timestamp": 1234567890,
  "token": "hmac_token",
  "question": "Вопрос капчи",
  "options": ["ответ1", "ответ2", "ответ3", "ответ4"],
  "correct_hash": "sha1_hash",
  "link": null,
  "image_question": "https://fenst4r.life/api/captcha/image/uuid/question.png"
}
  </pre>

  <p>Для проверки ответа сделайте POST на <code>/api/captcha</code> с JSON телом:</p>
  <pre>
{
  "id": "uuid",
  "token": "hmac_token",
  "timestamp": 1234567890,
  "correct_hash": "sha1_hash",
  "answer": "выбранный ответ"
}
  </pre>
  <p>Ответ:</p>
  <pre>
{
  "success": true,
  "correct": true
}
  </pre>

  <h3>Параметр <code>link</code></h3>
  <p>Если добавить параметр <code>?link=true</code> к запросу, в ответе будет поле <code>link</code> — ссылка для прохождения капчи с интерактивным подтверждением.</p>

  <h3>Параметр <code>autocheck</code></h3>
  <p>По умолчанию, если ваш IP недавно успешно прошёл капчу (в течение 10 минут), сервер автоматически пропускает повторное подтверждение — возвращая JSON с <code>autopassed: true</code>.</p>
  <p>Если хотите отключить автоподтверждение и всегда получать новую капчу, добавьте <code>?autocheck=false</code> к запросу, например:</p>
  <pre>GET ${baseUrl}/api/captcha?autocheck=false</pre>
  <p>Параметры можно комбинировать, например:</p>
  <pre>GET ${baseUrl}/api/captcha?link=true&amp;autocheck=false</pre>
  <p>— получите ссылку на капчу, но без автоподтверждения.</p>

  <h2>2. Виджет капчи для быстрого встраивания</h2>
  <p>Подключите скрипт виджета и создайте контейнер, затем инициализируйте виджет:</p>
  <pre><code>&lt;!-- Контейнер для капчи --&gt;
&lt;div id="captcha-container"&gt;&lt;/div&gt;

&lt;!-- Подключение виджета --&gt;
&lt;script src="${baseUrl}/api/captcha/widget"&gt;&lt;/script&gt;

&lt;script&gt;
  const container = document.getElementById("captcha-container");
  const widget = new Fenst4rCaptcha(container, function(captchaId) {
    alert("Капча пройдена! ID: " + captchaId);
    // Здесь можно выполнить действие после успешной проверки (например, включить кнопку отправки формы)
  });
&lt;/script&gt;
  </code></pre>

  <h2>3. Внешний вид виджета</h2>
  <div id="captcha-container"></div>

  <script src="${baseUrl}/api/captcha/widget"></script>
  <script>
    const container = document.getElementById("captcha-container");
    const widget = new Fenst4rCaptcha(container, function(captchaId) {
      alert("Капча пройдена! ID: " + captchaId);
    });
  </script>

  <hr>
  <p>Разработано fenst4r.life &mdash; frCAPTCHA.</p>
</body>
</html>
    `.trim();

    return {
      statusCode: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
      body: html
    };
  }

  // --------------- JS-виджет капчи --------------------
  if (method === "GET" && pathname === "/api/captcha/widget") {
    const origin = event.headers?.origin || `https://${event.headers.host || "fenst4r.life"}`;
    const baseUrl = origin.endsWith("/") ? origin.slice(0, -1) : origin;

    const js = `
(() => {
  const baseUrl = "${baseUrl}";
  
  function createElem(tag, attrs = {}, parent) {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([k,v]) => el.setAttribute(k,v));
    if (parent) parent.appendChild(el);
    return el;
  }

  class Fenst4rCaptcha {
    constructor(container, onSuccess) {
      this.container = container;
      this.onSuccess = onSuccess;
      this.state = null;
      this.render();
      this.loadCaptcha();
    }
    render() {
      this.container.innerHTML = "";
      this.questionImg = createElem("img", {alt:"Captcha question", style:"max-width:100%;margin-bottom:10px;"}, this.container);
      this.select = createElem("select", {style:"font-size:16px;padding:4px;min-width:120px;margin-right:8px;"}, this.container);
      this.btn = createElem("button", {}, this.container);
      this.btn.textContent = "Проверить";
      this.status = createElem("div", {style:"margin-top:8px;min-height:24px;"}, this.container);
      this.btn.addEventListener("click", () => this.checkAnswer());
    }
    async loadCaptcha() {
      this.status.textContent = "Загрузка капчи...";
      try {
        res = await fetch(baseUrl + "/api/captcha?link=false");
        if (!res.ok) throw new Error("Ошибка загрузки");
        json = await res.json();
        this.state = json;
        this.questionImg.src = json.image_question;
        this.select.innerHTML = "";
        json.options.forEach(opt => {
          option = document.createElement("option");
          option.value = opt;
          option.textContent = opt;
          this.select.appendChild(option);
        });
        this.status.textContent = "";
      } catch(e) {
        this.status.textContent = "Ошибка: " + e.message;
      }
    }
    async checkAnswer() {
      if (!this.state) return;
      this.status.textContent = "Проверка...";
      try {
        res = await fetch(baseUrl + "/api/captcha", {
          method: "POST",
          headers: {"Content-Type": "application/json"},
          body: JSON.stringify({
            id: this.state.id,
            token: this.state.token,
            timestamp: this.state.timestamp,
            correct_hash: this.state.correct_hash,
            answer: this.select.value
          })
        });
        json = await res.json();
        if (json.success) {
          if (json.correct) {
            this.status.innerHTML = "<span style='color:lime'>✅ Ответ верный!</span>";
            if (typeof this.onSuccess === "function") this.onSuccess(this.state.id);
          } else {
            this.status.innerHTML = "<span style='color:red'>❌ Ответ неверный.</span>";
          }
        } else {
          this.status.innerHTML = "<span style='color:orange'>Ошибка: " + (json.reason||"unknown") + "</span>";
        }
      } catch(e) {
        this.status.textContent = "Ошибка сети: " + e.message;
      }
    }
  }

  window.Fenst4rCaptcha = Fenst4rCaptcha;
})();
    `;

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/javascript" },
      body: js.trim()
    };
  }

  // Ссылка с автопрохождением /api/captcha/link/:id
  if (method === "GET" && pathname.startsWith("/api/captcha/link/")) {
    const id = pathname.split("/").pop();
    const entry = store[id];
    if (!entry) return { statusCode: 404, body: "Not found" };

    // 🧠 Автоматическое прохождение (только 1 раз)
    if (entry.status === "pending") {
      const correctOption = entry.options.find(opt => {
        const hash = crypto.createHash("sha1").update(opt.toLowerCase()).digest("hex");
        return hash === entry.correct_hash;
      });

      if (correctOption) {
        entry.status = "success";

        if (entry.callback) {
          fetch(entry.callback, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, success: true })
          }).catch(() => {});
        }

        if (data.status === "success") {
          return html(`
            <h1>✅ Капча уже была пройдена успешно</h1>
          `);
        }
        if (data.status === "failed") {
          return html(`
            <h1>❌ Капча уже была пройдена неуспешно</h1>
          `);
        }
        return {
          statusCode: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
          body: `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Капча пройдена</title>
<style>
  body {
    margin: 0;
    height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #f0f4f8;
    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
    color: #2a9d8f;
    text-align: center;
  }
  h1 {
    font-weight: 600;
    font-size: 1.8rem;
  }
  span {
    display: block;
    margin-top: 0.5rem;
    font-weight: 400;
    font-size: 1rem;
    color: #264653;
  }
</style>
</head>
<body>
  <div>
    <h1>✅ Капча пройдена автоматически</h1>
    <span>С любовью к коду: <strong>FENST4R ♡</strong></span>
  </div>
</body>
</html>`
        };
      }
    }

    // Если не автопрошло, показываем страницу для ручного выбора
    html = `
<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<title>fenst4r.life CAPTCHA</title>
<style>
  body {
    background: #111;
    color: #fff;
    font-family: monospace, monospace;
    text-align: center;
    margin-top: 40px;
  }
  img {
    max-width: 90%;
    height: auto;
    display: block;
    margin: 0 auto 20px;
    float: none;
  }
  select, button {
    font-size: 16px;
    padding: 8px 12px;
    margin: 8px auto;
    display: block;
    min-width: 150px;
  }
  #status {
    margin-top: 10px;
    min-height: 24px;
  }
</style>
</head>
<body>
  <h1>🧠 Подтверждение CAPTCHA</h1>
  <img src="/api/captcha/image/${id}/question.png" alt="Вопрос" /><br/>
  <select id="answer">${entry.options.map(opt => `<option>${opt}</option>`).join("")}</select><br>
  <button onclick="submitCaptcha()">Подтвердить</button>
  <div id="status"></div>

  <script>
    async function submitCaptcha() {
      res = await fetch("/api/captcha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "${id}",
          token: "${entry.token}",
          timestamp: ${entry.timestamp},
          correct_hash: "${entry.correct_hash}",
          answer: document.getElementById("answer").value
        })
      });
      json = await res.json();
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
      headers: { "Content-Type": "text/html; charset=utf-8" },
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
      `<text x="20" y="${40 + i * lineHeight}" font-family="Courier New, monospace" font-size="${fontSize}" fill="#fff" filter="url(#glitch)" user-select="none" text-anchor="start">${line}</text>`
    ).join("\n");

    const watermark = `
  <text
    x="790" y="${svgHeight - 10}"
    font-family="Arial, sans-serif"
    font-size="14"
    fill="rgba(255,255,255,0.15)"
    text-anchor="end"
    user-select="none"
    pointer-events="none"
  >
    fenst4r.life/captcha
  </text>
  `;
  
    const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="800" height="${svgHeight}" viewBox="0 0 800 ${svgHeight}">
    <defs>
      <filter id="glitch" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="3" result="noise"/>
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="4" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
    <rect width="800" height="${svgHeight}" fill="#111" />
    ${textLinesSvg}
    ${watermark}
  </svg>`;

    return {
      statusCode: 200,
      headers: { "Content-Type": "image/svg+xml" },
      body: svg
    };
  }

  if (method === "GET" && pathname === "/api/captcha") {
    // Параметры запроса
    const autocheckEnabled = params.get("autocheck") !== "false"; // true по умолчанию
    const linkMode = params.get("link") === "true";

    const ip = event.headers["x-forwarded-for"]?.split(",")[0].trim()
      || event.requestContext?.identity?.sourceIp
      || "unknown";

    // Проверяем автоподтверждение
    if (autocheckEnabled) {
      const lastSuccessTime = lastSuccessByIp[ip];
      if (lastSuccessTime && (Date.now() - lastSuccessTime) < AUTOCHECK_INTERVAL) {
        return {
          statusCode: 200,
          body: JSON.stringify({
            autopassed: true,
            message: "Капча пройдена недавно, подтверждение не требуется."
          })
        };
      }
    }

    // Генерируем капчу
    const questions = [
      "Сколько будет два плюс два?",
      "Выберите синий цвет",
      "Какое слово начинается с буквы 'К'?",
      "Что тяжелее: килограмм пуха или килограмм железа?",
      "Выберите правильный вариант ответа"
    ];

    const opts = ["синий", "красный", "зелёный", "жёлтый"];
    const question = questions[Math.floor(Math.random() * questions.length)];
    const options = opts.sort(() => Math.random() - 0.5).slice(0, 4);

    const correctOption = options[0];
    const correctHash = crypto.createHash("sha1").update(correctOption.toLowerCase()).digest("hex");
    const timestamp = Date.now();
    const id = crypto.randomUUID();
    const token = crypto.createHmac("sha256", secret).update(id + timestamp).digest("hex");

    // Запоминаем капчу в памяти
    store[id] = {
      id,
      token,
      timestamp,
      question,
      options,
      correct_hash: correctHash,
      status: "pending",
      callback: null
    };

    let response = {
      id,
      token,
      timestamp,
      question,
      options,
      correct_hash: correctHash,
      link: null,
      image_question: `${baseUrl}/api/captcha/image/${id}/question.png`
    };

    if (linkMode) {
      response.link = `${baseUrl}/api/captcha/link/${id}`;
    }

    return {
      statusCode: 200,
      body: JSON.stringify(response)
    };
  }

  if (method === "POST" && pathname === "/api/captcha") {
    let data;
    try {
      data = JSON.parse(event.body);
    } catch (e) {
      return { statusCode: 400, body: JSON.stringify({ success: false, reason: "invalid json" }) };
    }

    const entry = store[data.id];
    if (!entry) {
      return { statusCode: 404, body: JSON.stringify({ success: false, reason: "captcha not found" }) };
    }

    // Проверяем token, timestamp и correct_hash
    if (data.token !== entry.token
      || data.timestamp !== entry.timestamp
      || data.correct_hash !== entry.correct_hash) {
      return { statusCode: 403, body: JSON.stringify({ success: false, reason: "invalid token or timestamp or hash" }) };
    }

    // Проверяем ответ
    const answerLower = (data.answer || "").toLowerCase();
    const correctAnswer = entry.options.find(opt => {
      return crypto.createHash("sha1").update(opt.toLowerCase()).digest("hex") === entry.correct_hash;
    });

    const correct = answerLower === (correctAnswer || "").toLowerCase();

    if (correct) {
      entry.status = "success";
      // Запоминаем успешный ip для автоподтверждения
      const ip = event.headers["x-forwarded-for"]?.split(",")[0].trim()
        || event.requestContext?.identity?.sourceIp
        || "unknown";
      lastSuccessByIp[ip] = Date.now();

      if (entry.callback) {
        fetch(entry.callback, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: entry.id, success: true })
        }).catch(() => {});
      }
    } else {
      entry.status = "failed";
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        correct
      })
    };
  }

  // По умолчанию 404
  return { statusCode: 404, body: "Not found" };
};
