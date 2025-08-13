// src/components/XiangqiBoard.jsx
import { useEffect, useRef, useState } from "react";
import Piece from "./Piece";

const ROWS = 10;
const COLS = 9;
const CELL = 56;

// màu
const lineColor = "#5b3a29";
const woodDark = "#8b4e1f";
const woodLight = "#c57a2e";
const paper = "#f3c979";

// khe ngắt ở giữa 2 nửa đường ngang của sông
const RIVER_GAP = 10; // px mỗi bên từ tâm (tổng khe ~20px)

// toạ độ “dấu chấm”
const DOTS = new Set([
  "2,1",
  "2,7",
  "3,0",
  "3,2",
  "3,4",
  "3,6",
  "3,8",
  "6,0",
  "6,2",
  "6,4",
  "6,6",
  "6,8",
  "7,1",
  "7,7",
]);

const boardW = (COLS - 1) * CELL; // 8*56 = 448
const boardH = (ROWS - 1) * CELL; // 9*56 = 504
const RIVER_TOP = 4 * CELL;
const RIVER_BOTTOM = 5 * CELL;

export default function XiangqiBoard({
  board,
  selected,
  highlights = [],
  onCellClick,
  disabled,
  perspective = "red", // 'red' | 'black'
}) {
  // ==== Responsive scale (fix cắt mép mobile) ====
  const containerRef = useRef(null);
  const frameRef = useRef(null); // khối được scale
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!containerRef.current) return;

    const ro = new ResizeObserver(([entry]) => {
      const width = entry.contentBoxSize
        ? Array.isArray(entry.contentBoxSize)
          ? entry.contentBoxSize[0].inlineSize
          : entry.contentBoxSize.inlineSize
        : entry.contentRect.width;

      // đo bề ngang tự nhiên của toàn khung (không bị ảnh hưởng bởi transform)
      const naturalWidth = frameRef.current?.offsetWidth ?? boardW + 80;
      // chừa 2px để tránh clipping do rounding
      const next = Math.min(1, (width - 2) / naturalWidth);
      setScale(next > 0 ? next : 1);
    });

    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  // map toạ độ thật -> toạ độ hiển thị
  const mapRC = (r, c) =>
    perspective === "red" ? { r, c } : { r: 9 - r, c: 8 - c };
  // toạ độ hiển thị -> toạ độ thật
  const unmapRC = (r, c) =>
    perspective === "red" ? { r, c } : { r: 9 - r, c: 8 - c };

  const isSelReal = (r, c) => selected && selected.r === r && selected.c === c;

  // tìm quân theo toạ độ "thật"
  const findPieceAtReal = (r, c) =>
    (board?.pieces || []).find((p) => p.r === r && p.c === c);

  const Line = ({ x1, y1, x2, y2, w = 2 }) => {
    const dx = x2 - x1,
      dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    return (
      <div
        className="absolute"
        style={{
          left: x1,
          top: y1,
          width: len,
          height: w,
          background: lineColor,
          transformOrigin: "0 50%",
          transform: `rotate(${ang}deg)`,
        }}
      />
    );
  };

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-x-auto touch-pan-y select-none px-2 ${
        disabled ? "pointer-events-none opacity-85" : ""
      }`}
      style={{ WebkitTextSizeAdjust: "100%" }}
    >
      <div
        // scale cả “khung gỗ + giấy + bàn cờ”
        ref={frameRef}
        style={{
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          display: "inline-block",
        }}
      >
        <div
          className="inline-block rounded-2xl p-3 shadow-xl"
          style={{
            background: `linear-gradient(180deg, ${woodDark}, ${woodLight})`,
            border: `6px solid ${woodDark}`,
          }}
        >
          <div
            className="relative rounded-xl"
            style={{
              background: paper,
              padding: 10,
              boxShadow: "inset 0 0 0 3px " + lineColor,
            }}
          >
            <div
              className="relative"
              style={{ width: boardW, height: boardH, margin: "8px" }}
            >
              {/* NỀN SÔNG */}
              <div
                className="absolute rounded-sm"
                style={{
                  left: 0,
                  top: RIVER_TOP,
                  width: boardW,
                  height: CELL,
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.0), rgba(255,255,255,0.25), rgba(255,255,255,0.0))",
                  boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.06)",
                }}
              />

              {/* DỌC (0..8) — cột 1..7 bị đứt ở sông */}
              {[...Array(COLS)].map((_, c) => {
                const x = c * CELL;
                if (c === 0 || c === COLS - 1) {
                  return (
                    <div
                      key={"v" + c}
                      className="absolute"
                      style={{
                        left: x,
                        top: 0,
                        width: 2,
                        height: boardH,
                        background: lineColor,
                        transform: "translateX(-1px)",
                      }}
                    />
                  );
                }
                return (
                  <div key={"v-split-" + c}>
                    <div
                      className="absolute"
                      style={{
                        left: x,
                        top: 0,
                        width: 2,
                        height: RIVER_TOP,
                        background: lineColor,
                        transform: "translateX(-1px)",
                      }}
                    />
                    <div
                      className="absolute"
                      style={{
                        left: x,
                        top: RIVER_BOTTOM,
                        width: 2,
                        height: boardH - RIVER_BOTTOM,
                        background: lineColor,
                        transform: "translateX(-1px)",
                      }}
                    />
                  </div>
                );
              })}

              {/* NGANG (0..9) — r=4 & r=5 ngắt ở giữa */}
              {[...Array(ROWS)].map((_, r) => {
                const y = r * CELL;
                const midX = 4 * CELL;
                if (r === 4 || r === 5) {
                  return (
                    <div key={"h-split-" + r}>
                      <div
                        className="absolute"
                        style={{
                          left: 0,
                          top: y,
                          width: midX - RIVER_GAP,
                          height: 2,
                          background: lineColor,
                          transform: "translateY(-1px)",
                        }}
                      />
                      <div
                        className="absolute"
                        style={{
                          left: midX + RIVER_GAP,
                          top: y,
                          width: boardW - (midX + RIVER_GAP),
                          height: 2,
                          background: lineColor,
                          transform: "translateY(-1px)",
                        }}
                      />
                    </div>
                  );
                }
                return (
                  <div
                    key={"h" + r}
                    className="absolute"
                    style={{
                      left: 0,
                      top: y,
                      width: boardW,
                      height: 2,
                      background: lineColor,
                      transform: "translateY(-1px)",
                    }}
                  />
                );
              })}

              {/* “楚河  汉界” */}
              <div
                className="absolute pointer-events-none select-none font-serif font-bold tracking-widest text-[22px] sm:text-[24px]"
                style={{
                  left: boardW / 2,
                  top: 4.5 * CELL,
                  color: lineColor,
                  transform: "translate(-50%,-50%)",
                }}
              >
                楚河　　　　汉界
              </div>

              {/* Chéo cung tướng */}
              <Line x1={3 * CELL} y1={0} x2={5 * CELL} y2={2 * CELL} />
              <Line x1={5 * CELL} y1={0} x2={3 * CELL} y2={2 * CELL} />
              <Line x1={3 * CELL} y1={7 * CELL} x2={5 * CELL} y2={9 * CELL} />
              <Line x1={5 * CELL} y1={7 * CELL} x2={3 * CELL} y2={9 * CELL} />

              {/* Dấu điểm */}
              {Array.from(DOTS).map((key) => {
                const [r, c] = key.split(",").map(Number);
                const x = c * CELL,
                  y = r * CELL;
                return <CornerTicks key={key} x={x} y={y} color={lineColor} />;
              })}

              {/* Marker Selected & Highlights (map toạ độ hiển thị) */}
              {selected &&
                (() => {
                  const m = mapRC(selected.r, selected.c);
                  return (
                    <div
                      className="absolute rounded-full ring-4 ring-yellow-300"
                      style={{
                        left: m.c * CELL,
                        top: m.r * CELL,
                        width: 38,
                        height: 38,
                        transform: "translate(-50%,-50%)",
                      }}
                    />
                  );
                })()}

              {highlights.map((h, i) => {
                const m = mapRC(h.r, h.c);
                return (
                  <div
                    key={`hi-${i}-${h.r}-${h.c}`}
                    className="absolute rounded-full bg-emerald-500/70"
                    style={{
                      left: m.c * CELL,
                      top: m.r * CELL,
                      width: 12,
                      height: 12,
                      transform: "translate(-50%,-50%)",
                    }}
                  />
                );
              })}

              {/* Quân cờ (map toạ độ hiển thị) */}
              {(board?.pieces || []).map((p) => {
                const m = mapRC(p.r, p.c);
                return (
                  <div
                    key={p.id}
                    onClick={() => onCellClick?.({ r: p.r, c: p.c, piece: p })}
                    className="absolute cursor-pointer"
                    style={{
                      left: m.c * CELL,
                      top: m.r * CELL,
                      transform: "translate(-50%,-50%)",
                    }}
                    title={`${p.color} ${p.type}`}
                  >
                    <Piece
                      color={p.color}
                      type={p.type}
                      selected={isSelReal(p.r, p.c)}
                    />
                  </div>
                );
              })}

              {/* Hotspot click (map hiển thị -> thật) */}
              {[...Array(ROWS)].map((_, screenR) =>
                [...Array(COLS)].map((__, screenC) => {
                  const real = unmapRC(screenR, screenC);
                  const piece = findPieceAtReal(real.r, real.c);
                  return (
                    <button
                      key={`hs-${screenR}-${screenC}`}
                      onClick={() =>
                        onCellClick?.({ r: real.r, c: real.c, piece })
                      }
                      className="absolute rounded-full"
                      style={{
                        left: screenC * CELL,
                        top: screenR * CELL,
                        width: 36,
                        height: 36,
                        transform: "translate(-50%,-50%)",
                        background: "transparent",
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.boxShadow =
                          "0 0 0 2px rgba(0,0,0,0.08) inset")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.boxShadow = "none")
                      }
                      aria-label={`(${real.r},${real.c})`}
                    />
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Dấu L quanh giao điểm cho điểm pháo/tốt */
function CornerTicks({ x, y, color }) {
  const s = 9,
    t = 2;
  return (
    <div className="absolute" style={{ left: x, top: y, width: 0, height: 0 }}>
      {/* TL */}
      <div
        className="absolute"
        style={{
          left: -s - 1,
          top: -s - 1,
          width: s,
          height: t,
          background: color,
        }}
      />
      <div
        className="absolute"
        style={{
          left: -s - 1,
          top: -s - 1,
          width: t,
          height: s,
          background: color,
        }}
      />
      {/* TR */}
      <div
        className="absolute"
        style={{ left: 1, top: -s - 1, width: s, height: t, background: color }}
      />
      <div
        className="absolute"
        style={{
          left: s + 1 - t,
          top: -s - 1,
          width: t,
          height: s,
          background: color,
        }}
      />
      {/* BL */}
      <div
        className="absolute"
        style={{ left: -s - 1, top: 1, width: s, height: t, background: color }}
      />
      <div
        className="absolute"
        style={{ left: -s - 1, top: 1, width: t, height: s, background: color }}
      />
      {/* BR */}
      <div
        className="absolute"
        style={{ left: 1, top: 1, width: s, height: t, background: color }}
      />
      <div
        className="absolute"
        style={{
          left: s + 1 - t,
          top: 1,
          width: t,
          height: s,
          background: color,
        }}
      />
    </div>
  );
}
