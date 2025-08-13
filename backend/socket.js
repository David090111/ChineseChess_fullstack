// server/socket.js
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { registerGameHandlers } = require("./controllers/gameController");

// Parse list of origins from env or parameter
function normalizeOrigins(input) {
  if (!input) return [];
  if (Array.isArray(input)) return input;
  if (typeof input === "string") {
    return input
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function setupSocket(httpServer, opts = {}) {
  // Prefer opts.cors.origin if provided, fallback to ENV
  const fromOpts = normalizeOrigins(opts?.cors?.origin);
  const fromEnv = normalizeOrigins(process.env.CORS_ORIGIN);
  // Development fallback
  const allowed = fromOpts.length
    ? fromOpts
    : fromEnv.length
    ? fromEnv
    : [
        "https://chinese-chess-davidle.vercel.app",
        "https://chinese-chess-davidle.vercel.app",
      ];

  const io = new Server(httpServer, {
    cors: {
      origin: (origin, cb) => {
        // Allow null origin (Postman) or origins in the whitelist
        if (!origin || allowed.includes(origin)) return cb(null, true);
        return cb(new Error("Not allowed by CORS"), false);
      },
      credentials: true,
      methods: ["GET", "POST"],
    },
    transports: ["websocket", "polling"],
    pingInterval: 20000,
    pingTimeout: 20000,
  });

  // Optional: JWT authentication (kept for compatibility with authRoutes)
  io.use((socket, next) => {
    const token = socket.handshake?.auth?.token;
    if (!token) return next(); // allow guest
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      socket.data.user = {
        id: payload.id,
        name: payload.name,
        email: payload.email,
      };
      return next();
    } catch {
      return next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    const origin = socket.handshake?.headers?.origin;
    console.log("[socket] connected:", socket.id, "origin:", origin);

    // Register only game-related handlers — no social features
    registerGameHandlers(io, socket);

    socket.on("disconnect", (reason) => {
      console.log("[socket] disconnected:", socket.id, reason);
    });
  });

  // Handle handshake errors
  io.engine.on("connection_error", (err) => {
    console.error("[socket] connection_error", {
      code: err.code,
      message: err.message,
      context: err.context,
    });
  });

  console.log("[socket] allowed origins:", allowed);
  return io;
}

module.exports = { setupSocket };
