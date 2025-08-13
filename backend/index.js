// server/index.js
require("dotenv").config();
const express = require("express");
const http = require("http");
const cors = require("cors");
const mongoose = require("mongoose");
const { setupSocket } = require("./socket"); // will receive server + options
const authRoutes = require("./routes/authRoutes");

const app = express();
const server = http.createServer(app);

// ===== CORS ORIGINS =====
// Allows configuring multiple origins separated by commas, e.g.:
// CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173,https://your-domain.com
function parseOrigins(src) {
  if (!src) return [];
  if (src === "*") return []; // with credentials:true -> not valid for socket.io
  return src
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const PORT = process.env.PORT || 4000;
const ORIGINS = parseOrigins(process.env.CORS_ORIGIN);
// fallback dev origins
const ALLOWED_ORIGINS = ORIGINS.length
  ? ORIGINS
  : ["http://localhost:5173", "http://127.0.0.1:5173"];

console.log("[BOOT] Allowed origins:", ALLOWED_ORIGINS);

// ===== Express middlewares =====
app.use(
  cors({
    origin: (origin, cb) => {
      // Allow tools/Postman (origin null) and valid origins
      if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
      return cb(new Error("Not allowed by CORS"), false);
    },
    credentials: true,
  })
);
app.use(express.json());

// Health check
app.get("/", (_req, res) => {
  res.json({
    ok: true,
    service: "ChineseChess-socket",
    time: new Date().toISOString(),
  });
});

app.use("/api/auth", authRoutes);

// ===== MongoDB =====
const MONGO_URI =
  process.env.MONGODB_URI ;

mongoose
  .connect(MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("MongoDB error:", err?.message || err));

// ===== Socket.IO =====
// Attach socket to server with same CORS config as Express
setupSocket(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    credentials: true,
    methods: ["GET", "POST"],
  },
  transports: ["websocket", "polling"],
  pingInterval: 20000,
  pingTimeout: 20000,
});

// ===== Listen =====
server.listen(PORT, () => {
  console.log(`Xiangqi server listening on http://localhost:${PORT}`);
});
