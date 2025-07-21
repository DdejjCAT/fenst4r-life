const fs = require('fs');
const path = require('path');

const PROMPTS_PATH = path.join(__dirname, '..', 'prompts.json');

exports.handler = async function (event) {
  let prompts = {};
  if (fs.existsSync(PROMPTS_PATH)) {
    prompts = JSON.parse(fs.readFileSync(PROMPTS_PATH, 'utf8'));
  }

  const method = event.httpMethod;

  if (method === 'GET') {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(prompts),
    };
  }

  if (method === 'POST') {
    const { key, prompt, password, newKey, newPassword } = JSON.parse(event.body || '{}');
    if (!key || !password) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Missing key or password' }) };
    }

    if (prompts[key] && prompts[key].password !== password) {
      return { statusCode: 403, body: JSON.stringify({ error: 'Wrong password for this prompt' }) };
    }

    let actualKey = newKey && newKey !== key ? newKey : key;
    if (actualKey !== key) delete prompts[key];

    prompts[actualKey] = {
      prompt: prompt || prompts[key]?.prompt || '',
      password: newPassword || password,
    };

    fs.writeFileSync(PROMPTS_PATH, JSON.stringify(prompts, null, 2));
    return { statusCode: 200, body: JSON.stringify({ success: true }) };
  }

  if (method === 'DELETE') {
    const { key, password } = JSON.parse(event.body || '{}');
    if (!key || !password) return { statusCode: 400, body: JSON.stringify({ error: 'Missing fields' }) };
    if (!prompts[key]) return { statusCode: 404, body: JSON.stringify({ error: 'Prompt not found' }) };
    if (prompts[key].password !== password) return { statusCode: 403, body: JSON.stringify({ error: 'Wrong password' }) };

    delete prompts[key];
    fs.writeFileSync(PROMPTS_PATH, JSON.stringify(prompts, null, 2));
    return { statusCode: 200, body: JSON.stringify({ success: true }) };
  }

  return { statusCode: 405, body: 'Method Not Allowed' };
};
