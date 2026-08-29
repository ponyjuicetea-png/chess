export const BOARD_ROWS = 10;
export const BOARD_COLS = 9;

export const COLOR_LABEL = {
  red: "紅",
  black: "黑"
};

export const PIECE_VALUES = {
  general: 10000,
  chariot: 900,
  cannon: 460,
  horse: 420,
  elephant: 230,
  advisor: 230,
  soldier: 120
};

const FILE_LABELS = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];

function makePieceFactory() {
  let nextId = 1;
  return (color, type, label) => ({
    id: `${color}-${type}-${nextId++}`,
    color,
    type,
    label
  });
}

export function createInitialBoard() {
  const piece = makePieceFactory();
  const board = Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLS).fill(null));

  const backRank = ["chariot", "horse", "elephant", "advisor", "general", "advisor", "elephant", "horse", "chariot"];
  const blackLabels = ["車", "馬", "象", "士", "將", "士", "象", "馬", "車"];
  const redLabels = ["俥", "傌", "相", "仕", "帥", "仕", "相", "傌", "俥"];

  backRank.forEach((type, col) => {
    board[0][col] = piece("black", type, blackLabels[col]);
    board[9][col] = piece("red", type, redLabels[col]);
  });

  board[2][1] = piece("black", "cannon", "炮");
  board[2][7] = piece("black", "cannon", "炮");
  board[7][1] = piece("red", "cannon", "砲");
  board[7][7] = piece("red", "cannon", "砲");

  [0, 2, 4, 6, 8].forEach((col) => {
    board[3][col] = piece("black", "soldier", "卒");
    board[6][col] = piece("red", "soldier", "兵");
  });

  return board;
}

export function cloneBoard(board) {
  return board.map((row) => row.map((piece) => (piece ? { ...piece } : null)));
}

export function opposite(color) {
  return color === "red" ? "black" : "red";
}

export function isInside(row, col) {
  return row >= 0 && row < BOARD_ROWS && col >= 0 && col < BOARD_COLS;
}

export function sameSquare(a, b) {
  return Boolean(a && b && a.row === b.row && a.col === b.col);
}

export function squareKey(pos) {
  return `${pos.row}:${pos.col}`;
}

export function getPiece(board, pos) {
  if (!pos || !isInside(pos.row, pos.col)) return null;
  return board[pos.row][pos.col];
}

export function hasCrossedRiver(piece, row) {
  if (!piece) return false;
  return piece.color === "red" ? row <= 4 : row >= 5;
}

export function shouldShowSpear(piece, row) {
  return piece?.type === "soldier" && hasCrossedRiver(piece, row);
}

function inPalace(color, row, col) {
  if (col < 3 || col > 5) return false;
  return color === "red" ? row >= 7 && row <= 9 : row >= 0 && row <= 2;
}

function canElephantStand(color, row) {
  return color === "red" ? row >= 5 : row <= 4;
}

function addPlayableTarget(moves, board, piece, from, row, col) {
  if (!isInside(row, col)) return;
  const target = board[row][col];
  if (!target || target.color !== piece.color) {
    moves.push({ from: { ...from }, to: { row, col } });
  }
}

function collectLineMoves(board, piece, from, isCannon) {
  const moves = [];
  const directions = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  directions.forEach(([dr, dc]) => {
    let row = from.row + dr;
    let col = from.col + dc;
    let screenSeen = false;

    while (isInside(row, col)) {
      const target = board[row][col];

      if (!isCannon) {
        if (!target) {
          moves.push({ from: { ...from }, to: { row, col } });
        } else {
          if (target.color !== piece.color) {
            moves.push({ from: { ...from }, to: { row, col } });
          }
          break;
        }
      } else if (!screenSeen) {
        if (!target) {
          moves.push({ from: { ...from }, to: { row, col } });
        } else {
          screenSeen = true;
        }
      } else if (target) {
        if (target.color !== piece.color) {
          moves.push({ from: { ...from }, to: { row, col } });
        }
        break;
      }

      row += dr;
      col += dc;
    }
  });

  return moves;
}

