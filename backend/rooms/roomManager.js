// server/rooms/roomManager.js
const {
  cloneBoard,
  applyMove: engineApplyMove,
  gameStatus,
} = require("../logic/xqEngine");

// ===== Initial board (same as FE) =====
let _id = 1;
const nid = () => String(_id++);
function getInitialBoard() {
  const pieces = [];

  // --- Black (top) ---
  pieces.push({ id: nid(), color: "black", type: "rook", r: 0, c: 0 });
  pieces.push({ id: nid(), color: "black", type: "rook", r: 0, c: 8 });
  pieces.push({ id: nid(), color: "black", type: "knight", r: 0, c: 1 });
  pieces.push({ id: nid(), color: "black", type: "knight", r: 0, c: 7 });
  pieces.push({ id: nid(), color: "black", type: "elephant", r: 0, c: 2 });
  pieces.push({ id: nid(), color: "black", type: "elephant", r: 0, c: 6 });
  pieces.push({ id: nid(), color: "black", type: "guard", r: 0, c: 3 });
  pieces.push({ id: nid(), color: "black", type: "guard", r: 0, c: 5 });
  pieces.push({ id: nid(), color: "black", type: "king", r: 0, c: 4 });
  pieces.push({ id: nid(), color: "black", type: "cannon", r: 2, c: 1 });
  pieces.push({ id: nid(), color: "black", type: "cannon", r: 2, c: 7 });
  [0, 2, 4, 6, 8].forEach((c) =>
    pieces.push({ id: nid(), color: "black", type: "pawn", r: 3, c })
  );

  // --- Red (bottom) ---
  pieces.push({ id: nid(), color: "red", type: "rook", r: 9, c: 0 });
  pieces.push({ id: nid(), color: "red", type: "rook", r: 9, c: 8 });
  pieces.push({ id: nid(), color: "red", type: "knight", r: 9, c: 1 });
  pieces.push({ id: nid(), color: "red", type: "knight", r: 9, c: 7 });
  pieces.push({ id: nid(), color: "red", type: "elephant", r: 9, c: 2 });
  pieces.push({ id: nid(), color: "red", type: "elephant", r: 9, c: 6 });
  pieces.push({ id: nid(), color: "red", type: "guard", r: 9, c: 3 });
  pieces.push({ id: nid(), color: "red", type: "guard", r: 9, c: 5 });
  pieces.push({ id: nid(), color: "red", type: "king", r: 9, c: 4 });
  pieces.push({ id: nid(), color: "red", type: "cannon", r: 7, c: 1 });
  pieces.push({ id: nid(), color: "red", type: "cannon", r: 7, c: 7 });
  [0, 2, 4, 6, 8].forEach((c) =>
    pieces.push({ id: nid(), color: "red", type: "pawn", r: 6, c })
  );

  return { pieces };
}

function applyMoveServer(board, from, to) {
  const nb = engineApplyMove(board, from, to);
  return { board: nb };
}

// ===== In-memory rooms =====
const rooms = new Map();
/*
room: {
  id,
  players: [{ id, userId?, name, color }],
  viewers: Set<socketId>,
  board: { pieces: [] },
  turn: 'red' | 'black',
  started: boolean,
  history: [{ board, turn, checkStreak }],
  checkStreak: { red: { id, count }, black: { id, count } }
}
*/

function createRoom(roomId) {
  const room = {
    id: roomId,
    players: [],
    viewers: new Set(),
    board: getInitialBoard(),
    turn: "red",
    started: false,
    history: [],
    checkStreak: { red: { id: null, count: 0 }, black: { id: null, count: 0 } },
  };
  rooms.set(roomId, room);
  return room;
}

function getRoom(roomId) {
  return rooms.get(roomId);
}
function ensureRoom(roomId) {
  return getRoom(roomId) || createRoom(roomId);
}

function removeSocketFromRoom(socketId) {
  const events = [];

  for (const room of rooms.values()) {
    const wasStarted = room.started;

    const leavingPlayer = room.players.find((p) => p.id === socketId) || null;
    const leavingViewer = room.viewers.has(socketId);

    room.players = room.players.filter((p) => p.id !== socketId);
    if (leavingViewer) room.viewers.delete(socketId);

    if (room.players.length === 0 && room.viewers.size === 0) {
      rooms.delete(room.id);
      continue;
    }

    if (leavingPlayer && wasStarted) {
      room.started = false;
      room.history = room.history || [];
      room.checkStreak = {
        red: { id: null, count: 0 },
        black: { id: null, count: 0 },
      };

      events.push({
        type: "playerLeft",
        roomId: room.id,
        payload: { name: leavingPlayer.name, color: leavingPlayer.color },
      });
    }

    events.push({ type: "roomStateChanged", roomId: room.id });
  }

  return events;
}

