const fs = require('fs');
const path = require('path');

const PROMPTS_PATH = path.resolve(__dirname, '..', 'prompts.json');

exports.handler = async function(event) {
  if (event.httpMethod === 'GET') {
    if (!fs.existsSync(PROMPTS_PATH)) {
      return { statusCode: 200, body: '{}' };
    }
    const prompts = fs.readFileSync(PROMPTS_PATH, 'utf8');
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: prompts
    };
  }

  if (event.httpMethod === 'POST') {
    const { key, prompt, password } = JSON.parse(event.body || '{}');
    if (!key || !prompt || !password) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Missing fields' }) };
    }

    let prompts = {};
    if (fs.existsSync(PROMPTS_PATH)) {
      prompts = JSON.parse(fs.readFileSync(PROMPTS_PATH, 'utf8'));
    }

    if (prompts[key] && prompts[key].password !== password) {
      return { statusCode: 403, body: JSON.stringify({ error: 'Wrong password for this prompt' }) };
    }

    prompts[key] = { prompt, password };
    fs.writeFileSync(PROMPTS_PATH, JSON.stringify(prompts, null, 2));

    return {
      statusCode: 200,
      body: JSON.stringify({ success: true })
    };
  }

  return { statusCode: 405, body: 'Method Not Allowed' };
};
