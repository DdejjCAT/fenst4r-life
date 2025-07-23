// netlify/functions/prompts.js
const fs = require("fs");
const path = require("path");

const DATA_FILE = path.join(__dirname, "../../mnt/data/prompts_data.json");

function loadData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
  } catch {
    return { apiKeys: ["demo_key_123"], prompts: {} };
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf-8");
}

function checkAuth(event) {
  const auth = event.headers.authorization || event.headers.Authorization;
  if (!auth || !auth.startsWith("Bearer ")) return false;
  const key = auth.slice(7);
  const data = loadData();
  return data.apiKeys.includes(key);
}

exports.handler = async function(event) {
  if (!checkAuth(event)) return { statusCode: 401, body: JSON.stringify({ error: "Unauthorized" }) };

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
    try { body = JSON.parse(event.body); } catch { return { statusCode: 400, body: JSON.stringify({ error: "Invalid JSON" }) }; }
    const { prompt_id, content } = body;
    if (!prompt_id || !content) return { statusCode: 400, body: JSON.stringify({ error: "prompt_id and content required" }) };
    data.prompts[prompt_id] = content;
    saveData(data);
    return { statusCode: 200, body: JSON.stringify({ success: true }) };
  }

  if (event.httpMethod === "POST" && pathname === "prompts/delete") {
    let body;
    try { body = JSON.parse(event.body); } catch { return { statusCode: 400, body: JSON.stringify({ error: "Invalid JSON" }) }; }
    const { prompt_id } = body;
    if (!prompt_id) return { statusCode: 400, body: JSON.stringify({ error: "prompt_id required" }) };
    if (!(prompt_id in data.prompts)) return { statusCode: 404, body: JSON.stringify({ error: "Prompt not found" }) };
    delete data.prompts[prompt_id];
    saveData(data);
    return { statusCode: 200, body: JSON.stringify({ success: true }) };
  }

  return { statusCode: 404, body: JSON.stringify({ error: "Not Found" }) };
};
