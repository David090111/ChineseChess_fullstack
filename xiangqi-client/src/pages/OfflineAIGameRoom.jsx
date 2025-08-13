// src/pages/OfflineAIGameRoom.jsx
import { useCallback, useMemo, useRef, useState, startTransition } from "react";
import { useNavigate } from "react-router-dom";
import XiangqiBoard from "../components/XiangqiBoard";
import PlayerBadge from "../components/PlayerBadge";
import { getInitialBoard } from "../logic/constants";
import {
  getHighlights,
  makeMove,
  gameStatus,
  isRookBehindCheckAfterMoveResult,
} from "../logic/gameEngine";
import { chooseAIMove } from "../logic/aiEngine";
import {
  Brain,
  Flag,
  Home,
  Play,
  RotateCcw,
  ShieldAlert,
  Swords,
  Undo2,
} from "lucide-react";

const BAN_ROOK_BEHIND_CHECK = true;
const aiColor = "black";

// Banner overlay (không đẩy layout)
function BannerOverlay({ checkBanner, aiThinking, aiLevel, localStarted }) {
  if (!localStarted) return null;
  return (
    <div className="pointer-events-none absolute inset-x-2 top-2 z-20 space-y-2">
      {checkBanner && (
        <div className="inline-flex items-center gap-2 rounded-xl bg-red-50/95 border border-red-200 text-red-700 px-3 py-2 text-sm shadow">
          <Swords className="h-4 w-4" /> {checkBanner}
        </div>
      )}
      {aiThinking && (
        <div className="inline-flex items-center gap-2 rounded-xl bg-amber-50/95 border border-amber-200 text-amber-800 px-3 py-2 text-sm shadow">
          <Brain className="h-4 w-4" /> AI is thinking at level {aiLevel}…
        </div>
      )}
    </div>
  );
}

