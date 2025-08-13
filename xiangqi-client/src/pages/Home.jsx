// src/pages/Home.jsx
import { useEffect, useRef, useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { connectSocket } from "../socket/socket";
import {
  Copy,
  Eye,
  Gamepad2,
  Link2,
  RefreshCw,
  Swords,
  Users,
} from "lucide-react";

// Generate a friendly roomId (avoid ambiguous characters)
function makeRoomId(len = 8) {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < len; i++)
    out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export default function Home() {
  const nav = useNavigate();
  const socketRef = useRef(null);

  // Matchmaking
  const [finding, setFinding] = useState(false);
  const [status, setStatus] = useState("");

  // Rooms list
  const [rooms, setRooms] = useState([]);

  // 🔎 Search Room ID
  const [query, setQuery] = useState("");

  // timeout tìm trận
  const timeoutRef = useRef(null);

  useEffect(() => {
    const s = connectSocket();
    socketRef.current = s;

    // matchmaking
    const onMatchStatus = ({ status }) => {
      if (status === "searching") {
        setFinding(true);
        setStatus("Searching for an opponent…");
      }
      if (status === "cancelled") {
        setFinding(false);
        setStatus("Matchmaking cancelled");
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
      }
    };
    const onMatchFound = ({ roomId }) => {
      setFinding(false);
      setStatus("Opponent found! Entering room…");
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      nav(`/room/${roomId}`);
    };
    const onMatchError = ({ message }) => {
      setFinding(false);
      setStatus(message || "Couldn't start matchmaking. Please try again.");
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };

    s.on("matchStatus", onMatchStatus);
    s.on("matchFound", onMatchFound);
    s.on("matchError", onMatchError);

    // rooms list
    const onRoomsList = ({ rooms }) => setRooms(rooms || []);
    s.on("roomsList", onRoomsList);
    s.on("roomsUpdate", onRoomsList);

    s.emit("listRooms");
    const tick = setInterval(() => s.emit("listRooms"), 10000);

    s.on("connect_error", () => setStatus("Unable to connect to server"));

    return () => {
      clearInterval(tick);
      s.off("matchStatus", onMatchStatus);
      s.off("matchFound", onMatchFound);
      s.off("matchError", onMatchError);
      s.off("roomsList", onRoomsList);
      s.off("roomsUpdate", onRoomsList);
      // ❗ Don't disconnect here to keep background connection
    };
  }, [nav]);

  const findMatch = () => {
    if (finding) return;
    setFinding(true); // optimistic UI
    setStatus("Searching for an opponent…");

    const s = socketRef.current;
    if (!s || s.disconnected) {
      setFinding(false);
      setStatus("Lost server connection. Try reloading the page.");
      return;
    }
    s.emit("findMatch");

    // gentle reminder if it takes long
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setStatus(
        "Taking a while… You can Cancel and retry, or Create a room and invite a friend."
      );
    }, 25000);
  };

  const cancelMatch = () => {
    if (!finding) return;
    socketRef.current?.emit("cancelMatch");
    setFinding(false);
    setStatus("Matchmaking cancelled");
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const refreshRooms = () => socketRef.current?.emit("listRooms");

  // create room + copy link + enter
  const createRoomAndInvite = async () => {
    const id = makeRoomId();
    const url = `${window.location.origin}/room/${id}`;
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Room created & link copied. Invite your friend!");
      // small auto-clear status
      setTimeout(() => setStatus(""), 2500);
    } catch {
      prompt("Copy this room link to invite:", url);
    }
    nav(`/room/${id}`);
  };

  const copyRoomLink = async (id) => {
    const url = `${window.location.origin}/room/${id}`;
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Room link copied!");
      setTimeout(() => setStatus(""), 2000);
    } catch {
      prompt("Copy this link:", url);
    }
  };

  // 🔎 filter by query (case-insensitive, trim)
  const filteredRooms = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter((r) => (r.id || "").toLowerCase().includes(q));
  }, [rooms, query]);

  const gotoRoom = () => {
    const id = query.trim();
    if (!id) return;
    nav(`/room/${id}`);
  };

  // helper
  const canJoinAsPlayer = (r) => !r.started && (r.players?.length || 0) < 2;

  return (
    <div className="mt-16 relative min-h-[calc(100dvh-64px)]">
      {/* Page gradient background + soft blobs */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_60%_at_20%_10%,rgba(244,63,94,0.15),transparent_60%),radial-gradient(40%_50%_at_80%_0%,rgba(99,102,241,0.15),transparent_60%),linear-gradient(180deg,#ffffff,rgba(255,255,255,0.85))]" />
      <div className="pointer-events-none absolute inset-x-0 top-20 -z-10 blur-3xl opacity-70">
        <div className="mx-auto h-48 max-w-4xl rounded-full bg-gradient-to-r from-rose-200 via-fuchsia-200 to-indigo-200" />
      </div>

      <div className="mx-auto p-4 sm:p-6 space-y-6 max-w-screen-xl">
        {/* Header card: glass + subtle border */}
        <div className="relative overflow-hidden rounded-2xl border border-white/60 bg-white/70 backdrop-blur-xl shadow-sm">
          <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-rose-200/40 blur-2xl" />
          <div className="absolute -left-12 -bottom-12 h-44 w-44 rounded-full bg-indigo-200/40 blur-2xl" />

          <div className="relative z-10 flex items-center justify-between gap-3 p-4 sm:p-6">
            <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2">
              <Swords className="h-6 w-6 text-rose-600" />
              Xiangqi Online
            </h1>

            {status && (
              <span
                className="text-xs sm:text-sm text-gray-800/90 line-clamp-1 bg-white/70 border border-white/60 rounded-full px-3 py-1"
                aria-live="polite"
              >
                {status}
              </span>
            )}
          </div>
        </div>

        {/* Quick actions */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Link
            to="/room/offline"
            className="group px-4 py-4 rounded-xl border border-white/60 bg-white/70 backdrop-blur-xl shadow-sm hover:shadow-md transition flex items-center justify-center gap-2 text-gray-900"
          >
            <Users className="h-5 w-5 group-hover:scale-110 transition" />
            <span className="font-semibold">
              Local Offline (2 players / 1 device)
            </span>
          </Link>

          <Link
            to="/room/ai"
            className="group px-4 py-4 rounded-xl border border-white/60 bg-white/70 backdrop-blur-xl shadow-sm hover:shadow-md transition flex items-center justify-center gap-2 text-emerald-700"
          >
            <Gamepad2 className="h-5 w-5 group-hover:scale-110 transition" />
            <span className="font-semibold">Play vs. AI (You: Red)</span>
          </Link>

          <button
            onClick={createRoomAndInvite}
            className="group px-4 py-4 rounded-xl border border-violet-300 bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-white shadow hover:shadow-lg active:scale-[0.99] transition flex items-center justify-center gap-2"
            title="Create a new online room and copy invite link"
          >
            <Link2 className="h-5 w-5 group-hover:scale-110 transition" />
            <span className="font-semibold">Create Room & Invite</span>
          </button>
        </div>

        {/* Matchmaking row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="flex w-full sm:w-auto items-center gap-2">
            <button
              onClick={findMatch}
              disabled={finding}
              className={`flex-1 sm:flex-none px-5 py-3 rounded-xl text-white font-medium shadow transition focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                finding
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99]"
              }`}
              aria-busy={finding}
            >
              {finding ? "Finding…" : "Find Random Opponent"}
            </button>
            {finding && (
              <button
                onClick={cancelMatch}
                className="px-5 py-3 rounded-xl border border-white/60 bg-white/80 backdrop-blur-xl shadow-sm active:scale-[0.99] hover:bg-white"
              >
                Cancel
              </button>
            )}
          </div>

          {status && (
            <span className="hidden sm:inline text-sm text-gray-700">
              {status}
            </span>
          )}
        </div>

        {/* Search + actions */}
        <div className="mt-2">
          <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
            <h2 className="text-lg font-semibold">Open Rooms</h2>
            <div className="flex w-full sm:w-auto items-center gap-2">
              {/* 🔎 Search by Room ID */}
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") gotoRoom();
                }}
                placeholder="Search by Room ID…"
                className="flex-1 sm:flex-none px-3 py-2 border border-white/60 rounded-lg text-sm min-w-0 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 bg-white/80 backdrop-blur-xl"
                aria-label="Search by Room ID"
                inputMode="text"
                autoComplete="off"
              />
              <button
                onClick={gotoRoom}
                className="inline-flex items-center gap-2 text-sm px-3 py-2 border border-white/60 rounded-lg active:scale-[0.99] bg-white/80 hover:bg-white backdrop-blur-xl"
                title="Go to room by ID"
              >
                Go
              </button>
              <button
                onClick={refreshRooms}
                className="inline-flex items-center gap-2 text-sm px-3 py-2 border border-white/60 rounded-lg active:scale-[0.99] bg-white/80 hover:bg-white backdrop-blur-xl"
                title="Reload list"
              >
                <RefreshCw className="h-4 w-4" /> Reload
              </button>
            </div>
          </div>

          {/* Desktop/tablet: table */}
          <div className="overflow-x-auto hidden sm:block">
            <table className="min-w-full text-sm border border-white/60 rounded-xl overflow-hidden bg-white/70 backdrop-blur-xl">
              <thead className="bg-white/80">
                <tr className="text-left">
                  <th className="p-2 border border-white/60">Room ID</th>
                  <th className="p-2 border border-white/60">Status</th>
                  <th className="p-2 border border-white/60">Turn</th>
                  <th className="p-2 border border-white/60">Players</th>
                  <th className="p-2 border border-white/60">Viewers</th>
                  <th className="p-2 border border-white/60">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRooms.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="p-4 text-center text-gray-500 bg-white/60"
                    >
                      No rooms found for “{query.trim()}”.
                    </td>
                  </tr>
                )}
                {filteredRooms.map((r) => (
                  <tr key={r.id} className="hover:bg-white/80">
                    <td className="p-2 border border-white/60 font-mono">
                      {r.id}
                    </td>
                    <td className="p-2 border border-white/60">
                      {r.started ? (
                        <span className="inline-flex items-center gap-2">
                          <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
                          In progress
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-2">
                          <span className="inline-block w-2 h-2 rounded-full bg-gray-400" />
                          Waiting
                        </span>
                      )}
                    </td>
                    <td className="p-2 border border-white/60">
                      {r.started ? (
                        <span
                          className={`inline-flex items-center gap-2 px-2 py-0.5 rounded-full border ${
                            r.turn === "red"
                              ? "border-red-500 text-red-600"
                              : "border-black text-black"
                          }`}
                        >
                          {r.turn === "red" ? "RED" : "BLACK"}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="p-2 border border-white/60">
                      {r.players?.map((p, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 mr-2"
                        >
                          <span
                            className={`inline-block w-2 h-2 rounded-full ${
                              p.color === "red" ? "bg-red-600" : "bg-black"
                            }`}
                          />
                          {p.name || (p.color === "red" ? "Red" : "Black")}
                        </span>
                      ))}
                    </td>
                    <td className="p-2 border border-white/60">
                      {r.viewerCount ?? 0}
                    </td>
                    <td className="p-2 border border-white/60">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => nav(`/room/${r.id}`)}
                          className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg text-white shadow focus:outline-none focus:ring-2 focus:ring-rose-500/30 ${
                            canJoinAsPlayer(r)
                              ? "bg-rose-600 hover:bg-rose-700"
                              : "bg-gray-800 hover:bg-gray-900"
                          } active:scale-[0.99]`}
                          title={
                            canJoinAsPlayer(r)
                              ? "Join as player (spot available)"
                              : "Watch as viewer"
                          }
                        >
                          {canJoinAsPlayer(r) ? (
                            <Swords className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                          {canJoinAsPlayer(r) ? "Play" : "Watch"}
                        </button>
                        <button
                          onClick={() => copyRoomLink(r.id)}
                          className="inline-flex items-center gap-2 px-3 py-1 rounded-lg border border-white/70 bg-white/80 hover:bg-white active:scale-[0.99] backdrop-blur-xl"
                          title="Copy room link"
                        >
                          <Copy className="h-4 w-4" /> Copy link
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile: cards */}
          <div className="sm:hidden space-y-3">
            {filteredRooms.length === 0 && (
              <div className="p-4 border border-white/60 rounded-xl bg-white/70 backdrop-blur-xl text-gray-500 text-sm shadow-sm">
                No rooms found for “{query.trim()}”.
              </div>
            )}
            {filteredRooms.map((r) => (
              <div
                key={r.id}
                className="p-3 border border-white/60 rounded-2xl bg-white/70 backdrop-blur-xl shadow-sm active:scale-[0.997]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-mono text-base">{r.id}</div>
                  <div
                    className={`text-xs px-2 py-1 rounded-full border ${
                      r.started
                        ? "border-emerald-500 text-emerald-700 bg-emerald-50"
                        : "border-gray-400 text-gray-700 bg-gray-50"
                    }`}
                  >
                    {r.started ? "In progress" : "Waiting"}
                  </div>
                </div>

                <div className="mt-2 text-sm flex flex-wrap gap-3">
                  <div>
                    <span className="text-gray-500">Turn:</span>{" "}
                    <span className="font-medium">
                      {r.started ? (r.turn === "red" ? "RED" : "BLACK") : "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500">Viewers:</span>{" "}
                    <span className="font-medium">{r.viewerCount ?? 0}</span>
                  </div>
                </div>

                <div className="mt-2 text-sm">
                  <span className="text-gray-500">Players:</span>{" "}
                  {r.players?.length ? (
                    r.players.map((p, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 mr-2"
                      >
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${
                            p.color === "red" ? "bg-red-600" : "bg-black"
                          }`}
                        />
                        {p.name || (p.color === "red" ? "Red" : "Black")}
                      </span>
                    ))
                  ) : (
                    <span>-</span>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => nav(`/room/${r.id}`)}
                    className={`px-3 py-2 rounded-xl text-white text-sm shadow ${
                      canJoinAsPlayer(r) ? "bg-rose-600" : "bg-gray-800"
                    } active:scale-[0.99]`}
                    title={
                      canJoinAsPlayer(r)
                        ? "Join as player (spot available)"
                        : "Watch as viewer"
                    }
                  >
                    {canJoinAsPlayer(r) ? "Play" : "Watch"}
                  </button>
                  <button
                    onClick={() => copyRoomLink(r.id)}
                    className="px-3 py-2 rounded-xl border text-sm active:scale-[0.99] bg-white/80 hover:bg-white inline-flex items-center justify-center gap-2 backdrop-blur-xl"
                    title="Copy room link"
                  >
                    <Copy className="h-4 w-4" /> Copy link
                  </button>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-2 text-xs text-gray-600">
            Tip: Type an exact <b>Room ID</b> then press <b>Enter</b> or{" "}
            <b>Go</b> to jump straight in (the server will create it if it
            doesn’t exist).
          </p>
        </div>
      </div>
    </div>
  );
}
