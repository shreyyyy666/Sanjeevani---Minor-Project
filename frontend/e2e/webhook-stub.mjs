// Minimal webhook receiver for end-to-end runs. Accepts POST /hook, replies 204.
import { createServer } from "node:http";

const port = Number(process.env.STUB_PORT ?? 3199);
createServer((req, res) => {
  if (req.method === "POST" && req.url === "/hook") {
    req.resume();
    req.on("end", () => {
      res.writeHead(204);
      res.end();
    });
    return;
  }
  res.writeHead(req.url === "/" ? 200 : 404);
  res.end("ok");
}).listen(port, "127.0.0.1");
