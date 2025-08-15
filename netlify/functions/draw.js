const Jimp = require("jimp");

module.exports.handler = async function(event, context) {
  try {
    const pathParts = event.path.split('/').filter(Boolean);

    // /api/draw/{imageSize}/{pixelSize}/{pixels|preset=smile}
    if (pathParts.length < 5) {
      const html = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<title>DrawSt4r API</title>
<style>
body { font-family: Arial, sans-serif; background: #1e1e1e; color: #f0f0f0; padding: 2rem; text-align: center; }
h1 { color: #00ff7e; }
pre { background: #2e2e2e; padding: 1rem; border-radius: 6px; overflow-x: auto; }
button { padding: 6px 12px; margin-top: 10px; cursor: pointer; border: none; background: #00ff7e; color: #111; border-radius: 4px; }
img { margin-top: 20px; border: 2px solid #00ff7e; }
</style>
</head>
<body>
<h1>DrawSt4r API</h1>
<p>Генератор пиксельных изображений через API.</p>
<h2>Формат URL:</h2>
<pre>/api/draw/{imageSize}/{pixelSize}/{pixels|preset=smile}</pre>
</body>
</html>`;
      return { statusCode: 200, headers: { "Content-Type": "text/html" }, body: html };
    }

    const imageSize = parseInt(pathParts[2]);
    const pixelSize = parseInt(pathParts[3]);
    const pixelsStr = decodeURIComponent(pathParts.slice(4).join('/'));

    const image = new Jimp(imageSize, imageSize, 0xffffffff);

    if (pixelsStr === "preset=smile") {
      const smile = [
        [10, 10, '#000000'],
        [20, 10, '#000000'],
        [70, 10, '#000000'],
        [80, 10, '#000000'],
        [20, 40, '#000000'],
        [30, 50, '#000000'],
        [40, 50, '#000000'],
        [50, 50, '#000000'],
        [60, 40, '#000000'],
        [70, 40, '#000000'],
        [20, 20, '#000000'],
        [70, 20, '#000000']
      ];
      smile.forEach(([x, y, color]) => {
        for (let dx = 0; dx < pixelSize; dx++) {
          for (let dy = 0; dy < pixelSize; dy++) {
            image.setPixelColor(Jimp.cssColorToHex(color), x + dx, y + dy);
          }
        }
      });
    } else {
      pixelsStr.split(';').forEach(spec => {
        const [xStr, yStr, colorHex] = spec.split(',');
        const x = parseInt(xStr);
        const y = parseInt(yStr);
        if (!isNaN(x) && !isNaN(y) && colorHex) {
          const cleanColor = colorHex.startsWith('#') ? colorHex : '#' + colorHex;
          for (let dx = 0; dx < pixelSize; dx++) {
            for (let dy = 0; dy < pixelSize; dy++) {
              image.setPixelColor(Jimp.cssColorToHex(cleanColor), x + dx, y + dy);
            }
          }
        }
      });
    }

    const buffer = await image.getBufferAsync(Jimp.MIME_PNG);
    return {
      statusCode: 200,
      headers: { "Content-Type": "image/png" },
      body: buffer.toString('base64'),
      isBase64Encoded: true
    };

  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: "Internal Server Error" };
  }
};
