const btn = document.getElementById('toggle');
const slider = document.getElementById('level');
const statusEl = document.getElementById('status');
let on = false;

async function send(msg) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return chrome.tabs.sendMessage(tab.id, msg);
}

function render(state) {
  on = !!(state && state.on);
  btn.textContent = on ? 'Remove highlights' : 'Highlight key words';
  if (state && state.error) statusEl.textContent = state.error;
  else statusEl.textContent = on ? `${state.count} highlights` : '';
}

function fail() {
  statusEl.textContent = "Can't run here. Reload the page, or try a normal web page.";
}

async function applyNow() {
  statusEl.textContent = 'Working...';
  const st = await send({ type: 'kl-apply', level: Number(slider.value) });
  render(st);
  if (!on && !(st && st.error)) statusEl.textContent = 'Nothing highlighted on this page.';
}

async function init() {
  const { level } = await chrome.storage.local.get({ level: 2 });
  slider.value = level;
  try {
    render(await send({ type: 'kl-status' }));
  } catch (e) {
    fail();
  }
}

btn.addEventListener('click', async () => {
  try {
    if (on) render(await send({ type: 'kl-clear' }));
    else await applyNow();
  } catch (e) {
    fail();
  }
});

slider.addEventListener('change', async () => {
  await chrome.storage.local.set({ level: Number(slider.value) });
  if (on) {
    try {
      await applyNow();
    } catch (e) {
      fail();
    }
  }
});

init();
