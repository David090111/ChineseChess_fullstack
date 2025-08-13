const {
  ensureRoom,
  getRoom,
  startGame,
  makeMove,
  removeSocketFromRoom,
  canUndo,
  doUndo,
  listRooms,
} = require("../rooms/roomManager");

const {
  joinQueue,
  leaveQueue,
  inQueue,
  tryMatch,
} = require("../matchmaking/matchmaker");

// === Helpers ===
function otherPlayerSocket(room, meId) {
  const opp = room.players.find((p) => p.id !== meId);
  return opp?.id || null;
}

function broadcastRooms(io) {
  io.emit("roomsUpdate", { rooms: listRooms() });
}

function safeViewerCount(room) {
  if (!room?.viewers) return 0;
  if (room.viewers instanceof Set) return room.viewers.size;
  if (Array.isArray(room.viewers)) return room.viewers.length;
  return Number(room.viewers?.size || 0);
}

function emitRoomState(io, roomId, room) {
  io.to(roomId).emit("roomState", {
    roomId,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
    })),
    viewerCount: safeViewerCount(room),
    started: room.started,
    turn: room.turn,
  });
}

function finishGame(io, room, payload) {
  if (!room) return;
  room.started = false;

  io.to(room.id).emit("gameEnded", {
    reason: payload.reason,
    winner: payload.winner ?? null,
  });

  emitRoomState(io, room.id, room);
  broadcastRooms(io);
}

