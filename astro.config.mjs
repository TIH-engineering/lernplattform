// @ts-check
// Hauptkonfiguration der Lernplattform.
// Hier stehen: Seitentitel, Sprache, Formel-Unterstützung und die Navigation (Seitenleiste).
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeKatexSuche from './src/lib/katex-suche.mjs';
import rehypeBasisLinks from './src/lib/basis-links.mjs';

// Adresse der veröffentlichten Seite (GitHub Pages).
// Eigene Domain seit 23.11.2026 (vorher https://tih-engineering.github.io mit BASIS '/lernplattform').
const SITE = 'https://elektronik-lernen.at';
const BASIS = '/';

// Kennzeichnung für Themenbereiche, die noch keine Inhalte haben.
const inArbeit = { text: 'in Arbeit', variant: /** @type {const} */ ('note') };

// Ein Themenbereich, der schon Inhalte hat – immer gleicher Aufbau:
// Übersicht, Theorie, Formelsammlung, Rechenbeispiele, Praxisbeispiele, Quiz (+ optionale Zusatzteile).
// theorieOrdner: true  → Theorie besteht aus mehreren Seiten im Unterordner „theorie/“
//                         (Reihenfolge über „sidebar.order“ im Kopf jeder Seite).
/**
 * @param {string} label
 * @param {string} ordner
 * @param {{ theorieOrdner?: boolean, zusatz?: [string, string][], rechenLabel?: string, interaktiv?: boolean, formeln?: boolean }} [optionen]
 */
// interaktiv: Seite „interaktiv.mdx“ mit Laboren zum Ausprobieren
// formeln: false → keine Seite „formelsammlung.mdx“ (nur bei Programmierung in C)
// rechenLabel: anderer Name für die Seite „rechenbeispiele“ (z. B. „Programmieraufgaben“)
const thema = (label, ordner, { theorieOrdner = false, zusatz = [], rechenLabel = 'Rechenbeispiele', interaktiv = false, formeln = true } = {}) => ({
	label,
	collapsed: true,
	items: [
		{ label: 'Übersicht', slug: ordner },
		theorieOrdner
			? { label: 'Theorie', collapsed: true, items: [{ autogenerate: { directory: `${ordner}/theorie` } }] }
			: { label: 'Theorie', slug: `${ordner}/theorie` },
		...(formeln ? [{ label: 'Formelsammlung', slug: `${ordner}/formelsammlung` }] : []),
		{ label: rechenLabel, slug: `${ordner}/rechenbeispiele` },
		{ label: 'Praxisbeispiele', slug: `${ordner}/praxisbeispiele` },
		...(interaktiv ? [{ label: 'Interaktiv', slug: `${ordner}/interaktiv` }] : []),
		{ label: 'Quiz', slug: `${ordner}/quiz` },
		...zusatz.map(([l, s]) => ({ label: l, slug: `${ordner}/${s}` })),
	],
});

// Grundlagen der Elektrotechnik: Theorie steht im Schulbuch, daher pro Thema nur
// Übersicht, Formelsammlung, Rechenbeispiele, Praxisbeispiele und Quiz. Ordner: src/content/docs/grundlagen/<ordner>/
// Regel (ganze Seite): Rechenbeispiele = fiktive Schaltung, Bauteil/Messgerät mit Kennwerten, Messwerte auswerten,
//        LTspice-Kontrolle; Praxisbeispiele = Alltagsgerät/Anwendung, Maschine mit Typenschild, Labor-/Werkstattsituation.
// Themen in nurBeispiele hätten nur eine Seite „Beispiele“ (rechenbeispiele.mdx) – derzeit keine.
const nurBeispiele = new Set([]);
// Grundlagen-Themen mit einer Seite „Interaktiv“ (interaktiv.mdx)
const mitInteraktiv = new Set(['schaltungen', 'kondensator', 'komplexe-rechnung', 'resonanz-filter']);
const grundlagenThemen = [
	['Grundbegriffe, Strom und Spannung', 'grundbegriffe'],
	['Ohmsches Gesetz und Quellen', 'ohmsches-gesetz'],
	['Leiterwiderstand und Temperatur', 'leiterwiderstand'],
	['Reihen- und Parallelschaltung', 'schaltungen'],
	['Netzwerke und Ersatzquellen', 'netzwerke'],
	['Energie, Leistung, Wirkungsgrad', 'energie-leistung'],
	['Batterien und Akkus', 'akkus'],
	['Elektrisches Feld und Kondensator', 'kondensator'],
	['Magnetisches Feld', 'magnetfeld'],
	['Induktion und Transformator', 'induktion'],
	['Wechselgrößen und Blindwiderstände', 'wechselstrom'],
	['Komplexe Wechselstromrechnung', 'komplexe-rechnung'],
	['Leistung bei Wechselstrom', 'wechselstromleistung'],
	['Resonanz und Filter', 'resonanz-filter'],
];
const grundlagen = {
	label: 'Grundlagen der Elektrotechnik',
	collapsed: true,
	items: [
		{ label: 'Übersicht', slug: 'grundlagen' },
		...grundlagenThemen.map(([label, ordner], i) => ({
			label: `${i + 1} · ${label}`,
			collapsed: true,
			items: [
				{ label: 'Übersicht', slug: `grundlagen/${ordner}` },
				{ label: 'Formelsammlung', slug: `grundlagen/${ordner}/formelsammlung` },
				...(nurBeispiele.has(ordner)
					? [{ label: 'Beispiele', slug: `grundlagen/${ordner}/rechenbeispiele` }]
					: [
							{ label: 'Rechenbeispiele', slug: `grundlagen/${ordner}/rechenbeispiele` },
							{ label: 'Praxisbeispiele', slug: `grundlagen/${ordner}/praxisbeispiele` },
						]),
				...(mitInteraktiv.has(ordner) ? [{ label: 'Interaktiv', slug: `grundlagen/${ordner}/interaktiv` }] : []),
				{ label: 'Quiz', slug: `grundlagen/${ordner}/quiz` },
			],
		})),
	],
};

