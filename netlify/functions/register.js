const { loadData, saveData, hashPassword } = require('./utils');

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }
  const { nick, password } = JSON.parse(event.body);

  if (!nick || !password) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Nick and password required' }) };
  }

  const data = loadData();

  if (data.users.find(u => u.nick === nick)) {
    return { statusCode: 409, body: JSON.stringify({ error: 'Nick already exists' }) };
  }

  data.users.push({ nick, passwordHash: hashPassword(password) });
  saveData(data);

  return { statusCode: 200, body: JSON.stringify({ success: true }) };
};
