const Jimp = require("jimp");

exports.handler = async function(event, context) {
  try {
    const pathParts = event.path.split('/').filter(Boolean); 
    // ["api","draw",...]

    // Если нет параметров — показать инструкцию
    if (pathParts.length < 3) {
      const html = `
      <html>
      <head><title>DrawSt4r API</title></head>
      <body>
        <h1>DrawSt4r API</h1>
        <p>Используйте URL формата:</p>
        <pre>https://fenst4r.life/api/draw/{size}/{x,y,color;...}</pre>
        <p>Пример:</p>
        <pre>https://fenst4r.life/api/draw/16/0,0,FF0000;1,0,00FF00;0,1,0000FF</pre>
        <h2>Промт для нейросети:</h2>
        <pre>
Создай URL для изображения 16x16 в формате:
fenst4r.life/api/draw/16/x,y,color;...
Где каждый пиксель задаётся координатами x,y и шестнадцатеричным цветом.
Например, красный пиксель в левом верхнем углу: 0,0,FF0000
Разделяй пиксели через ;
        </pre>
      </body>
      </html>
      `;
      return {
        statusCode: 200,
        headers: { "Content-Type": "text/html" },
        body: html
      };
    }

    const size = parseInt(pathParts[2]);
    const pixelsStr = decodeURIComponent(pathParts.slice(3).join('/'));

    const image = new Jimp(size, size, 0xffffffff);

    const pixelSpecs = pixelsStr.split(';');

    pixelSpecs.forEach(spec => {
      const [x, y, colorHex] = spec.split(',');
      if (x !== undefined && y !== undefined && colorHex) {
        const color = Jimp.cssColorToHex('#' + colorHex);
        image.setPixelColor(color, parseInt(x), parseInt(y));
      }
    });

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
