// Toạ độ: r = 0..9 (trên -> dưới), c = 0..8 (trái -> phải)
// Đen ở trên, Đỏ ở dưới

export const PIECE_CHARS = {
  red: {
    king: "帥",
    guard: "仕",
    elephant: "相",
    rook: "俥",
    knight: "傌",
    cannon: "炮",
    pawn: "兵",
  },
  black: {
    king: "將",
    guard: "士",
    elephant: "象",
    rook: "車",
    knight: "馬",
    cannon: "炮",
    pawn: "卒",
  },
};

let _id = 1;
const id = () => String(_id++);

export function getInitialBoard() {
  const pieces = [];

  // --- Black (top) ---
  // Rooks
  pieces.push({ id: id(), color: "black", type: "rook", r: 0, c: 0 });
  pieces.push({ id: id(), color: "black", type: "rook", r: 0, c: 8 });
  // Knights
  pieces.push({ id: id(), color: "black", type: "knight", r: 0, c: 1 });
  pieces.push({ id: id(), color: "black", type: "knight", r: 0, c: 7 });
  // Elephants
  pieces.push({ id: id(), color: "black", type: "elephant", r: 0, c: 2 });
  pieces.push({ id: id(), color: "black", type: "elephant", r: 0, c: 6 });
  // Guards
  pieces.push({ id: id(), color: "black", type: "guard", r: 0, c: 3 });
  pieces.push({ id: id(), color: "black", type: "guard", r: 0, c: 5 });
  // King
  pieces.push({ id: id(), color: "black", type: "king", r: 0, c: 4 });
  // Cannons
  pieces.push({ id: id(), color: "black", type: "cannon", r: 2, c: 1 });
  pieces.push({ id: id(), color: "black", type: "cannon", r: 2, c: 7 });
  // Pawns
  [0, 2, 4, 6, 8].forEach((c) =>
    pieces.push({ id: id(), color: "black", type: "pawn", r: 3, c })
  );

  // --- Red (bottom) ---
  // Rooks
  pieces.push({ id: id(), color: "red", type: "rook", r: 9, c: 0 });
  pieces.push({ id: id(), color: "red", type: "rook", r: 9, c: 8 });
  // Knights
  pieces.push({ id: id(), color: "red", type: "knight", r: 9, c: 1 });
  pieces.push({ id: id(), color: "red", type: "knight", r: 9, c: 7 });
  // Elephants
  pieces.push({ id: id(), color: "red", type: "elephant", r: 9, c: 2 });
  pieces.push({ id: id(), color: "red", type: "elephant", r: 9, c: 6 });
  // Guards
  pieces.push({ id: id(), color: "red", type: "guard", r: 9, c: 3 });
  pieces.push({ id: id(), color: "red", type: "guard", r: 9, c: 5 });
  // King
  pieces.push({ id: id(), color: "red", type: "king", r: 9, c: 4 });
  // Cannons
  pieces.push({ id: id(), color: "red", type: "cannon", r: 7, c: 1 });
  pieces.push({ id: id(), color: "red", type: "cannon", r: 7, c: 7 });
  // Pawns
  [0, 2, 4, 6, 8].forEach((c) =>
    pieces.push({ id: id(), color: "red", type: "pawn", r: 6, c })
  );

  return { pieces };
}
