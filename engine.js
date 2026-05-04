const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const CLASSIC_START_FEN = START_FEN;
const FILES = "abcdefgh";
const KNIGHT_DELTAS = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];
const KING_DELTAS = [
  [1, 1],
  [1, 0],
  [1, -1],
  [0, 1],
  [0, -1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];
const DIAGONAL_DELTAS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const STRAIGHT_DELTAS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const PIECE_GLYPHS = {
  P: "♙",
  N: "♘",
  B: "♗",
  R: "♖",
  Q: "♕",
  K: "♔",
  p: "♟",
  n: "♞",
  b: "♝",
  r: "♜",
  q: "♛",
  k: "♚",
};

const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

function isPieceChar(char) {
  return /^[pnbrqkPNBRQK]$/.test(char);
}

function isUpperCase(char) {
  return char === char.toUpperCase();
}

function opposite(color) {
  return color === "w" ? "b" : "w";
}

function inBounds(file, row) {
  return file >= 0 && file < 8 && row >= 0 && row < 8;
}

function fileOf(index) {
  return index % 8;
}

function rowOf(index) {
  return Math.floor(index / 8);
}

function indexToSquare(index) {
  const file = FILES[fileOf(index)];
  const rank = String(8 - rowOf(index));
  return `${file}${rank}`;
}

function squareToIndex(square) {
  if (!/^[a-h][1-8]$/.test(square)) {
    throw new Error(`Invalid square: ${square}`);
  }
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);
  const row = 8 - rank;
  return row * 8 + file;
}

function cloneCastling(castling) {
  return {
    K: castling.K,
    Q: castling.Q,
    k: castling.k,
    q: castling.q,
  };
}

class ChessEngine {
  constructor(fen = START_FEN) {
    this.setFen(fen);
  }

  pieceColor(piece) {
    return isUpperCase(piece) ? "w" : "b";
  }

  setFen(fen) {
    const parts = fen.trim().split(/\s+/);
    if (parts.length !== 6) {
      throw new Error("FEN must have 6 fields");
    }

    const [boardPart, turnPart, castlingPart, epPart, halfmovePart, fullmovePart] =
      parts;
    const ranks = boardPart.split("/");
    if (ranks.length !== 8) {
      throw new Error("FEN board must have 8 ranks");
    }

    const board = new Array(64).fill(null);

    for (let row = 0; row < 8; row += 1) {
      const rankText = ranks[row];
      let file = 0;
      for (const token of rankText) {
        if (/^[1-8]$/.test(token)) {
          file += Number(token);
          continue;
        }
        if (!isPieceChar(token)) {
          throw new Error(`Invalid FEN piece: ${token}`);
        }
        if (file >= 8) {
          throw new Error("FEN rank has too many files");
        }
        board[row * 8 + file] = token;
        file += 1;
      }
      if (file !== 8) {
        throw new Error("FEN rank has too few files");
      }
    }

    if (turnPart !== "w" && turnPart !== "b") {
      throw new Error("FEN active color must be w or b");
    }

    const castling = { K: false, Q: false, k: false, q: false };
    if (castlingPart !== "-") {
      for (const symbol of castlingPart) {
        if (!(symbol in castling)) {
          throw new Error(`Invalid castling right: ${symbol}`);
        }
        castling[symbol] = true;
      }
    }

    let enPassant = -1;
    if (epPart !== "-") {
      enPassant = squareToIndex(epPart);
    }

    const halfmove = Number(halfmovePart);
    const fullmove = Number(fullmovePart);
    if (!Number.isInteger(halfmove) || halfmove < 0) {
      throw new Error("Halfmove clock must be a non-negative integer");
    }
    if (!Number.isInteger(fullmove) || fullmove <= 0) {
      throw new Error("Fullmove number must be a positive integer");
    }

    const whiteKings = board.filter((piece) => piece === "K").length;
    const blackKings = board.filter((piece) => piece === "k").length;
    if (whiteKings !== 1 || blackKings !== 1) {
      throw new Error("FEN must contain exactly one king per side");
    }

    this.board = board;
    this.sideToMove = turnPart;
    this.castling = castling;
    this.enPassant = enPassant;
    this.halfmove = halfmove;
    this.fullmove = fullmove;
  }