export default function OfflineAIGameRoom({ isVsAI = false }) {
  const nav = useNavigate();
  const socketRef = useRef(null); // reserved

  // ====== Board state
  const [board, setBoard] = useState(getInitialBoard());
  const [turn, setTurn] = useState("red");

  // ====== Local (offline/ai)
  const [localStarted, setLocalStarted] = useState(false);

  // ====== Selection/highlight
  const [sel, setSel] = useState(null);
  const [highs, setHighs] = useState([]);

  // ====== Undo history
  const [history, setHistory] = useState([]); // {board, turn, checkStreak}

  // ====== UI banners
  const [checkBanner, setCheckBanner] = useState(null);

  // ====== Identity + options
  const [aiLevel, setAiLevel] = useState(2);
  // Map level -> depth (1..7)
  const aiDepth = useMemo(
    () => ({ 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7 }[aiLevel] ?? 2),
    [aiLevel]
  );

  // NEW: Speed/time-per-move
  const [aiSpeed, setAiSpeed] = useState("normal"); // "fast" | "normal" | "deep"
  const aiTimeMs = useMemo(
    () => ({ fast: 180, normal: 450, deep: 1200 }[aiSpeed]),
    [aiSpeed]
  );

  const [aiThinking, setAiThinking] = useState(false);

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
      return nextCount >= 3; // chặn từ lần thứ 3
    },
    [checkStreak]
  );

  const resetLocalFlags = useCallback(() => {
    setSel(null);
    setHighs([]);
    setCheckBanner(null);
    setAiThinking(false);
    setCheckStreak({
      red: { id: null, count: 0 },
      black: { id: null, count: 0 },
    });
  }, []);

  const resetBoardTurn = useCallback(() => {
    setBoard(getInitialBoard());
    setTurn("red");
  }, []);

  const startLocal = useCallback(() => {
    resetBoardTurn();
    resetLocalFlags();
    setHistory([]);
    setLocalStarted(true);
  }, [resetBoardTurn, resetLocalFlags]);

  const restartLocal = useCallback(() => {
    if (!localStarted || confirm("Start a fresh game?")) startLocal();
  }, [localStarted, startLocal]);

  const setBannerByStatus = useCallback((st, nextTurn) => {
    if (st.status === "check") {
      setCheckBanner(
        `CHECK! ${nextTurn === "red" ? "RED" : "BLACK"} is currently in check.`
      );
    } else if (st.status === "checkmate") {
      setCheckBanner(
        `CHECKMATE! ${nextTurn === "red" ? "BLACK" : "RED"} wins.`
      );
    } else {
      setCheckBanner(null);
    }
  }, []);

  // ====== Thông báo kết thúc ván
  const handleTerminal = useCallback((b, sideToMove) => {
    const st = gameStatus(b, sideToMove);
    if (st.status === "checkmate") {
      const winner = sideToMove === "red" ? "BLACK" : "RED";
      alert(`${winner} wins by checkmate.`);
      setLocalStarted(false);
      return true;
    }
    if (st.status === "stalemate") {
      alert("Draw by stalemate.");
      setLocalStarted(false);
      return true;
    }
    return false;
  }, []);

  // ====== NEW: Iterative Deepening with time budget
  const iterativeDeepening = useCallback(
    (boardPos, color, maxDepth, timeMs, disallow) => {
      const nowTime =
        typeof performance !== "undefined"
          ? () => performance.now()
          : () => Date.now();
      const start = nowTime();
      let best = null;

      for (let d = 1; d <= maxDepth; d++) {
        if (nowTime() - start > timeMs) break;

        const mv = chooseAIMove(boardPos, color, d, disallow);

        if (!mv) {
          // Không còn nước — dùng best nếu đã có, hoặc null để báo terminal
          break;
        }
        best = mv;

        if (nowTime() - start > timeMs) break;
      }
      return best;
    },
    []
  );

  // ====== AI
  const aiPlayIfNeeded = useCallback(
    (nextBoard, nextTurn) => {
      if (!isVsAI || !localStarted || nextTurn !== aiColor) return;

      // Nếu đến lượt AI mà vị trí đã kết thúc (ví dụ bạn vừa chiếu hết)
      if (handleTerminal(nextBoard, aiColor)) return;

      setAiThinking(true); // overlay, không đẩy layout

      setTimeout(() => {
        const disallow = (mv, _nb, stNext) => {
          if (stNext.status !== "check") return false;
          const sim = makeMove(nextBoard, mv.from, mv.to, aiColor);
          if (!sim.ok) return true;

          // 3-check
          const side = checkStreak[aiColor];
          const nextCount = side.id === sim.moverId ? side.count + 1 : 1;
          if (nextCount >= 3) return true;

          // Rook behind check
          return BAN_ROOK_BEHIND_CHECK && isRookBehindCheckAfterMoveResult(sim);
        };

        // NEW: iterative deepening (giới hạn thời gian mỗi nước)
        const mv = iterativeDeepening(
          nextBoard,
          aiColor,
          aiDepth,
          aiTimeMs,
          disallow
        );

        // Không còn nước đi -> kiểm tra terminal để thông báo (bạn thắng hoặc hòa)
        if (!mv) {
          setAiThinking(false);
          handleTerminal(nextBoard, aiColor);
          return;
        }

        const res = makeMove(nextBoard, mv.from, mv.to, aiColor);
        if (!res.ok) {
          setAiThinking(false);
          return;
        }
        if (violatesThreeCheckRule(aiColor, res.moverId, res.gaveCheck)) {
          setAiThinking(false);
          return;
        }
        if (BAN_ROOK_BEHIND_CHECK && isRookBehindCheckAfterMoveResult(res)) {
          setAiThinking(false);
          return;
        }

        // Batch update để mượt
        startTransition(() => {
          setHistory((h) => [
            ...h,
            { board: nextBoard, turn: "red", checkStreak },
          ]);
          setBoard(res.board);
          setTurn(res.nextTurn);
          updateCheckStreakAfterMove(aiColor, res.moverId, res.gaveCheck);
          const stNext = gameStatus(res.board, res.nextTurn);
          setBannerByStatus(stNext, res.nextTurn);
          setAiThinking(false);

          // Sau khi AI đi xong: nếu đã chiếu hết bạn -> thông báo thua; nếu hòa -> thông báo
          handleTerminal(res.board, res.nextTurn);
        });
      }, 300);
    },
    [
      isVsAI,
      localStarted,
      aiDepth,
      aiTimeMs, // NEW
      checkStreak,
      violatesThreeCheckRule,
      updateCheckStreakAfterMove,
      setBannerByStatus,
      handleTerminal,
      iterativeDeepening, // NEW
    ]
  );

  // ====== Undo (offline/AI)
  const canUndoOffline = history.length > 0 && localStarted;
  const undoOffline = useCallback(() => {
    if (!canUndoOffline) return;
    const last = history[history.length - 1];

    startTransition(() => {
      setHistory((h) => h.slice(0, -1));
      setBoard(last.board);
      setTurn(last.turn);
      setSel(null);
      setHighs([]);
      setAiThinking(false);
      setCheckStreak(
        last.checkStreak || {
          red: { id: null, count: 0 },
          black: { id: null, count: 0 },
        }
      );
      setBannerByStatus(gameStatus(last.board, last.turn), last.turn);
    });
  }, [canUndoOffline, history, setBannerByStatus]);

  // ====== Resign
  const handleResign = useCallback(() => {
    const who = turn === "red" ? "RED" : "BLACK";
    if (!window.confirm(`Confirm resign? (Turn: ${who})`)) return;
    if (isVsAI) {
      alert(`BLACK wins (you resigned).`);
    } else {
      alert(`${turn === "red" ? "BLACK" : "RED"} wins (opponent resigned).`);
    }
    setLocalStarted(false);
  }, [turn, isVsAI]);

  // ====== Board click
  const onCellClick = useCallback(
    ({ r, c }) => {
      if (!localStarted || aiThinking) return;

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

      setHistory((h) => [...h, { board, turn, checkStreak }]);
      const res = makeMove(board, sel, { r, c }, turn);

      if (res.ok) {
        if (violatesThreeCheckRule(turn, res.moverId, res.gaveCheck)) {
          setHistory((h) => h.slice(0, -1));
          setSel(null);
          setHighs([]);
          alert(
            "Rule: You cannot deliver more than 3 consecutive checks with the same piece."
          );
          return;
        }
        if (BAN_ROOK_BEHIND_CHECK && isRookBehindCheckAfterMoveResult(res)) {
          setHistory((h) => h.slice(0, -1));
          setSel(null);
          setHighs([]);
          alert("Rule: Rook cannot check from behind the General.");
          return;
        }
      }

      setSel(null);
      setHighs([]);

      if (!res.ok) {
        setHistory((h) => h.slice(0, -1));
        return;
      }

      startTransition(() => {
        setBoard(res.board);
        setTurn(res.nextTurn);
        updateCheckStreakAfterMove(turn, res.moverId, res.gaveCheck);
        setBannerByStatus(res.status, res.nextTurn);
      });

      // Nếu sau nước đi của bạn ván đã kết thúc -> thông báo & không gọi AI nữa
      if (handleTerminal(res.board, res.nextTurn)) return;

      // AI suy nghĩ và phản hồi
      aiPlayIfNeeded(res.board, res.nextTurn);
    },
    [
      localStarted,
      aiThinking,
      sel,
      board,
      turn,
      checkStreak,
      violatesThreeCheckRule,
      updateCheckStreakAfterMove,
      setBannerByStatus,
      aiPlayIfNeeded,
      handleTerminal,
    ]
  );

  return (
    <div className="mt-10 relative max-w-6xl mx-auto p-4 space-y-4">
      {/* Page backdrop */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_60%_at_20%_10%,rgba(244,63,94,0.08),transparent_60%),radial-gradient(40%_50%_at_80%_0%,rgba(99,102,241,0.10),transparent_60%),linear-gradient(180deg,#ffffff,rgba(255,255,255,0.9))]" />

      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="text-xs px-2 py-1 rounded-full bg-white/70 backdrop-blur border border-white/60 shadow-sm">
            Mode: <b>{isVsAI ? "AI" : "Offline"}</b>
          </div>
          <PlayerBadge
            name={"Red Player"}
            color="red"
            active={turn === "red"}
          />
          <PlayerBadge
            name={isVsAI ? "AI (Black)" : "Black Player"}
            color="black"
            active={turn === "black"}
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={startLocal}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-white shadow transition ${
              localStarted
                ? "bg-gray-500 hover:bg-gray-600"
                : "bg-emerald-600 hover:bg-emerald-700"
            }`}
            title="Start a new game"
          >
            <Play className="h-4 w-4" />{" "}
            {localStarted ? "Start Again" : "Start"}
          </button>

          <button
            onClick={restartLocal}
            disabled={!localStarted}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm shadow transition ${
              localStarted
                ? "bg-gray-900 text-white hover:bg-black"
                : "bg-gray-200 text-gray-500 cursor-not-allowed"
            }`}
            title="Restart the game"
          >
            <RotateCcw className="h-4 w-4" /> Restart
          </button>

          {isVsAI && (
            <>
              <label className="flex items-center gap-2 text-sm px-2 py-1 rounded-lg bg-white/70 backdrop-blur border border-white/60">
                <Brain className="h-4 w-4" /> Level:
                <select
                  value={aiLevel}
                  onChange={(e) => setAiLevel(Number(e.target.value))}
                  className="text-sm border rounded px-2 py-1 bg-white"
                  disabled={!localStarted || aiThinking}
                >
                  <option value={1}>Easy</option>
                  <option value={2}>Normal</option>
                  <option value={3}>Hard</option>
                  <option value={4}>Very Hard</option>
                  <option value={5}>Expert</option>
                  <option value={6}>Master</option>
                  <option value={7}>Grandmaster</option>
                </select>
              </label>

              {/* NEW: Speed selector */}
              <label className="flex items-center gap-2 text-sm px-2 py-1 rounded-lg bg-white/70 backdrop-blur border border-white/60">
                ⚡ Speed:
                <select
                  value={aiSpeed}
                  onChange={(e) => setAiSpeed(e.target.value)}
                  className="text-sm border rounded px-2 py-1 bg-white"
                  disabled={!localStarted || aiThinking}
                >
                  <option value="fast">Fast</option>
                  <option value="normal">Normal</option>
                  <option value="deep">Deeper</option>
                </select>
              </label>
            </>
          )}

          <button
            onClick={handleResign}
            disabled={!localStarted}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-white shadow transition ${
              !localStarted
                ? "bg-gray-400 cursor-not-allowed"
                : "bg-rose-600 hover:bg-rose-700"
            }`}
            title="Resign this game"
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

      {/* Banners (chỉ hiển thị hướng dẫn khi chưa start) */}
      {!localStarted && (
        <div className="rounded-xl bg-blue-50 border border-blue-200 text-blue-700 px-3 py-2 text-sm inline-flex items-center gap-2">
          <ShieldAlert className="h-4 w-4" /> Not started — click <b>Start</b>{" "}
          to play.
        </div>
      )}

      {/* Board + overlay */}
      <div className="grid md:grid-cols-[auto,280px] gap-4">
        <div className="relative rounded-2xl border border-white/60 bg-white/70 backdrop-blur p-2 shadow-sm">
          <BannerOverlay
            checkBanner={checkBanner}
            aiThinking={aiThinking}
            aiLevel={aiLevel}
            localStarted={localStarted}
          />

          <XiangqiBoard
            board={board}
            selected={sel}
            highlights={highs}
            onCellClick={onCellClick}
            disabled={!localStarted || aiThinking}
            perspective="red"
          />

          <div className="mt-2 text-sm text-gray-700 flex items-center gap-2">
            {isVsAI
              ? "Playing vs. AI (You: RED, AI: BLACK)"
              : "Offline (2 players / 1 device)"}
            <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border border-white/60 bg-white/80 ml-auto">
              Turn: <b>{turn.toUpperCase()}</b>
            </span>
          </div>
        </div>

        {/* Reserved column for move log in the future */}
        <div className="hidden md:block" />
      </div>

      {/* Undo */}
      <div className="flex justify-start">
        <button
          onClick={undoOffline}
          disabled={!canUndoOffline}
          className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm shadow ${
            canUndoOffline
              ? "bg-yellow-500 text-white hover:bg-yellow-600"
              : "bg-gray-200 text-gray-500 cursor-not-allowed"
          }`}
          title="Undo last move"
        >
          <Undo2 className="h-4 w-4" /> Undo
        </button>
      </div>
    </div>
  );
}
