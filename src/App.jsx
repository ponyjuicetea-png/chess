import { useEffect, useMemo, useRef, useState } from "react";
import {
  Brain,
  CircleAlert,
  Copy,
  Cpu,
  Flame,
  LogIn,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Swords,
  Users,
  Wifi
} from "lucide-react";
import {
  COLOR_LABEL,
  createInitialBoard,
  getGameStatus,
  getLegalMoves,
  getPiece,
  sameSquare,
  shouldShowSpear,
  squareKey,
  validateMove
} from "./lib/xiangqi";
import { createPikafishEngine } from "./lib/pikafishEngine";
import {
  createOnlineGame,
  getCurrentSession,
  hasSupabaseConfig,
  invokeValidateMove,
  joinOnlineGame,
  onAuthChange,
  recordOnlineMove,
  signInWithEmail,
  signOut,
  subscribeToGameMoves
} from "./lib/supabaseClient";

const MODES = [
  { id: "local", label: "本機", icon: Users },
  { id: "ai", label: "AI", icon: Cpu },
  { id: "online", label: "連線", icon: Wifi }
];

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
}

function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

function statusLabel(status, turn) {
  if (status.winner) return `${COLOR_LABEL[status.winner]}方勝`;
  if (status.inCheck) return `${COLOR_LABEL[turn]}方被將`;
  return `${COLOR_LABEL[turn]}方行棋`;
}