// Ein Themenbereich, der noch leer ist: nur ein Link auf die Platzhalterseite.
/** @param {string} label @param {string} ordner */
const leer = (label, ordner) => ({ label, slug: ordner, badge: inArbeit });

export default defineConfig({
	site: SITE,
	base: BASIS,
	// Alte Adressen, deren Inhalt seit dem Umbau (30.12.2026) an anderer Stelle steht
	redirects: {
		'/leistungselektronik/theorie/motorbruecken': '/umrichter/theorie/bruecken/',
		'/regelungstechnik/theorie/regler': '/reglerentwurf/theorie/regler/',
		'/regelungstechnik/theorie/stabilitaet-entwurf': '/reglerentwurf/theorie/stabilitaet/',
		'/regelungstechnik/theorie/digitale-regelung': '/digitale-regelung/theorie/abtastregelkreis/',
		'/regelungstechnik/interaktiv': '/reglerentwurf/interaktiv/',
	},
	// Formeln mit $…$ und $$…$$ werden schon beim Bauen in fertiges HTML umgewandelt.
	markdown: {
		processor: unified({
			remarkPlugins: [remarkMath],
			// strict: 'ignore' → Sonderzeichen wie € in Formeln ohne Warnung erlauben
			rehypePlugins: [[rehypeKatex, { strict: 'ignore' }], rehypeKatexSuche, [rehypeBasisLinks, { basis: BASIS }]],
		}),
	},
	integrations: [
		starlight({
			title: 'Elektronik lernen',
			description:
				'Lernplattform für Elektronik, Mess- und Regelungstechnik an der HTL – Theorie, Rechenbeispiele, Praxis und Quizzes.',
			// Deutsche Oberfläche (Suche, Buttons, „Auf dieser Seite“ …)
			defaultLocale: 'root',
			locales: { root: { label: 'Deutsch', lang: 'de' } },
			// KaTeX-Stil wird lokal mitgeliefert (keine externen Server).
			// ds.css = Designsystem „Modern Technical Education“ (siehe DESIGNSYSTEM.md)
			customCss: ['katex/dist/katex.min.css', './src/styles/eigene.css', './src/styles/ds.css'],
			// Eigener Seitentitel: zeigt darunter automatisch Weg und Reiter des Themas
			components: { PageTitle: './src/components/Seitentitel.astro' },
			sidebar: [
				{ label: 'Startseite', slug: 'index' },
				{ label: 'So benutzt du diese Seite', slug: 'hinweise' },
				// Lernpfade: der rote Faden – führen in sinnvoller Reihenfolge durch die Themen
				{
					label: 'Lernpfade',
					collapsed: true,
					items: [
						{ label: 'Übersicht', slug: 'lernpfade' },
						{ label: '1 · Richtig messen', slug: 'lernpfade/richtig-messen' },
						{ label: '2 · Signal wird Messwert', slug: 'lernpfade/signal-zum-messwert' },
						{ label: '3 · Energie und Bewegung', slug: 'lernpfade/energie-und-bewegung' },
						{ label: '4 · Regeln', slug: 'lernpfade/regeln' },
					],
				},
				// 1) Grundlagen: Theorie steht im Schulbuch (GET1/GET2)
				grundlagen,
				// 2) Elektronik: kein Lehrbuch → eigene Theorie
				{
					label: 'Elektronik',
					items: [
						thema('Dioden', 'dioden', { interaktiv: true }),
						thema('Transistoren', 'transistoren', { theorieOrdner: true, interaktiv: true }),
						thema('Operationsverstärker', 'operationsverstaerker', { interaktiv: true }),
						thema('Filter und Spektren', 'filter', { theorieOrdner: true, interaktiv: true }),
						thema('Oszillatoren', 'oszillatoren', { theorieOrdner: true }),
						thema('Thermische Auslegung', 'thermische-auslegung'),
						// Ergänzung: nur C-Grundlagen für einfache Mikrocontroller-Programme (wird nicht erweitert)
						thema('Programmierung in C', 'programmierung', {
							theorieOrdner: true,
							rechenLabel: 'Programmieraufgaben',
							formeln: false,
							zusatz: [['Werkzeuge & Links', 'literatur']],
						}),
					],
				},
				// 3) Messtechnik: richtig messen, Sensoren, Messgeräte
				{
					label: 'Messtechnik',
					items: [
						thema('Grundlagen der Messtechnik', 'messtechnik'),
						thema('Messfehler und Messunsicherheit', 'messfehler', { interaktiv: true }),
						thema('Signalkennwerte', 'signalkennwerte'),
						thema('Messwerke und Messbereiche', 'messwerke'),
						thema('Messbrücken', 'messbruecken'),
						thema('Sensoren', 'sensoren', { theorieOrdner: true }),
						thema('Digitale Messtechnik', 'digitale-messtechnik'),
						thema('Leistungs- und Impedanzmessung', 'leistungsmessung'),
					],
				},
				// 4) Messelektronik: vom Sensorsignal zum digitalen Messwert
				{
					label: 'Messelektronik',
					items: [
						thema('Komparator und Frequenzmessung', 'frequenzmessung'),
						thema('Messverstärker und Schnittstellen', 'messverstaerker'),
						thema('A/D- und D/A-Umsetzer', 'ad-da-umsetzer'),
						thema('Messkette entwerfen', 'messkette'),
					],
				},
				// 5) Leistungselektronik und Antriebe
				{
					label: 'Leistungselektronik und Antriebe',
					items: [
						thema('Drehstrom', 'drehstrom', { interaktiv: true }),
						thema('Spulen und Transformatoren', 'spulen-transformatoren', { theorieOrdner: true }),
						thema('Leistungselektronik', 'leistungselektronik', {
							theorieOrdner: true,
							interaktiv: true,
							zusatz: [
								['Simulationen', 'simulationen'],
								['Datenblätter', 'literatur'],
							],
						}),
						thema('Aktuatoren', 'aktuatoren', { theorieOrdner: true }),
						thema('Umrichter und Energiefluss', 'umrichter', { theorieOrdner: true }),
					],
				},
				// 6) Regelungstechnik: drei Themen, die aufeinander aufbauen
				{
					label: 'Regelungstechnik',
					items: [
						thema('Regelkreis und Strecken', 'regelungstechnik', { theorieOrdner: true }),
						thema('Reglerentwurf', 'reglerentwurf', { theorieOrdner: true, interaktiv: true }),
						thema('Digitale Regelung', 'digitale-regelung', { theorieOrdner: true }),
					],
				},
				// 7) Projekte: ein Gerät Schritt für Schritt durch mehrere Themen
				{
					label: 'Projekte',
					collapsed: true,
					items: [
						{ label: 'Übersicht', slug: 'projekte' },
						{ label: 'Lüftersteuerung', slug: 'projekte/lueftersteuerung' },
						{ label: 'Motorstrom messen', slug: 'projekte/motorstrom' },
						{ label: 'Abwärtswandler', slug: 'projekte/abwaertswandler' },
						{ label: 'Drehzahlregelung', slug: 'projekte/drehzahlregelung' },
						{ label: 'Heizblock', slug: 'projekte/heizblock' },
					],
				},
				// 8) Projektmanagement: statt Rechenbeispielen Fallbeispiele
				{
					label: 'Projektmanagement',
					collapsed: true,
					items: [
						{ label: 'Übersicht', slug: 'projektmanagement' },
						{ label: 'Theorie', slug: 'projektmanagement/theorie' },
						{ label: 'Fallbeispiele', slug: 'projektmanagement/fallbeispiele' },
						{ label: 'Quiz', slug: 'projektmanagement/quiz' },
					],
				},
				{ label: 'Impressum und Datenschutz', slug: 'impressum' },
			],
		}),
	],
});
