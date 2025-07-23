// netlify/functions/prompts.js
const fs = require("fs");
const path = require("path");

const DATA_FILE = path.join(__dirname, "../../mnt/data/prompts_data.json");

// Загружаем данные из файла, если файл отсутствует — создаём дефолт
function loadData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
  } catch (e) {
    console.log("Load data error or file not found:", e.message);
    return { apiKeys: ["demo_key_123"], prompts: {} };
  }
}

// Сохраняем данные в файл
function saveData(data) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.error("Save data error:", e.message);
  }
}

// Проверка авторизации
function checkAuth(event) {
  const auth = event.headers.authorization || event.headers.Authorization;
  console.log("Authorization header:", auth);
  if (!auth || !auth.startsWith("Bearer ")) return false;
  const key = auth.slice(7);
  const data = loadData();
  console.log("API keys:", data.apiKeys);
  console.log("Provided key:", key);
  return data.apiKeys.includes(key);
}

exports.handler = async function(event) {
  if (!checkAuth(event)) {
    return {
      statusCode: 401,
      body: JSON.stringify({ error: "Unauthorized" }),
      headers: { "Content-Type": "application/json" }
    };
  }

  const data = loadData();
  const url = new URL(event.rawUrl || `http://localhost${event.path}`);
  const pathname = url.pathname.replace(/^\/+/, "");

  if (event.httpMethod === "GET" && pathname === "prompts/list") {
    const prompts = Object.entries(data.prompts).map(([id, content]) => ({
      id,
      preview: content.slice(0, 100) + (content.length > 100 ? "..." : ""),
    }));
    return {
      statusCode: 200,
      body: JSON.stringify({ prompts }),
      headers: { "Content-Type": "application/json" }
    };
  }

  if (event.httpMethod === "POST" && pathname === "prompts/save") {
    let body;
    try {
      body = JSON.parse(event.body);
    } catch (e) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Invalid JSON" }),
        headers: { "Content-Type": "application/json" }
      };
    }

    const { prompt_id, content } = body;
    if (!prompt_id || !content) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "prompt_id and content required" }),
        headers: { "Content-Type": "application/json" }
      };
    }

    data.prompts[prompt_id] = content;
    saveData(data);

    return {
      statusCode: 200,
      body: JSON.stringify({ success: true }),
      headers: { "Content-Type": "application/json" }
    };
  }

  if (event.httpMethod === "POST" && pathname === "prompts/delete") {
    let body;
    try {
      body = JSON.parse(event.body);
    } catch (e) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Invalid JSON" }),
        headers: { "Content-Type": "application/json" }
      };
    }

    const { prompt_id } = body;
    if (!prompt_id) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "prompt_id required" }),
        headers: { "Content-Type": "application/json" }
      };
    }

    if (!(prompt_id in data.prompts)) {
      return {
        statusCode: 404,
        body: JSON.stringify({ error: "Prompt not found" }),
        headers: { "Content-Type": "application/json" }
      };
    }

    delete data.prompts[prompt_id];
    saveData(data);

    return {
      statusCode: 200,
      body: JSON.stringify({ success: true }),
      headers: { "Content-Type": "application/json" }
    };
  }

  return {
    statusCode: 404,
    body: JSON.stringify({ error: "Not Found" }),
    headers: { "Content-Type": "application/json" }
  };
};
