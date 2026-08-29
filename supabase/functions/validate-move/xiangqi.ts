// @ts-nocheck
const BOARD_ROWS = 10;
const BOARD_COLS = 9;
const COLOR_LABEL = { red: "紅", black: "黑" };
const FILE_LABELS = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];

function cloneBoard(board) {
  return board.map((row) => row.map((piece) => (piece ? { ...piece } : null)));
}

function opposite(color) {
  return color === "red" ? "black" : "red";
}

function isInside(row, col) {
  return row >= 0 && row < BOARD_ROWS && col >= 0 && col < BOARD_COLS;
}

function sameSquare(a, b) {
  return Boolean(a && b && a.row === b.row && a.col === b.col);
}

function getPiece(board, pos) {
  if (!pos || !isInside(pos.row, pos.col)) return null;
  return board[pos.row][pos.col];
}

function hasCrossedRiver(piece, row) {
  if (!piece) return false;
  return piece.color === "red" ? row <= 4 : row >= 5;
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

function getPseudoLegalMoves(board, from) {
  const piece = getPiece(board, from);
  if (!piece) return [];

  if (piece.type === "chariot") return collectLineMoves(board, piece, from, false);
  if (piece.type === "cannon") return collectLineMoves(board, piece, from, true);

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
      if (inPalace(piece.color, row, col)) addPlayableTarget(moves, board, piece, from, row, col);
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
      if (inPalace(piece.color, row, col)) addPlayableTarget(moves, board, piece, from, row, col);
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
      if (piece?.color === color && piece.type === "general") return { row, col };
    }
  }
  return null;
}

function isSquareAttacked(board, target, byColor) {
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    for (let col = 0; col < BOARD_COLS; col += 1) {
      const piece = board[row][col];
      if (piece?.color !== byColor) continue;
      if (getPseudoLegalMoves(board, { row, col }).some((move) => sameSquare(move.to, target))) return true;
    }
  }
  return false;
}

function isGeneralInCheck(board, color) {
  const general = findGeneral(board, color);
  if (!general) return true;
  return isSquareAttacked(board, general, opposite(color));
}

function wouldLeaveGeneralInCheck(board, move) {
  const piece = getPiece(board, move.from);
  if (!piece) return true;
  return isGeneralInCheck(applyMove(board, move).board, piece.color);
}

function getLegalMoves(board, from) {
  const piece = getPiece(board, from);
  if (!piece) return [];
  return getPseudoLegalMoves(board, from).filter((move) => !wouldLeaveGeneralInCheck(board, move));
}

function getAllLegalMoves(board, color) {
  const moves = [];
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    for (let col = 0; col < BOARD_COLS; col += 1) {
      const piece = board[row][col];
      if (piece?.color === color) moves.push(...getLegalMoves(board, { row, col }));
    }
  }
  return moves;
}

function getGameStatus(board, turn) {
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

function positionName(pos) {
  return `${FILE_LABELS[pos.col]}路${10 - pos.row}`;
}

function describeMove(boardBefore, move, captured) {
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
  if (!Array.isArray(board) || !normalizedMove) return { ok: false, reason: "走棋資料不正確" };

  const piece = getPiece(board, normalizedMove.from);
  if (!piece) return { ok: false, reason: "起點沒有棋子" };
  if (piece.color !== turn) return { ok: false, reason: "還沒輪到這方" };

  const isLegal = getLegalMoves(board, normalizedMove.from).some((legalMove) =>
    sameSquare(legalMove.to, normalizedMove.to)
  );
  if (!isLegal) return { ok: false, reason: "這步不符合象棋規則" };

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
