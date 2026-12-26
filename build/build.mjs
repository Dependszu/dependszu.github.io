// makes dist/, the folder that visitors get: the same site, with squashed code and without comments.
// Cloudflare runs this after every push ("npm run build"). if anything looks wrong it stops with an error, and there is no dist/ to publish:
// the version that is online stays online.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Script } from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'dist'), TMP = join(ROOT, 'dist.half');
// what visitors get: these files, and these folders with only these kinds of files in them
const FILES = ['index.html', 'robots.txt', 'honor.mp3'], CODE = /^[a-z0-9]+\.(js|css)$/;
const DIRS = { fonts: ['.ttf', '.txt'], img: ['.png', '.jpg', '.webp'], lib: ['.js', '.txt'], models: ['.glb'], music: ['.mp3', '.bin', '.js'], sounds: ['.mp3'] };
// what stays home
const HOME = ['.git', '.gitignore', '.node-version', '.nojekyll', '.wrangler', 'CNAME', 'README.md', 'build', 'dist', 'dist.half', 'node_modules', 'package-lock.json', 'package.json', 'wrangler.jsonc'];
const MAX = 25 * 1024 * 1024;   // Cloudflare takes no bigger file

const stop = (why) => { throw new Error(why); };
const read = (f) => readFileSync(join(ROOT, f), 'utf8'), clean = () => { for (const d of [OUT, TMP]) rmSync(d, { recursive: true, force: true }); };

function list() {
  const got = [], walk = (dir, kinds) => { for (const e of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const f = posix.join(dir, e.name);
    if (e.isDirectory()) walk(f, kinds); else if (kinds.includes(extname(e.name))) got.push(f); else stop(`${f} is a kind of file that doesn't belong in ${dir}/. move it out, or add its ending to DIRS in build/build.mjs`);
  } };
  for (const e of readdirSync(ROOT, { withFileTypes: true })) {
    if (HOME.includes(e.name)) continue;
    if (e.isDirectory() && Object.hasOwn(DIRS, e.name)) walk(e.name, DIRS[e.name]);
    else if (e.isFile() && (FILES.includes(e.name) || CODE.test(e.name))) got.push(e.name);
    else stop(`${e.name} is new. should visitors get it? add it to FILES, DIRS or HOME in build/build.mjs`);
  }
  for (const f of [...FILES, ...Object.keys(DIRS)]) if (!existsSync(join(ROOT, f))) stop(`${f} is missing`);
  return got;
}

// comments out, and the spaces at the start of lines. a line break stays, so words can't stick together
function html(s) {
  if (/<(pre|textarea|style)\b|<script(?![^>]*\bsrc=)/i.test(s)) stop('index.html has a <pre>, <textarea>, <style> or a script inside the page: html() in build/build.mjs can\'t squash those safely');
  return s.replace(/<!--[\s\S]*?-->/g, '').replace(/[ \t]*\r?\n\s*/g, '\n').trim() + '\n';
}

async function squash(esbuild, f, s) {
  const lib = f.startsWith('lib/');
  // names that other files use keep their name: esbuild only renames inside functions, and inside modules (import / export)
  const r = await esbuild.transform(s, { loader: extname(f).slice(1), minify: true, charset: 'utf8', legalComments: lib ? 'inline' : 'none', sourcefile: f, logLevel: 'silent' });
  if (r.warnings.length && !lib) stop(`${f}:${r.warnings[0].location?.line}: ${r.warnings[0].text}`);
  return r.code;
}