export default function App() {
  const [mode, setMode] = useState("ai");
  const [board, setBoard] = useState(() => createInitialBoard());
  const [turn, setTurn] = useState("red");
  const [selected, setSelected] = useState(null);
  const [legalMoves, setLegalMoves] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [effects, setEffects] = useState([]);
  const [capturedPieces, setCapturedPieces] = useState([]);
  const [moveLog, setMoveLog] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(hasSupabaseConfig ? "Edge Function 驗證" : "本機驗證");
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState("");
  const [gameId, setGameId] = useState("");
  const [joinId, setJoinId] = useState("");
  const [playerColor, setPlayerColor] = useState("red");
  const [engineState, setEngineState] = useState("本機 AI");

  const engineRef = useRef(null);
  const aiThinkingRef = useRef(false);

  const status = useMemo(() => getGameStatus(board, turn), [board, turn]);
  const selectedKey = selected ? squareKey(selected) : "";
  const legalTargetKeys = useMemo(() => new Set(legalMoves.map((move) => squareKey(move.to))), [legalMoves]);
  const isAiTurn = mode === "ai" && turn === "black" && !status.winner;
  const isOnlineTurn =
    mode !== "online" || (Boolean(gameId) && Boolean(session?.user?.id) && playerColor === turn);

  useEffect(() => {
    let mounted = true;

    getCurrentSession()
      .then((currentSession) => {
        if (mounted) setSession(currentSession);
      })
      .catch((error) => setNotice(error.message));

    const unsubscribe = onAuthChange((nextSession) => {
      setSession(nextSession);
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (mode !== "online" || !hasSupabaseConfig || !gameId) return undefined;

    setNotice("Realtime 已連線");
    return subscribeToGameMoves(gameId, (row) => {
      if (row.actor_id === session?.user?.id) return;

      if (row.board_after) {
        setBoard(row.board_after);
        setTurn(row.turn_after);
        setSelected(null);
        setLegalMoves([]);
        setLastMove(row.move);

        if (row.captured && row.move?.to) {
          triggerCapture(row.captured, row.move.to);
        }

        setMoveLog((current) =>
          [
            {
              id: row.id ?? makeId(),
              notation: row.notation ?? "對手走棋",
              actor: "remote"
            },
            ...current
          ].slice(0, 20)
        );
      }
    });
  }, [gameId, mode, session?.user?.id]);

  useEffect(() => {
    if (!isAiTurn || aiThinkingRef.current) return undefined;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      aiThinkingRef.current = true;
      setEngineState("思考中");

      try {
        if (!engineRef.current) {
          engineRef.current = createPikafishEngine();
        }

        const move = await engineRef.current.getBestMove(board, "black");
        setEngineState(engineRef.current.label);

        if (!cancelled && move) {
          await performMove(move, "ai");
        }
      } finally {
        aiThinkingRef.current = false;
      }
    }, 520);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [board, isAiTurn]);

  function resetGame(nextMode = mode) {
    setBoard(createInitialBoard());
    setTurn("red");
    setSelected(null);
    setLegalMoves([]);
    setLastMove(null);
    setEffects([]);
    setCapturedPieces([]);
    setMoveLog([]);
    setBusy(false);
    if (nextMode !== "online") {
      setGameId("");
      setJoinId("");
    }
    setNotice(hasSupabaseConfig ? "Edge Function 驗證" : "本機驗證");
  }

  function changeMode(nextMode) {
    setMode(nextMode);
    resetGame(nextMode);
  }

  function triggerCapture(piece, pos) {
    const id = makeId();
    setEffects((current) => [...current, { id, piece, pos }]);
    setCapturedPieces((current) => [{ ...piece, capturedId: id, fresh: true }, ...current].slice(0, 18));

    window.setTimeout(() => {
      setEffects((current) => current.filter((effect) => effect.id !== id));
      setCapturedPieces((current) =>
        current.map((captured) => (captured.capturedId === id ? { ...captured, fresh: false } : captured))
      );
    }, 950);
  }

  async function validateThroughEdge(move) {
    if (hasSupabaseConfig) {
      try {
        const result = await invokeValidateMove({
          gameId: gameId || null,
          board,
          move,
          turn
        });
        return result;
      } catch (error) {
        if (mode === "online") throw error;
        setNotice("Edge Function 未回應，暫用本機驗證");
      }
    }

    return validateMove(board, move, turn);
  }

  function commitMove(result, actor) {
    setBoard(result.board);
    setTurn(result.nextTurn);
    setSelected(null);
    setLegalMoves([]);
    setLastMove(result.moveRecord ? { from: result.moveRecord.from, to: result.moveRecord.to } : null);

    if (result.captured && result.moveRecord?.to) {
      triggerCapture(result.captured, result.moveRecord.to);
    }

    setMoveLog((current) =>
      [
        {
          id: makeId(),
          notation: result.moveRecord?.notation ?? "走棋",
          actor
        },
        ...current
      ].slice(0, 20)
    );

    if (result.status?.winner) {
      setNotice(`${COLOR_LABEL[result.status.winner]}方勝`);
    } else if (result.status?.inCheck) {
      setNotice("將軍");
    } else {
      setNotice(actor === "ai" ? "AI 已落子" : hasSupabaseConfig ? "Edge Function 驗證" : "本機驗證");
    }
  }

  async function performMove(move, actor = "human") {
    if (busy && actor !== "ai") return;

    const turnBefore = turn;
    setBusy(true);

    try {
      const result = await validateThroughEdge(move);

      if (!result?.ok) {
        setNotice(result?.reason ?? "此步被拒絕");
        return;
      }

      if (mode === "online" && hasSupabaseConfig && gameId) {
        await recordOnlineMove({
          gameId,
          actorId: session.user.id,
          move,
          result,
          turnBefore
        });
      }

      commitMove(result, actor);
    } catch (error) {
      setNotice(error.message ?? String(error));
    } finally {
      setBusy(false);
    }
  }

  function handleSquareClick(row, col) {
    if (busy || status.winner || isAiTurn || !isOnlineTurn) return;

    const pos = { row, col };
    const piece = getPiece(board, pos);
    const selectedMove = selected ? legalMoves.find((move) => sameSquare(move.to, pos)) : null;

    if (selectedMove) {
      void performMove(selectedMove);
      return;
    }

    if (piece?.color === turn) {
      setSelected(pos);
      setLegalMoves(getLegalMoves(board, pos));
      return;
    }

    setSelected(null);
    setLegalMoves([]);
  }

  async function handleLogin(event) {
    event.preventDefault();
    if (!email.trim()) return;

    try {
      await signInWithEmail(email.trim());
      setNotice("登入信已寄出");
    } catch (error) {
      setNotice(error.message ?? String(error));
    }
  }

  async function handleCreateRoom() {
    if (!hasSupabaseConfig) {
      setNotice("Supabase 尚未設定");
      return;
    }
    if (!session?.user?.id) {
      setNotice("需要先登入");
      return;
    }

    const freshBoard = createInitialBoard();
    setBusy(true);
    try {
      const game = await createOnlineGame({ ownerId: session.user.id, board: freshBoard });
      setMode("online");
      setGameId(game.id);
      setPlayerColor("red");
      setBoard(game.board ?? freshBoard);
      setTurn(game.turn ?? "red");
      setCapturedPieces([]);
      setMoveLog([]);
      setNotice("房間已建立");
    } catch (error) {
      setNotice(error.message ?? String(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinRoom(event) {
    event.preventDefault();
    if (!joinId.trim()) return;

    if (!hasSupabaseConfig) {
      setNotice("Supabase 尚未設定");
      return;
    }
    if (!session?.user?.id) {
      setNotice("需要先登入");
      return;
    }

    setBusy(true);
    try {
      const game = await joinOnlineGame(joinId.trim(), session.user.id);
      setMode("online");
      setGameId(game.id);
      setPlayerColor(game.host_id === session.user.id ? "red" : "black");
      setBoard(game.board);
      setTurn(game.turn);
      setCapturedPieces([]);
      setMoveLog([]);
      setNotice("已加入房間");
    } catch (error) {
      setNotice(error.message ?? String(error));
    } finally {
      setBusy(false);
    }
  }

  function copyRoomId() {
    if (!gameId) return;
    void navigator.clipboard?.writeText(gameId);
    setNotice("房號已複製");
  }

  return (
    <main className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">棋</div>
          <div>
            <h1>木魂象棋</h1>
            <p>{statusLabel(status, turn)}</p>
          </div>
        </div>

        <div className="status-strip">
          <span className={cx("chip", turn)}>
            <Swords size={16} />
            {COLOR_LABEL[turn]}
          </span>
          <span className="chip">
            <ShieldCheck size={16} />
            {notice}
          </span>
          <span className="chip">
            <Brain size={16} />
            {engineState}
          </span>
          <button className="icon-button" type="button" onClick={() => resetGame()} title="重新開局">
            <RotateCcw size={19} />
          </button>
        </div>
      </header>

      <section className="game-layout">
        <GameBoard
          board={board}
          selectedKey={selectedKey}
          legalTargetKeys={legalTargetKeys}
          lastMove={lastMove}
          effects={effects}
          onSquareClick={handleSquareClick}
        />

        <aside className="side-panel">
          <section className="panel">
            <div className="panel-heading">
              <h2>模式</h2>
            </div>
            <div className="segmented">
              {MODES.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={cx(mode === id && "active")}
                  onClick={() => changeMode(id)}
                  title={label}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-heading">
              <h2>連線</h2>
              {!hasSupabaseConfig && (
                <span className="warn-pill">
                  <CircleAlert size={14} />
                  未設定
                </span>
              )}
            </div>

            {session ? (
              <div className="auth-row">
                <span>{session.user.email}</span>
                <button className="icon-button" type="button" onClick={() => void signOut()} title="登出">
                  <LogOut size={18} />
                </button>
              </div>
            ) : (
              <form className="auth-form" onSubmit={handleLogin}>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="email@example.com"
                  disabled={!hasSupabaseConfig}
                />
                <button className="primary-button" type="submit" disabled={!hasSupabaseConfig || busy}>
                  <LogIn size={17} />
                  登入
                </button>
              </form>
            )}

            <div className="room-actions">
              <button className="primary-button" type="button" onClick={handleCreateRoom} disabled={busy}>
                <Swords size={17} />
                建立房間
              </button>
              <form className="join-form" onSubmit={handleJoinRoom}>
                <input
                  value={joinId}
                  onChange={(event) => setJoinId(event.target.value)}
                  placeholder="房間 UUID"
                  disabled={!hasSupabaseConfig}
                />
                <button type="submit" className="ghost-button" disabled={busy || !hasSupabaseConfig}>
                  加入
                </button>
              </form>
            </div>

            {gameId && (
              <div className="room-code">
                <code>{gameId}</code>
                <button className="icon-button" type="button" onClick={copyRoomId} title="複製房號">
                  <Copy size={17} />
                </button>
              </div>
            )}
          </section>

          <section className="panel captured-panel">
            <div className="panel-heading">
              <h2>陣亡</h2>
              <Flame size={17} />
            </div>
            <div className="captured-list">
              {capturedPieces.length === 0 ? (
                <span className="empty-text">無</span>
              ) : (
                capturedPieces.map((piece) => <CapturedPiece key={piece.capturedId} piece={piece} />)
              )}
            </div>
          </section>

          <section className="panel move-panel">
            <div className="panel-heading">
              <h2>棋譜</h2>
            </div>
            <ol className="move-log">
              {moveLog.length === 0 ? (
                <li className="empty-text">尚無</li>
              ) : (
                moveLog.map((move) => (
                  <li key={move.id} className={move.actor}>
                    {move.notation}
                  </li>
                ))
              )}
            </ol>
          </section>
        </aside>
      </section>
    </main>
  );
}

function GameBoard({ board, selectedKey, legalTargetKeys, lastMove, effects, onSquareClick }) {
  const squares = [];

  for (let row = 0; row < 10; row += 1) {
    for (let col = 0; col < 9; col += 1) {
      const pos = { row, col };
      const piece = board[row][col];
      const key = squareKey(pos);
      const isSelected = key === selectedKey;
      const isTarget = legalTargetKeys.has(key);
      const isLastMove = lastMove && (sameSquare(lastMove.from, pos) || sameSquare(lastMove.to, pos));

      squares.push(
        <button
          key={key}
          type="button"
          className={cx("square", isSelected && "selected", isTarget && "target", isLastMove && "last-move")}
          onClick={() => onSquareClick(row, col)}
          aria-label={`row ${row + 1}, column ${col + 1}`}
        >
          {piece && <PieceView piece={piece} row={row} />}
          {isTarget && <span className={cx("target-dot", piece && "capture")} />}
        </button>
      );
    }
  }

  return (
    <div className="board-shell">
      <div className="board-grid">
        <div className="river-band" aria-hidden="true">
          <span>楚河</span>
          <span>漢界</span>
        </div>
        {squares}
        {effects.map((effect) => (
          <div
            key={effect.id}
            className="death-effect"
            style={{ gridRow: effect.pos.row + 1, gridColumn: effect.pos.col + 1 }}
            aria-hidden="true"
          >
            <span className="flame flame-one" />
            <span className="flame flame-two" />
            <span className="ember ember-one" />
            <span className="ember ember-two" />
          </div>
        ))}
      </div>
    </div>
  );
}

function PieceView({ piece, row }) {
  const spear = shouldShowSpear(piece, row);

  return (
    <div className={cx("piece", piece.color, spear && "crossed-river")}>
      {spear && <span className="spear" aria-hidden="true" />}
      <span>{piece.label}</span>
    </div>
  );
}

function CapturedPiece({ piece }) {
  return (
    <span className={cx("captured-piece", piece.color, piece.fresh && "fresh")}>
      {piece.label}
    </span>
  );
}
