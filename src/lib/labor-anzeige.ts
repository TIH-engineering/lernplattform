// Gemeinsame Anzeige-Helfer der interaktiven Labore (FilterLabor, ReglerLabor, ZeigerLabor).
// Es wird nichts gespeichert oder gesendet.
const NS = 'http://www.w3.org/2000/svg';

/** SVG-Element erzeugen */
export function el(name: string, attr: Record<string, string | number>, inhalt?: string) {
	const e = document.createElementNS(NS, name);
	for (const [k, v] of Object.entries(attr)) e.setAttribute(k, String(v));
	if (inhalt !== undefined) e.textContent = inhalt;
	return e;
}

/** Zahl mit Dezimalkomma und echtem Minuszeichen */
export function zahl(z: number, n = 2): string {
	const t = z.toFixed(n);
	return (Number(t) === 0 ? t.replace('-', '') : t).replace('.', ',').replace('-', '−');
}

/** Zahl auf 3 gültige Stellen mit Vorsatz: 0,0125 A → „12,5 mA“ */
export function groesse(z: number, einheit: string): string {
	if (z === 0) return `0\u00a0${einheit}`;
	let stufe = Math.floor(Math.log10(Math.abs(z)) / 3 + 1e-9);
	stufe = Math.max(-4, Math.min(3, stufe));
	let m = z / 1000 ** stufe;
	if (Math.abs(Number(m.toPrecision(3))) >= 1000 && stufe < 3) m = z / 1000 ** ++stufe;
	const p = Number(m.toPrecision(3));
	const vorsatz = ['p', 'n', 'µ', 'm', '', 'k', 'M', 'G'][stufe + 4];
	return `${String(p).replace('.', ',').replace('-', '−')}\u00a0${vorsatz}${einheit}`;
}

/** Punkte für polyline */
export const punkte = (p: [number, number][]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

const runde2 = (z: number) => Number(z.toPrecision(2));

/** Schieberegler (Schieber.astro) mit logarithmischer Teilung, Werte auf 2 gültige Stellen gerundet */
export class Schieber {
	readonly input: HTMLInputElement;
	private ausgabe: HTMLElement;
	private min: number;
	private max: number;
	private einheit: string;
	private _wert: number;

	constructor(wurzel: HTMLElement, name: string, geaendert: () => void) {
		this.input = wurzel.querySelector<HTMLInputElement>(`input[data-schieber="${name}"]`)!;
		this.ausgabe = this.input.closest('.labor-schieber')!.querySelector('output')!;
		this.min = Number(this.input.dataset.min);
		this.max = Number(this.input.dataset.max);
		this.einheit = this.input.dataset.einheit ?? '';
		this._wert = Number(this.input.dataset.start);
		this.wert = this._wert;
		this.input.addEventListener('input', () => {
			this._wert = runde2(this.min * (this.max / this.min) ** (Number(this.input.value) / Number(this.input.max)));
			this.beschrifte();
			geaendert();
		});
	}
	get wert() {
		return this._wert;
	}
	/** setzt auch Zwischenwerte exakt (z. B. die Resonanzfrequenz) */
	set wert(w: number) {
		this._wert = Math.min(this.max, Math.max(this.min, w));
		this.input.value = String(Math.round((Math.log(this._wert / this.min) / Math.log(this.max / this.min)) * Number(this.input.max)));
		this.beschrifte();
	}
	set aktiv(an: boolean) {
		this.input.disabled = !an;
		this.input.closest('.labor-schieber')!.classList.toggle('labor-schieber--aus', !an);
	}
	private beschrifte() {
		const t = this.einheit ? groesse(this._wert, this.einheit) : String(Number(this._wert.toPrecision(3))).replace('.', ',');
		this.ausgabe.textContent = t;
		this.input.setAttribute('aria-valuetext', t);
	}
}

/** Knopfgruppe <div data-gruppe="…"> mit genau einem gedrückten Knopf; liefert eine Funktion für den aktuellen Wert */
export function knopfgruppe(wurzel: HTMLElement, name: string, geaendert: () => void): () => string {
	const gruppe = wurzel.querySelector<HTMLElement>(`[data-gruppe="${name}"]`)!;
	gruppe.addEventListener('click', (e) => {
		const knopf = (e.target as HTMLElement).closest('button');
		if (!knopf) return;
		gruppe.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === knopf)));
		geaendert();
	});
	return () => gruppe.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!.dataset.wert!;
}

/** Achsen und Gitter in eine <g class="l-gitter"> zeichnen */
export function gitter(
	ziel: Element,
	o: {
		rahmen: [number, number, number, number]; // x links, y oben, x rechts, y unten
		x: { pos: number; text?: string }[];
		y: { pos: number; text?: string }[];
		xName: string;
		yName: string;
		null?: number; // y-Lage der Nulllinie
	},
) {
	const [l, ob, r, u] = o.rahmen;
	ziel.replaceChildren();
	for (const { pos, text } of o.x) {
		ziel.append(el('line', { x1: pos, y1: ob, x2: pos, y2: u, class: 'l-hilfslinie' }));
		// letzte Beschriftung am rechten Rand rechtsbündig, sonst wird sie abgeschnitten
		const rand = pos >= r - 1;
		if (text) ziel.append(el('text', { x: rand ? r + 14 : pos, y: u + 20, 'text-anchor': rand ? 'end' : 'middle' }, text));
	}
	for (const { pos, text } of o.y) {
		ziel.append(el('line', { x1: l, y1: pos, x2: r, y2: pos, class: 'l-hilfslinie' }));
		if (text) ziel.append(el('text', { x: l - 8, y: pos + 5, 'text-anchor': 'end' }, text));
	}
	ziel.append(
		el('line', { x1: l, y1: o.null ?? u, x2: r, y2: o.null ?? u }),
		el('line', { x1: l, y1: ob, x2: l, y2: u }),
		el('text', { x: r, y: ob - 8, 'text-anchor': 'end', class: 'l-achse' }, o.xName),
		el('text', { x: l, y: ob - 8, class: 'l-achse' }, o.yName),
	);
}
