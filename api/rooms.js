async function api(action, payload = {}) {
  const res = await fetch('/.netlify/functions/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
  });

  const contentType = res.headers.get('content-type') || '';

  if (res.status === 302) {
    return res.headers.get('Location');
  }

  if (contentType.includes('application/json')) {
    const data = await res.json();
    return [res.status, data];
  }

  // Если не JSON — для отладки выбрасываем текст ошибки
  const text = await res.text();
  throw new Error(`Unexpected response from server: ${text}`);
}
