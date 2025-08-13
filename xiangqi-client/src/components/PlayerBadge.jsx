export default function PlayerBadge({ name, color, active }) {
  return (
    <div
      className={`px-3 py-2 rounded border ${
        active ? "border-red-500" : "border-gray-200"
      }`}
    >
      <div className="text-xs uppercase text-gray-500">{color}</div>
      <div className="font-medium">{name || "Waiting..."}</div>
    </div>
  );
}