function check(files, text) {
  const has = new Set(files), need = (f, by) => { const p = posix.normalize(f.replace(/[?#].*$/, '')); if (!has.has(p)) stop(`${by} asks for ${p}, but that file isn't there`); };
  const page = text['index.html'], from = (re, s, by, dir = '') => { for (const m of s.matchAll(re)) if (!/^(data:|https?:|#|mailto:)/.test(m[1])) need(posix.join(dir, m[1]), by); };
  // every file that something asks for is there
  from(/\s(?:src|href)="([^"]+)"/g, page, 'index.html');
  for (const f of files) {
    const s = text[f]; if (s === undefined) continue;
    if (f.endsWith('.css')) from(/url\("?([^")]+)"?\)/g, s, f, dirname(f));
    if (f.endsWith('.js')) {
      from(/\b(?:from|import)\s*\(?["'](\.[^"']+)["']/g, s, f, dirname(f));
      if (!f.startsWith('lib/')) from(/["'`]((?:img|sounds|music|models|fonts)\/[\w./-]+\.\w+(?:\?v=\d+)?)["'`]/g, s, f);
      if (/sourceMappingURL/.test(s)) stop(`${f} points to a source map`);
    }
    if (!s.trim()) stop(`${f} came out empty`);
  }
  if (page.includes('<!--')) stop('index.html still has a comment');
  // the plain scripts share names with each other. every name made at the start of a line must have survived
  const plain = [...page.matchAll(/<script src="([^"?]+)/g)].map((m) => m[1]); if (plain.length < 2) stop('found no scripts in index.html');
  for (const f of plain) {
    new Script(text[f], { filename: f });
    for (const m of read(f).matchAll(/^(?:async )?(?:const|let|var|function|class) +([\w$]+)/gm)) if (!new RegExp(`(?<![\\w$])${m[1].replace(/\$/g, '\\$')}(?![\\w$])`).test(text[f])) stop(`${f}: the name ${m[1]} got lost`);
  }
  // every song has its sound and its level map
  const songs = new Script(text['music/songs.js'] + ';SONGS').runInNewContext(); if (!songs.length) stop('music/songs.js has no songs');
  for (const t of songs) for (const end of ['mp3', 'bin']) need(`music/${t.id}.${end}`, 'music/songs.js');
  // names the code puts together itself: the photos (LOOK in tape.js), the chess pieces and the sounds
  const part = (f, re, what) => re.exec(read(f))?.[1] ?? stop(`can't find ${what} in ${f}. the check in build/build.mjs must learn its new name`), words = (s) => [...s.matchAll(/'([\w-]+)'/g)].map((m) => m[1]);
  const photos = [...part('tape.js', /^const LOOK = \{([\s\S]*?)^\};/m, 'the list of photos').matchAll(/(?<![\w.])(\d+): *\[/g)].map((m) => `img/collage/${m[1]}.jpg`);
  const pieces = words(part('games3d.js', /^const NAMES = \[(.*?)\]/m, 'the list of chess pieces')).flatMap((n) => [`models/${n}.glb`, `models/black/${n}.glb`]);
  const sounds = words(part('tape.js', /for \(const n of \[(.*?)\]\) fetch\(`sounds\//, 'the list of sounds')).map((n) => `sounds/${n}.mp3`);
  for (const [some, by] of [[photos, 'the photo wall'], [pieces, 'the chess board'], [sounds, 'the sound effects']]) { if (some.length < 4) stop(`${by}: found only ${some.length} files in the code, that can't be right`); for (const f of some) need(f, by); }
  for (const f of ['lib/three/LICENSE.txt', 'fonts/OFL-jacquard24.txt']) if (!has.has(f)) stop(`${f} must go along: it's the license`);
}

try {
  clean();
  const esbuild = await import(process.env.ESBUILD ? pathToFileURL(process.env.ESBUILD).href : 'esbuild').then((m) => m.default ?? m), want = JSON.parse(read('package.json')).devDependencies.esbuild;
  if (esbuild.version !== want) stop(`esbuild is ${esbuild.version}, but package.json says ${want}`);
  const files = list(), text = {}; let before = 0, after = 0, codeBefore = 0, codeAfter = 0;
  for (const f of files) {
    const raw = readFileSync(join(ROOT, f)), kind = extname(f); let out = raw;
    if (kind === '.html') out = Buffer.from(text[f] = html(raw.toString('utf8')));
    else if (kind === '.js' || kind === '.css') out = Buffer.from(text[f] = await squash(esbuild, f, raw.toString('utf8')));
    if (out.length > MAX) stop(`${f} is bigger than 25 MB, Cloudflare won't take it`);
    before += raw.length; after += out.length; if (out !== raw) { codeBefore += raw.length; codeAfter += out.length; }
    mkdirSync(dirname(join(TMP, f)), { recursive: true }); writeFileSync(join(TMP, f), out);
  }
  check(files, text);
  // for Cloudflare, not for visitors: keep the test address out of search engines
  // the test address stays out of search engines. no-transform: Cloudflare may not add its own script (visitor statistics) to the page
  writeFileSync(join(TMP, '_headers'), 'https://:project.:account.workers.dev/*\n  X-Robots-Tag: noindex\n/\n  Cache-Control: public, max-age=0, must-revalidate, no-transform\n');
  // look at the real folder once more: exactly these files, nothing else
  const made = readdirSync(TMP, { recursive: true }).map((f) => join(TMP, f)).filter((f) => statSync(f).isFile()).map((f) => relative(TMP, f).split(sep).join('/')).filter((f) => f !== '_headers').sort();
  if (made.join() !== [...files].sort().join()) stop('dist/ doesn\'t have exactly the files it should have');
  renameSync(TMP, OUT);
  const kb = (n) => `${Math.round(n / 1024)} KB`;
  console.log(`done: ${files.length} files in dist/. code ${kb(codeBefore)} -> ${kb(codeAfter)}, everything ${kb(before)} -> ${kb(after)}`);
} catch (e) {
  clean(); console.error(`\nNOT BUILT: ${e.message}\nnothing was published, the site that is online stays as it is.`); process.exit(1);
}
