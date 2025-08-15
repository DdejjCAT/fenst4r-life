const Jimp = require("jimp");

exports.handler = async function(event, context) {
  try {
    const pathParts = event.path.split('/').filter(Boolean); 
    // ["api","draw",...]

    // Если нет параметров — показать инструкцию
    if (pathParts.length < 3) {
      const html = `
      <!DOCTYPE html>
      <html lang="ru">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>DrawSt4r API Tutorial</title>
        <style>
          body { font-family: Arial, sans-serif; background: #1e1e1e; color: #f0f0f0; padding: 2rem; }
          h1 { color: #00ff7e; }
          code { background: #2e2e2e; padding: 2px 6px; border-radius: 4px; }
          pre { background: #2e2e2e; padding: 1rem; border-radius: 6px; overflow-x: auto; }
          .example { margin-top: 1rem; padding: 1rem; background: #111; border-radius: 6px; }
        </style>
      </head>
      <body>
        <h1>DrawSt4r API Tutorial</h1>
        <p>Используйте URL формата:</p>
        <pre>https://fenst4r.life/api/draw/{size}/{x,y,color;...}</pre>

        <div class="example">
          <h2>Пример:</h2>
          <pre>https://fenst4r.life/api/draw/16/0,0,FF0000;1,0,00FF00;0,1,0000FF</pre>
        </div>

        <div class="example">
          <h2>Prompt для нейросети:</h2>
          <pre>
Создай URL для изображения 16x16 в формате:
fenst4r.life/api/draw/16/x,y,color;...
Где каждый пиксель задаётся координатами x,y и шестнадцатеричным цветом.
Например, красный пиксель в левом верхнем углу: 0,0,FF0000
Разделяй пиксели через ;
          </pre>
        </div>

        <div class="example">
          <h2>Пример URL для улыбки 8x8:</h2>
          <pre>https://fenst4r.life/api/draw/8/1,1,000000;2,1,000000;5,1,000000;6,1,000000;2,3,000000;3,4,000000;4,4,000000;5,3,000000;1,6,000000;2,7,000000;3,7,000000;4,7,000000;5,7,000000;6,6,000000</pre>
        </div>
      </body>
      </html>
      `;
      return {
        statusCode: 200,
        headers: { "Content-Type": "text/html" },
        body: html
      };
    }

    const imageSize = parseInt(pathParts[2]);
    const pixelSize = parseInt(pathParts[3]);
    const pixelsStr = decodeURIComponent(pathParts.slice(4).join('/'));

    const image = new Jimp(imageSize, imageSize, 0xffffffff);

    if (pixelsStr === "preset=smile") {
      // маленькая 10x10 улыбка
      const smile = [
        [0,0,0],[1,0,0],[8,0,0],[9,0,0],
        [2,4,0],[3,5,0],[4,5,0],[5,5,0],[6,4,0],[7,4,0],
        [2,2,0],[7,2,0] // глаза
      ];

      smile.forEach(([x,y,color]) => {
        for (let dx=0; dx<pixelSize; dx++)
          for (let dy=0; dy<pixelSize; dy++)
            image.setPixelColor(Jimp.cssColorToHex('#000000'), x*pixelSize+dx, y*pixelSize+dy);
      });
    } else {
      // обычные пиксели из URL
      pixelsStr.split(';').forEach(spec => {
        const [x, y, colorHex] = spec.split(',');
        if (x !== undefined && y !== undefined && colorHex) {
          for (let dx=0; dx<pixelSize; dx++)
            for (let dy=0; dy<pixelSize; dy++)
              image.setPixelColor(Jimp.cssColorToHex('#' + colorHex), x*pixelSize+dx, y*pixelSize+dy);
        }
      });
    }

    const buffer = await image.getBufferAsync(Jimp.MIME_PNG);
    return { statusCode: 200, headers: { "Content-Type": "image/png" }, body: buffer.toString('base64'), isBase64Encoded: true };

  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: "Internal Server Error" };
  }
};
