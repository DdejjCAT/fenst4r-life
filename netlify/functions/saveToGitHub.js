const fetch = require('node-fetch');

exports.handler = async function(event, context) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const { path, content, message } = JSON.parse(event.body);

  const GITHUB_TOKEN = process.env.GITHUB_TOKEN; // Токен нужно положить в настройки Netlify (Environment variables)
  const owner = 'DdejjCAT';
  const repo = 'fenst4r-life';

  // Получаем SHA текущего файла
  const getFileUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  const getFileRes = await fetch(getFileUrl, {
    headers: { Authorization: `token ${GITHUB_TOKEN}` }
  });

  if (!getFileRes.ok) {
    return { statusCode: getFileRes.status, body: 'Ошибка получения файла с GitHub' };
  }
  const fileData = await getFileRes.json();

  // Создаем коммит
  const updateFileUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  const body = {
    message,
    content: Buffer.from(content).toString('base64'),
    sha: fileData.sha,
  };

  const updateRes = await fetch(updateFileUrl, {
    method: 'PUT',
    headers: {
      Authorization: `token ${GITHUB_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!updateRes.ok) {
    const err = await updateRes.json();
    return { statusCode: updateRes.status, body: JSON.stringify(err) };
  }

  return { statusCode: 200, body: JSON.stringify({ status: 'success' }) };
};