export function getPseudoLegalMoves(board, from) {
  const piece = getPiece(board, from);
  if (!piece) return [];

  if (piece.type === "chariot") {
    return collectLineMoves(board, piece, from, false);
  }

  if (piece.type === "cannon") {
    return collectLineMoves(board, piece, from, true);
  }

  const moves = [];

  if (piece.type === "general") {
    [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ].forEach(([dr, dc]) => {
      const row = from.row + dr;
      const col = from.col + dc;
      if (inPalace(piece.color, row, col)) {
        addPlayableTarget(moves, board, piece, from, row, col);
      }
    });

    [-1, 1].forEach((dr) => {
      let row = from.row + dr;
      while (isInside(row, from.col)) {
        const target = board[row][from.col];
        if (target) {
          if (target.type === "general" && target.color !== piece.color) {
            moves.push({ from: { ...from }, to: { row, col: from.col } });
          }
          break;
        }
        row += dr;
      }
    });

    return moves;
  }

  if (piece.type === "advisor") {
    [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1]
    ].forEach(([dr, dc]) => {
      const row = from.row + dr;
      const col = from.col + dc;
      if (inPalace(piece.color, row, col)) {
        addPlayableTarget(moves, board, piece, from, row, col);
      }
    });
    return moves;
  }

  if (piece.type === "elephant") {
    [
      [2, 2],
      [2, -2],
      [-2, 2],
      [-2, -2]
    ].forEach(([dr, dc]) => {
      const row = from.row + dr;
      const col = from.col + dc;
      const eyeRow = from.row + dr / 2;
      const eyeCol = from.col + dc / 2;
      if (isInside(row, col) && canElephantStand(piece.color, row) && !board[eyeRow][eyeCol]) {
        addPlayableTarget(moves, board, piece, from, row, col);
      }
    });
    return moves;
  }

  if (piece.type === "horse") {
    [
      [2, 1],
      [2, -1],
      [-2, 1],
      [-2, -1],
      [1, 2],
      [-1, 2],
      [1, -2],
      [-1, -2]
    ].forEach(([dr, dc]) => {
      const row = from.row + dr;
      const col = from.col + dc;
      const legRow = Math.abs(dr) === 2 ? from.row + Math.sign(dr) : from.row;
      const legCol = Math.abs(dc) === 2 ? from.col + Math.sign(dc) : from.col;
      if (isInside(row, col) && !board[legRow][legCol]) {
        addPlayableTarget(moves, board, piece, from, row, col);
      }
    });
    return moves;
  }

  if (piece.type === "soldier") {
    const forward = piece.color === "red" ? -1 : 1;
    addPlayableTarget(moves, board, piece, from, from.row + forward, from.col);

    if (hasCrossedRiver(piece, from.row)) {
      addPlayableTarget(moves, board, piece, from, from.row, from.col - 1);
      addPlayableTarget(moves, board, piece, from, from.row, from.col + 1);
    }
  }

  return moves;
}

function applyMove(board, move) {
  const nextBoard = cloneBoard(board);
  const movingPiece = nextBoard[move.from.row][move.from.col];
  const captured = nextBoard[move.to.row][move.to.col];

  nextBoard[move.to.row][move.to.col] = movingPiece ? { ...movingPiece } : null;
  nextBoard[move.from.row][move.from.col] = null;

  return { board: nextBoard, captured };
}

function findGeneral(board, color) {
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    for (let col = 0; col < BOARD_COLS; col += 1) {
      const piece = board[row][col];
      if (piece?.color === color && piece.type === "general") {
        return { row, col };
      }
    }
  }
  return null;
}

export function isSquareAttacked(board, target, byColor) {
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    for (let col = 0; col < BOARD_COLS; col += 1) {
      const piece = board[row][col];
      if (piece?.color !== byColor) continue;
      const attacks = getPseudoLegalMoves(board, { row, col });
      if (attacks.some((move) => sameSquare(move.to, target))) {
        return true;
      }
    }
  }
  return false;
}

export function isGeneralInCheck(board, color) {
  const general = findGeneral(board, color);
  if (!general) return true;
  return isSquareAttacked(board, general, opposite(color));
}

export function wouldLeaveGeneralInCheck(board, move) {
  const piece = getPiece(board, move.from);
  if (!piece) return true;
  const result = applyMove(board, move);
  return isGeneralInCheck(result.board, piece.color);
}

export function getLegalMoves(board, from) {
  const piece = getPiece(board, from);
  if (!piece) return [];
  return getPseudoLegalMoves(board, from).filter((move) => !wouldLeaveGeneralInCheck(board, move));
}

export function getAllLegalMoves(board, color) {
  const moves = [];
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    for (let col = 0; col < BOARD_COLS; col += 1) {
      const piece = board[row][col];
      if (piece?.color === color) {
        moves.push(...getLegalMoves(board, { row, col }));
      }
    }
  }
  return moves;
}

export function getGameStatus(board, turn) {
  const inCheck = isGeneralInCheck(board, turn);
  const legalMoves = getAllLegalMoves(board, turn);

  if (legalMoves.length === 0) {
    return {
      state: inCheck ? "checkmate" : "stalled",
      inCheck,
      winner: opposite(turn),
      legalMoves: 0
    };
  }

  return {
    state: inCheck ? "check" : "playing",
    inCheck,
    winner: null,
    legalMoves: legalMoves.length
  };
}

