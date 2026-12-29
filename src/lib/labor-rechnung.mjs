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

/* ---------- Signalgemisch durch ein Filter ---------- */

/**
 * Schickt eine Summe von Sinussignalen durch ein Filter – jede Frequenz wird für sich gedämpft und verschoben.
 * @param {{ f: number, a: number }[]} anteile Frequenz in Hz, Amplitude
 * @returns {{ ein: (t: number) => number, aus: (t: number) => number, teile: { f: number, a: number, aAus: number, db: number, phase: number }[] }}
 */
export function gemisch(anteile, art, f0, q) {
	const teile = anteile.map(({ f, a }) => {
		const h = filter(art, f / f0, q);
		return { f, a, aAus: a * h.betrag, db: h.db, phase: h.phase };
	});
	const summe = (t, wert, winkel) => teile.reduce((s, x) => s + wert(x) * Math.sin(2 * Math.PI * x.f * t + winkel(x) / GRAD), 0);
	return { teile, ein: (t) => summe(t, (x) => x.a, () => 0), aus: (t) => summe(t, (x) => x.aAus, (x) => x.phase) };
}

/* ---------- Belasteter Spannungsteiler ---------- */

/** Spannung an R2 mit Lastwiderstand rl (Infinity = Leerlauf) */
export function spannungsteiler(u, r1, r2, rl = Infinity) {
	const r2l = rl === Infinity ? r2 : (r2 * rl) / (r2 + rl);
	const i1 = u / (r1 + r2l);
	const u2 = i1 * r2l;
	return { u2, r2l, i1, i2: u2 / r2, il: rl === Infinity ? 0 : u2 / rl };
}

/* ---------- RC-Glied an Gleichspannung ---------- */

/** Kondensatorspannung und Strom beim Laden (von 0 auf uq) bzw. Entladen (von uq auf 0); Strom beim Entladen negativ */
export function rcVerlauf(laden, uq, r, c, t) {
	const e = Math.exp(-t / (r * c));
	return laden ? { u: uq * (1 - e), i: (uq / r) * e } : { u: uq * e, i: -(uq / r) * e };
}

/* ---------- Drehstrom ---------- */

const zeiger = (betrag, grad) => ({ re: betrag * Math.cos(grad / GRAD), im: betrag * Math.sin(grad / GRAD) });
const betragVon = (z) => Math.hypot(z.re, z.im);

/**
 * Drei Strangverbraucher in Stern am 400/230-V-Netz (U1N bei 0°, U2N −120°, U3N +120°).
 * Angegeben werden die Ströme (A) und Phasenwinkel φ (°, positiv = induktiv) bei angeschlossenem Neutralleiter.
 * Ohne Neutralleiter verschiebt sich der Sternpunkt um un; die Impedanzen bleiben gleich.
 */
export function drehstrom(stroeme, winkel, neutralleiter = true) {
	const U = 230;
	const lage = [0, -120, 120];
	const u = lage.map((g) => zeiger(U, g));
	// Leitwert Y = I/U ∠ −φ
	const y = stroeme.map((i, k) => zeiger(i / U, -winkel[k]));
	let un = { re: 0, im: 0 };
	const ySumme = y.reduce((s, a) => ({ re: s.re + a.re, im: s.im + a.im }), { re: 0, im: 0 });
	const nenner = ySumme.re ** 2 + ySumme.im ** 2;
	if (!neutralleiter && nenner > 1e-12) {
		// UN'N = Σ(Uk·Yk) / ΣYk
		const z = u.reduce((s, a, k) => ({ re: s.re + a.re * y[k].re - a.im * y[k].im, im: s.im + a.re * y[k].im + a.im * y[k].re }), { re: 0, im: 0 });
		un = { re: (z.re * ySumme.re + z.im * ySumme.im) / nenner, im: (z.im * ySumme.re - z.re * ySumme.im) / nenner };
	}
	const strang = u.map((a) => ({ re: a.re - un.re, im: a.im - un.im }));
	const i = strang.map((a, k) => ({ re: a.re * y[k].re - a.im * y[k].im, im: a.re * y[k].im + a.im * y[k].re }));
	const summe = i.reduce((s, a) => ({ re: s.re + a.re, im: s.im + a.im }), { re: 0, im: 0 });
	return { u, un, strang, i, iN: summe, uBetrag: strang.map(betragVon), iBetrag: i.map(betragVon), iNBetrag: betragVon(summe) };
}

