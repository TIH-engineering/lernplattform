// Prüft den Rechenkern der interaktiven Labore gegen bekannte Werte aus Theorie und Rechenbeispielen.
// Aufruf:  node werkzeuge/labor-test.mjs
import { endwert, filter, kennwerte, phasenreserve, rlc, simuliere, strecken, ueberhoehung } from '../src/lib/labor-rechnung.mjs';

let fehler = 0;
function pruefe(name, ist, soll, tol) {
	const ok = Math.abs(ist - soll) <= tol;
	if (!ok) fehler++;
	console.log(`${ok ? 'OK    ' : 'FEHLER'} ${name}: ${Number(ist.toPrecision(5))} (erwartet ${soll} ± ${tol})`);
}

// Filter
pruefe('Tiefpass 1. Ordnung bei fg, dB', filter('tp1', 1, 1).db, -3.01, 0.01);
pruefe('Tiefpass 1. Ordnung bei fg, Phase', filter('tp1', 1, 1).phase, -45, 1e-9);
pruefe('Tiefpass 1. Ordnung bei 10 fg, dB', filter('tp1', 10, 1).db, -20.04, 0.01);
pruefe('Hochpass 1. Ordnung bei fg, Phase', filter('hp1', 1, 1).phase, 45, 1e-9);
pruefe('Tiefpass 2. Ordnung: |H(f0)| = Q', filter('tp2', 1, 3).betrag, 3, 1e-9);
pruefe('Butterworth bei f0, dB', filter('tp2', 1, Math.SQRT1_2).db, -3.01, 0.01);
pruefe('Tiefpass 2. Ordnung bei 10 f0, dB', filter('tp2', 10, Math.SQRT1_2).db, -40, 0.01);
pruefe('Hochpass 2. Ordnung bei f0, Phase', filter('hp2', 1, 2).phase, 90, 1e-9);
pruefe('Bandpass bei f0', filter('bp2', 1, 4).betrag, 1, 1e-9);
pruefe('Überhöhung Q = 2: Q/√(1−1/4Q²) in dB', ueberhoehung('tp2', 2).db, 6.301, 0.001);
pruefe('keine Überhöhung bei Butterworth', ueberhoehung('tp2', Math.SQRT1_2) === null ? 0 : 1, 0, 0);

// RLC: Rechenbeispiel Reihenschwingkreis (10 Ω, 10 mH, 1 µF, 1 V)
const res = rlc('reihe', { R: 10, L: 0.01, C: 1e-6, f: 1591.549, U: 1 });
pruefe('Reihenkreis f0', res.f0, 1591.55, 0.01);
pruefe('Reihenkreis UL bei Resonanz', res.l, 10, 0.001);
pruefe('Reihenkreis φ bei Resonanz', res.phi, 0, 0.01);
// Rechenbeispiel Parallelschwingkreis (10 kΩ, 1 mH, 100 nF, 1 V)
const par = rlc('parallel', { R: 10000, L: 0.001, C: 1e-7, f: 15915.494, U: 1 });
pruefe('Parallelkreis I bei Resonanz (mA)', par.i * 1000, 0.1, 1e-4);
pruefe('Parallelkreis IL bei Resonanz (mA)', par.l * 1000, 10, 0.01);
pruefe('Parallelkreis Güte', par.q, 100, 1e-6);
pruefe('Parallelkreis über f0 ist kapazitiv', Math.sign(rlc('parallel', { R: 100, L: 0.001, C: 1e-7, f: 20000, U: 1 }).phi), -1, 0);

// Regelkreis: Rechenbeispiele Betragsoptimum und Totzeit
const pi = { kp: 1, tn: 2, tv: 0 };
const lauf = simuliere(pi, strecken.pt2);
pruefe('Betragsoptimum Durchtrittsfrequenz', phasenreserve(pi, strecken.pt2).w, 0.91, 0.005);
pruefe('Betragsoptimum Phasenreserve', phasenreserve(pi, strecken.pt2).reserve, 65.5, 0.1);
pruefe('Betragsoptimum Überschwingen %', kennwerte(lauf, 1, 15).ueberschwingen, 4.3, 0.1);
pruefe('Betragsoptimum Ausregelzeit s', kennwerte(lauf, 1, 15).ausregelzeit, 4.2, 0.1);
pruefe('mit Totzeit Phasenreserve', phasenreserve(pi, strecken.totzeit).reserve, 39.5, 0.2);
pruefe('mit Totzeit Überschwingen %', kennwerte(simuliere(pi, strecken.totzeit), 1, 15).ueberschwingen, 33, 1);
const p = { kp: 2, tn: null, tv: 0 };
pruefe('P-Regler Endwert K0/(1+K0)', endwert(p, strecken.pt2), 0.8, 1e-9);
pruefe('P-Regler simulierter Endwert', simuliere(p, strecken.pt2).y.at(-1), 0.8, 0.001);

console.log(fehler ? `\n${fehler} Fehler.` : '\nAlle Tests bestanden.');
process.exit(fehler ? 1 : 0);
