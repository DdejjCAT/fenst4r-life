const { loadData, verifyPassword, generateToken } = require('./utils');

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }
  const { nick, password } = JSON.parse(event.body);

  if (!nick || !password) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Nick and password required' }) };
  }

  const data = loadData();
  const user = data.users.find(u => u.nick === nick);

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Invalid nick or password' }) };
  }

  const token = generateToken(user);
  return { statusCode: 200, body: JSON.stringify({ token, nick }) };
};
