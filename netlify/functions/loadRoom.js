import { Octokit } from "@octokit/rest";

const octokit = new Octokit({
  auth: process.env.GITHUB_TOKEN,
});

const OWNER = 'ваш_гитхаб_юзер_или_организация';
const REPO = 'ваш_репозиторий';
const BRANCH = 'main';

export async function handler(event) {
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }
  try {
    const { roomId } = event.queryStringParameters || {};
    if (!roomId) {
      return { statusCode: 400, body: JSON.stringify({ success: false, message: 'Отсутствует roomId' }) };
    }

    const path = `rooms/${roomId}.json`;

    const file = await octokit.repos.getContent({ owner: OWNER, repo: REPO, path, ref: BRANCH });
    const content = Buffer.from(file.data.content, 'base64').toString('utf-8');
    const data = JSON.parse(content);

    return {
      statusCode: 200,
      body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json' },
    };
  } catch (e) {
    return { statusCode: 404, body: JSON.stringify({ success: false, message: 'Комната не найдена' }) };
  }
}