  getFen() {
    const ranks = [];
    for (let row = 0; row < 8; row += 1) {
      let rankText = "";
      let emptyCount = 0;
      for (let file = 0; file < 8; file += 1) {
        const piece = this.board[row * 8 + file];
        if (!piece) {
          emptyCount += 1;
        } else {
          if (emptyCount > 0) {
            rankText += String(emptyCount);
            emptyCount = 0;
          }
          rankText += piece;
        }
      }
      if (emptyCount > 0) {
        rankText += String(emptyCount);
      }
      ranks.push(rankText);
    }

    const castling = ["K", "Q", "k", "q"].filter((s) => this.castling[s]).join("") || "-";
    const ep = this.enPassant === -1 ? "-" : indexToSquare(this.enPassant);

    return `${ranks.join("/")} ${this.sideToMove} ${castling} ${ep} ${this.halfmove} ${this.fullmove}`;
  }

  snapshot() {
    return {
      board: [...this.board],
      sideToMove: this.sideToMove,
      castling: cloneCastling(this.castling),
      enPassant: this.enPassant,
      halfmove: this.halfmove,
      fullmove: this.fullmove,
    };
  }

  restore(snapshot) {
    this.board = snapshot.board;
    this.sideToMove = snapshot.sideToMove;
    this.castling = snapshot.castling;
    this.enPassant = snapshot.enPassant;
    this.halfmove = snapshot.halfmove;
    this.fullmove = snapshot.fullmove;
  }

  findKing(color) {
    const king = color === "w" ? "K" : "k";
    return this.board.indexOf(king);
  }

  inCheck(color) {
    const kingSquare = this.findKing(color);
    if (kingSquare < 0) {
      return true;
    }
    return this.isSquareAttacked(kingSquare, opposite(color));
  }

  isSquareAttacked(targetSquare, byColor) {
    const targetFile = fileOf(targetSquare);
    const targetRow = rowOf(targetSquare);

    if (byColor === "w") {
      const leftFile = targetFile - 1;
      const rightFile = targetFile + 1;
      const attackerRow = targetRow + 1;
      if (inBounds(leftFile, attackerRow) && this.board[attackerRow * 8 + leftFile] === "P") {
        return true;
      }
      if (inBounds(rightFile, attackerRow) && this.board[attackerRow * 8 + rightFile] === "P") {
        return true;
      }
    } else {
      const leftFile = targetFile - 1;
      const rightFile = targetFile + 1;
      const attackerRow = targetRow - 1;
      if (inBounds(leftFile, attackerRow) && this.board[attackerRow * 8 + leftFile] === "p") {
        return true;
      }
      if (inBounds(rightFile, attackerRow) && this.board[attackerRow * 8 + rightFile] === "p") {
        return true;
      }
    }

    const knight = byColor === "w" ? "N" : "n";
    for (const [df, dr] of KNIGHT_DELTAS) {
      const file = targetFile + df;
      const row = targetRow + dr;
      if (!inBounds(file, row)) {
        continue;
      }
      if (this.board[row * 8 + file] === knight) {
        return true;
      }
    }

    const king = byColor === "w" ? "K" : "k";
    for (const [df, dr] of KING_DELTAS) {
      const file = targetFile + df;
      const row = targetRow + dr;
      if (!inBounds(file, row)) {
        continue;
      }
      if (this.board[row * 8 + file] === king) {
        return true;
      }
    }

    const bishop = byColor === "w" ? "B" : "b";
    const rook = byColor === "w" ? "R" : "r";
    const queen = byColor === "w" ? "Q" : "q";

    for (const [df, dr] of DIAGONAL_DELTAS) {
      let file = targetFile + df;
      let row = targetRow + dr;
      while (inBounds(file, row)) {
        const piece = this.board[row * 8 + file];
        if (piece) {
          if (piece === bishop || piece === queen) {
            return true;
          }
          break;
        }
        file += df;
        row += dr;
      }
    }

    for (const [df, dr] of STRAIGHT_DELTAS) {
      let file = targetFile + df;
      let row = targetRow + dr;
      while (inBounds(file, row)) {
        const piece = this.board[row * 8 + file];
        if (piece) {
          if (piece === rook || piece === queen) {
            return true;
          }
          break;
        }
        file += df;
        row += dr;
      }
    }

    return false;
  }

