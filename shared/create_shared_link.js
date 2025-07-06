import fetch from 'node-fetch';

const token = process.env.GITHUB_PAT;  // твой GitHub Personal Access Token с правами на репозиторий
const owner = 'DdejjCAT';
const repo = 'fenst4r-life-rooms';
const branch = 'main';

// Создать рандомный ник
function genNick() {
  return Math.random().toString(36).slice(2, 10);
}

// Создать файл shared/<nick>.json с данными room и file
async function createSharedLink(room, file) {
  const nick = genNick();
  const path = `shared/${nick}.json`;
  const contentObj = { room, file };
  const contentB64 = Buffer.from(JSON.stringify(contentObj)).toString('base64');

  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, {
    method: 'PUT',
    headers: {
      Authorization: `token ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/vnd.github.v3+json',
    },
    body: JSON.stringify({
      message: `Create shared link ${nick}`,
      content: contentB64,
      branch,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub API error: ${res.status} ${text}`);
  }
  return nick;
}

// Пример запуска
(async () => {
  try {
    const room = process.argv[2] || 'myroom';
    const file = process.argv[3] || 'example.txt';
    const nick = await createSharedLink(room, file);
    console.log(`Ссылка создана: https://fenst4r.life/shared/index.html#${nick}`);
  } catch (e) {
    console.error(e);
  }
})();
