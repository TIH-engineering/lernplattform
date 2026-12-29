// Rechenkern der interaktiven Labore (FilterLabor, ReglerLabor, ZeigerLabor).
// Nur Formeln, keine Anzeige – dadurch ohne Browser prüfbar: node werkzeuge/labor-test.mjs
// Größen in SI-Einheiten (Ω, H, F, Hz, s), Winkel in Grad.

const GRAD = 180 / Math.PI;

/* ---------- Filter ---------- */

/**
 * Übertragungsfunktion H(jω) der fünf Filterarten bei normierter Frequenz x = f/f0.
 * 1. Ordnung: f0 = Grenzfrequenz; 2. Ordnung: f0 = Kennfrequenz, q = Güte.
 * @param {'tp1'|'hp1'|'tp2'|'hp2'|'bp2'} art
 * @param {number} x
 * @param {number} q
 * @returns {{ betrag: number, db: number, phase: number }} Phase stetig (Tiefpass 0 … −180°, Hochpass 180 … 0°)
 */
export function filter(art, x, q) {
	let betrag, phase;
	if (art === 'tp1' || art === 'hp1') {
		const nenner = Math.sqrt(1 + x * x);
		const phi = -Math.atan(x) * GRAD;
		betrag = (art === 'tp1' ? 1 : x) / nenner;
		phase = art === 'tp1' ? phi : 90 + phi;
	} else {
		// Nenner (normiert): 1 − x² + j·x/Q
		const re = 1 - x * x;
		const im = x / q;
		const nenner = Math.hypot(re, im);
		const phi = -Math.atan2(im, re) * GRAD; // 0 … −180°
		if (art === 'tp2') [betrag, phase] = [1 / nenner, phi];
		else if (art === 'hp2') [betrag, phase] = [(x * x) / nenner, 180 + phi];
		else [betrag, phase] = [x / q / nenner, 90 + phi];
	}
	return { betrag, db: 20 * Math.log10(betrag), phase };
}

/** Überhöhung eines Tief-/Hochpasses 2. Ordnung: Höhe in dB und Lage x = f/f0 (null, wenn Q ≤ 0,707) */
export function ueberhoehung(art, q) {
	if ((art !== 'tp2' && art !== 'hp2') || q <= Math.SQRT1_2) return null;
	const xr = Math.sqrt(1 - 1 / (2 * q * q));
	const x = art === 'tp2' ? xr : 1 / xr;
	return { x, db: filter(art, x, q).db };
}

/* ---------- R, L und C an Wechselspannung ---------- */

/**
 * Reihen- oder Parallelschaltung von R, L und C an der Spannung U (Effektivwert).
 * Reihe:    ur, ul, uc sind die Teilspannungen, i der gemeinsame Strom.
 * Parallel: ir, il, ic sind die Zweigströme, u die gemeinsame Spannung.
 * phi = Winkel der Spannung gegen den Strom (positiv: induktiv, Strom eilt nach).
 */
export function rlc(schaltung, { R, L, C, f, U }) {
	const w = 2 * Math.PI * f;
	const xl = w * L;
	const xc = 1 / (w * C);
	const f0 = 1 / (2 * Math.PI * Math.sqrt(L * C));
	const z0 = Math.sqrt(L / C);
	if (schaltung === 'reihe') {
		const x = xl - xc;
		const z = Math.hypot(R, x);
		const i = U / z;
		return { xl, xc, f0, z, i, phi: Math.atan2(x, R) * GRAD, q: z0 / R, r: i * R, l: i * xl, c: i * xc, gesamt: U };
	}
	const [r, l, c] = [U / R, U / xl, U / xc];
	const i = Math.hypot(r, c - l);
	return { xl, xc, f0, z: U / i, i, phi: Math.atan2(l - c, r) * GRAD, q: R / z0, r, l, c, gesamt: i };
}

/* ---------- Regelkreis ---------- */

/** Strecken: ks = Verstärkung, t1 (bzw. Integrator), t2 = Zeitkonstanten in s, tt = Totzeit in s */
export const strecken = {
	pt2: { ks: 2, t1: 2, t2: 0.5, tt: 0, integral: false },
	totzeit: { ks: 2, t1: 2, t2: 0.5, tt: 0.5, integral: false },
	integral: { ks: 1, t1: 1, t2: 0.5, tt: 0, integral: true },
};

/** Der D-Anteil wird wie in der Praxis mit einem Tiefpass Tv/10 geglättet. */
const FILTER_D = 10;

/** offener Kreis G0(jω): Betrag und stetige Phase in Grad (tn = null: kein I-Anteil, tv = 0: kein D-Anteil) */
export function offenerKreis({ kp, tn, tv }, s, w) {
	const td = tv / FILTER_D;
	// Klammer des Reglers: 1 + 1/(jωTn) + jωTv/(1 + jωTd)
	const n = 1 + (w * td) ** 2;
	const re = 1 + (w * w * tv * td) / n;
	const im = (tn ? -1 / (w * tn) : 0) + (w * tv) / n;
	let betrag = kp * Math.hypot(re, im) * s.ks;
	let phase = Math.atan2(im, re) * GRAD;
	if (s.integral) {
		betrag /= w * s.t1;
		phase -= 90;
	} else {
		betrag /= Math.hypot(1, w * s.t1);
		phase -= Math.atan(w * s.t1) * GRAD;
	}
	betrag /= Math.hypot(1, w * s.t2);
	phase -= (Math.atan(w * s.t2) + w * s.tt) * GRAD;
	return { betrag, phase };
}