  generatePseudoMoves() {
    const moves = [];

    for (let from = 0; from < 64; from += 1) {
      const piece = this.board[from];
      if (!piece || this.pieceColor(piece) !== this.sideToMove) {
        continue;
      }

      const pieceType = piece.toLowerCase();
      if (pieceType === "p") {
        this.addPawnMoves(from, piece, moves);
      } else if (pieceType === "n") {
        this.addJumpMoves(from, piece, KNIGHT_DELTAS, moves);
      } else if (pieceType === "b") {
        this.addSlidingMoves(from, piece, DIAGONAL_DELTAS, moves);
      } else if (pieceType === "r") {
        this.addSlidingMoves(from, piece, STRAIGHT_DELTAS, moves);
      } else if (pieceType === "q") {
        this.addSlidingMoves(from, piece, DIAGONAL_DELTAS, moves);
        this.addSlidingMoves(from, piece, STRAIGHT_DELTAS, moves);
      } else if (pieceType === "k") {
        this.addJumpMoves(from, piece, KING_DELTAS, moves);
        this.addCastlingMoves(from, piece, moves);
      }
    }

    return moves;
  }

  addMove(moves, from, to, piece, extra = {}) {
    const target = this.board[to];
    moves.push({
      from,
      to,
      piece,
      capture: extra.enPassant ? true : Boolean(target),
      promotion: extra.promotion ?? null,
      enPassant: Boolean(extra.enPassant),
      castle: extra.castle ?? null,
    });
  }

  addPawnMoves(from, piece, moves) {
    const color = this.pieceColor(piece);
    const fromFile = fileOf(from);
    const fromRow = rowOf(from);

    if (color === "w") {
      const oneStep = from - 8;
      if (oneStep >= 0 && !this.board[oneStep]) {
        if (fromRow === 1) {
          for (const promo of ["q", "r", "b", "n"]) {
            this.addMove(moves, from, oneStep, piece, { promotion: promo });
          }
        } else {
          this.addMove(moves, from, oneStep, piece);
          if (fromRow === 6) {
            const twoStep = from - 16;
            if (!this.board[twoStep]) {
              this.addMove(moves, from, twoStep, piece);
            }
          }
        }
      }

      if (fromFile > 0) {
        const captureLeft = from - 9;
        if (captureLeft >= 0) {
          const target = this.board[captureLeft];
          if (target && this.pieceColor(target) === "b") {
            if (fromRow === 1) {
              for (const promo of ["q", "r", "b", "n"]) {
                this.addMove(moves, from, captureLeft, piece, { promotion: promo });
              }
            } else {
              this.addMove(moves, from, captureLeft, piece);
            }
          }
          if (captureLeft === this.enPassant) {
            this.addMove(moves, from, captureLeft, piece, { enPassant: true });
          }
        }
      }

      if (fromFile < 7) {
        const captureRight = from - 7;
        if (captureRight >= 0) {
          const target = this.board[captureRight];
          if (target && this.pieceColor(target) === "b") {
            if (fromRow === 1) {
              for (const promo of ["q", "r", "b", "n"]) {
                this.addMove(moves, from, captureRight, piece, { promotion: promo });
              }
            } else {
              this.addMove(moves, from, captureRight, piece);
            }
          }
          if (captureRight === this.enPassant) {
            this.addMove(moves, from, captureRight, piece, { enPassant: true });
          }
        }
      }
      return;
    }

    const oneStep = from + 8;
    if (oneStep < 64 && !this.board[oneStep]) {
      if (fromRow === 6) {
        for (const promo of ["q", "r", "b", "n"]) {
          this.addMove(moves, from, oneStep, piece, { promotion: promo });
        }
      } else {
        this.addMove(moves, from, oneStep, piece);
        if (fromRow === 1) {
          const twoStep = from + 16;
          if (!this.board[twoStep]) {
            this.addMove(moves, from, twoStep, piece);
          }
        }
      }
    }

    if (fromFile > 0) {
      const captureLeft = from + 7;
      if (captureLeft < 64) {
        const target = this.board[captureLeft];
        if (target && this.pieceColor(target) === "w") {
          if (fromRow === 6) {
            for (const promo of ["q", "r", "b", "n"]) {
              this.addMove(moves, from, captureLeft, piece, { promotion: promo });
            }
          } else {
            this.addMove(moves, from, captureLeft, piece);
          }
        }
        if (captureLeft === this.enPassant) {
          this.addMove(moves, from, captureLeft, piece, { enPassant: true });
        }
      }
    }

    if (fromFile < 7) {
      const captureRight = from + 9;
      if (captureRight < 64) {
        const target = this.board[captureRight];
        if (target && this.pieceColor(target) === "w") {
          if (fromRow === 6) {
            for (const promo of ["q", "r", "b", "n"]) {
              this.addMove(moves, from, captureRight, piece, { promotion: promo });
            }
          } else {
            this.addMove(moves, from, captureRight, piece);
          }
        }
        if (captureRight === this.enPassant) {
          this.addMove(moves, from, captureRight, piece, { enPassant: true });
        }
      }
    }
  }

