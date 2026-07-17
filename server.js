const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

const PORT = process.env.PORT || 3000;
const HOST = "0.0.0.0";
const ROOT_DIR = __dirname;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

const players = new Map();

function getLocalAddresses() {
  const addresses = [];
  const interfaces = os.networkInterfaces();

  for (const details of Object.values(interfaces)) {
    for (const item of details || []) {
      if (item.family === "IPv4" && !item.internal) {
        addresses.push(item.address);
      }
    }
  }

  return addresses;
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function safePath(basePath, requestPath) {
  const normalizedPath = path.normalize(requestPath).replace(/^\\/, "");
  return path.join(basePath, normalizedPath);
}

function serveStaticFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";

  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Archivo no encontrado");
      return;
    }

    res.writeHead(200, { "Content-Type": contentType });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = requestUrl.pathname;

  if (pathname === "/api/health") {
    sendJson(res, 200, { ok: true, message: "Servidor LAN listo" });
    return;
  }

  if (pathname === "/api/players" && req.method === "GET") {
    const list = Array.from(players.entries()).map(([id, name]) => ({ id, name }));
    sendJson(res, 200, { players: list });
    return;
  }

  if (pathname === "/api/players" && req.method === "POST") {
    try {
      const body = await readBody(req);
      const name = String(body.name || "").trim();

      if (!name) {
        sendJson(res, 400, { error: "El nombre es obligatorio" });
        return;
      }

      const id = body.id || `player-${Date.now()}`;
      players.set(id, name);
      sendJson(res, 200, { ok: true, id, name });
    } catch (error) {
      sendJson(res, 400, { error: "Datos inválidos" });
    }
    return;
  }

  if (pathname === "/api/players" && req.method === "DELETE") {
    players.clear();
    sendJson(res, 200, { ok: true, message: "Lista de jugadores reiniciada" });
    return;
  }

  let filePath = pathname === "/" ? path.join(ROOT_DIR, "indiex.html") : safePath(ROOT_DIR, pathname);

  if (!filePath.startsWith(ROOT_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Acceso denegado");
    return;
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    if (fs.existsSync(path.join(ROOT_DIR, "indiex.html"))) {
      filePath = path.join(ROOT_DIR, "indiex.html");
    } else {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("No se encontró la página");
      return;
    }
  }

  serveStaticFile(res, filePath);
});

server.listen(PORT, HOST, () => {
  const ips = getLocalAddresses();
  console.log(`Servidor listo en http://localhost:${PORT}`);

  if (ips.length > 0) {
    console.log(`Accesible desde tu red LAN en:`);
    ips.forEach((ip) => console.log(`- http://${ip}:${PORT}`));
  } else {
    console.log("No se detectaron IPs de red local.");
  }
});
