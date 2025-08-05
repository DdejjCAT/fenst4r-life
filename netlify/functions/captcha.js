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
  <button id="reload-captcha" style="margin-top: 10px;">Загрузить новую капчу</button>
  <div id="captcha-container"></div>
  <script>
    const baseUrl = window.location.origin;
  </script>
  <script src="${baseUrl}/api/captcha/widget"></script>
  <script>
    const container = document.getElementById("captcha-container");
    const widget = new Fenst4rCaptcha(container, function(captchaId) {
      alert("Капча пройдена! ID: " + captchaId);
    });
  
    const reloadBtn = document.getElementById("reload-captcha");
    reloadBtn.addEventListener("click", () => widget.reloadCaptcha());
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
  const baseUrl = "https://fenst4r.life";
  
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

      // Кнопка для загрузки новой капчи (показывается только на demo)
      this.reloadBtn = createElem("button", {style: "margin-left:10px; display:none;"}, this.container);
      this.reloadBtn.textContent = "Загрузить новую капчу";
      this.reloadBtn.addEventListener("click", () => this.reloadCaptcha());
    }
    async loadCaptcha() {
      this.status.textContent = "Загрузка капчи...";
      this.select.disabled = false;
      this.btn.disabled = false;
      this.reloadBtn.style.display = "none";
      try {
        let res = await fetch(baseUrl + "/api/captcha?link=false");
        if (!res.ok) throw new Error("Ошибка загрузки");
        let json = await res.json();
        this.state = json;
        this.questionImg.src = json.image_question;
        this.select.innerHTML = "";
        json.options.forEach(opt => {
          let option = document.createElement("option");
          option.value = opt;
          option.textContent = opt;
          this.select.appendChild(option);
        });
        this.status.textContent = "";
      } catch(e) {
        this.status.textContent = "Ошибка: " + e.message;
        this.select.disabled = true;
        this.btn.disabled = true;
      }
    }
    async checkAnswer() {
      if (!this.state) return;
      this.status.textContent = "Проверка...";
      this.select.disabled = true;
      this.btn.disabled = true;
      try {
        let res = await fetch(baseUrl + "/api/captcha", {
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
        let json = await res.json();
        if (json.success) {
          if (json.correct) {
            this.status.innerHTML = "<span style='color:lime'>✅ Ответ верный!</span>";
            if (typeof this.onSuccess === "function") this.onSuccess(this.state.id);
          } else {
            this.status.innerHTML = "<span style='color:red'>❌ Ответ неверный. Капча заблокирована.</span>";
            // Блокируем ввод и показываем кнопку "Загрузить новую капчу"
            this.reloadBtn.style.display = "inline-block";
          }
        } else {
          this.status.innerHTML = "<span style='color:orange'>Ошибка: " + (json.reason||"unknown") + "</span>";
          this.select.disabled = false;
          this.btn.disabled = false;
        }
      } catch(e) {
        this.status.textContent = "Ошибка сети: " + e.message;
        this.select.disabled = false;
        this.btn.disabled = false;
      }
    }
    reloadCaptcha() {
      this.loadCaptcha();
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
  
        // 💡 Можно редиректить, если хочешь, вместо HTML
        return {
          statusCode: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
          body: `<html><body><h1>✅ Капча пройдена автоматически, с любовью к коду: FENST4R ♡</h1></body></html>`
        };
      }
    }
  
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
    display: block;       /* блок, чтобы занять всю строку */
    margin: 0 auto 20px;  /* центрировать и отступ снизу */
    float: none;          /* убрать float */
  }
  select, button {
    font-size: 16px;
    padding: 8px 12px;
    margin: 8px auto;     /* центрирование по горизонтали */
    display: block;       /* чтобы занимали строку */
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
  <select id="answer">${data.options.map(opt => `<option>${opt}</option>`).join("")}</select><br>
  <button onclick="submitCaptcha()">Подтвердить</button>
  <div id="status"></div>

  <script>
    async function submitCaptcha() {
      res = await fetch("/api/captcha", {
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
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="15" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
    <rect width="100%" height="100%" fill="#111"/>
    ${textLinesSvg}
    ${watermark}
  </svg>`.trim();

    return {
      statusCode: 200,
      headers: { "Content-Type": "image/svg+xml" },
      body: svg
    };
  }

  if (method === "GET") {
    const topic = params.get("topic") || null;
    const callback = params.get("callback") || null;
    const useLink = params.get("link") === "true";
    const useClassic = params.get("mode") === "classic";
    const ip = event.headers['x-forwarded-for']?.split(',')[0].trim() || event.requestContext?.identity?.sourceIp || "unknown";
    
    // Проверяем автоподтверждение
    const lastSuccessTime = lastSuccessByIp[ip];
    if (lastSuccessTime && (Date.now() - lastSuccessTime) < AUTOCHECK_INTERVAL) {
      // Возвращаем заглушку, что капча уже пройдена
      return {
        statusCode: 200,
        body: JSON.stringify({
          autopassed: true,
          message: "Капча пройдена недавно, подтверждение не требуется."
        })
      };
    }
    
    let replyObj;
    if (useClassic) {
      replyObj = {
        question: "Сколько будет 2 + 3?",
        options: ["4", "5", "6"],
        correct: "5"
      };
    } else {
      const prompt = `
Ты — генератор капч. Придумай вопрос на тему ${topic || "лёгкую"}, который сложно понять ИИ, но просто человеку. Ни в коем случае не используй капчи с фото.
Формат строго JSON:
{
  "question": "текст вопроса",
  "options": ["вариант 1", "вариант 2", "вариант 3", "вариант 4"],
  "correct": "правильный вариант"
}
`.trim();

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
    
    if (correct) {
      // Если капча пройдена успешно, сохраняем время для IP
      const ip = event.headers['x-forwarded-for']?.split(',')[0].trim() || event.requestContext?.identity?.sourceIp || "unknown";
      lastSuccessByIp[ip] = Date.now();
    }
    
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
