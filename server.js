import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

const BLOCKED_PATHS = new Set([
  "/server.js",
  "/package.json",
  "/package-lock.json",
  "/README.md",
]);

app.use((req, res, next) => {
  if (BLOCKED_PATHS.has(req.path) || req.path.startsWith("/node_modules")) {
    return res.status(404).end();
  }
  next();
});

app.use(
  "/vendor/three",
  express.static(path.join(__dirname, "node_modules", "three"), {
    dotfiles: "ignore",
    maxAge: "1d",
  })
);

app.use(express.static(__dirname, { dotfiles: "ignore" }));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
