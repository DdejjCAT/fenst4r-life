const archiver = require("archiver");
const streamBuffers = require("stream-buffers");

exports.handler = async function(event) {
  try {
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

      // Определяем, зашел ли браузер
      const userAgent = event.headers["user-agent"] || "";
      const isBrowser = /Mozilla|Chrome|Safari|Edge|Firefox/.test(userAgent);

      // Если зашли без данных
      if (!encoded) {
        if (isBrowser) {
          return {
            statusCode: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" },
            body: `
              <h2>Использование /api/file/</h2>
              <p>Отправьте POST-запрос с JSON файлов, чтобы получить ссылку.</p>
              <pre>
POST https://fenst4r.life/api/file
Content-Type: application/json

{
  "example.txt": "Hello world!"
}
              </pre>
            `
          };
        } else {
          return { statusCode: 400, body: "Missing file data" };
        }
      }

      // Декодируем данные
      let files;
      try {
        const json = Buffer.from(encoded, "base64url").toString("utf-8");
        files = JSON.parse(json);
      } catch {
        return { statusCode: 400, body: "Invalid file data" };
      }

      const fileNames = Object.keys(files);

      if (fileNames.length === 0) {
        return { statusCode: 400, body: "No files found" };
      }

      // Если один файл — отдать как есть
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

      // Если несколько — собрать zip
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