/* ---------- Abtastung ---------- */

/** Scheinbare Frequenz nach dem Abtasten: fa = f − k·fs mit |fa| ≤ fs/2 (Vorzeichen = Phasenlage) */
export function alias(f, fs) {
	const k = Math.round(f / fs);
	return { k, fa: f - k * fs };
}

/* ---------- Gleichrichter mit Ladekondensator ---------- */

/**
 * Ausgangsspannung eines Einweg- oder Brückengleichrichters an idealer 50-Hz-Quelle.
 * Leitet eine Diode, folgt der Ausgang der Quelle (minus Flussspannungen), sonst entlädt sich C über RL.
 * c = 0: ohne Ladekondensator. Gezeigt werden zwei eingeschwungene Perioden.
 */
export function gleichrichter({ ueff, bruecke, c, rl, f = 50, uf = 0.7, n = 4000 }) {
	const us = Math.SQRT2 * ueff;
	const dt = 2 / f / n;
	const quelle = (t) => {
		const s = us * Math.sin(2 * Math.PI * f * t);
		return Math.max(0, (bruecke ? Math.abs(s) : s) - (bruecke ? 2 : 1) * uf);
	};
	const zerfall = c > 0 ? Math.exp(-dt / (rl * c)) : 0;
	const u = new Float64Array(n + 1);
	const roh = new Float64Array(n + 1);
	const iD = new Float64Array(n + 1);
	let ua = 0;
	for (let k = -n; k <= n; k++) {
		const q = quelle((k + n) * dt);
		const frei = ua * zerfall;
		const leitet = q > frei;
		const neu = leitet ? q : frei;
		if (k >= 0) {
			u[k] = neu;
			roh[k] = q;
			iD[k] = leitet ? Math.max(0, (c * (neu - ua)) / dt + neu / rl) : 0;
		}
		ua = neu;
	}
	let [min, max, sum, iMax] = [Infinity, 0, 0, 0];
	for (let k = 0; k < n; k++) {
		min = Math.min(min, u[k]);
		max = Math.max(max, u[k]);
		sum += u[k];
		iMax = Math.max(iMax, iD[k]);
	}
	const mittel = sum / n;
	return { u, roh, iD, dt, min, max, mittel, brumm: max - min, iMax, il: mittel / rl, naeherung: c > 0 ? max / rl / ((bruecke ? 2 : 1) * f * c) : null };
}

/* ---------- Transistor: Arbeitspunkt ---------- */

/** idealisierte Ausgangskennlinie: IC = B·IB, unterhalb weniger Zehntel Volt steiler Anstieg aus dem Ursprung */
export const kennlinie = (ib, b, uce) => b * Math.max(0, ib) * (1 - Math.exp(-Math.max(0, uce) / 0.08));

/** Schnittpunkt der Kennlinie für ib mit der Arbeitsgeraden UB = IC·r + UCE */
export function arbeitspunkt(ib, b, ub, r) {
	let [lo, hi] = [0, ub];
	for (let k = 0; k < 50; k++) {
		const m = (lo + hi) / 2;
		if (kennlinie(ib, b, m) > (ub - m) / r) hi = m;
		else lo = m;
	}
	const uce = (lo + hi) / 2;
	return { uce, ic: (ub - uce) / r };
}

/* ---------- Tiefsetzsteller ---------- */

