import { boardToFen, pickFallbackAiMove, uciToMove, validateMove } from "./xiangqi";

const DEFAULT_DEPTH = 7;
const DEFAULT_WORKER_URL =
  import.meta.env.VITE_PIKAFISH_WORKER_URL ||
  new URL(`${import.meta.env.BASE_URL}pikafish/pikafish.js`, window.location.href).toString();

export function createPikafishEngine(options = {}) {
  return new PikafishEngine(options);
}

class PikafishEngine {
  constructor({ workerUrl = DEFAULT_WORKER_URL, depth = DEFAULT_DEPTH } = {}) {
    this.workerUrl = workerUrl;
    this.depth = depth;
    this.worker = null;
    this.ready = false;
    this.failed = false;
    this.label = "本機 AI";
  }

  async getBestMove(board, color) {
    const canUsePikafish = await this.ensureWorker();

    if (canUsePikafish) {
      try {
        const fen = boardToFen(board, color);
        this.worker.postMessage(`position fen ${fen}`);
        this.worker.postMessage(`go depth ${this.depth}`);

        const line = await this.waitFor((message) => /^bestmove\s+/i.test(message), 8000);
        const bestMove = uciToMove(line.split(/\s+/)[1]);

        if (bestMove && validateMove(board, bestMove, color).ok) {
          return bestMove;
        }
      } catch (error) {
        console.warn("Pikafish WASM failed, using local AI.", error);
      }
    }

    this.label = this.ready ? "Pikafish 後備 AI" : "本機 AI";
    return pickFallbackAiMove(board, color);
  }

  async ensureWorker() {
    if (this.ready) return true;
    if (this.failed || typeof Worker === "undefined") return false;

    try {
      this.worker = new Worker(this.workerUrl);
      this.worker.postMessage("uci");
      await this.waitFor((message) => message.includes("uciok"), 1800);
      this.worker.postMessage("isready");
      await this.waitFor((message) => message.includes("readyok"), 1800);
      this.ready = true;
      this.label = "Pikafish WASM";
      return true;
    } catch (error) {
      this.failed = true;
      this.ready = false;
      this.label = "本機 AI";
      this.worker?.terminate();
      this.worker = null;
      return false;
    }
  }

  waitFor(matcher, timeoutMs) {
    return new Promise((resolve, reject) => {
      if (!this.worker) {
        reject(new Error("Pikafish worker 尚未建立"));
        return;
      }

      const timeout = window.setTimeout(() => {
        cleanup();
        reject(new Error("Pikafish worker 等待逾時"));
      }, timeoutMs);

      const onMessage = (event) => {
        const message = String(event.data ?? "");
        if (matcher(message)) {
          cleanup();
          resolve(message);
        }
      };

      const onError = (event) => {
        cleanup();
        reject(event.error ?? new Error("Pikafish worker 發生錯誤"));
      };

      const cleanup = () => {
        window.clearTimeout(timeout);
        this.worker?.removeEventListener("message", onMessage);
        this.worker?.removeEventListener("error", onError);
      };

      this.worker.addEventListener("message", onMessage);
      this.worker.addEventListener("error", onError);
    });
  }
}