// === Main handlers ===
function registerGameHandlers(io, socket) {
  // (Optional) Matchmaking
  socket.on("findMatch", () => {
    if (inQueue(socket.id)) return;
    joinQueue(socket);
    io.to(socket.id).emit("matchStatus", { status: "searching" });
    tryMatch(io);
  });

  socket.on("cancelMatch", () => {
    leaveQueue(socket.id);
    io.to(socket.id).emit("matchStatus", { status: "cancelled" });
  });

  socket.on("listRooms", () => {
    io.to(socket.id).emit("roomsList", { rooms: listRooms() });
  });

  // === Join room (AUTO-SEAT)
  socket.on("joinRoom", ({ roomId, name }) => {
    const room = ensureRoom(roomId);
    if (!room.viewers) room.viewers = new Set();

    const displayName =
      (typeof name === "string" && name.trim()) ||
      socket?.data?.user?.name ||
      `Guest ${socket.id.slice(0, 4)}`;

    // Already a player?
    let me = room.players.find((p) => p.id === socket.id);

    if (!me) {
      const redTaken = room.players.some((p) => p.color === "red");
      const blackTaken = room.players.some((p) => p.color === "black");
      if (!redTaken) {
        me = { id: socket.id, name: displayName, color: "red" };
        room.players.push(me);
      } else if (!blackTaken) {
        me = { id: socket.id, name: displayName, color: "black" };
        room.players.push(me);
      } else {
        room.viewers.add(socket.id);
      }
    } else {
      me.name = displayName;
    }

    socket.join(roomId);

    // Role for current client
    const role = me ? me.color : "viewer";
    socket.emit("role", { role, selfId: socket.id });

    emitRoomState(io, roomId, room);
    io.to(roomId).emit("boardState", { board: room.board, turn: room.turn });
    broadcastRooms(io);
  });

  // === Get current room state
  socket.on("getRoomState", ({ roomId }) => {
    const room = getRoom(roomId);
    if (!room) return;
    emitRoomState(io, roomId, room);
    io.to(socket.id).emit("boardState", { board: room.board, turn: room.turn });
  });

  // === Change display name
  socket.on("setName", ({ roomId, name }) => {
    const room = getRoom(roomId);
    if (!room) return;
    const me = room.players.find((p) => p.id === socket.id);
    if (!me) return;

    const newName =
      (typeof name === "string" && name.trim()) ||
      me.name ||
      `Guest${Math.floor(Math.random() * 1000)}`;

    me.name = newName;
    io.to(socket.id).emit("nameUpdated", { ok: true, name: newName });
    emitRoomState(io, roomId, room);
  });

  // === Change seat
  socket.on("takeSeat", ({ roomId, color }) => {
    try {
      if (!roomId || !color) return;
      const room = getRoom(roomId);
      if (!room) return;
      if (!room.viewers) room.viewers = new Set();

      if (room.started) {
        io.to(socket.id).emit("errorMsg", {
          code: "CANNOT_SEAT_WHILE_STARTED",
          message: "Game already started, cannot change seat.",
        });
        return;
      }

      // Already a player?
      let me = room.players.find((p) => p.id === socket.id);

      // Is seat taken by another player?
      const occupied = room.players.some(
        (p) => p.color === color && p.id !== socket.id
      );
      if (occupied) {
        io.to(socket.id).emit("errorMsg", {
          code: "SEAT_TAKEN",
          message: `Seat ${color.toUpperCase()} is already taken.`,
        });
        return;
      }

      // If currently a viewer -> move to players
      if (!me) {
        const displayName =
          socket?.data?.user?.name || `Guest ${socket.id.slice(0, 4)}`;
        me = { id: socket.id, name: displayName, color };
        room.players.push(me);
        room.viewers.delete(socket.id);
      } else {
        me.color = color;
      }

      // Send role + update room state
      io.to(socket.id).emit("role", { role: me.color, selfId: socket.id });
      emitRoomState(io, roomId, room);
      broadcastRooms(io);
    } catch (err) {
      io.to(socket.id).emit("errorMsg", {
        code: "TAKE_SEAT_ERROR",
        message: err?.message || "Error while taking seat",
      });
    }
  });

  // === Start game
  socket.on("startGame", ({ roomId }) => {
    const room = getRoom(roomId);
    if (!room) return;
    const ok = startGame(room);
    if (!ok) {
      socket.emit("errorMsg", {
        code: "START_FAIL",
        message: "Need exactly 2 players to start.",
      });
      return;
    }
    io.to(roomId).emit("gameStarted", { turn: room.turn, board: room.board });
    broadcastRooms(io);
  });

  // === Make a move
  socket.on("move", ({ roomId, move }) => {
    const room = getRoom(roomId);
    if (!room) return;

    const result = makeMove(room, move);
    if (!result.ok) {
      let message = "Invalid move for the current turn.";
      if (result.reason === "THREE_CHECK_RULE")
        message =
          "Rule: You cannot give check more than 3 consecutive times with the same piece.";
      if (result.reason === "ROOK_DIRECT_CHECK_FORBIDDEN")
        message = "Rule: Rook cannot give a direct back-rank check.";
      if (result.reason === "NOT_STARTED")
        message = "Game has not started yet.";
      if (result.reason === "WRONG_TURN") message = "Wrong turn.";
      socket.emit("errorMsg", { code: result.reason, message });
      return;
    }

    io.to(roomId).emit("moveApplied", { move, turn: room.turn });

    const st = result.status;
    if (st?.status === "checkmate") {
      finishGame(io, room, { reason: "checkmate", winner: st.winner || null });
    } else if (st?.status === "stalemate") {
      finishGame(io, room, { reason: "stalemate", winner: null });
    }
  });

  // === Resign
  socket.on("resign", ({ roomId }) => {
    const room = getRoom(roomId);
    if (!room) return;
    if (!room.started) {
      socket.emit("errorMsg", {
        code: "NOT_STARTED",
        message: "Game has not started yet.",
      });
      return;
    }
    const pl = room.players.find((p) => p.id === socket.id);
    if (!pl) {
      socket.emit("errorMsg", {
        code: "NOT_PLAYER",
        message: "You are not a player in this game.",
      });
      return;
    }
    const winner = pl.color === "red" ? "black" : "red";
    io.to(roomId).emit("chatMessage", {
      id: "system",
      name: "System",
      text: `${pl.name || "A player"} (${(
        pl.color || ""
      ).toUpperCase()}) resigned.`,
      time: Date.now(),
    });
    finishGame(io, room, { reason: "resign", winner });
  });

  // === Request undo
  socket.on("requestUndo", ({ roomId }) => {
    const room = getRoom(roomId);
    if (!room) return;
    if (!canUndo(room, socket.id)) {
      socket.emit("errorMsg", {
        code: "UNDO_NOT_ALLOWED",
        message: "Cannot undo at this time.",
      });
      return;
    }
    const oppId = otherPlayerSocket(room, socket.id);
    if (!oppId) {
      socket.emit("errorMsg", {
        code: "NO_OPPONENT",
        message: "Opponent not found.",
      });
      return;
    }
    io.to(oppId).emit("confirmUndo", { roomId, requester: socket.id });
  });

  socket.on("respondUndo", ({ roomId, accept }) => {
    const room = getRoom(roomId);
    if (!room) return;

    if (!accept) {
      io.to(roomId).emit("chatMessage", {
        id: socket.id,
        name: "System",
        text: "Opponent declined the undo request.",
        time: Date.now(),
      });
      return;
    }

    const prev = doUndo(room);
    if (!prev) {
      socket.emit("errorMsg", {
        code: "UNDO_EMPTY",
        message: "No moves to undo.",
      });
      return;
    }

    io.to(roomId).emit("undoApplied", { board: prev.board, turn: prev.turn });
    io.to(roomId).emit("boardState", { board: room.board, turn: room.turn });
  });

  // === Chat
  socket.on("chat", ({ roomId, name, text }) => {
    const room = getRoom(roomId);
    if (!room) return;
    io.to(roomId).emit("chatMessage", {
      id: socket.id,
      name: name || socket?.data?.user?.name || "Guest",
      text,
      time: Date.now(),
    });
  });

  // === Leave room (explicit)
  socket.on("leaveRoom", ({ roomId }) => {
    try {
      socket.leave(roomId);
      const events = removeSocketFromRoom(socket.id);

      for (const e of events) {
        if (e.type === "playerLeft") {
          io.to(e.roomId).emit("playerLeft", e.payload);
          io.to(e.roomId).emit("chatMessage", {
            id: "system",
            name: "System",
            text: `${e.payload.name || "A player"} (${(
              e.payload.color || ""
            ).toUpperCase()}) left the room. Game paused.`,
            time: Date.now(),
          });
        }
        if (e.type === "roomStateChanged") {
          const r = getRoom(e.roomId);
          if (r) emitRoomState(io, e.roomId, r);
        }
      }

      broadcastRooms(io);
    } catch {}
  });

  // === Disconnect (implicit leave)
  socket.on("disconnect", () => {
    leaveQueue(socket.id);
    const events = removeSocketFromRoom(socket.id);

    for (const e of events) {
      if (e.type === "playerLeft") {
        io.to(e.roomId).emit("playerLeft", e.payload);
        io.to(e.roomId).emit("chatMessage", {
          id: "system",
          name: "System",
          text: `${e.payload.name || "A player"} (${(
            e.payload.color || ""
          ).toUpperCase()}) left the room. Game paused.`,
          time: Date.now(),
        });
      }
      if (e.type === "roomStateChanged") {
        const r = getRoom(e.roomId);
        if (r) emitRoomState(io, e.roomId, r);
      }
    }

    broadcastRooms(io);
  });
}

module.exports = { registerGameHandlers };