export function positionName(pos) {
  return `${FILE_LABELS[pos.col]}路${10 - pos.row}`;
}

export function describeMove(boardBefore, move, captured) {
  const piece = getPiece(boardBefore, move.from);
  if (!piece) return "";
  const captureText = captured ? ` 吃 ${captured.label}` : "";
  return `${COLOR_LABEL[piece.color]} ${piece.label} ${positionName(move.from)} → ${positionName(move.to)}${captureText}`;
}

function normalizeMove(move) {
  if (!move?.from || !move?.to) return null;
  const from = { row: Number(move.from.row), col: Number(move.from.col) };
  const to = { row: Number(move.to.row), col: Number(move.to.col) };
  if (!isInside(from.row, from.col) || !isInside(to.row, to.col)) return null;
  return { from, to };
}

export function validateMove(board, move, turn) {
  const normalizedMove = normalizeMove(move);
  if (!normalizedMove) {
    return { ok: false, reason: "走棋座標不正確" };
  }

  const piece = getPiece(board, normalizedMove.from);
  if (!piece) {
    return { ok: false, reason: "起點沒有棋子" };
  }

  if (piece.color !== turn) {
    return { ok: false, reason: "還沒輪到這方" };
  }

  const legalMoves = getLegalMoves(board, normalizedMove.from);
  const isLegal = legalMoves.some((legalMove) => sameSquare(legalMove.to, normalizedMove.to));
  if (!isLegal) {
    return { ok: false, reason: "這步不符合象棋規則" };
  }

  const result = applyMove(board, normalizedMove);
  const nextTurn = opposite(turn);
  const status = getGameStatus(result.board, nextTurn);

  return {
    ok: true,
    board: result.board,
    captured: result.captured,
    nextTurn,
    status,
    moveRecord: {
      piece: { ...piece },
      from: normalizedMove.from,
      to: normalizedMove.to,
      captured: result.captured,
      notation: describeMove(board, normalizedMove, result.captured)
    }
  };
}

export function pickFallbackAiMove(board, color) {
  const moves = getAllLegalMoves(board, color);
  if (moves.length === 0) return null;

  const scoredMoves = moves.map((move) => {
    const movingPiece = getPiece(board, move.from);
    const captured = getPiece(board, move.to);
    const riverBonus =
      movingPiece?.type === "soldier" &&
      !hasCrossedRiver(movingPiece, move.from.row) &&
      hasCrossedRiver(movingPiece, move.to.row)
        ? 90
        : 0;
    const centerBias = 12 - Math.abs(4 - move.to.col) * 2 - Math.abs(4.5 - move.to.row);
    const captureScore = captured ? PIECE_VALUES[captured.type] - PIECE_VALUES[movingPiece.type] * 0.08 : 0;
    return {
      move,
      score: captureScore + riverBonus + centerBias + Math.random() * 24
    };
  });

  scoredMoves.sort((a, b) => b.score - a.score);
  return scoredMoves[0].move;
}

export function boardSignature(board) {
  return board
    .map((row) => row.map((piece) => (piece ? `${piece.color[0]}${piece.type[0]}${piece.id}` : "0")).join(""))
    .join("/");
}

const FEN_MAP = {
  general: "k",
  advisor: "a",
  elephant: "b",
  horse: "n",
  chariot: "r",
  cannon: "c",
  soldier: "p"
};

export function boardToFen(board, turn = "red") {
  const rows = board.map((row) => {
    let empty = 0;
    let text = "";

    row.forEach((piece) => {
      if (!piece) {
        empty += 1;
        return;
      }

      if (empty > 0) {
        text += String(empty);
        empty = 0;
      }

      const letter = FEN_MAP[piece.type] ?? "?";
      text += piece.color === "red" ? letter.toUpperCase() : letter;
    });

    return text + (empty > 0 ? String(empty) : "");
  });

  return `${rows.join("/")} ${turn === "red" ? "w" : "b"} - - 0 1`;
}

export function moveToUci(move) {
  const files = "abcdefghi";
  return `${files[move.from.col]}${9 - move.from.row}${files[move.to.col]}${9 - move.to.row}`;
}

export function uciToMove(text) {
  if (!/^[a-i][0-9][a-i][0-9]$/i.test(text ?? "")) return null;
  const files = "abcdefghi";
  return {
    from: {
      col: files.indexOf(text[0].toLowerCase()),
      row: 9 - Number(text[1])
    },
    to: {
      col: files.indexOf(text[2].toLowerCase()),
      row: 9 - Number(text[3])
    }
  };
}
