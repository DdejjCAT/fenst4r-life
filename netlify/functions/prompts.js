const fs = require("fs");
const path = require("path");
const https = require("https");

const DATA_FILE = path.join(__dirname, "../../mnt/data/prompts_data.json");

function loadData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
  } catch {
    return { prompts_by_key: {} };
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf-8");
}

function checkAuth(event) {
  const auth = event.headers.authorization || event.headers.Authorization;
  if (!auth || !auth.startsWith("Bearer ")) return Promise.resolve(false);
  const key = auth.slice(7);

  return new Promise((resolve) => {
    const options = {
      hostname: "9acaae75-833d-48ef-8a55-13d7750fd072-00-2ywqncwmg8wom.sisko.replit.dev",
      path: `/check?key=${key}`,
      method: "GET",
      headers: {
        "Accept": "application/json",
      },
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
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
    });

    req.on("error", () => resolve(false));
    req.end();
  });
}

exports.handler = async function(event) {
  if (!(await checkAuth(event))) {
    return {
      statusCode: 401,
      body: JSON.stringify({ error: "Unauthorized" }),
    };
  }

  const data = loadData();
  const url = new URL(event.rawUrl || `http://localhost${event.path}`);
  const pathname = url.pathname.replace(/^\/+/, "");
  const auth = event.headers.authorization || event.headers.Authorization;
  const key = auth.slice(7);

  if (event.httpMethod === "GET" && pathname === "prompts/list") {
    const promptsForKey = data.prompts_by_key[key] || {};
    const prompts = Object.entries(promptsForKey).map(([id, content]) => ({
      id,
      preview: content.slice(0, 100) + (content.length > 100 ? "..." : ""),
    }));
    return {
      statusCode: 200,
      body: JSON.stringify({ prompts }),
    };
  }

  if (event.httpMethod === "POST" && pathname === "prompts/save") {
    let body;
    try {
      body = JSON.parse(event.body);
    } catch {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Invalid JSON" }),
      };
    }

    const { prompt_id, content } = body;
    if (!prompt_id || !content) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "prompt_id and content required" }),
      };
    }

    if (!data.prompts_by_key[key]) data.prompts_by_key[key] = {};
    data.prompts_by_key[key][prompt_id] = content;

    saveData(data);
    return {
      statusCode: 200,
      body: JSON.stringify({ success: true }),
    };
  }

  if (event.httpMethod === "POST" && pathname === "prompts/delete") {
    let body;
    try {
      body = JSON.parse(event.body);
    } catch {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Invalid JSON" }),
      };
    }

    const { prompt_id } = body;
    if (!prompt_id) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "prompt_id required" }),
      };
    }

    if (!data.prompts_by_key[key] || !(prompt_id in data.prompts_by_key[key])) {
      return {
        statusCode: 404,
        body: JSON.stringify({ error: "Prompt not found" }),
      };
    }

    delete data.prompts_by_key[key][prompt_id];
    saveData(data);
    return {
      statusCode: 200,
      body: JSON.stringify({ success: true }),
    };
  }

  return {
    statusCode: 404,
    body: JSON.stringify({ error: "Not Found" }),
  };
};