  addJumpMoves(from, piece, deltas, moves) {
    const color = this.pieceColor(piece);
    const fromFile = fileOf(from);
    const fromRow = rowOf(from);

    for (const [df, dr] of deltas) {
      const file = fromFile + df;
      const row = fromRow + dr;
      if (!inBounds(file, row)) {
        continue;
      }
      const to = row * 8 + file;
      const target = this.board[to];
      if (!target || this.pieceColor(target) !== color) {
        this.addMove(moves, from, to, piece);
      }
    }
  }

  addSlidingMoves(from, piece, deltas, moves) {
    const color = this.pieceColor(piece);
    const fromFile = fileOf(from);
    const fromRow = rowOf(from);

    for (const [df, dr] of deltas) {
      let file = fromFile + df;
      let row = fromRow + dr;
      while (inBounds(file, row)) {
        const to = row * 8 + file;
        const target = this.board[to];
        if (!target) {
          this.addMove(moves, from, to, piece);
        } else {
          if (this.pieceColor(target) !== color) {
            this.addMove(moves, from, to, piece);
          }
          break;
        }
        file += df;
        row += dr;
      }
    }
  }

  addCastlingMoves(from, piece, moves) {
    if (piece === "K" && from === 60) {
      if (
        this.castling.K &&
        this.board[61] === null &&
        this.board[62] === null &&
        this.board[63] === "R" &&
        !this.inCheck("w") &&
        !this.isSquareAttacked(61, "b") &&
        !this.isSquareAttacked(62, "b")
      ) {
        this.addMove(moves, from, 62, piece, { castle: "K" });
      }
      if (
        this.castling.Q &&
        this.board[59] === null &&
        this.board[58] === null &&
        this.board[57] === null &&
        this.board[56] === "R" &&
        !this.inCheck("w") &&
        !this.isSquareAttacked(59, "b") &&
        !this.isSquareAttacked(58, "b")
      ) {
        this.addMove(moves, from, 58, piece, { castle: "Q" });
      }
      return;
    }

    if (piece === "k" && from === 4) {
      if (
        this.castling.k &&
        this.board[5] === null &&
        this.board[6] === null &&
        this.board[7] === "r" &&
        !this.inCheck("b") &&
        !this.isSquareAttacked(5, "w") &&
        !this.isSquareAttacked(6, "w")
      ) {
        this.addMove(moves, from, 6, piece, { castle: "k" });
      }
      if (
        this.castling.q &&
        this.board[3] === null &&
        this.board[2] === null &&
        this.board[1] === null &&
        this.board[0] === "r" &&
        !this.inCheck("b") &&
        !this.isSquareAttacked(3, "w") &&
        !this.isSquareAttacked(2, "w")
      ) {
        this.addMove(moves, from, 2, piece, { castle: "q" });
      }
    }
  }

  generateLegalMoves(fromSquare = null) {
    const fromIndex = fromSquare === null ? null : fromSquare;
    const pseudo = this.generatePseudoMoves();
    const legal = [];
    const us = this.sideToMove;

    for (const move of pseudo) {
      if (fromIndex !== null && move.from !== fromIndex) {
        continue;
      }
      const snapshot = this.makeMove(move);
      if (!this.inCheck(us)) {
        legal.push(move);
      }
      this.restore(snapshot);
    }

    return legal;
  }

