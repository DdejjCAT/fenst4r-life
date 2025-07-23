const https = require('https');
const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, "../../mnt/data/prompts_data.json");

// Загрузка данных с диска
function loadData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
  } catch {
    return { prompts: {} };
  }
}

// Сохранение данных на диск
function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf-8");
}

// Проверка API ключа через внешний сервис FENST4R AUTH API
async function checkApiKey(key) {
  return new Promise((resolve) => {
    const url = `https://9acaae75-833d-48ef-8a55-13d7750fd072-00-2ywqncwmg8wom.sisko.replit.dev/check?key=${key}`;
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (res.statusCode === 200) {
          try {
            const json = JSON.parse(data);
            resolve(json.valid === true);
          } catch {
            resolve(false);
          }
        } else {
          resolve(false);
        }
      });
    }).on('error', () => resolve(false));
  });
}

exports.handler = async function(event) {
  const authHeader = event.headers.authorization || event.headers.Authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized' }) };
  }
  const key = authHeader.slice(7);

  const valid = await checkApiKey(key);
  if (!valid) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized' }) };
  }

  const data = loadData();
  const url = new URL(event.rawUrl || `http://localhost${event.path}`);
  const pathname = url.pathname.replace(/^\/+/, "");

  if (event.httpMethod === "GET" && pathname === "prompts/list") {
    const prompts = Object.entries(data.prompts).map(([id, content]) => ({
      id,
      preview: content.slice(0, 100) + (content.length > 100 ? "..." : ""),
    }));
    return { statusCode: 200, body: JSON.stringify({ prompts }) };
  }

  if (event.httpMethod === "POST" && pathname === "prompts/save") {
    let body;
    try { body = JSON.parse(event.body); } catch {
      return { statusCode: 400, body: JSON.stringify({ error: "Invalid JSON" }) };
    }
    const { prompt_id, content } = body;
    if (!prompt_id || !content) {
      return { statusCode: 400, body: JSON.stringify({ error: "prompt_id and content required" }) };
    }
    data.prompts[prompt_id] = content;
    saveData(data);
    return { statusCode: 200, body: JSON.stringify({ success: true }) };
  }

  if (event.httpMethod === "POST" && pathname === "prompts/delete") {
    let body;
    try { body = JSON.parse(event.body); } catch {
      return { statusCode: 400, body: JSON.stringify({ error: "Invalid JSON" }) };
    }
    const { prompt_id } = body;
    if (!prompt_id) {
      return { statusCode: 400, body: JSON.stringify({ error: "prompt_id required" }) };
    }
    if (!(prompt_id in data.prompts)) {
      return { statusCode: 404, body: JSON.stringify({ error: "Prompt not found" }) };
    }
    delete data.prompts[prompt_id];
    saveData(data);
    return { statusCode: 200, body: JSON.stringify({ success: true }) };
  }

  return { statusCode: 404, body: JSON.stringify({ error: "Not Found" }) };
};
