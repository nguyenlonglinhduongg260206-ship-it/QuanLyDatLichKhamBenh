const http = require('node:http');
const path = require('node:path');
const { initDatabase } = require('./db/database');
const { loadOrCreateSecret } = require('./utils/auth');
const { sendError, serveStaticFile } = require('./utils/http');
const { handleApiRequest } = require('./routes/api');

function createAppServer(options = {}) {
  const rootDir = path.resolve(__dirname, '..');
  const dataDir = options.dataDir || path.join(rootDir, 'data');
  const dbPath = options.dbPath || path.join(dataDir, 'clinic.sqlite');
  const publicDir = options.publicDir || path.join(rootDir, 'public');

  const db = initDatabase(dbPath);
  const secret = options.secret || loadOrCreateSecret(dataDir);

  const server = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host || 'localhost';
      const urlObj = new URL(req.url, `http://${host}`);

      if (urlObj.pathname.startsWith('/api/')) {
        await handleApiRequest(req, res, urlObj, db, secret);
        return;
      }

      serveStaticFile(res, publicDir, urlObj.pathname);
    } catch (err) {
      const status = err.statusCode || 500;
      const message = status >= 500 ? 'Lỗi máy chủ nội bộ' : err.message;
      if (status >= 500) {
        console.error('[Server Error]', err);
      }
      if (!res.headersSent) {
        sendError(res, status, message);
      }
    }
  });

  server.db = db;
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const server = createAppServer();

  server.listen(port, host, () => {
    console.log(`MediCare VN server đang chạy tại http://${host}:${port}`);
  });
}

module.exports = {
  createAppServer
};
