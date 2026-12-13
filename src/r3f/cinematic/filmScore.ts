// ============================================================
// The film's music. One mixed track, cut to the film second by second: calm
// forest, the family's day, unease, the fire breaking out (the hit falls on
// the first flame), the rescue, and a lone cello over the burnt ground.
// Streamed, so four minutes of music never sit decoded in memory.
// Music: Scott Buckley, CC BY 4.0 (see assets-src/music/SOURCES.md).
// ============================================================

const FILES = { ogg: '/audio/film_score.ogg', mp3: '/audio/film_score.mp3' };
/** Music against the sound effects. */
const LEVEL = 0.62;

export class FilmScore {
  private readonly el: HTMLAudioElement;
  private readonly gain: GainNode;
  private readonly source: MediaElementAudioSourceNode;
  private lastSeek = 0;
  private starting = false;
  private readonly onHide = () => {
    // Without frames the film stands still, so the music has to wait as well
    if (document.hidden) this.el.pause();
  };

  constructor(private readonly ctx: AudioContext, output: AudioNode) {
    const el = new Audio();
    el.preload = 'auto';
    el.src = el.canPlayType('audio/ogg; codecs="vorbis"') ? FILES.ogg : FILES.mp3;
    this.el = el;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.source = ctx.createMediaElementSource(el);
    this.source.connect(this.gain).connect(output);
    document.addEventListener('visibilitychange', this.onHide);
  }

  /** Call every frame with the film second. */
  follow(film: number): void {
    const { el } = this;
    const now = this.ctx.currentTime;
    if (el.readyState < 1) return;
    if (film >= el.duration - 0.05) {
      el.pause();
      return;
    }
    const drift = film - el.currentTime;
    if (Math.abs(drift) > 0.4) {
      if (now - this.lastSeek > 0.5 || el.paused) {
        this.lastSeek = now;
        this.gain.gain.cancelScheduledValues(now);
        this.gain.gain.setValueAtTime(0, now);
        el.currentTime = film;
        el.playbackRate = 1;
      }
    } else {
      // A slow computer drops frames and the film falls behind: lean, do not jump
      el.playbackRate = Math.abs(drift) > 0.05 ? 1 + Math.max(-0.04, Math.min(0.04, drift * 0.2)) : 1;
    }
    if (el.paused && !this.starting && !document.hidden) {
      this.starting = true;
      void el
        .play()
        .catch(() => {})
        .finally(() => {
          this.starting = false;
        });
    }
    if (!el.seeking) this.gain.gain.setTargetAtTime(LEVEL, now, 0.25);
  }

  pause(): void {
    if (!this.el.paused) this.el.pause();
  }

  dispose(): void {
    document.removeEventListener('visibilitychange', this.onHide);
    this.el.pause();
    this.source.disconnect();
    this.gain.disconnect();
    this.el.removeAttribute('src');
    this.el.load();
  }
}
