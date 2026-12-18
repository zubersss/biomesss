import {scenes} from './captures.js?v=1220';
import {picker} from './picker.js';

const figure = document.querySelector('figure');
const range = document.querySelector('#split');
const modes = [...document.querySelectorAll('.switch button')];
const go = document.querySelector('#go');
let activeScene;
const choices = scenes.map(s => {
  const b = document.createElement('button');
  b.dataset.key = s.id;
  b.textContent = s.name;
  return b;
});
document.querySelector('.choose').append(...choices);

function position(percent) {
  range.value = percent;
  range.setAttribute('aria-valuetext', percent + '% earlier, ' + (100 - percent) + '% updated');
  figure.style.setProperty('--split', percent + '%');
  document.querySelector('.divider').hidden = percent === 0 || percent === 100;
  const split = percent === 0 || percent === 100 ? percent : 50;
  for (const b of modes) b.setAttribute('aria-pressed', String(+b.dataset.percent === split));
  // A full-width comparison can launch the selected rendering mode.
  // Keep the split view and older scenes on their usual game links.
  const target = split === 100 && activeScene.earlier ? activeScene.earlier : activeScene;
  const url = '../' + target.path;
  if (go.getAttribute('href') !== url) {
    go.href = url;
    go.textContent = target.action + ' ↗';
  }
}
range.oninput = () => position(+range.value);
for (const b of modes) b.onclick = () => position(+b.dataset.percent);

picker({
  buttons: choices,
  select(key) {
    const s = scenes.find(s => s.id === key);
    // Deep links should reveal the matching button without moving the page.
    const list=document.querySelector('.choose');
    const selected=list.querySelector('[aria-pressed=true]').getBoundingClientRect();
    const box=list.getBoundingClientRect();
    if(selected.top<box.top || selected.bottom>box.bottom)
      list.scrollTop+=selected.top-box.top-(box.height-selected.height)/2;
    figure.style.aspectRatio = s.w + ' / ' + s.h;
    modes[0].textContent = s.labels[0];
    modes[2].textContent = s.labels[1];
    document.querySelector('.note').textContent = s.desc;
    activeScene = s;
    position(50);
  },
  load(key) {
    const s = scenes.find(s => s.id === key);
    return Promise.all(['a','b'].map(async (side,i) => {
      const im = new Image();
      const image = side === 'a' && s.earlier?.shot || s.id + '-' + side;
      im.src = 'shots/' + image + '.webp';
      im.alt = s.name + ' · ' + s.labels[i];
      await im.decode();
      if (im.naturalWidth !== s.w || im.naturalHeight !== s.h) throw Error('Mismatched image size');
      return im;
    }));
  },
  render(images) {
    document.querySelector('.layers').replaceChildren(...images);
  },
});
