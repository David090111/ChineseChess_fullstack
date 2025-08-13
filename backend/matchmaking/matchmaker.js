// server/matchmaking/matchmaker.js
const crypto = require("crypto");

// Matchmaking queue: Map<socketId, { enqueuedAt: number }>
const queue = new Map();

// === Helpers ===
function now() {
  return Date.now();
}

function createRoomId() {
  return crypto.randomBytes(4).toString("hex");
} // Example: 'a1b2c3d4'

// TTL for an element in the queue (in case they disconnect without calling leaveQueue)
const QUEUE_TTL_MS = 60 * 1000; // 60 seconds

function inQueue(socketId) {
  return queue.has(socketId);
}

function joinQueue(socket) {
  if (!socket || !socket.id) return false;
  if (queue.has(socket.id)) return false;
  queue.set(socket.id, { enqueuedAt: now() });
  // Notify client: searching for match
  socket.emit("matchStatus", { status: "searching" });
  return true;
}

function leaveQueue(socketId, io) {
  if (!socketId) return;
  const removed = queue.delete(socketId);
  if (removed) {
    // Notify the client who just left the queue
    io?.to(socketId).emit("matchStatus", { status: "cancelled" });
  }
}

// Remove stale entries from the queue (e.g., client lost connection)
function sweepStale(io) {
  const t = now();
  for (const [sid, meta] of queue.entries()) {
    if (t - meta.enqueuedAt > QUEUE_TTL_MS) {
      queue.delete(sid);
      io?.to(sid).emit("matchError", {
        message: "Match search expired. Please try again.",
      });
    }
  }
}

/**
 * Attempt to match two players:
 * - Take the first 2 socketIds in the queue (FIFO order)
 * - Create a roomId and emit 'matchFound' to both
 * - Return the roomId if successful, null otherwise
 */
function tryMatch(io) {
  sweepStale(io);
  if (queue.size < 2) return null;

  // Get the first two IDs from the Map (preserves queue order)
  const it = queue.keys();
  const a = it.next().value;
  const b = it.next().value;

  // Remove them from the queue
  queue.delete(a);
  queue.delete(b);

  const roomId = createRoomId();

  // Notify both players
  io.to(a).emit("matchFound", { roomId });
  io.to(b).emit("matchFound", { roomId });

  return roomId;
}

// === Debug / monitoring ===
function getQueueSnapshot() {
  const list = [];
  for (const [sid, meta] of queue.entries()) {
    list.push({ socketId: sid, waitMs: now() - meta.enqueuedAt });
  }
  return list;
}

module.exports = {
  joinQueue,
  leaveQueue,
  inQueue,
  tryMatch,
  getQueueSnapshot,
};
