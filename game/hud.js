// hud.js — the DOM chrome around the canvas: top bar (job, balls, collapse %, score),
// the build toolbar, the title screen and the job-complete card. The canvas itself
// draws only the world; everything a player reads lives here, in plain HTML.

export class HUD {
  constructor(doc) {
    this.doc = doc;
    this.el = {};
    for (const id of [
      'top-job', 'top-balls', 'top-pct', 'top-score', 'top-stars',
      'toolbar', 'hint', 'title-screen', 'complete-screen', 'complete-stars',
      'complete-pct', 'complete-score', 'complete-title', 'btn-next', 'btn-retry',
      'btn-title', 'btn-start', 'btn-sandbox', 'btn-sandbox-top', 'btn-sound', 'btn-gravity',
      'btn-clear', 'btn-restart', 'toast',
    ]) this.el[id] = doc.getElementById(id);
    this._toastTimer = null;
  }

  setJob(name, brief) {
    this.el['top-job'].textContent = name;
    this.setHint(brief);
  }

  setStats({ ballsLeft, ballsTotal, pct, score, targetPct }) {
    this.el['top-balls'].textContent = ballsTotal == null ? '∞' : `Balls ${ballsLeft}/${ballsTotal}`;
    this.el['top-pct'].textContent = `Down ${pct}% / ${targetPct}%`;
    this.el['top-score'].textContent = `Score ${score}`;
    this.el['top-pct'].style.color = pct >= targetPct ? '#7ee081' : '';
  }

  setStars(n) {
    this.el['top-stars'].textContent = '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));
  }

  setHint(text) { this.el['hint'].textContent = text; }

  setTool(id) {
    for (const btn of this.el.toolbar.querySelectorAll('[data-tool]')) {
      btn.classList.toggle('active', btn.dataset.tool === id);
    }
  }

  setMode(mode) {
    this.el.toolbar.classList.toggle('hidden', mode === 'title');
    const label = mode === 'sandbox' ? 'Jobs' : 'Sandbox';
    this.el['btn-sandbox'].textContent = label;
    this.el['btn-sandbox-top'].textContent = label;
  }

  showTitle() {
    this.el['title-screen'].classList.remove('hidden');
    this.el['complete-screen'].classList.add('hidden');
  }
  hideTitle() { this.el['title-screen'].classList.add('hidden'); }

  showComplete({ title, stars, pct, score, nextLabel }) {
    this.el['complete-title'].textContent = title;
    this.el['complete-stars'].textContent = '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
    this.el['complete-pct'].textContent = `Structure down: ${pct}%`;
    this.el['complete-score'].textContent = `Score: ${score}`;
    this.el['btn-next'].textContent = nextLabel || 'Next job';
    this.el['complete-screen'].classList.remove('hidden');
  }
  hideComplete() { this.el['complete-screen'].classList.add('hidden'); }

  toast(text) {
    const t = this.el.toast;
    t.textContent = text;
    t.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.add('hidden'), 2200);
  }

  setSound(muted) { this.el['btn-sound'].textContent = muted ? '🔇 Sound' : '🔊 Sound'; }
  setGravity(on) { this.el['btn-gravity'].textContent = on ? 'Gravity: on' : 'Gravity: off'; }
}
