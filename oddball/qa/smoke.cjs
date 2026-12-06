/*
 * End-to-end click-through for Oddball.
 *
 *   npm run build && npx next start -p 3100
 *   BANK=/path/to/bank.json node qa/smoke.cjs
 *
 * BANK is a JSON dump of the question bank ({ bank: { [prompt]: { byTier } } }),
 * used to type correct answers. Screenshots go to qa/screenshots/ (git-ignored).
 */
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');

const BASE = process.env.BASE_URL ?? 'http://localhost:3100';
const { bank } = JSON.parse(fs.readFileSync(process.env.BANK, 'utf8'));
const PROMPTS = Object.keys(bank).sort((a, b) => b.length - a.length);
const SHOTS = path.join(__dirname, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const problems = [];
const log = (...a) => console.log('·', ...a);

let expect404 = false;

function watch(page, label) {
  page.on('console', (m) => {
    if (expect404 && m.text().includes('404')) return;
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${label}] console.${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`[${label}] pageerror: ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().includes('/nope') && !r.url().includes('/archive/abc'))
      problems.push(`[${label}] HTTP ${r.status()} ${r.url()}`);
  });
}

async function shot(page, name) {
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

function expect(cond, msg) {
  if (!cond) {
    problems.push(`ASSERT: ${msg}`);
    console.log('  ✗', msg);
  } else console.log('  ✓', msg);
}

async function currentPrompt(page) {
  const text = await page.locator('main').innerText();
  return PROMPTS.find((p) => text.includes(p));
}

function answerFor(prompt, tier, used = new Set()) {
  const entry = bank[prompt];
  const order = [tier, 'oddball', 'obscure', 'offbeat', 'obvious'];
  for (const t of order) {
    const a = entry.byTier[t].find((x) => !used.has(x));
    if (a) return a;
  }
  throw new Error(`No answer for ${prompt}`);
}

async function playRunner(page, { count, tiers, label, wrongFirst = true }) {
  for (let i = 0; i < count; i++) {
    const input = page.locator('#answer');
    await input.waitFor({ state: 'visible' });
    const prompt = await currentPrompt(page);
    expect(!!prompt, `${label} prompt ${i + 1} recognised (${prompt})`);
    if (wrongFirst && i === 0) {
      await input.fill('zzqxv');
      await input.press('Enter');
      await page.getByText(/isn.t on the board|not on the board|doesn.t fit|Not quite/i).first().waitFor({ timeout: 4000 }).catch(() => {
        problems.push(`${label}: no feedback for a wrong answer`);
      });
    }
    await input.fill(answerFor(prompt, tiers[i % tiers.length]));
    await input.press('Enter');
    const next = page.getByRole('button', { name: /Next prompt|See results/ });
    await next.waitFor({ timeout: 5000 });
    if (i === 0) await shot(page, `${label}-reveal`);
    await next.click();
  }
}

(async () => {
  const browser = await chromium.launch();

  /* ---------------------------- desktop ---------------------------- */
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const page = await ctx.newPage();
  watch(page, 'desktop');

  log('Home + onboarding');
  await page.goto(BASE + '/');
  const welcome = page.getByRole('dialog', { name: 'Welcome to Oddball' });
  await welcome.waitFor();
  await shot(page, 'd-home-onboarding');
  await page.keyboard.press('Escape');
  await welcome.waitFor({ state: 'hidden' });
  expect(true, 'onboarding closes with Escape');
  await page.reload();
  await page.waitForTimeout(600);
  expect(!(await page.getByRole('dialog').isVisible().catch(() => false)), 'onboarding stays dismissed after reload');

  log('Warm-up');
  const warm = page.locator('#warmup-input');
  await warm.fill('egypt');
  await warm.press('Enter');
  expect(await page.getByText('Egypt', { exact: true }).first().isVisible(), 'warm-up accepts Egypt');
  await warm.fill('comoros');
  await warm.press('Enter');
  await page.waitForTimeout(300);
  expect((await page.locator('#warmup-feedback').innerText()).includes('Oddball'), 'Comoros is an Oddball');
  await warm.fill('Burkna Faso');
  await warm.press('Enter');
  await page.waitForTimeout(800);
  let fb = await page.locator('#warmup-feedback').innerText();
  expect(fb.includes('spelling forgiven'), `typo forgiven (${fb.replace(/\s+/g, ' ')})`);
  await warm.fill('atlantis');
  await warm.press('Enter');
  await page.waitForTimeout(800);
  fb = await page.locator('#warmup-feedback').innerText();
  expect(fb.includes('board'), `invalid answer explained (${fb.replace(/\s+/g, ' ')})`);
  await shot(page, 'd-home');
  await page.getByRole('button', { name: 'Reset' }).click();

  log('Daily');
  await page.getByRole('link', { name: 'Play today' }).first().click();
  await page.waitForURL('**/daily');
  await page.getByRole('button', { name: /Start set #/ }).click();
  await playRunner(page, { count: 6, tiers: ['oddball', 'obscure', 'offbeat', 'obvious'], label: 'daily' });
  await page.getByText(/Daily set #\d+ ·/).waitFor();
  await shot(page, 'd-daily-results');
  await page.getByRole('button', { name: 'Share results' }).click();
  await page.getByRole('button', { name: 'Copied' }).waitFor({ timeout: 4000 }).catch(() => problems.push('share did not confirm'));
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  expect(/Oddball #\d+ · \d+\/600/.test(clip), `share text copied (${clip.split('\n')[0]})`);
  await page.reload();
  await page.getByText(/Next set in/).waitFor();
  expect(true, 'daily result persists after reload');

  log('Free play: settings, pause, quit, full game');
  await page.goto(BASE + '/play');
  await page.getByRole('radio', { name: /^Science/ }).click();
  await page.getByRole('radiogroup', { name: 'Number of prompts' }).getByRole('radio', { name: '5', exact: true }).click();
  await page.getByRole('button', { name: /^Start/ }).click();
  await page.locator('#answer').waitFor();
  const pauseBtn = page.getByRole('button', { name: 'Pause' });
  if (await pauseBtn.isVisible()) {
    await pauseBtn.click();
    await page.getByText('Paused').first().waitFor();
    await shot(page, 'd-free-paused');
    await page.getByRole('button', { name: 'Resume' }).first().click();
    expect(true, 'pause and resume');
  } else problems.push('free play: no pause button');
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.getByRole('dialog', { name: 'Quit this game?' }).getByRole('button', { name: 'Quit game' }).click();
  await page.getByRole('button', { name: /^Start/ }).waitFor();
  expect(true, 'quit returns to setup');
  await page.getByRole('button', { name: /^Start/ }).click();
  await playRunner(page, { count: 5, tiers: ['obvious', 'oddball'], label: 'free', wrongFirst: false });
  await page.getByRole('button', { name: 'Play again' }).waitFor();
  await shot(page, 'd-free-results');

  log('Party');
  await page.goto(BASE + '/party');
  await page.locator('#player-0').fill('Ana');
  await page.locator('#player-1').fill('Ana');
  await page.getByRole('button', { name: 'Add player' }).click();
  await page.locator('#player-2').fill('Cy');
  await page.getByRole('button', { name: 'Start the party' }).click();
  await page.waitForTimeout(300);
  expect(await page.getByText(/different name/i).first().isVisible().catch(() => false), 'duplicate names rejected');
  await page.locator('#player-1').fill('Ben');
  const roundsGroup = page.getByRole('radiogroup', { name: /Rounds/i });
  if (await roundsGroup.count()) await roundsGroup.getByRole('radio', { name: '3', exact: true }).click();
  await shot(page, 'd-party-setup');
  await page.getByRole('button', { name: 'Start the party' }).click();
  for (let round = 0; round < 3; round++) {
    await page.getByRole('button', { name: /^Pass to/ }).click();
    const prompt = await currentPrompt(page);
    const shared = answerFor(prompt, 'obvious');
    for (let p = 0; p < 3; p++) {
      await page.getByRole('button', { name: /show me/ }).click();
      const input = page.getByPlaceholder('Type your secret answer…');
      await input.waitFor();
      const ans = p < 2 ? shared : answerFor(prompt, 'oddball', new Set([shared]));
      await input.fill(ans);
      await input.press('Enter');
    }
    await page.getByRole('button', { name: /Next round|Final standings/ }).waitFor();
    if (round === 0) {
      expect(await page.getByText(/clash/i).first().isVisible(), 'clash shown for matching answers');
      await shot(page, 'd-party-reveal');
    }
    await page.getByRole('button', { name: /Next round|Final standings/ }).click();
  }
  await page.getByRole('button', { name: 'Rematch' }).waitFor();
  await shot(page, 'd-party-final');
  await page.getByRole('button', { name: 'New party' }).click();
  await page.getByText('Recent parties').waitFor();
  expect(true, 'party saved to recent parties');

  log('Archive');
  await page.goto(BASE + '/archive');
  await shot(page, 'd-archive');
  const cards = page.locator('a[href^="/archive/"]');
  expect((await cards.count()) > 10, `archive lists sets (${await cards.count()})`);
  await page.goto(BASE + '/archive/12');
  await page.getByRole('button', { name: 'Start set #12' }).click();
  await playRunner(page, { count: 6, tiers: ['offbeat'], label: 'archive', wrongFirst: false });
  await page.getByText(/#12/).first().waitFor();
  await shot(page, 'd-archive-results');
  await page.goto(BASE + '/archive/9999');
  expect(await page.getByText(/not out yet/i).first().waitFor({ timeout: 5000 }).then(() => true, () => false), 'future set is locked');

  log('Collection');
  await page.goto(BASE + '/collection');
  await shot(page, 'd-collection');
  await page.getByRole('button', { name: 'Show unfound' }).click();
  await page.getByRole('button', { name: 'Show them' }).click();
  await page.locator('#collection-search').fill('africa');
  await page.waitForTimeout(300);
  await page.locator('main li button[aria-expanded]').first().click();
  await page.getByRole('button', { name: 'Practise' }).first().click();
  await page.waitForURL('**/play');
  await page.locator('#answer').waitFor();
  expect(true, 'practise opens a one-prompt game');
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Quit game' }).click();

  log('Stats');
  await page.goto(BASE + '/stats');
  await page.getByText('Answer tiers').waitFor();
  await page.locator('ol li span[tabindex="0"], ol li button').last().hover();
  await page.waitForTimeout(250);
  expect(await page.getByRole('tooltip').first().isVisible(), 'column tooltip on hover');
  await shot(page, 'd-stats');
  await page.getByRole('radiogroup', { name: 'Answer tiers view' }).getByRole('radio', { name: 'Table' }).click();
  expect(await page.getByRole('table').first().isVisible(), 'table view toggles');
  await page.locator('main li > button[aria-expanded]').first().click();

  log('Settings');
  await page.goto(BASE + '/settings');
  await page.getByRole('radio', { name: 'Dark' }).click();
  expect(await page.evaluate(() => document.documentElement.classList.contains('dark')), 'dark theme applied');
  await shot(page, 'd-settings-dark');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
  const backup = path.join(SHOTS, 'backup.json');
  await download.saveAs(backup);
  expect(JSON.parse(fs.readFileSync(backup, 'utf8')).app === 'oddball', 'backup downloaded');
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  await page.getByRole('button', { name: 'Erase everything' }).click();
  await page.goto(BASE + '/stats');
  expect(await page.getByText('Nothing to count yet').isVisible(), 'erase clears stats');
  await page.goto(BASE + '/settings');
  await page.locator('input[type=file]').setInputFiles(backup);
  await page.getByRole('dialog', { name: 'Restore this backup?' }).waitFor();
  await page.getByRole('button', { name: 'Restore' }).click();
  await page.goto(BASE + '/stats');
  await page.getByText('Answer tiers').waitFor();
  expect(true, 'backup restores stats');
  fs.writeFileSync(path.join(SHOTS, 'bad.json'), '{"nope":1}');
  await page.goto(BASE + '/settings');
  await page.locator('input[type=file]').setInputFiles(path.join(SHOTS, 'bad.json'));
  await page.getByText(/isn.t an Oddball backup/).waitFor();
  expect(true, 'bad backup rejected');
  await page.goto(BASE + '/');
  await shot(page, 'd-home-dark');
  await page.goto(BASE + '/how-to-play');
  await shot(page, 'd-how-to-play');
  expect404 = true;
  await page.goto(BASE + '/nope');
  expect(await page.getByText('That’s a bit too obscure').isVisible(), '404 page');
  await page.goto(BASE + '/archive/abc');
  expect(await page.getByText('That’s a bit too obscure').isVisible(), 'bad archive id is 404');
  expect404 = false;

  /* ---------------------------- phone ---------------------------- */
  const phone = await browser.newContext({ ...devices['iPhone 13'] });
  const m = await phone.newPage();
  watch(m, 'phone');
  await m.goto(BASE + '/');
  await m.getByRole('button', { name: 'Look around first' }).click();
  for (const route of ['/', '/daily', '/play', '/party', '/archive', '/collection', '/stats', '/settings', '/how-to-play']) {
    await m.goto(BASE + route);
    await m.waitForTimeout(500);
    const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow <= 0, `phone ${route} has no horizontal overflow (${overflow}px)`);
    await shot(m, `m${route.replace(/\//g, '-') || '-home'}`);
  }
  await m.getByRole('button', { name: 'Open menu' }).click();
  await m.getByRole('navigation', { name: 'Mobile' }).getByRole('link', { name: 'Daily' }).click();
  await m.waitForURL('**/daily');
  expect(true, 'mobile menu navigates');
  await m.getByRole('button', { name: /Start set #/ }).click();
  await m.locator('#answer').waitFor();
  await shot(m, 'm-daily-playing');

  await browser.close();

  console.log('\n' + (problems.length ? `${problems.length} problem(s):\n- ${problems.join('\n- ')}` : 'No problems found.'));
  process.exit(problems.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  console.log(problems.join('\n'));
  process.exit(2);
});
