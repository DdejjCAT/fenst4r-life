const { loadData, saveData, verifyToken } = require('./utils');

exports.handler = async function(event) {
  const token = event.headers.authorization?.replace('Bearer ', '');
  const userData = verifyToken(token);
  if (!userData) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized' }) };
  }

  const data = loadData();

  if (event.httpMethod === 'GET') {
    // query param ?channel=general
    const url = new URL(event.rawUrl);
    const channelId = url.searchParams.get('channel') || 'general';
    return {
      statusCode: 200,
      body: JSON.stringify(data.messages[channelId] || [])
    };
  }

  if (event.httpMethod === 'POST') {
    const { channel, message, encrypted } = JSON.parse(event.body);
    if (!channel || !message) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Channel and message required' }) };
    }

    if (!data.channels.find(c => c.id === channel)) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Invalid channel' }) };
    }

    const newMsg = {
      id: Date.now(),
      nick: userData.nick,
      message,
      encrypted: !!encrypted,
      timestamp: new Date().toISOString()
    };

    if (!data.messages[channel]) data.messages[channel] = [];
    data.messages[channel].push(newMsg);
    saveData(data);

    return { statusCode: 200, body: JSON.stringify({ success: true, message: newMsg }) };
  }

  return { statusCode: 405, body: 'Method Not Allowed' };
};
