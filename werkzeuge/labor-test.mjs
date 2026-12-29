// Prüft den Rechenkern der interaktiven Labore gegen bekannte Werte aus Theorie und Rechenbeispielen.
// Aufruf:  node werkzeuge/labor-test.mjs
import {
	alias, arbeitspunkt, drehstrom, endwert, filter, gemisch, gleichrichter, kennwerte, phasenreserve, rcVerlauf, rlc, schmitt, simuliere,
	spannungsteiler, statistik, strecken, tiefsetzsteller, ueberhoehung, vertrauensfaktor,
} from '../src/lib/labor-rechnung.mjs';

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

// Signalgemisch: jeder Anteil wird einzeln gedämpft
const g = gemisch([{ f: 100, a: 1 }, { f: 10000, a: 0.5 }], 'tp1', 1000, 1);
pruefe('Gemisch: 100 Hz kommt durch', g.teile[0].aAus, 0.995, 0.001);
pruefe('Gemisch: 10 kHz gedämpft', g.teile[1].aAus, 0.0498, 0.0001);

// Rechenbeispiel Belasteter Spannungsteiler
pruefe('Spannungsteiler Leerlauf', spannungsteiler(12, 14000, 10000).u2, 5, 1e-9);
pruefe('Spannungsteiler belastet', spannungsteiler(12, 14000, 10000, 10000).u2, 3.158, 0.001);

// Rechenbeispiel Laden über einen Widerstand
pruefe('RC nach 5 s', rcVerlauf(true, 12, 10000, 470e-6, 5).u, 7.86, 0.005);
pruefe('RC Strom nach 6,52 s (Viertel von 1,2 mA)', rcVerlauf(true, 12, 10000, 470e-6, 6.516).i * 1000, 0.3, 0.001);
pruefe('RC Entladen nach 1 τ', rcVerlauf(false, 10, 1000, 1e-3, 1).u, 3.679, 0.001);

// Rechenbeispiele Neutralleiterstrom, symmetrische Last und Neutralleiterbruch
pruefe('Neutralleiterstrom zwei Lasten', drehstrom([10, 5, 0], [0, 0, 0]).iNBetrag, 8.66, 0.005);
pruefe('Neutralleiterstrom drei Lasten', drehstrom([10, 5, 8], [0, 0, 0]).iNBetrag, 4.36, 0.005);
pruefe('Neutralleiterstrom symmetrisch', drehstrom([10, 10, 10], [30, 30, 30]).iNBetrag, 0, 1e-9);
const bruch = drehstrom([10, 5, 0], [0, 0, 0], false);
pruefe('Neutralleiterbruch: L1 und L2 in Reihe an 400 V', bruch.uBetrag[0] + bruch.uBetrag[1], 398.37, 0.01);
pruefe('Neutralleiterbruch: kleinere Last bekommt 2/3', bruch.uBetrag[1], 265.58, 0.01);

// Abtastung: Bild der Theorieseite und Rechenbeispiel Aliasfrequenzen
pruefe('Alias 9 kHz bei 10 kHz', Math.abs(alias(9, 10).fa), 1, 1e-9);
pruefe('Alias 19 kHz bei 10 kHz', Math.abs(alias(19, 10).fa), 1, 1e-9);

// Rechenbeispiele Gleichrichter (Näherungsformel) – die genaue Rechnung liefert etwas weniger Brumm
const br = gleichrichter({ ueff: 15, bruecke: true, c: 1e-3, rl: 500 });
pruefe('Brücke Spitzenwert', br.max, 19.8, 0.02);
pruefe('Brücke Näherung ΔU', br.naeherung, 0.4, 0.005);
pruefe('Brücke ΔU genau ≤ Näherung', br.brumm / br.naeherung, 0.95, 0.05);
const ew = gleichrichter({ ueff: 12, bruecke: false, c: 470e-6, rl: 1000 });
pruefe('Einweg Spitzenwert', ew.max, 16.27, 0.01);
pruefe('Einweg Näherung ΔU', ew.naeherung, 0.69, 0.005);
pruefe('Einweg Mittelwert', ew.mittel, 15.9, 0.05);

// Arbeitspunkt: Beispiel der Theorieseite
const ap = arbeitspunkt(5.8e-6, 200, 12, 5700);
pruefe('Arbeitspunkt IC (mA)', ap.ic * 1000, 1.16, 0.001);
pruefe('Arbeitspunkt UCE', ap.uce, 5.39, 0.01);
pruefe('Sättigung: IC an der Grenze (mA)', arbeitspunkt(16e-6, 200, 12, 5700).ic * 1000, 2.09, 0.02);

// Rechenbeispiel Tiefsetzsteller und Lückgrenze
const buck = { ue: 24, d: 0.5, l: 100e-6, fs: 100e3, ia: 3, ca: 47e-6 };
const b = tiefsetzsteller(buck);
pruefe('Tiefsetzsteller ΔIL', b.deltaI, 0.6, 1e-9);
pruefe('Tiefsetzsteller Rippel (mV)', b.rippel * 1000, 15.96, 0.02);
pruefe('Tiefsetzsteller Lückgrenze', b.iGrenze, 0.3, 1e-9);
const lue = tiefsetzsteller({ ...buck, ia: 0.1 });
pruefe('lückend: Mittelwert des Drosselstroms = Laststrom', Array.from({ length: 20000 }, (_, k) => lue.il((k + 0.5) / 20000)).reduce((x, y) => x + y) / 20000, 0.1, 1e-5);
pruefe('lückend: Ua > D·Ue', lue.ua, 18, 0.001);

// Schmitt-Trigger: Rechenbeispiel (±2,1 V)
const rampe = Array.from({ length: 1001 }, (_, k) => -5 + k / 100);
const st = schmitt(rampe, (12 * 10) / 57, 12);
pruefe('Schmitt-Trigger kippt einmal', st.wechsel, 1, 0);
pruefe('Schmitt-Trigger kippt bei 2,1 V', rampe[st.ua.findIndex((v) => v < 0)], 2.11, 0.006);

// Statistik: Tabelle der Theorieseite
for (const [n, t] of [[3, 4.3], [4, 3.18], [5, 2.78], [6, 2.57], [8, 2.36], [10, 2.26], [20, 2.09], [1000, 1.96]]) pruefe(`t-Faktor n = ${n}`, vertrauensfaktor(n), t, 0.006);
pruefe('Standardabweichung mit n − 1', statistik([1, 2, 3, 4]).s, 1.29099, 0.00001);

console.log(fehler ? `\n${fehler} Fehler.` : '\nAlle Tests bestanden.');
process.exit(fehler ? 1 : 0);
