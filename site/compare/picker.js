// Fetch one pair on demand. During rapid changes an older response must
// never replace the scene or power selected most recently.
export function picker({buttons, load, select, render}) {
  const notice = document.querySelector('.notice');
  const retry = document.querySelector('#retry');
  const busy = document.querySelector('[aria-busy]');
  let generation = 0;

  async function show(selected) {
    const ticket = ++generation;
    const key = selected.dataset.key;
    for (const b of buttons) b.setAttribute('aria-pressed', String(b === selected));
    busy.setAttribute('aria-busy', 'true');
    notice.hidden = false;
    retry.hidden = true;
    notice.querySelector('span').textContent = 'Loading ' + selected.textContent + '…';
    select(key);
    try {
      const pair = await load(key);
      if (ticket !== generation) return;
      render(pair);
      notice.hidden = true;
    } catch (error) {
      if (ticket !== generation) return;
      console.warn('Comparison unavailable', error);
      notice.querySelector('span').textContent = 'Couldn’t load ' + selected.textContent + '.';
      retry.hidden = false;
      retry.onclick = () => show(selected);
    } finally {
      if (ticket === generation) busy.setAttribute('aria-busy', 'false');
    }
  }
  function fromLink() {
    const key = location.hash.slice(1);
    show(buttons.find(b => b.dataset.key === key) || buttons[0]);
  }
  for (const b of buttons) b.onclick = () => {
    history.replaceState(null, '', '#' + b.dataset.key);
    show(b);
  };
  window.addEventListener('hashchange', fromLink);
  fromLink();
}