  makeMove(move) {
    const snapshot = this.snapshot();
    const piece = move.piece;
    const color = this.pieceColor(piece);
    const enemy = opposite(color);
    const from = move.from;
    const to = move.to;

    let capturedPiece = this.board[to];

    this.board[from] = null;

    if (move.enPassant) {
      const captureSquare = color === "w" ? to + 8 : to - 8;
      capturedPiece = this.board[captureSquare];
      this.board[captureSquare] = null;
    }

    if (move.castle) {
      if (move.castle === "K") {
        this.board[62] = "K";
        this.board[61] = "R";
        this.board[63] = null;
      } else if (move.castle === "Q") {
        this.board[58] = "K";
        this.board[59] = "R";
        this.board[56] = null;
      } else if (move.castle === "k") {
        this.board[6] = "k";
        this.board[5] = "r";
        this.board[7] = null;
      } else if (move.castle === "q") {
        this.board[2] = "k";
        this.board[3] = "r";
        this.board[0] = null;
      }
    } else {
      let placedPiece = piece;
      if (move.promotion) {
        placedPiece = color === "w" ? move.promotion.toUpperCase() : move.promotion.toLowerCase();
      }
      this.board[to] = placedPiece;
    }

    if (piece === "K") {
      this.castling.K = false;
      this.castling.Q = false;
    }
    if (piece === "k") {
      this.castling.k = false;
      this.castling.q = false;
    }

    if (from === 63 || to === 63) this.castling.K = false;
    if (from === 56 || to === 56) this.castling.Q = false;
    if (from === 7 || to === 7) this.castling.k = false;
    if (from === 0 || to === 0) this.castling.q = false;

    this.enPassant = -1;
    if (piece.toLowerCase() === "p" && Math.abs(to - from) === 16) {
      this.enPassant = (from + to) / 2;
    }

    if (piece.toLowerCase() === "p" || capturedPiece) {
      this.halfmove = 0;
    } else {
      this.halfmove += 1;
    }

    if (color === "b") {
      this.fullmove += 1;
    }

    this.sideToMove = enemy;

    return snapshot;
  }

  evaluate() {
    let score = 0;
    for (const piece of this.board) {
      if (!piece) continue;
      const value = PIECE_VALUES[piece.toLowerCase()];
      score += this.pieceColor(piece) === "w" ? value : -value;
    }
    return score;
  }

