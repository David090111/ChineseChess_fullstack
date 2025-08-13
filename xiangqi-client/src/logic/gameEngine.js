export const ROWS = 10,
  COLS = 9;

export function cloneBoard(board) {
  return { pieces: (board?.pieces || []).map((p) => ({ ...p })) };
}
export function pieceAt(board, r, c) {
  return (board?.pieces || []).find((p) => p.r === r && p.c === c);
}
export function inside(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}
export function sameColor(a, b) {
  return a && b && a.color === b.color;
}

const palace = {
  red: { rMin: 7, rMax: 9, cMin: 3, cMax: 5 },
  black: { rMin: 0, rMax: 2, cMin: 3, cMax: 5 },
};
function inPalace(color, r, c) {
  const P = palace[color];
  return r >= P.rMin && r <= P.rMax && c >= P.cMin && c <= P.cMax;
}
function crossedRiver(color, r) {
  return color === "red" ? r <= 4 : r >= 5;
}

function cannonScreensBetween(board, r1, c1, r2, c2) {
  let screens = 0;
  if (r1 === r2) {
    const step = c2 > c1 ? 1 : -1;
    for (let c = c1 + step; c !== c2; c += step)
      if (pieceAt(board, r1, c)) screens++;
    return screens;
  }
  if (c1 === c2) {
    const step = r2 > r1 ? 1 : -1;
    for (let r = r1 + step; r !== r2; r += step)
      if (pieceAt(board, r, c1)) screens++;
    return screens;
  }
  return 99;
}

/* ======== Move generators ======== */
function genKing(board, p) {
  const res = [];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dr, dc] of dirs) {
    const r = p.r + dr,
      c = p.c + dc;
    if (!inside(r, c)) continue;
    if (!inPalace(p.color, r, c)) continue;
    const t = pieceAt(board, r, c);
    if (!t || !sameColor(p, t)) res.push({ r, c });
  }
  // Flying general
  const enemyKing = (board?.pieces || []).find(
    (x) => x.type === "king" && x.color !== p.color
  );
  if (enemyKing && enemyKing.c === p.c) {
    const screens = cannonScreensBetween(
      board,
      p.r,
      p.c,
      enemyKing.r,
      enemyKing.c
    );
    if (screens === 0) res.push({ r: enemyKing.r, c: enemyKing.c });
  }
  return res;
}

function genGuard(board, p) {
  const res = [],
    dirs = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];
  for (const [dr, dc] of dirs) {
    const r = p.r + dr,
      c = p.c + dc;
    if (inside(r, c) && inPalace(p.color, r, c)) {
      const t = pieceAt(board, r, c);
      if (!t || !sameColor(p, t)) res.push({ r, c });
    }
  }
  return res;
}

function genElephant(board, p) {
  const res = [],
    dirs = [
      [2, 2],
      [2, -2],
      [-2, 2],
      [-2, -2],
    ];
  for (const [dr, dc] of dirs) {
    const r = p.r + dr,
      c = p.c + dc;
    if (!inside(r, c)) continue;
    if (p.color === "red" && r < 5) continue;
    if (p.color === "black" && r > 4) continue;
    const eyeR = p.r + dr / 2,
      eyeC = p.c + dc / 2;
    if (pieceAt(board, eyeR, eyeC)) continue;
    const t = pieceAt(board, r, c);
    if (!t || !sameColor(p, t)) res.push({ r, c });
  }
  return res;
}

function genRook(board, p) {
  const res = [],
    dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
  for (const [dr, dc] of dirs) {
    let r = p.r + dr,
      c = p.c + dc;
    while (inside(r, c)) {
      const t = pieceAt(board, r, c);
      if (!t) {
        res.push({ r, c });
        r += dr;
        c += dc;
        continue;
      }
      if (!sameColor(p, t)) res.push({ r, c });
      break;
    }
  }
  return res;
}

function genKnight(board, p) {
  const res = [];
  const steps = [
    { leg: [1, 0], dest: [2, 1] },
    { leg: [1, 0], dest: [2, -1] },
    { leg: [-1, 0], dest: [-2, 1] },
    { leg: [-1, 0], dest: [-2, -1] },
    { leg: [0, 1], dest: [1, 2] },
    { leg: [0, 1], dest: [-1, 2] },
    { leg: [0, -1], dest: [1, -2] },
    { leg: [0, -1], dest: [-1, -2] },
  ];
  for (const s of steps) {
    const legR = p.r + s.leg[0],
      legC = p.c + s.leg[1];
    if (!inside(legR, legC)) continue;
    if (pieceAt(board, legR, legC)) continue;
    const r = p.r + s.dest[0],
      c = p.c + s.dest[1];
    if (!inside(r, c)) continue;
    const t = pieceAt(board, r, c);
    if (!t || !sameColor(p, t)) res.push({ r, c });
  }
  return res;
}

function genCannon(board, p) {
  const res = [],
    dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
  for (const [dr, dc] of dirs) {
    let r = p.r + dr,
      c = p.c + dc;
    while (inside(r, c) && !pieceAt(board, r, c)) {
      res.push({ r, c });
      r += dr;
      c += dc;
    }
    while (inside(r, c) && pieceAt(board, r, c)) {
      r += dr;
      c += dc;
      break;
    }
    while (inside(r, c) && !pieceAt(board, r, c)) {
      r += dr;
      c += dc;
    }
    if (inside(r, c)) {
      const t = pieceAt(board, r, c);
      if (t && !sameColor(p, t)) res.push({ r, c });
    }
  }
  return res;
}

