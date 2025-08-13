// src/pages/OnlineGameRoom.jsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { connectSocket } from "../socket/socket";
import XiangqiBoard from "../components/XiangqiBoard";
import PlayerBadge from "../components/PlayerBadge";
import { getInitialBoard } from "../logic/constants";
import {
  getHighlights,
  makeMove,
  applyMove,
  gameStatus,
  isRookBehindCheckAfterMoveResult,
} from "../logic/gameEngine";
import {
  Bot,
  Copy,
  DoorOpen,
  Flag,
  Home,
  MessageSquareText,
  Play,
  RefreshCw,
  ShieldAlert,
  Swords,
  UserPlus,
  Users,
} from "lucide-react";

const BAN_ROOK_BEHIND_CHECK = true; // always on

export default function OnlineGameRoom({ roomId }) {
  const nav = useNavigate();
  const socketRef = useRef(null);

  // ====== Online room state
  const [role, setRole] = useState(null); // "red" | "black" | "viewer" | null
  const [players, setPlayers] = useState([]);
  const [viewerCount, setViewerCount] = useState(0);
  const [started, setStarted] = useState(false);

  // ====== Board state
  const [board, setBoard] = useState(getInitialBoard());
  const [turn, setTurn] = useState("red");

  // ====== Selection/highlight
  const [sel, setSel] = useState(null);
  const [highs, setHighs] = useState([]);

  // ====== UI banners
  const [checkBanner, setCheckBanner] = useState(null);

  // ====== Chat
  const [chat, setChat] = useState([]);
  const [msg, setMsg] = useState("");

  // ====== Name
  const [myName, setMyName] = useState(localStorage.getItem("uname") || "");

  // ====== 3-check rule
  const [checkStreak, setCheckStreak] = useState({
    red: { id: null, count: 0 },
    black: { id: null, count: 0 },
  });
  const updateCheckStreakAfterMove = useCallback(
    (color, moverId, gaveCheck) => {
      setCheckStreak((prev) => {
        const side = prev[color];
        if (!gaveCheck) return { ...prev, [color]: { id: null, count: 0 } };
        const nextCount = side.id === moverId ? side.count + 1 : 1;
        return { ...prev, [color]: { id: moverId, count: nextCount } };
      });
    },
    []
  );
  const violatesThreeCheckRule = useCallback(
    (color, moverId, gaveCheck) => {
      if (!gaveCheck) return false;
      const side = checkStreak[color];
      const nextCount = side.id === moverId ? side.count + 1 : 1;
      return nextCount > 3;
    },
    [checkStreak]
  );

  const setBannerByStatus = useCallback((st, nextTurn) => {
    if (st.status === "check") {
      setCheckBanner(
        `CHECK! ${nextTurn === "red" ? "RED" : "BLACK"} is in check.`
      );
    } else {
      setCheckBanner(null);
    }
  }, []);

  const hasRed = useMemo(
    () => players.some((p) => p?.color === "red"),
    [players]
  );
  const hasBlack = useMemo(
    () => players.some((p) => p?.color === "black"),
    [players]
  );

  const canStart = useMemo(() => {
    if (started) return false;
    if (role === "viewer" || role === null) return false;
    return hasRed && hasBlack;
  }, [started, role, hasRed, hasBlack]);

  // ====== socket
  useEffect(() => {
    const s = connectSocket();
    socketRef.current = s;

    // local name
    let myName0 = localStorage.getItem("uname");
    if (!myName0) {
      myName0 =
        prompt("Enter your name") || `Guest${Math.floor(Math.random() * 1000)}`;
      localStorage.setItem("uname", myName0);
    }
    setMyName(myName0);

    const onConnect = () => {
      s.emit("joinRoom", { roomId, name: myName0 });
      s.emit("getRoomState", { roomId });
    };
    const onRole = ({ role }) => setRole(role);
    const onRoomState = ({ players, viewerCount, started, turn }) => {
      setPlayers(players || []);
      setViewerCount(viewerCount || 0);
      setStarted(!!started);
      setTurn(turn || "red");
    };
    const onBoardState = ({ board, turn }) => {
      const b = board && board.pieces?.length ? board : getInitialBoard();
      setBoard(b);
      setTurn(turn || "red");
      setSel(null);
      setHighs([]);
      setChat([]);
      setCheckStreak({
        red: { id: null, count: 0 },
        black: { id: null, count: 0 },
      });
    };
    const onGameStarted = ({ board, turn }) => {
      const b = board && board.pieces?.length ? board : getInitialBoard();
      setBoard(b);
      setTurn(turn || "red");
      setSel(null);
      setHighs([]);
      setChat([]);
      setStarted(true);
      setCheckStreak({
        red: { id: null, count: 0 },
        black: { id: null, count: 0 },
      });
    };
    const onMoveApplied = ({ move, turn: nextTurn }) => {
      setBoard((prev) => {
        const colorJustMoved =
          move?.by || ((nextTurn || "red") === "red" ? "black" : "red");
        const res = makeMove(prev, move.from, move.to, colorJustMoved);
        if (res.ok) {
          updateCheckStreakAfterMove(
            colorJustMoved,
            res.moverId,
            res.gaveCheck
          );
          setBannerByStatus(res.status, nextTurn || "red");
          return res.board;
        }
        const nb = applyMove(prev, move.from, move.to);
        setBannerByStatus(gameStatus(nb, nextTurn || "red"), nextTurn || "red");
        return nb;
      });
      setTurn(nextTurn || "red");
      setSel(null);
      setHighs([]);
    };
    const onConfirmUndo = () => {
      const ok = window.confirm(
        "Opponent requests to undo the last move. Accept?"
      );
      s.emit("respondUndo", { roomId, accept: !!ok });
    };
    const onUndoApplied = ({ board, turn }) => {
      if (board) setBoard(board);
      if (turn) setTurn(turn);
      setSel(null);
      setHighs([]);
      setCheckStreak({
        red: { id: null, count: 0 },
        black: { id: null, count: 0 },
      });
    };
    const onChatMessage = (m) => setChat((prev) => [...prev.slice(-49), m]);
    const onErrorMsg = (e) => console.warn("Server error:", e);
    const onGameEnded = ({ reason, winner }) => {
      setStarted(false);
      setSel(null);
      setHighs([]);
      setCheckStreak({
        red: { id: null, count: 0 },
        black: { id: null, count: 0 },
      });
      if (reason === "checkmate")
        alert(`${(winner || "").toUpperCase()} wins (checkmate)!`);
      else if (reason === "stalemate") alert("Draw (stalemate).");
      else if (reason === "resign")
        alert(`${(winner || "").toUpperCase()} wins (resignation).`);
      else if (reason === "player_left")
        alert("Opponent left the room. Game paused.");
    };

    s.on("connect", onConnect);
    s.on("role", onRole);
    s.on("roomState", onRoomState);
    s.on("boardState", onBoardState);
    s.on("gameStarted", onGameStarted);
    s.on("moveApplied", onMoveApplied);
    s.on("confirmUndo", onConfirmUndo);
    s.on("undoApplied", onUndoApplied);
    s.on("chatMessage", onChatMessage);
    s.on("errorMsg", onErrorMsg);
    s.on("gameEnded", onGameEnded);

    if (s.connected) onConnect();

    return () => {
      s.off("connect", onConnect);
      s.off("role", onRole);
      s.off("roomState", onRoomState);
      s.off("boardState", onBoardState);
      s.off("gameStarted", onGameStarted);
      s.off("moveApplied", onMoveApplied);
      s.off("confirmUndo", onConfirmUndo);
      s.off("undoApplied", onUndoApplied);
      s.off("chatMessage", onChatMessage);
      s.off("errorMsg", onErrorMsg);
      s.off("gameEnded", onGameEnded);
    };
  }, [roomId, updateCheckStreakAfterMove, setBannerByStatus]);

  // ====== Actions (online)
  const takeSeat = (color) => {
    socketRef.current?.emit("takeSeat", { roomId, color });
    socketRef.current?.emit("getRoomState", { roomId });
  };
  const startOnline = () => socketRef.current?.emit("startGame", { roomId });
  const changeMyName = () => {
    const n = prompt("Enter a new name", myName || "")?.trim();
    if (!n) return;
    setMyName(n);
    localStorage.setItem("uname", n);
    socketRef.current?.emit("setName", { roomId, name: n });
    socketRef.current?.emit("getRoomState", { roomId });
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      alert("Room link copied!");
    } catch (err) {
      console.error("Copy link error:", err);
    }
  };
  const requestUndoOnline = () =>
    socketRef.current?.emit("requestUndo", { roomId });
  const handleResign = () => {
    if (role === "viewer" || role === null || !started) return;
    const who = turn === "red" ? "RED" : "BLACK";
    if (!window.confirm(`Are you sure you want to resign? (Turn: ${who})`))
      return;
    socketRef.current?.emit("resign", { roomId });
  };

  // ====== Board click
  const onCellClick = ({ r, c }) => {
    if (role === "viewer" || role === null || !started) return;

    if (!sel) {
      const hs0 = getHighlights(board, r, c, turn);
      const p = (board?.pieces || []).find((x) => x.r === r && x.c === c);
      const hs =
        p?.type === "rook" && BAN_ROOK_BEHIND_CHECK
          ? hs0.filter((m) => {
              const sim = makeMove(board, { r, c }, m, turn);
              return !(sim.ok && isRookBehindCheckAfterMoveResult(sim));
            })
          : hs0;
      if (hs.length) {
        setSel({ r, c });
        setHighs(hs);
      }
      return;
    }

    if (!highs.some((m) => m.r === r && m.c === c)) {
      setSel(null);
      setHighs([]);
      return;
    }

    const sim = makeMove(board, sel, { r, c }, turn);
    if (!sim.ok) {
      setSel(null);
      setHighs([]);
      return;
    }
    if (violatesThreeCheckRule(turn, sim.moverId, sim.gaveCheck)) {
      setSel(null);
      setHighs([]);
      alert(
        "Rule: You cannot deliver more than 3 consecutive checks with the same piece."
      );
      return;
    }
    if (BAN_ROOK_BEHIND_CHECK && isRookBehindCheckAfterMoveResult(sim)) {
      setSel(null);
      setHighs([]);
      alert("Rule: Rook cannot check from behind the General.");
      return;
    }

    socketRef.current?.emit("move", {
      roomId,
      move: { from: sel, to: { r, c }, by: role },
    });
    setSel(null);
    setHighs([]);
  };

  const red = players.find((p) => p.color === "red");
  const black = players.find((p) => p.color === "black");

  return (
    <div className=" mt-10 relative max-w-6xl mx-auto p-4 space-y-4">
      {/* Backdrop gradients */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_60%_at_20%_10%,rgba(244,63,94,0.08),transparent_60%),radial-gradient(40%_50%_at_80%_0%,rgba(99,102,241,0.12),transparent_60%),linear-gradient(180deg,#ffffff,rgba(255,255,255,0.92))]" />

      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="text-xs px-2 py-1 rounded-full bg-white/70 backdrop-blur border border-white/60 shadow-sm">
            Room: <b className="font-mono">{roomId}</b>
          </div>
          <PlayerBadge
            name={red?.name || "Red Player"}
            color="red"
            active={turn === "red"}
          />
          <PlayerBadge
            name={black?.name || "Black Player"}
            color="black"
            active={turn === "black"}
          />
          <div className="text-sm text-gray-600 inline-flex items-center gap-1">
            <Users className="h-4 w-4" /> Viewers: {viewerCount}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!started && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => takeSeat("red")}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm border bg-white/80 hover:bg-white backdrop-blur"
              >
                <UserPlus className="h-4 w-4 text-red-600" /> Sit RED
              </button>
              <button
                onClick={() => takeSeat("black")}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm border bg-white/80 hover:bg-white backdrop-blur"
              >
                <UserPlus className="h-4 w-4 text-black" /> Sit BLACK
              </button>
            </div>
          )}

          <button
            onClick={changeMyName}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm border bg-white/80 hover:bg-white backdrop-blur"
          >
            <RefreshCw className="h-4 w-4" /> Rename ({myName || "…"})
          </button>

          <button
            onClick={requestUndoOnline}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm border bg-white/80 hover:bg-white backdrop-blur"
            title="Request to undo last move"
          >
            <Swords className="h-4 w-4" /> Request Undo
          </button>

          <button
            onClick={copyLink}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-sm bg-white/80 hover:bg-white backdrop-blur"
          >
            <Copy className="h-4 w-4" /> Copy link
          </button>

          <button
            onClick={startOnline}
            disabled={!canStart}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-white shadow ${
              canStart
                ? "bg-indigo-600 hover:bg-indigo-700"
                : "bg-gray-400 cursor-not-allowed"
            }`}
            title={
              started
                ? "Game already started"
                : role === "viewer" || role === null
                ? "You're a viewer"
                : !(hasRed && hasBlack)
                ? "Need both RED & BLACK seated"
                : ""
            }
          >
            <Play className="h-4 w-4" />{" "}
            {started ? "In progress…" : "Start game"}
          </button>

          <button
            onClick={handleResign}
            disabled={role === "viewer" || role === null || !started}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-white shadow ${
              role === "viewer" || role === null || !started
                ? "bg-gray-400 cursor-not-allowed"
                : "bg-rose-600 hover:bg-rose-700"
            }`}
            title={
              role === "viewer" || role === null
                ? "Viewer cannot resign"
                : !started
                ? "Game has not started"
                : "Resign this game"
            }
          >
            <Flag className="h-4 w-4" /> Resign
          </button>

          <button
            onClick={() => nav("/")}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-sm bg-white/80 hover:bg-white backdrop-blur"
          >
            <Home className="h-4 w-4" /> Home
          </button>
        </div>
      </div>

      {/* Banners */}
      {checkBanner && (
        <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 py-2 text-sm inline-flex items-center gap-2">
          <ShieldAlert className="h-4 w-4" /> {checkBanner}
        </div>
      )}

      {!started && (
        <div className="rounded-xl bg-blue-50 border border-blue-200 text-blue-700 px-3 py-2 text-sm">
          <div className="font-medium">The game hasn't started</div>
          <div>- Requires both seats taken (RED & BLACK).</div>
          {role === "viewer" || role === null ? (
            <div>
              - You're a <b>viewer</b> — click <b>Sit RED</b> or{" "}
              <b>Sit BLACK</b> above.
            </div>
          ) : (
            <div>
              - You're seated at <b>{role?.toUpperCase()}</b>
              {!hasRed || !hasBlack
                ? " — waiting for an opponent to take the other seat."
                : " — when ready, click Start game."}
            </div>
          )}
        </div>
      )}

      {/* Board + Chat */}
      <div className="grid md:grid-cols-[auto,300px] gap-4">
        <div className="overflow-auto rounded-2xl border border-white/60 bg-white/70 backdrop-blur p-2 shadow-sm">
          <XiangqiBoard
            board={board}
            selected={sel}
            highlights={highs}
            onCellClick={onCellClick}
            disabled={role === "viewer" || role === null || !started}
            perspective={role === "black" ? "black" : "red"}
          />
          <div className="mt-2 text-sm text-gray-700 flex items-center gap-2">
            Online (<span className="font-medium">{role || "joining…"}</span>)
            <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border border-white/60 bg-white/80 ml-auto">
              Turn: <b>{turn.toUpperCase()}</b>
            </span>
          </div>
        </div>

        {/* Chat mini */}
        <div className="rounded-2xl border border-white/60 bg-white/70 backdrop-blur p-3 shadow-sm flex flex-col h-[520px]">
          <div className="font-semibold mb-2 text-sm inline-flex items-center gap-2">
            <MessageSquareText className="h-4 w-4" /> Room Chat
          </div>
          <div className="flex-1 overflow-auto space-y-2 pr-1 custom-scroll">
            {chat.map((m, i) => (
              <div
                key={i}
                className="bg-white/80 border border-white/60 rounded-lg p-2"
              >
                <div className="text-[11px] text-gray-500">
                  {new Date(m.time || Date.now()).toLocaleTimeString()}
                </div>
                <div className="font-medium text-sm">{m.name || "Guest"}</div>
                <div className="text-sm">{m.text}</div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              className="flex-1 border border-white/60 rounded-lg px-3 py-2 text-sm bg-white/80 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              placeholder="Say something…"
              onKeyDown={(e) =>
                e.key === "Enter" &&
                socketRef.current?.emit("chat", {
                  roomId,
                  name: myName,
                  text: msg.trim(),
                }) &&
                setMsg("")
              }
            />
            <button
              onClick={() => {
                const text = msg.trim();
                if (!text) return;
                socketRef.current?.emit("chat", { roomId, name: myName, text });
                setMsg("");
              }}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm hover:bg-indigo-700 active:scale-[0.99]"
            >
              <Bot className="h-4 w-4" /> Send
            </button>
          </div>
        </div>
      </div>

      {/* footer tiny helper */}
      <div className="text-[11px] text-gray-500 flex items-center gap-2">
        <DoorOpen className="h-3.5 w-3.5" /> Tip: Share the room link with a
        friend. Use <b>Request Undo</b> to ask for a takeback.
      </div>

      {/* tiny CSS for nicer scrollbars (optional) */}
      <style>{`
        .custom-scroll::-webkit-scrollbar { width: 8px; }
        .custom-scroll::-webkit-scrollbar-thumb { background: #e5e7eb; border-radius: 8px; }
        .custom-scroll::-webkit-scrollbar-thumb:hover { background: #d1d5db; }
      `}</style>
    </div>
  );
}