/** eingeschwungener idealer Tiefsetzsteller mit Laststrom ia; luecken = Drosselstrom wird zwischendurch null */
export function tiefsetzsteller({ ue, d, l, fs, ia, ca, n = 2000 }) {
	const t = 1 / fs;
	const uaCcm = d * ue;
	const uaDcm = ue / (1 + (2 * l * ia * fs) / (d * d * ue));
	const luecken = uaDcm > uaCcm * (1 + 1e-9);
	const ua = luecken ? uaDcm : uaCcm;
	const deltaI = ((ue - ua) * d * t) / l;
	const iMin = luecken ? 0 : ia - deltaI / 2;
	const iMax = iMin + deltaI;
	// Anteil der Periode, in dem der Drosselstrom fällt
	const d2 = luecken ? (d * (ue - ua)) / ua : 1 - d;
	/** Drosselstrom und Spannung am Schaltknoten, x = Zeit in Perioden */
	const il = (x) => {
		const p = ((x % 1) + 1) % 1;
		if (p < d) return iMin + (deltaI * p) / d;
		return Math.max(iMin, iMax - (deltaI * (p - d)) / d2);
	};
	const ux = (x) => {
		const p = ((x % 1) + 1) % 1;
		return p < d ? ue : p < d + d2 ? 0 : ua;
	};
	// Rippel: Wechselanteil des Drosselstroms fließt in den Kondensator
	const welle = new Float64Array(n + 1);
	let [q, min, max] = [0, 0, 0];
	for (let k = 1; k <= n; k++) {
		q += (il((k - 0.5) / n) - ia) * (t / n);
		welle[k] = q / ca;
		min = Math.min(min, welle[k]);
		max = Math.max(max, welle[k]);
	}
	const mitte = (min + max) / 2;
	for (let k = 0; k <= n; k++) welle[k] -= mitte;
	return { ua, luecken, deltaI, iMin, iMax, il, ux, welle, rippel: max - min, iGrenze: (ue * d * (1 - d) * t) / (2 * l) };
}

/* ---------- Zufall (wiederholbar) ---------- */

/** Zufallszahlen 0 … 1 aus einem Startwert (Mulberry32) */
export function zufall(start) {
	let a = start >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** normalverteilte Zahl mit μ = 0 und σ = 1 (Box-Muller) */
export const normal = (rnd) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

/* ---------- Schmitt-Trigger ---------- */

/** invertierender Schmitt-Trigger: Ausgang ±usat, Schwellen ±ut; liefert Ausgang, wirksame Schwelle und Zahl der Umschaltungen */
export function schmitt(ue, ut, usat) {
	let hoch = ue[0] < 0;
	let wechsel = 0;
	const ua = new Float64Array(ue.length);
	const schwelle = new Float64Array(ue.length);
	for (let k = 0; k < ue.length; k++) {
		const s = hoch ? ut : -ut;
		if (hoch ? ue[k] > s : ue[k] < s) {
			hoch = !hoch;
			wechsel++;
		}
		ua[k] = hoch ? usat : -usat;
		schwelle[k] = hoch ? ut : -ut;
	}
	return { ua, schwelle, wechsel };
}

/* ---------- Statistik ---------- */

/** Vertrauensfaktor t für P = 95 % und n Messungen (Reihenentwicklung der Student-Verteilung, n = 2 und 3 exakt) */
export function vertrauensfaktor(n) {
	const v = n - 1;
	if (v < 1) return NaN;
	if (v === 1) return 12.7062;
	if (v === 2) return 4.30265;
	const z = 1.959964;
	return (
		z +
		(z ** 3 + z) / (4 * v) +
		(5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * v ** 2) +
		(3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * v ** 3) +
		(79 * z ** 9 + 776 * z ** 7 + 1482 * z ** 5 - 1920 * z ** 3 - 945 * z) / (92160 * v ** 4)
	);
}

/** Mittelwert, Standardabweichung (n − 1) und halbe Breite des 95-%-Vertrauensbereichs */
export function statistik(x) {
	const n = x.length;
	const mittel = x.reduce((s, v) => s + v, 0) / n;
	const s = n > 1 ? Math.sqrt(x.reduce((q, v) => q + (v - mittel) ** 2, 0) / (n - 1)) : NaN;
	return { n, mittel, s, vertrauen: (vertrauensfaktor(n) * s) / Math.sqrt(n) };
}
