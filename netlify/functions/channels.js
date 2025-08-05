const { loadData, verifyToken } = require('./utils');

exports.handler = async function(event) {
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }
  const token = event.headers.authorization?.replace('Bearer ', '');
  const userData = verifyToken(token);
  if (!userData) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized' }) };
  }

  const data = loadData();
  return {
    statusCode: 200,
    body: JSON.stringify(data.channels)
  };
};
