// Runs with Playwright and installed Chrome. Serve just the local controls
// and encounters through a route so the GPU and world never start.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {DELAY} from '../../src/game/arcana.js';
import {SPELLS} from '../../src/ui/spellbook.js';

assert.deepEqual(SPELLS.map(s=>s.key).sort(),Object.keys(DELAY).sort());
const root = new URL('../../',import.meta.url);
const html = (await readFile(new URL('site/index.html',root),'utf8'))
  .replace('<script type="module" src="%GAME_JS%"></script>','');
const browser = await chromium.launch({channel:'chrome',headless:true});
try {
  for (const [width,height] of [[749,298],[823,384],[1366,768],[320,640]]) {
    const page = await browser.newPage({viewport:{width,height},hasTouch:width<900});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror',error => errors.push(error));
    await page.route('**/*', route => {
      const path = new URL(route.request().url()).pathname;
      if (path==='/') return route.fulfill({body:html,contentType:'text/html'});
      if (path==='/arcana.css') return route.fulfill({path:fileURLToPath(new URL('site/arcana.css',root))});
      if (/^\/src\/[\w/-]+\.js$/.test(path)) return route.fulfill({path:fileURLToPath(new URL('.'+path,root))});
      return route.fulfill({status:404});
    });
    await page.goto('http://arcana.test/?dawn=1&fs=0');
    await page.evaluate(async()=>{
      const [{ArcanaUI},{TouchControls},{Shell},{Encounters}] = await Promise.all([
        import('/src/ui/arcana.js'),import('/src/ui/touch.js'),import('/src/ui/shell.js'),import('/src/game/encounters.js')
      ]);
      const shell=new Shell();
      shell.hideStart(); shell.inGame(true);
      shell.onMenu=act=>{ window.paused=act==='pause'; };
      const touch = new TouchControls(document.getElementById('touch'));
      const encounters = new Encounters();
      const sound={enabled:true,mix:{},setMix(group,value){this.mix[group]=value;}};
      const ui = window.ui = new ArcanaUI({touch,shell,encounters,sound,
        onStart:i=>encounters.start('prairie',i,{x:100,y:0,z:100},{solidAt:()=>0}),onWithdraw:()=>encounters.reset()});
      ui.enter('prairie'); ui.update();
    });
    const click = sel => width<900 ? page.tap(sel) : page.click(sel);
    if (width<height) {
      // The game asks players to rotate. Open an existing dialog as if
      // the phone rotated while a player was equipping a spell.
      assert.ok(await page.isVisible('#rotate'));
      await page.evaluate(()=>window.ui.open());
    } else await click('#spellBtn');
    for(const tab of ['spells','powers','bosses','mix']) {
      await click('[data-page="'+tab+'"]');
      const [x,y] = await page.evaluate(()=>{
        const d=window.ui.sheet;
        return [d.scrollWidth-d.clientWidth,d.scrollHeight-d.clientHeight];
      });
      console.log(width,height,tab,'overflow',x,y);
      assert.ok(x<=1 && y<=1);
    }
    await page.locator('[name="nature"]').press('Home');
    assert.equal(await page.evaluate(()=>ui.sound.mix.nature),0);
    await click('[data-page="spells"]');
    await click('[data-spell="keep"]');
    assert.equal(await page.evaluate(()=>ui.touch.spell),'keep');
    if(width<height) await page.setViewportSize({width:640,height:320});
    await page.keyboard.press('q'); await page.keyboard.press('1');
    assert.equal(await page.evaluate(()=>ui.touch.spell),'guard');
    await page.keyboard.press('1');
    assert.equal(await page.evaluate(()=>ui.touch.spell),'');
    await click('#bossBtn'); await click('[data-boss="1"]');
    await page.evaluate(()=>ui.update());
    assert.equal(await page.innerText('.ac-battle strong'),'Briarhart');
    await page.evaluate(()=>{
      ui.fight.boss.hp*=.5; ui.fight.playerHp=35;
      ui.fight.warning.active=true; ui.fight.warning.name='Antler rush'; ui.update();
    });
    assert.equal(await page.innerText('.ac-danger'),'Antler rush');
    assert.deepEqual(await page.locator('.ac-value').allTextContents(),['50%','35%']);
    await click('#bossBtn'); await click('[data-do="leave"]');
    assert.equal(await page.evaluate(()=>ui.fight.status),'idle');
    await page.evaluate(()=>ui.update());
    await click('#bossBtn'); await click('[data-boss="2"]');
    for (const status of ['lost','won']) {
      await page.evaluate(status=>{ui.update(); ui.fight.status=status; ui.fight.active=false; ui.update();},status);
      assert.equal(await page.textContent('.ac-kicker'),status==='won'?'Victory':'Defeat');
      await click(status==='lost'?'[data-do="retry"]':'[data-do="leave"]');
    }
    assert.ok(await page.evaluate(()=>ui.wins.has('eclipse') && ui.touch.enabled && !window.paused));
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); }
