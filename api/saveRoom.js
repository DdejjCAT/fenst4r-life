import { Octokit } from "@octokit/rest";

const octokit = new Octokit({
  auth: process.env.GITHUB_TOKEN,
});

const OWNER = 'ваш_гитхаб_юзер_или_организация';
const REPO = 'ваш_репозиторий';
const BRANCH = 'main'; // или master

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }
  try {
    const { roomId, password, data } = JSON.parse(event.body);

    if (!roomId || !password || !data) {
      return { statusCode: 400, body: JSON.stringify({ success: false, message: 'Некорректные данные' }) };
    }

    const path = `rooms/${roomId}.json`;
    const content = Buffer.from(JSON.stringify(data, null, 2)).toString('base64');

    // Получаем sha файла, если он есть (нужно для обновления)
    let sha;
    try {
      const file = await octokit.repos.getContent({ owner: OWNER, repo: REPO, path, ref: BRANCH });
      sha = file.data.sha;
    } catch {
      sha = undefined;
    }

    await octokit.repos.createOrUpdateFileContents({
      owner: OWNER,
      repo: REPO,
      path,
      message: `Update room ${roomId}`,
      content,
      sha,
      branch: BRANCH,
    });

    return { statusCode: 200, body: JSON.stringify({ success: true }) };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ success: false, message: e.message }) };
  }
}
