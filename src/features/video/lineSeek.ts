import type { VideoPlayerAdapter } from '../../types/player';

// PLAYING acknowledges play(), but the iframe clock can still describe the
// previous pass. Sample immediately so even a line shorter than a poll interval
// can finish on the first tick after a synchronous seek.
export class LineSeek {
  private buffering?: { id: string; deadline: number };
  private pending?: { player: VideoPlayerAdapter; id: string; from: number; deadline: number };

  keepCue(id: string) {
    if (this.pending && this.pending.id !== id) this.cancel();
  }

  cancel() {
    this.buffering = undefined;
    this.pending = undefined;
  }

  seek(player: VideoPlayerAdapter, id: string, startMs: number, buffering = false) {
    if (buffering && this.buffering?.id === id && performance.now() < this.buffering.deadline) return false;
    const from = Math.round(player.getCurrentTime() * 1000);
    if (this.pending?.id === id && this.check(player, from) === 'waiting') return false;
    this.cancel();
    const deadline = performance.now() + 1000;
    if (from > startMs) {
      this.pending = { player, id, from, deadline };
    }
    player.seekTo(startMs / 1000);
    if (this.pending) this.check(player, Math.round(player.getCurrentTime() * 1000));
    if (buffering) this.buffering = { id, deadline };
    return true;
  }

  check(player: VideoPlayerAdapter, timeMs: number) {
    this.buffering = undefined;
    const seek = this.pending;
    if (!seek) return 'ready';
    if (seek.player !== player || timeMs < seek.from) {
      this.cancel();
      return 'ready';
    }
    if (performance.now() < seek.deadline) return 'waiting';
    this.cancel();
    return 'failed';
  }
}