function genPawn(board, p) {
  const res = [];
  const dir = p.color === "red" ? -1 : 1;
  const fR = p.r + dir;
  if (inside(fR, p.c)) {
    const t = pieceAt(board, fR, p.c);
    if (!t || !sameColor(p, t)) res.push({ r: fR, c: p.c });
  }
  if (crossedRiver(p.color, p.r)) {
    for (const dc of [-1, 1]) {
      const c = p.c + dc;
      if (!inside(p.r, c)) continue;
      const t = pieceAt(board, p.r, c);
      if (!t || !sameColor(p, t)) res.push({ r: p.r, c });
    }
  }
  return res;
}

function kingsFaceAfter(board) {
  const redK = (board?.pieces || []).find(
    (p) => p.type === "king" && p.color === "red"
  );
  const blkK = (board?.pieces || []).find(
    (p) => p.type === "king" && p.color === "black"
  );
  if (!redK || !blkK) return false;
  if (redK.c !== blkK.c) return false;
  const screens = cannonScreensBetween(board, redK.r, redK.c, blkK.r, blkK.c);
  return screens === 0;
}

export function generateMoves(board, piece) {
  if (!piece) return [];
  switch (piece.type) {
    case "king":
      return genKing(board, piece);
    case "guard":
      return genGuard(board, piece);
    case "elephant":
      return genElephant(board, piece);
    case "rook":
      return genRook(board, piece);
    case "knight":
      return genKnight(board, piece);
    case "cannon":
      return genCannon(board, piece);
    case "pawn":
      return genPawn(board, piece);
    default:
      return [];
  }
}

export function applyMove(board, from, to) {
  const nb = cloneBoard(board);
  const capIdx = nb.pieces.findIndex((p) => p.r === to.r && p.c === to.c);
  if (capIdx !== -1) nb.pieces.splice(capIdx, 1);
  const mover = nb.pieces.find((p) => p.r === from.r && p.c === from.c);
  if (mover) {
    mover.r = to.r;
    mover.c = to.c;
  }
  return nb;
}

function attacksSquare(board, color, r, c) {
  for (const p of board?.pieces || []) {
    if (p.color !== color) continue;
    const moves = generateMoves(board, p);
    for (const m of moves) {
      if (m.r === r && m.c === c) return true;
    }
  }
  return false;
}

export function kingInCheck(board, color) {
  const k = (board?.pieces || []).find(
    (p) => p.type === "king" && p.color === color
  );
  if (!k) return false;
  const enemy = color === "red" ? "black" : "red";
  return attacksSquare(board, enemy, k.r, k.c) || kingsFaceAfter(board);
}

export function legalMoves(board, piece) {
  if (!piece) return [];
  const raw = generateMoves(board, piece);
  const myColor = piece.color;
  const res = [];
  for (const to of raw) {
    const nb = applyMove(board, { r: piece.r, c: piece.c }, to);
    if (kingsFaceAfter(nb)) continue;
    if (kingInCheck(nb, myColor)) continue;
    res.push(to);
  }
  return res;
}

export function allMovesForColor(board, color) {
  const moves = [];
  for (const p of board?.pieces || []) {
    if (p.color !== color) continue;
    for (const to of legalMoves(board, p)) {
      moves.push({ piece: p, from: { r: p.r, c: p.c }, to });
    }
  }
  return moves;
}

export function gameStatus(board, turn) {
  const inCheck = kingInCheck(board, turn);
  const moves = allMovesForColor(board, turn);
  if (moves.length === 0) {
    if (inCheck) {
      const winner = turn === "red" ? "black" : "red";
      return { status: "checkmate", winner, inCheck: true };
    }
    return { status: "stalemate", winner: null, inCheck: false };
  }
  if (inCheck) return { status: "check", winner: null, inCheck: true };
  return { status: "ongoing", winner: null, inCheck: false };
}

export function getHighlights(board, r, c, turn) {
  const p = pieceAt(board, r, c);
  if (!p || p.color !== turn) return [];
  return legalMoves(board, p);
}

export function makeMove(board, from, to, turn) {
  const mover = pieceAt(board, from.r, from.c);
  if (!mover) return { ok: false, reason: "NO_PIECE" };
  if (mover.color !== turn) return { ok: false, reason: "WRONG_TURN" };

  const valids = legalMoves(board, mover);
  const ok = valids.some((m) => m.r === to.r && m.c === to.c);
  if (!ok) return { ok: false, reason: "ILLEGAL" };

  const captured = pieceAt(board, to.r, to.c) || null;
  const nextBoard = applyMove(board, from, to);
  const nextTurn = turn === "red" ? "black" : "red";
  const status = gameStatus(nextBoard, nextTurn);
  const gaveCheck = status.status === "check";

  return {
    ok: true,
    board: nextBoard,
    nextTurn,
    captured,
    status,
    moverId: mover.id,
    gaveCheck,
    from,
    to,
  };
}

// ======== Cấm Xe chiếu sau lưng tướng ========
export function isRookBehindCheckAfterMoveResult(res) {
  if (!res?.ok || !res.gaveCheck) return false;

  let mover = pieceAt(res.board, res.to.r, res.to.c);
  if (!mover && res.moverId) {
    mover = (res.board.pieces || []).find((p) => p.id === res.moverId);
  }
  if (!mover || mover.type !== "rook") return false;

  const enemyKing = (res.board.pieces || []).find(
    (p) => p.type === "king" && p.color !== mover.color
  );
  if (!enemyKing) return false;

  if (mover.c !== enemyKing.c) return false;

  const dr = Math.sign(enemyKing.r - mover.r);
  if (dr === 0) return false;
  let r = mover.r + dr;
  while (r !== enemyKing.r) {
    if (pieceAt(res.board, r, mover.c)) return false;
    r += dr;
  }

  const isBehind =
    (enemyKing.color === "black" && mover.r < enemyKing.r) ||
    (enemyKing.color === "red" && mover.r > enemyKing.r);

  return isBehind;
}
