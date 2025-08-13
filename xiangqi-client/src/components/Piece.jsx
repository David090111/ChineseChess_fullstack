import { PIECE_CHARS } from "../logic/constants";

export default function Piece({ color, type, selected = false, onClick }) {
  const ch = PIECE_CHARS[color][type];

  return (
    <div
      onClick={onClick}
      className={[
        "w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center",
        "border-2 shadow",
        color === "red"
          ? "border-red-600 bg-red-50 text-red-700"
          : "border-gray-700 bg-gray-50 text-gray-800",
        selected ? "ring-4 ring-yellow-300" : "",
      ].join(" ")}
      style={{ fontFamily: "serif", fontWeight: 700, fontSize: "1.1rem" }}
      title={`${color} ${type}`}
    >
      {ch}
    </div>
  );
}