/**
 * Durchtrittsfrequenz (1/s) und Phasenreserve (°). null, wenn |G0| nie 1 erreicht.
 * Bei mehreren Durchtritten zählt die kleinste Phasenreserve.
 */
export function phasenreserve(regler, s) {
	let ergebnis = null;
	const schritte = 4000;
	const wBei = (k) => 10 ** (-4 + (8 * k) / schritte);
	let alt = offenerKreis(regler, s, wBei(0)).betrag;
	for (let k = 1; k <= schritte; k++) {
		const neu = offenerKreis(regler, s, wBei(k)).betrag;
		if ((alt - 1) * (neu - 1) <= 0 && alt !== neu) {
			let [a, b] = [wBei(k - 1), wBei(k)];
			for (let i = 0; i < 40; i++) {
				const m = Math.sqrt(a * b);
				if ((offenerKreis(regler, s, m).betrag - 1) * (alt - 1) > 0) a = m;
				else b = m;
			}
			const w = Math.sqrt(a * b);
			const reserve = 180 + offenerKreis(regler, s, w).phase;
			if (!ergebnis || reserve < ergebnis.reserve) ergebnis = { w, reserve };
		}
		alt = neu;
	}
	return ergebnis;
}

/** Endwert nach dem Sollwertsprung auf 1 (ohne Störung), falls der Kreis stabil ist */
export function endwert({ kp, tn }, s) {
	if (tn || s.integral) return 1;
	return (kp * s.ks) / (1 + kp * s.ks);
}

/**
 * Zeitverlauf: Sollwertsprung 0 → 1 bei t = 0, Störung z am Eingang der Strecke ab tStoer.
 * Verzögerungen werden je Schritt exakt gerechnet (konstanter Eingang während dt).
 * grenze: null oder [min, max] der Stellgröße; antiWindup hält den I-Anteil an, solange begrenzt wird.
 * Der D-Anteil wirkt nur auf den Istwert (kein Stoß beim Sollwertsprung).
 * @returns {{ dt: number, y: Float64Array, u: Float64Array }}
 */
export function simuliere({ kp, tn, tv }, s, { grenze = null, antiWindup = false, z = 0, tStoer = Infinity, dauer = 30, dt = 0.0025 } = {}) {
	const n = Math.round(dauer / dt);
	const y = new Float64Array(n + 1);
	const u = new Float64Array(n + 1);
	const verzug = Math.round(s.tt / dt);
	const a1 = 1 - Math.exp(-dt / s.t1);
	const a2 = 1 - Math.exp(-dt / s.t2);
	const td = tv / FILTER_D;
	const ad = td > 0 ? 1 - Math.exp(-dt / td) : 0;
	let x1 = 0; // Ausgang des ersten Glieds (T2)
	let ist = 0;
	let integral = 0;
	let glatt = 0; // gefilterter Istwert für den D-Anteil
	for (let k = 0; k <= n; k++) {
		const e = 1 - ist;
		const d = td > 0 ? (-(ist - glatt) / td) * tv : 0;
		const wunsch = kp * (e + integral + d);
		const stell = grenze ? Math.min(grenze[1], Math.max(grenze[0], wunsch)) : wunsch;
		y[k] = ist;
		u[k] = stell;
		// I-Anteil: bei Anti-Windup nur weiterzählen, wenn er aus der Begrenzung herausführt
		const haelt = antiWindup && stell !== wunsch && (wunsch - stell) * e > 0;
		if (tn && !haelt) integral += (e * dt) / tn;
		if (td > 0) glatt += (ist - glatt) * ad;
		const ein = (k >= verzug ? u[k - verzug] : 0) + (k * dt >= tStoer ? z : 0);
		const x1alt = x1;
		x1 += (ein - x1) * a2;
		const mittel = (x1alt + x1) / 2;
		if (s.integral) ist += (s.ks * mittel * dt) / s.t1;
		else ist += (s.ks * mittel - ist) * a1;
		// aufklingende Schwingung: Zahlen nicht ins Unendliche laufen lassen
		if (Math.abs(ist) > 1e6) ist = Math.sign(ist) * 1e6;
	}
	return { dt, y, u };
}

/** Überschwingen in % des Endwerts und Ausregelzeit (±2 %) im Zeitraum 0 … bis */
export function kennwerte({ y, dt }, ende, bis) {
	const n = Math.min(y.length - 1, Math.round(bis / dt) - 1);
	let max = 0;
	let letzte = -1;
	for (let k = 0; k <= n; k++) {
		if (y[k] > max) max = y[k];
		if (Math.abs(y[k] - ende) > 0.02 * Math.abs(ende)) letzte = k;
	}
	return { ueberschwingen: Math.max(0, (max / ende - 1) * 100), ausregelzeit: letzte >= n ? null : (letzte + 1) * dt };
}
