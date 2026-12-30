// Moves the game to a new version by itself. Phones keep old files for a while, and a Home Screen app
// does not reload when you come back to it, so this looks for changes whenever the game is opened.
const FILES = ['./', 'style.css', ...['update', 'ui', 'game', 'puzzle', 'story', 'art'].map(f => `js/${f}.js`)];
const read = cache => Promise.all(FILES.map(async f => {
  const r = await fetch(f, { cache });
  if (!r.ok) throw new Error(f);
  return r.text();
})).then(t => t.join('\n'));

const running = read('force-cache').catch(() => null); // the copy this page was started from
let touched = false, busy = false;

async function check() {
  if (busy) return;
  busy = true; touched = false;
  try {
    const mine = await running, latest = await read('no-cache'); // this also refreshes the stored copy
    if (mine !== null && mine !== latest) {
      const last = +sessionStorage.getItem('bridge-base-updated') || 0;
      // Never reload under someone's fingers, over an open menu, or again and again.
      if (touched || document.querySelector('dialog[open]') || Date.now() - last < 60000) offer();
      else reload();
    }
  } catch { /* offline, so carry on with this copy */ }
  busy = false;
}
function reload() {
  sessionStorage.setItem('bridge-base-updated', Date.now());
  location.reload();
}
function offer() {
  if (document.getElementById('fresh')) return;
  const bar = document.createElement('div');
  bar.id = 'fresh';
  bar.innerHTML = '<p role="status">A new version is ready.</p><button class="go">Update now</button>';
  bar.querySelector('button').onclick = reload;
  document.querySelector('header').after(bar);
}
for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { touched = true; }, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
addEventListener('pageshow', e => { if (e.persisted) check(); });
check();
