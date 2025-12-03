const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;

function sendFile(res, filePath, contentType, statusCode = 200) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('500 Internal Server Error');
      return;
    }
    res.writeHead(statusCode, { 'Content-Type': contentType });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  // Normalize to prevent directory traversal
  const safePath = path.posix.normalize(pathname);

  // serve index.html explicitly or at root
  if (safePath === '/' || safePath === '/index.html') {
    const filePath = path.join(__dirname,  'index.html');
    return sendFile(res, filePath, 'text/html');
  }

  // any other .html should return the custom 404 page
  if (safePath.endsWith('.html')) {
    const notFoundPath = path.join(__dirname, '404.html');
    return sendFile(res, notFoundPath, 'text/html', 404);
  }

  // Optional: basic 404 for non-html requests
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
