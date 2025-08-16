// netlify/functions/file.js
const archiver = require('archiver');
const streamBuffers = require('stream-buffers');

exports.handler = async function(event) {
  try {
    if (event.httpMethod !== "GET") {
      return { statusCode: 405, body: "Method Not Allowed" };
    }

    // URL вида: /.netlify/functions/file/<base64url>
    const parts = event.path.split('/').filter(Boolean); 
    const encoded = parts[2];
    if (!encoded) return { statusCode: 400, body: "Missing file data" };

    // Декодируем Base64URL → JSON
    const json = Buffer.from(encoded, 'base64url').toString('utf-8');
    const files = JSON.parse(json);

    const fileNames = Object.keys(files);
    if (fileNames.length === 0) return { statusCode: 400, body: "No files found" };

    // Если один файл — отдаём напрямую
    if (fileNames.length === 1) {
      const fileName = fileNames[0];
      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${fileName}"`,
        },
        body: files[fileName],
      };
    }

    // Несколько файлов — создаём ZIP в памяти
    const archive = archiver('zip', { zlib: { level: 9 } });
    const writableStream = new streamBuffers.WritableStreamBuffer();
    archive.pipe(writableStream);

    for (const name of fileNames) {
      archive.append(files[name], { name });
    }

    await archive.finalize();

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="files.zip"',
      },
      body: writableStream.getContents().toString('base64'),
      isBase64Encoded: true,
    };

  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: "Internal Server Error" };
  }
};