function startGame(room) {
  if (room.players.length === 2) {
    room.started = true;
    room.turn = "red";
    room.board = getInitialBoard();
    room.checkStreak = {
      red: { id: null, count: 0 },
      black: { id: null, count: 0 },
    };
    room.history = [
      {
        board: cloneBoard(room.board),
        turn: room.turn,
        checkStreak: { ...room.checkStreak },
      },
    ];
    return true;
  }
  return false;
}

// === 3-check rule helpers (server) ===
function updateCheckStreak(room, colorJustMoved, moverId, gaveCheck) {
  const side = room.checkStreak[colorJustMoved];
  if (gaveCheck) {
    const same = side.id === moverId;
    side.id = moverId;
    side.count = same ? side.count + 1 : 1;
  } else {
    side.id = null;
    side.count = 0;
  }
}
function violatesThreeCheckRule(room, colorJustMoved, moverId, gaveCheck) {
  if (!gaveCheck) {
    // Không chiếu thì reset streak cho bên vừa đi
    room.checkStreak[colorJustMoved] = { id: null, count: 0 };
    return false;
  }

  const side = room.checkStreak[colorJustMoved] || { id: null, count: 0 };

  if (side.id === moverId) {
    // Cùng 1 quân tiếp tục chiếu
    side.count += 1;
  } else {
    // Đổi sang quân khác
    side.id = moverId;
    side.count = 1;
  }

  // Lưu lại để lần sau biết
  room.checkStreak[colorJustMoved] = side;

  // Cấm khi cùng 1 quân đã chiếu đủ 3 lần liên tiếp
  return side.count >= 3;
}


// === Make move (server validation) ===
function makeMove(room, move) {
  // move: { from:{r,c}, to:{r,c}, by:'red'|'black' }
  if (!room.started) return { ok: false, reason: "NOT_STARTED" };
  if (move.by !== room.turn) return { ok: false, reason: "WRONG_TURN" };

  // The moving piece & its id
  const mover = (room.board.pieces || []).find(
    (p) => p.r === move.from.r && p.c === move.from.c
  );
  const moverId = mover?.id;

  // Hypothetical board after the move
  const nb = engineApplyMove(room.board, move.from, move.to);
  const nextTurn = room.turn === "red" ? "black" : "red";
  const status = gameStatus(nb, nextTurn);
  const gaveCheck = status.status === "check";

  // ⛔ No longer blocking “Rook behind-king check” arbitrarily on the server.
  // (That rule is enforced on the FE; if needed, we can add a server-side
  //  check that mirrors the FE later.)

  // 3-check rule (enable this block if you want it on the server)
  if (violatesThreeCheckRule(room, move.by, moverId, gaveCheck)) {
    return { ok: false, reason: "THREE_CHECK_RULE" };
  }

  // Save a snapshot before applying the move (including streak) for Undo
  room.history.push({
    board: cloneBoard(room.board),
    turn: room.turn,
    checkStreak: {
      red: { ...room.checkStreak.red },
      black: { ...room.checkStreak.black },
    },
  });

  // Apply for real
  const { board: applied } = applyMoveServer(room.board, move.from, move.to);
  room.board = applied;
  room.turn = nextTurn;

  // Update check streak
  updateCheckStreak(room, move.by, moverId, gaveCheck);

  // Return status so the controller can check win/draw/lose
  return { ok: true, gaveCheck, status };
}

// === Public list/summary ===
function summarizeRoom(room) {
  return {
    id: room.id,
    started: room.started,
    turn: room.turn,
    players: room.players.map((p) => ({ name: p.name, color: p.color })),
    viewerCount: room.viewers.size,
  };
}
function listRooms() {
  return Array.from(rooms.values()).map(summarizeRoom);
}

module.exports = {
  ensureRoom,
  getRoom,
  startGame,
  makeMove,
  removeSocketFromRoom,
  // undo
  canUndo(room, requesterSocketId) {
    if (!room.started) return false;
    if (room.history.length < 2) return false;
    const isPlayer = room.players.some((p) => p.id === requesterSocketId);
    return isPlayer;
  },
  doUndo(room) {
    if (room.history.length < 2) return null;
    room.history.pop();
    const prev = room.history[room.history.length - 1];
    room.board = cloneBoard(prev.board);
    room.turn = prev.turn;
    room.checkStreak = {
      red: { ...prev.checkStreak.red },
      black: { ...prev.checkStreak.black },
    };
    return { board: room.board, turn: room.turn };
  },
  getInitialBoard,
  listRooms,
  summarizeRoom,
};
