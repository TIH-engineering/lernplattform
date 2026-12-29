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

/** Schieberegler (Schieber.astro): logarithmisch mit 2 gültigen Stellen oder gleichmäßig mit fester Schrittweite */
export class Schieber {
	readonly input: HTMLInputElement;
	private ausgabe: HTMLElement;
	private min: number;
	private max: number;
	private einheit: string;
	private schritt: number;
	private _wert: number;

	constructor(wurzel: HTMLElement, name: string, geaendert: () => void) {
		this.input = wurzel.querySelector<HTMLInputElement>(`input[data-schieber="${name}"]`)!;
		this.ausgabe = this.input.closest('.labor-schieber')!.querySelector('output')!;
		this.min = Number(this.input.dataset.min);
		this.max = Number(this.input.dataset.max);
		this.einheit = this.input.dataset.einheit ?? '';
		this.schritt = Number(this.input.dataset.schritt ?? 0);
		this._wert = Number(this.input.dataset.start);
		this.wert = this._wert;
		this.input.addEventListener('input', () => {
			const p = Number(this.input.value);
			this._wert = this.schritt
				? Number((this.min + p * this.schritt).toFixed(6))
				: runde2(this.min * (this.max / this.min) ** (p / Number(this.input.max)));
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
		const p = this.schritt
			? (this._wert - this.min) / this.schritt
			: (Math.log(this._wert / this.min) / Math.log(this.max / this.min)) * Number(this.input.max);
		this.input.value = String(Math.round(p));
		this.beschrifte();
	}
	set aktiv(an: boolean) {
		this.input.disabled = !an;
		this.input.closest('.labor-schieber')!.classList.toggle('labor-schieber--aus', !an);
	}
	private beschrifte() {
		const stellen = (String(this.schritt).split('.')[1] ?? '').length;
		const t = this.schritt
			? zahl(this._wert, stellen) + (this.einheit === '°' ? '°' : this.einheit ? '\u00a0' + this.einheit : '')
			: this.einheit ? groesse(this._wert, this.einheit) : String(Number(this._wert.toPrecision(3))).replace('.', ',');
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

/** kleinste „schöne“ Zahl (1, 2, 5 · 10ⁿ), die mindestens so groß ist wie z */
export function schoen(z: number): number {
	const p = 10 ** Math.floor(Math.log10(z));
	return ([1, 2, 5, 10].find((m) => m * p >= z * (1 - 1e-9)) ?? 10) * p;
}

/** schöne Teilstriche zwischen a und b, höchstens etwa n Abschnitte */
export function teile(a: number, b: number, n = 5): number[] {
	const s = schoen((b - a) / n);
	const r: number[] = [];
	for (let k = Math.ceil(a / s - 1e-9); k * s <= b + 1e-9 * s; k++) r.push(k * s);
	return r;
}

/** Diagramm aus LaborDiagramm.astro mit linearen Achsen */
export class Diagramm {
	readonly svg: SVGSVGElement;
	readonly links: number;
	readonly rechts: number;
	readonly oben = 30;
	readonly unten: number;
	private bx: [number, number] = [0, 1];
	private by: [number, number] = [0, 1];

	constructor(wurzel: HTMLElement, name: string) {
		this.svg = wurzel.querySelector<SVGSVGElement>(`[data-svg="${name}"]`)!;
		const { width, height } = this.svg.viewBox.baseVal;
		this.links = Number(this.svg.dataset.links);
		this.rechts = width - 16;
		this.unten = height - 32;
	}
	X = (v: number) => this.links + ((v - this.bx[0]) / (this.bx[1] - this.bx[0])) * (this.rechts - this.links);
	/** Werte weit außerhalb werden begrenzt; abgeschnitten wird am Rand durch clipPath */
	Y = (v: number) => {
		const p = (v - this.by[0]) / (this.by[1] - this.by[0]);
		return this.unten - Math.max(-20, Math.min(21, p)) * (this.unten - this.oben);
	};
	achsen(o: { x: [number, number]; y: [number, number]; xName: string; yName: string; xTeile?: { wert: number; text: string }[]; yTeile?: number[] }) {
		this.bx = o.x;
		this.by = o.y;
		const text = (v: number, alle: number[]) => {
			const s = alle.length > 1 ? Math.abs(alle[1] - alle[0]) : 1;
			return zahl(v, Math.max(0, Math.min(4, -Math.floor(Math.log10(s) + 1e-9))));
		};
		const xt = teile(...o.x, 6);
		const yt = o.yTeile ?? teile(...o.y, this.unten - this.oben > 150 ? 5 : 4);
		gitter(this.svg.querySelector('.l-gitter')!, {
			rahmen: [this.links, this.oben, this.rechts, this.unten],
			x: o.xTeile ? o.xTeile.map((t) => ({ pos: this.X(t.wert), text: t.text })) : xt.map((v) => ({ pos: this.X(v), text: text(v, xt) })),
			y: yt.map((v) => ({ pos: this.Y(v), text: text(v, yt) })),
			xName: o.xName,
			yName: o.yName,
			null: o.y[0] < 0 && o.y[1] > 0 ? this.Y(0) : undefined,
		});
	}
	kurve(name: string, p: [number, number][]) {
		this.svg.querySelector(`[data-kurve="${name}"]`)!.setAttribute('points', punkte(p.map(([x, y]) => [this.X(x), this.Y(y)])));
	}
	/** Funktion über dem ganzen x-Bereich zeichnen */
	funktion(name: string, fkt: (x: number) => number, n = 500) {
		const [a, b] = this.bx;
		this.kurve(name, Array.from({ length: n + 1 }, (_, k) => [a + ((b - a) * k) / n, fkt(a + ((b - a) * k) / n)]));
	}
	marken(...e: Element[]) {
		this.svg.querySelector('.l-marke')!.replaceChildren(...e);
	}
	punkt = (x: number, y: number, r = 6) => el('circle', { cx: this.X(x), cy: this.Y(y), r });
	senkrecht = (x: number, klasse = 'l-f0') => el('line', { x1: this.X(x), x2: this.X(x), y1: this.oben, y2: this.unten, class: klasse });
	waagrecht = (y: number, klasse = 'l-f0') => el('line', { x1: this.links, x2: this.rechts, y1: this.Y(y), y2: this.Y(y), class: klasse });
	set beschreibung(t: string) {
		this.svg.setAttribute('aria-label', ohneTiefstellung(t));
	}
}

const ohneTiefstellung = (t: string) => t.replace(/_\{?([^\s{}]+)\}?/g, '$1');

/** Text mit Tiefstellungen: „U_{2} und I_L“ → U₂ und I_L als <sub> (nur für eigene, feste Texte) */
export function setzeText(ziel: Element, t: string) {
	ziel.replaceChildren(
		...t.split(/(_\{[^}]+\})/).map((s) => {
			if (!s.startsWith('_{')) return document.createTextNode(s);
			const sub = document.createElement('sub');
			sub.textContent = s.slice(2, -1);
			return sub;
		}),
	);
}

/** Kennwerte unter den Diagrammen und Erklärtext (Tiefstellung mit _{…}) */
export function ausgeben(fig: HTMLElement, werte: [string, string][], text: string) {
	fig.querySelector('[data-werte]')!.replaceChildren(
		...werte.map(([name, wert]) => {
			const div = document.createElement('div');
			const dt = document.createElement('dt');
			const dd = document.createElement('dd');
			setzeText(dt, name);
			dd.textContent = wert;
			div.append(dt, dd);
			return div;
		}),
	);
	setzeText(fig.querySelector('[data-info]')!, text);
}

/** Labor einrichten: für jedes passende Element auf der Seite einmal aufrufen */
export const starte = (name: string, einrichten: (fig: HTMLElement) => void) =>
	document.querySelectorAll<HTMLElement>(`[data-labor="${name}"]`).forEach(einrichten);
