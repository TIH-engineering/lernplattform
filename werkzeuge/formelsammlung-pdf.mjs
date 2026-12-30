// Erzeugt aus jeder Seite „…/formelsammlung/“ ein PDF (A4) mit dem installierten Microsoft Edge oder Chrome.
//   1. npm run build
//   2. node werkzeuge/formelsammlung-pdf.mjs          → nur geänderte Seiten
//      node werkzeuge/formelsammlung-pdf.mjs --alle   → alle neu (z. B. nach Änderungen am Aussehen)
// Ablage: public/downloads/formelsammlung/*.pdf (wird mitveröffentlicht) und gleich auch in dist/.
// werkzeuge/formelsammlung-stand.json merkt sich, zu welchem Text jedes PDF gehört; pruefen.mjs meldet veraltete PDFs.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STAND, formelseiten } from './formelsammlung-seiten.mjs';

const WURZEL = fileURLToPath(new URL('../', import.meta.url));
const DIST = join(WURZEL, 'dist');
const ZIELE = [join(WURZEL, 'public/downloads/formelsammlung'), join(DIST, 'downloads/formelsammlung')];
const BROWSER = [
	'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
	'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
	'C:/Program Files/Google/Chrome/Application/chrome.exe',
	'/usr/bin/google-chrome',
].find(existsSync);
if (!BROWSER) throw new Error('Kein Edge oder Chrome gefunden.');

const stand = existsSync(STAND) ? JSON.parse(readFileSync(STAND, 'utf8')) : {};
const alle = process.argv.includes('--alle');
const seiten = formelseiten();
const zuTun = seiten.filter((s) => alle || stand[s.name] !== s.hash || !existsSync(join(ZIELE[0], `${s.name}.pdf`)));
if (!zuTun.length) {
	console.log('Alle PDFs sind aktuell.');
	process.exit(0);
}
for (const z of ZIELE) mkdirSync(z, { recursive: true });

// Kleiner Webserver für dist/, nur auf diesem Rechner erreichbar
const TYP = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const server = createServer((anfrage, antwort) => {
	let p = join(DIST, decodeURIComponent(new URL(anfrage.url, 'http://x').pathname));
	if (!p.startsWith(DIST)) return antwort.writeHead(403).end();
	if (!extname(p)) p = join(p, 'index.html');
	if (!existsSync(p)) return antwort.writeHead(404).end();
	antwort.writeHead(200, { 'Content-Type': TYP[extname(p)] ?? 'application/octet-stream' }).end(readFileSync(p));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}`;

// Browser ohne Fenster starten und über das DevTools-Protokoll steuern
const profil = mkdtempSync(join(tmpdir(), 'formelpdf-'));
const browser = spawn(BROWSER, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profil}`, '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((ok, nein) => {
	let t = '';
	browser.stderr.on('data', (d) => {
		t += d;
		const m = t.match(/ws:\/\/\S+/);
		if (m) ok(m[0]);
	});
	setTimeout(() => nein(new Error('Browser antwortet nicht.')), 20000).unref();
});
const ws = new WebSocket(wsUrl);
await new Promise((ok) => ws.addEventListener('open', ok));
let nr = 0;
const offen = new Map();
const warten = new Map();
ws.addEventListener('message', ({ data }) => {
	const m = JSON.parse(data);
	if (m.id) {
		const { ok, nein } = offen.get(m.id);
		offen.delete(m.id);
		m.error ? nein(new Error(m.error.message)) : ok(m.result);
	} else if (m.method === 'Page.loadEventFired') warten.get(m.sessionId)?.();
});
const sende = (method, params = {}, sessionId) =>
	new Promise((ok, nein) => {
		offen.set(++nr, { ok, nein });
		ws.send(JSON.stringify({ id: nr, method, params, sessionId }));
	});

const rahmen = (inhalt) => `<div style="width:100%;margin:0 15mm;font:8px 'Segoe UI',Arial,sans-serif;color:#555;display:flex;justify-content:space-between">${inhalt}</div>`;

async function drucke({ name, pfad, titel }) {
	const { targetId } = await sende('Target.createTarget', { url: 'about:blank' });
	const { sessionId } = await sende('Target.attachToTarget', { targetId, flatten: true });
	await sende('Page.enable', {}, sessionId);
	await sende('Emulation.setEmulatedMedia', { media: 'print', features: [{ name: 'prefers-color-scheme', value: 'light' }] }, sessionId);
	const geladen = new Promise((ok) => warten.set(sessionId, ok));
	await sende('Page.navigate', { url: `${url}/${pfad}/` }, sessionId);
	await geladen;
	await sende('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => 1)', awaitPromise: true }, sessionId);
	const optionen = {
		paperWidth: 8.27,
		paperHeight: 11.69,
		marginTop: 0.6,
		marginBottom: 0.6,
		marginLeft: 0.6,
		marginRight: 0.6,
		printBackground: true,
		displayHeaderFooter: true,
		headerTemplate: '<span></span>',
		footerTemplate: rahmen(`<span>${titel} · elektronik-lernen.at</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span>`),
	};
	const erzeuge = async (scale) => Buffer.from((await sende('Page.printToPDF', { ...optionen, scale }, sessionId)).data, 'base64');
	const seitenzahl = (p) => p.toString('latin1').match(/\/Type\s*\/Page\b/g).length;
	// Spart eine etwas kleinere Schrift eine ganze Seite, wird sie verwendet
	let pdf = await erzeuge(1);
	const normal = seitenzahl(pdf);
	let groesse = 1;
	for (const scale of normal > 1 ? [0.95, 0.9, 0.86] : []) {
		const kleiner = await erzeuge(scale);
		if (seitenzahl(kleiner) < normal) {
			pdf = kleiner;
			groesse = scale;
			break;
		}
	}
	for (const z of ZIELE) writeFileSync(join(z, `${name}.pdf`), pdf);
	await sende('Target.closeTarget', { targetId });
	console.log(`${name}.pdf  ${seitenzahl(pdf)} Seite(n), Schrift ${groesse * 100} %, ${Math.round(pdf.length / 1024)} kB`);
}

try {
	const schlange = [...zuTun];
	await Promise.all([1, 2, 3, 4].map(async () => {
		while (schlange.length) {
			const s = schlange.shift();
			await drucke(s);
			stand[s.name] = s.hash;
		}
	}));
	const sortiert = Object.fromEntries(seiten.filter((s) => stand[s.name]).map((s) => [s.name, stand[s.name]]).sort());
	writeFileSync(STAND, JSON.stringify(sortiert, null, '\t') + '\n');
} finally {
	const ende = new Promise((ok) => browser.once('exit', ok));
	sende('Browser.close').catch(() => {});
	await ende;
	server.close();
	rmSync(profil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.exit(0);
