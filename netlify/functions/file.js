const archiver = require("archiver");
const streamBuffers = require("stream-buffers");

exports.handler = async function(event) {
  try {
    const userAgent = event.headers["user-agent"] || "";
    const isBrowser = /Mozilla|Chrome|Safari|Edge/.test(userAgent);

    // ---------- POST ----------
    if (event.httpMethod === "POST") {
      const files = JSON.parse(event.body || "{}");
      const fileNames = Object.keys(files);

      if (fileNames.length === 0) {
        return { statusCode: 400, body: "No files provided" };
      }

      // кодируем в base64url
      const encoded = Buffer.from(JSON.stringify(files)).toString("base64url");

      // формируем ссылку
      const url = `https://fenst4r.life/api/file/${encoded}`;

      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      };
    }

    // ---------- GET ----------
    if (event.httpMethod === "GET") {
      const parts = event.path.split("/").filter(Boolean);
      const encoded = parts[parts.length - 1];

      // если зашли через браузер без encoded — показываем инструкцию
      if (!encoded) {
        const html = `
          <html>
            <head><title>Файлы</title></head>
            <body>
              <h1>Инструкция по использованию API</h1>
              <p>Вы можете использовать POST-запрос на этот эндпоинт, чтобы получить ссылку для скачивания файлов.</p>
              <pre>
POST /api/file
Content-Type: application/json

{
  "file1.txt": "Hello world",
  "file2.txt": "Пример второго файла"
}
              </pre>
            </body>
          </html>
        `;
        return {
          statusCode: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
          body: html,
        };
      }

      // декодируем файлы
      const json = Buffer.from(encoded, "base64url").toString("utf-8");
      const files = JSON.parse(json);
      const fileNames = Object.keys(files);

      if (fileNames.length === 0) {
        return { statusCode: 400, body: "No files found" };
      }

      // если один файл — отдать как есть
      if (fileNames.length === 1) {
        const fileName = fileNames[0];
        return {
          statusCode: 200,
          headers: {
            "Content-Type": "application/octet-stream",
            "Content-Disposition": `attachment; filename="${fileName}"`,
          },
          body: files[fileName],
        };
      }

      // если несколько — собрать zip
      const archive = archiver("zip", { zlib: { level: 9 } });
      const writableStream = new streamBuffers.WritableStreamBuffer();
      archive.pipe(writableStream);

      for (const name of fileNames) {
        archive.append(files[name], { name });
      }

      await archive.finalize();

      return {
        statusCode: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": "attachment; filename=files.zip",
        },
        body: writableStream.getContents().toString("base64"),
        isBase64Encoded: true,
      };
    }

    return { statusCode: 405, body: "Method Not Allowed" };
  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: "Internal Server Error" };
  }
};
