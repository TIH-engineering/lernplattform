// Liste aller Seiten „formelsammlung.mdx“ mit Namen des PDFs und Prüfsumme des Textes.
// Wird von formelsammlung-pdf.mjs und pruefen.mjs verwendet.
import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOCS = fileURLToPath(new URL('../src/content/docs/', import.meta.url));
export const STAND = fileURLToPath(new URL('./formelsammlung-stand.json', import.meta.url));

export const formelseiten = () =>
	globSync('**/formelsammlung.mdx', { cwd: DOCS }).map((f) => {
		const text = readFileSync(join(DOCS, f), 'utf8').replaceAll('\r\n', '\n');
		const pfad = f.split(sep).join('/').replace(/\.mdx$/, '');
		return {
			pfad,
			name: pfad.replace(/\/formelsammlung$/, '').replaceAll('/', '-'),
			titel: text.match(/^title: "?(.*?)"?$/m)[1],
			hash: createHash('sha256').update(text).digest('hex').slice(0, 16),
		};
	});