  chooseEngineMove() {
    const moves = this.generateLegalMoves();
    if (moves.length === 0) {
      return null;
    }

    const us = this.sideToMove;
    let bestScore = us === "w" ? -Infinity : Infinity;
    let bestMoves = [];

    for (const move of moves) {
      const snapshot = this.makeMove(move);
      const score = this.evaluate();
      this.restore(snapshot);

      if (us === "w") {
        if (score > bestScore) {
          bestScore = score;
          bestMoves = [move];
        } else if (score === bestScore) {
          bestMoves.push(move);
        }
      } else if (score < bestScore) {
        bestScore = score;
        bestMoves = [move];
      } else if (score === bestScore) {
        bestMoves.push(move);
      }
    }

    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  perft(depth) {
    if (depth === 0) {
      return 1;
    }

    const moves = this.generateLegalMoves();
    if (depth === 1) {
      return moves.length;
    }

    let nodes = 0;
    for (const move of moves) {
      const snapshot = this.makeMove(move);
      nodes += this.perft(depth - 1);
      this.restore(snapshot);
    }
    return nodes;
  }
}

function moveToUci(move) {
  const from = indexToSquare(move.from);
  const to = indexToSquare(move.to);
  const promo = move.promotion ? move.promotion : "";
  return `${from}${to}${promo}`;
}

function describeMove(move) {
  if (move.castle === "K" || move.castle === "k") {
    return "O-O";
  }
  if (move.castle === "Q" || move.castle === "q") {
    return "O-O-O";
  }
  const from = indexToSquare(move.from);
  const to = indexToSquare(move.to);
  const separator = move.capture ? "x" : "-";
  let suffix = "";
  if (move.promotion) {
    suffix += `=${move.promotion.toUpperCase()}`;
  }
  if (move.enPassant) {
    suffix += " e.p.";
  }
  return `${from}${separator}${to}${suffix}`;
}

if (typeof document !== "undefined") {
  const appEl = document.querySelector(".app");
  const boardEl = document.getElementById("board");
  const movesListEl = document.getElementById("moves-list");
  const fenInputEl = document.getElementById("fen-input");
  const loadFenBtn = document.getElementById("load-fen");
  const startPosBtn = document.getElementById("start-pos");
  const undoBtn = document.getElementById("undo");
  const engineMoveBtn = document.getElementById("engine-move");
  const perftButtons = Array.from(document.querySelectorAll(".perft"));

  const engine = new ChessEngine();
  let history = [];
  let selectedSquare = null;
  let legalMoves = [];
  let visibleMoves = [];
  let lastMoveText = "-";
  const squareEls = Array.from(boardEl.querySelectorAll(".square"));
  const moveSlotEls = Array.from(movesListEl.querySelectorAll(".move-slot"));
  for (const square of squareEls) {
    square.dataset.index = String(squareToIndex(square.dataset.square));
  }

  function cssStringValue(value) {
    return JSON.stringify(String(value));
  }

  function setCssTextVar(name, value) {
    if (!appEl) {
      return;
    }
    appEl.style.setProperty(name, cssStringValue(value));
  }

  function showStatus(phase, line) {
    setCssTextVar("--phase-text", phase);
    setCssTextVar("--line-text", line);
  }

  function syncCssState(movingSide, inCheck, legalMoveCount) {
    if (!appEl) {
      return;
    }

    let engineState = "playable";
    if (legalMoveCount === 0) {
      engineState = inCheck ? "checkmate" : "stalemate";
    } else if (inCheck) {
      engineState = "check";
    }

    appEl.style.setProperty("--engine-turn", movingSide === "w" ? "white" : "black");
    appEl.style.setProperty("--engine-state", engineState);
    appEl.style.setProperty("--engine-mobility", String(legalMoveCount));
    appEl.style.setProperty("--engine-has-selection", selectedSquare === null ? "no" : "yes");
  }

  function syncBoardView(legalTargets, movingSide, inCheck) {
    const kingSquare = inCheck ? engine.findKing(movingSide) : -1;

    for (const square of squareEls) {
      const index = Number(square.dataset.index);
      const squareName = square.dataset.square;
      const piece = engine.board[index];
      const isLegal = legalTargets.has(index);

      boardEl.style.setProperty(
        `--sq-${squareName}`,
        piece ? `"${PIECE_GLYPHS[piece]}"` : '""'
      );

      square.dataset.piece = piece ? (isUpperCase(piece) ? "white" : "black") : "none";
      square.dataset.selected = index === selectedSquare ? "yes" : "no";
      square.dataset.legal = isLegal ? "yes" : "no";
      square.dataset.target = isLegal && piece ? "yes" : "no";
      square.dataset.check = index === kingSquare ? "yes" : "no";
    }
  }

  function render() {
    legalMoves = engine.generateLegalMoves();

    const legalFromSelected =
      selectedSquare === null
        ? []
        : legalMoves.filter((move) => move.from === selectedSquare);
    const legalTargets = new Set(legalFromSelected.map((move) => move.to));

    const movingSide = engine.sideToMove;
    const inCheck = engine.inCheck(movingSide);
    syncCssState(movingSide, inCheck, legalMoves.length);
    syncBoardView(legalTargets, movingSide, inCheck);

    renderMoveList();
    setCssTextVar("--side-text", movingSide === "w" ? "White" : "Black");
    setCssTextVar("--legal-count-text", String(legalMoves.length));
    setCssTextVar("--last-move-text", lastMoveText);
    setCssTextVar("--fen-text", engine.getFen());

    if (legalMoves.length === 0) {
      if (inCheck) {
        setCssTextVar("--position-state-text", "Checkmate");
        showStatus("Terminal", `${movingSide === "w" ? "White" : "Black"} is checkmated.`);
      } else {
        setCssTextVar("--position-state-text", "Stalemate");
        showStatus("Terminal", "Stalemate: no legal moves.");
      }
      return;
    }

    if (inCheck) {
      setCssTextVar("--position-state-text", "Check");
    } else {
      setCssTextVar("--position-state-text", "Playable");
    }

    if (selectedSquare !== null && legalFromSelected.length > 0) {
      showStatus(
        `Move ${engine.fullmove}`,
        `Selected ${indexToSquare(selectedSquare)}. ${legalFromSelected.length} legal destination(s).`
      );
    } else {
      showStatus(
        `Move ${engine.fullmove}`,
        `${movingSide === "w" ? "White" : "Black"} to move.`
      );
    }
  }

  function renderMoveList() {
    const sortedMoves = [...legalMoves].sort((a, b) => {
      const au = moveToUci(a);
      const bu = moveToUci(b);
      return au.localeCompare(bu);
    });

    visibleMoves = sortedMoves.slice(0, moveSlotEls.length);

    for (let i = 0; i < moveSlotEls.length; i += 1) {
      const slot = moveSlotEls[i];
      const move = visibleMoves[i];

      if (!move) {
        slot.dataset.active = "no";
        slot.dataset.fromSelected = "no";
        slot.dataset.moveIndex = "";
        slot.style.setProperty("--move-label", '""');
        continue;
      }

      slot.dataset.active = "yes";
      slot.dataset.fromSelected =
        selectedSquare !== null && move.from === selectedSquare ? "yes" : "no";
      slot.dataset.moveIndex = String(i);
      slot.style.setProperty(
        "--move-label",
        cssStringValue(`${describeMove(move)} (${moveToUci(move)})`)
      );
    }
  }

  function applyMove(move) {
    const snapshot = engine.makeMove(move);
    history.push(snapshot);
    selectedSquare = null;
    lastMoveText = moveToUci(move);
    render();
  }

  function chooseMoveForClick(from, to) {
    const candidates = legalMoves.filter((move) => move.from === from && move.to === to);
    if (candidates.length === 0) {
      return null;
    }
    if (candidates.length === 1) {
      return candidates[0];
    }

    const queenPromotion = candidates.find((move) => move.promotion === "q");
    return queenPromotion ?? candidates[0];
  }

  movesListEl.addEventListener("click", (event) => {
    const slot = event.target.closest(".move-slot");
    if (!slot || slot.dataset.active !== "yes") {
      return;
    }

    const index = Number(slot.dataset.moveIndex);
    if (!Number.isInteger(index) || index < 0) {
      return;
    }

    const move = visibleMoves[index];
    if (move) {
      applyMove(move);
    }
  });

  boardEl.addEventListener("click", (event) => {
    const square = event.target.closest(".square");
    if (!square) {
      return;
    }

    const index = Number(square.dataset.index);
    const piece = engine.board[index];

    if (selectedSquare !== null) {
      if (selectedSquare === index) {
        selectedSquare = null;
        render();
        return;
      }

      const selectedMove = chooseMoveForClick(selectedSquare, index);
      if (selectedMove) {
        applyMove(selectedMove);
        return;
      }

      if (piece && engine.pieceColor(piece) === engine.sideToMove) {
        selectedSquare = index;
        render();
        return;
      }

      selectedSquare = null;
      render();
      return;
    }

    if (piece && engine.pieceColor(piece) === engine.sideToMove) {
      selectedSquare = index;
      render();
    }
  });

  loadFenBtn.addEventListener("click", () => {
    const fen = fenInputEl.value.trim();
    try {
      engine.setFen(fen);
      history = [];
      selectedSquare = null;
      lastMoveText = "-";
      render();
    } catch (error) {
      showStatus("Error", error.message);
    }
  });

  startPosBtn.addEventListener("click", () => {
    fenInputEl.value = CLASSIC_START_FEN;
    engine.setFen(CLASSIC_START_FEN);
    history = [];
    selectedSquare = null;
    lastMoveText = "-";
    render();
  });

  undoBtn.addEventListener("click", () => {
    const snapshot = history.pop();
    if (!snapshot) {
      showStatus("Undo", "No move to undo.");
      return;
    }
    engine.restore(snapshot);
    selectedSquare = null;
    lastMoveText = "-";
    render();
  });

  engineMoveBtn.addEventListener("click", () => {
    const move = engine.chooseEngineMove();
    if (!move) {
      render();
      return;
    }
    applyMove(move);
  });

  for (const button of perftButtons) {
    button.addEventListener("click", () => {
      const depth = Number(button.dataset.depth);
      const snapshot = engine.snapshot();
      const started = performance.now();
      const nodes = engine.perft(depth);
      const elapsedMs = performance.now() - started;
      engine.restore(snapshot);
      showStatus("Perft", `Depth ${depth}: ${nodes.toLocaleString()} nodes in ${elapsedMs.toFixed(1)}ms.`);
    });
  }

  render();
}

export { ChessEngine, START_FEN, CLASSIC_START_FEN };
