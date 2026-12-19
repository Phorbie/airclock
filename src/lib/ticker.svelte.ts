/**
 * One clock for the whole page. It wakes on the second (or the minute in low
 * power), runs animation frames only while a sweeping hand needs them, and
 * stops entirely while the tab is hidden.
 */
class Ticker {
  /** Current time in ms, floored to the second (to the minute in low power). */
  now = $state(Date.now());
  /** Current time in ms, updated every animation frame while something sweeps. */
  frame = $state(Date.now());

  #lowPower = false;
  #users = 0;
  #sweepers = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #raf = 0;

  get lowPower() {
    return this.#lowPower;
  }

  set lowPower(v: boolean) {
    if (v === this.#lowPower) return;
    this.#lowPower = v;
    if (this.#users) this.#restart();
  }

  /** Start ticking for a component; returns the matching stop. */
  use(): () => void {
    if (this.#users++ === 0) {
      document.addEventListener('visibilitychange', this.#restart);
      this.#restart();
    }
    return () => {
      if (--this.#users === 0) {
        document.removeEventListener('visibilitychange', this.#restart);
        this.#halt();
      }
    };
  }

  /** Ask for per-frame updates (sweeping second hands); returns the release. */
  sweep(): () => void {
    if (this.#sweepers++ === 0) this.#loop();
    return () => {
      this.#sweepers = Math.max(0, this.#sweepers - 1);
    };
  }

  #halt() {
    clearTimeout(this.#timer);
    cancelAnimationFrame(this.#raf);
    this.#raf = 0;
  }

  #restart = () => {
    this.#halt();
    if (document.hidden) return;
    this.#tick();
    if (this.#sweepers) this.#loop();
  };

  #tick = () => {
    const period = this.#lowPower ? 60000 : 1000;
    const t = Date.now();
    this.now = t - (t % period);
    // Wake a hair after the boundary so the floor lands on the new second.
    this.#timer = setTimeout(this.#tick, period - (Date.now() % period) + 4);
  };

  #loop = () => {
    this.#raf = 0;
    if (!this.#sweepers || document.hidden || this.#lowPower) return;
    this.frame = Date.now();
    this.#raf = requestAnimationFrame(this.#loop);
  };
}

export const ticker = new Ticker();
