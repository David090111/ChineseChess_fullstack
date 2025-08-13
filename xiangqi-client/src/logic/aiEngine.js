// src/logic/aiEngine.js — Minimax + AlphaBeta + disallow predicate (for 3-check rule)
import { allMovesForColor, applyMove, gameStatus } from "./gameEngine";

// Giá trị quân cơ bản
const PV = {
  king: 10000,
  rook: 500,
  cannon: 450,
  knight: 300,
  elephant: 250,
  guard: 250,
  pawn: 120,
};

// Heuristic đơn giản
function evaluateBoard(board, colorToMax) {
  let score = 0;

  for (const p of board?.pieces || []) {
    let v = PV[p.type] || 0;
    // thưởng tốt vượt sông
    if (p.type === "pawn") {
      if (p.color === "red" && p.r <= 4) v += 20;
      if (p.color === "black" && p.r >= 5) v += 20;
    }
    // gần trung tâm nhẹ cho xe/pháo/mã
    if (p.type === "rook" || p.type === "cannon" || p.type === "knight") {
      v += 4 - Math.abs(4 - p.c);
    }
    score += p.color === colorToMax ? v : -v;
  }

  // Mobility nhẹ
  const myMoves = allMovesForColor(board, colorToMax).length;
  const oppColor = colorToMax === "red" ? "black" : "red";
  const oppMoves = allMovesForColor(board, oppColor).length;
  score += 0.2 * (myMoves - oppMoves);

  return score;
}

// Sắp xếp nước đi (ưu tiên ăn lớn)
function orderMoves(moves) {
  return moves.sort((a, b) => {
    const ca = a.captured ? PV[a.captured.type] : 0;
    const cb = b.captured ? PV[b.captured.type] : 0;
    return cb - ca;
  });
}

// Chuẩn bị moves có kèm thông tin captured
function genMovesWithCapture(board, color) {
  const raw = allMovesForColor(board, color);
  return raw.map((m) => {
    const cap =
      (board?.pieces || []).find((p) => p.r === m.to.r && p.c === m.to.c) ||
      null;
    return { ...m, captured: cap };
  });
}

function alphaBeta(board, depth, alpha, beta, maximizingColor, turn, disallow) {
  const st = gameStatus(board, turn);
  if (depth === 0 || st.status === "checkmate" || st.status === "stalemate") {
    if (st.status === "checkmate") {
      const winner = st.winner;
      return {
        score: winner === maximizingColor ? 999999 : -999999,
        move: null,
      };
    }
    if (st.status === "stalemate") return { score: 0, move: null };
    return { score: evaluateBoard(board, maximizingColor), move: null };
  }

  const color = turn;
  let moves = orderMoves(genMovesWithCapture(board, color));

  // Lọc các nước bị disallow (ví dụ: vi phạm 3-check rule)
  if (typeof disallow === "function") {
    moves = moves.filter((mv) => {
      const nb = applyMove(board, mv.from, mv.to);
      const nextTurn = color === "red" ? "black" : "red";
      const stNext = gameStatus(nb, nextTurn);
      return !disallow(mv, nb, stNext);
    });
  }

  if (moves.length === 0) {
    // không nước -> dùng st hiện tại
    if (st.status === "check") return { score: -999999, move: null };
    return { score: 0, move: null };
  }

  if (turn === maximizingColor) {
    let best = { score: -Infinity, move: null };
    for (const mv of moves) {
      const nb = applyMove(board, mv.from, mv.to);
      const nextTurn = color === "red" ? "black" : "red";
      const res = alphaBeta(
        nb,
        depth - 1,
        alpha,
        beta,
        maximizingColor,
        nextTurn,
        disallow
      );
      if (res.score > best.score) best = { score: res.score, move: mv };
      alpha = Math.max(alpha, res.score);
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = { score: Infinity, move: null };
    for (const mv of moves) {
      const nb = applyMove(board, mv.from, mv.to);
      const nextTurn = color === "red" ? "black" : "red";
      const res = alphaBeta(
        nb,
        depth - 1,
        alpha,
        beta,
        maximizingColor,
        nextTurn,
        disallow
      );
      if (res.score < best.score) best = { score: res.score, move: mv };
      beta = Math.min(beta, res.score);
      if (beta <= alpha) break;
    }
    return best;
  }
}

/**
 * Chọn nước cho AI
 * @param {Board} board - {pieces:[]}
 * @param {"red"|"black"} aiColor
 * @param {number} depth
 * @param {(move, nextBoard, nextStatus)=>boolean} disallow - trả true nếu muốn loại nước
 */
export function chooseAIMove(board, aiColor, depth = 2, disallow) {
  const { move } = alphaBeta(
    board,
    depth,
    -Infinity,
    Infinity,
    aiColor,
    aiColor,
    disallow
  );
  return move || null;
}
