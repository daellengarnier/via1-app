# Requirements - via1-app

## Uebersicht

Dieses Dokument haelt alle Anforderungen, Entscheide und den aktuellen Stand des Projekts fest. Es wird laufend aktualisiert und ist die Bruecke zwischen Yvess und Alains Sessions.

## Vision / Ziel

Web-App (PWA) zur Organisation der Hausgemeinschaft Via 1 (Spinnerei / Via Felsenau, Spinnereiweg 17, 3004 Bern). Ca. 25 Bewohner in 6 WGs.

Zentrales Konzept: ein **interaktives 3D-Modell** des Hauses und der Umgebung als Hauptinterface. Bewohner-Avatare sind in den Wohnungen sichtbar. Probleme, Aufgaben und Meldungen sind direkt am Ort im Modell verortet. Die App soll sich weniger wie ein Verwaltungstool und mehr wie ein lebendiges, spielerisches Abbild der Hausgemeinschaft anfuehlen.

## Grundlagen

- Typ: PWA (Progressive Web App), installierbar, offline-faehig
- Sprache: Deutsch
- Primaernutzung: Mobile (Smartphone)
- Login: E-Mail + Passwort (Erstanmeldungs-Workflow mit Setup-Token)
- Backend: Next.js API Routes + PostgreSQL
- Bewohnende: ca. 25 Personen
- Zusammenarbeit: GitHub-Repo, gemeinsam via Claude Code entwickelt

## Struktur: 6 Wohngemeinschaften

| Lage | WG-Name |
|------|---------|
| EG Nord | Nordwind |
| EG Ost | Ostblock |
| 1. OG Nord | Dreiecksbar |
| 1. OG Ost | Kleenex |
| 2. OG Nord | Family-WG |
| 2. OG Ost | Bonzen |

Rollen:
- **Admin:** 1 pro WG
- **Member:** Standard-Bewohner, kann WG-Mitglieder verwalten, Sitzungen bearbeiten etc.

## Design

- Dunkel, angelehnt an die bestehende 3D-Karte
- Isometrischer Stil (leichte Perspektive, Schatten, Tiefe)
- Schriften: Space Mono (Labels, Ueberschriften) + DM Sans (Body)
- Akzentfarbe: #b8f068 (Gruen), Sekundaer: #ff6b2b (Orange)
- Mobile-first

## Funktionale Anforderungen

> Status:
> - [ ] Offen
> - [x] Umgesetzt
> - [-] Verworfen (mit Begruendung)

### F1: Dashboard / Uebersicht (Startseite)

- [ ] Reduzierte Gesamtuebersicht auf einen Blick
- [ ] Naechste Sitzung (Datum, Traktanden-Teaser)
- [ ] Aktueller Putzdienst (welche WG ist diesen Monat dran)
- [ ] Offene Aufgaben (kompakt)
- [ ] Sauna-Status (aktuelle Temperatur, ob geheizt wird)
- [ ] Gaestewohnwagen-Status (frei / belegt, naechste Buchung)

### F2: 3D-Gelaendekarte

- [ ] Basierend auf Three.js / React Three Fiber
- [ ] Alle Gebaeude des Gelaendes sichtbar und klickbar
- [ ] Legende unterhalb der Karte (horizontal scrollbar)
- [ ] Touch-Steuerung (drehen, zoomen, verschieben)
- [ ] Referenz fuer Aufgaben-Pins
- [ ] Bewohner-Avatare in ihren jeweiligen Wohnungen sichtbar
- [ ] Tickets/Meldungen als Marker im Modell
- [ ] Aufgaben ortsbezogen anzeigen (z.B. "hier liegt ein Asthaufen")
- [ ] Interaktiv: Orte anklicken um Meldungen zu erstellen
- [ ] Navigation zwischen Innen- und Aussenansicht

### F3: Terminplanung / Haussitzungen

- [ ] Sitzungen ankuendigen (Titel, Datum, Zeit, Ort)
- [ ] Traktandenliste direkt bei der Sitzung erfassen
- [ ] Protokoll in derselben Ansicht schreiben
- [ ] Protokoll-Notizen pro Traktandum
- [ ] Anwesenheit tracken (pro WG)
- [ ] Essen-Anmeldung bei Hausessen (Erwachsene/Kinder/Gaeste)
- [ ] Beschluesse und naechste Schritte festhalten
- [ ] Archiv vergangener Sitzungen
- [ ] Sitzungstypen: Haussitzung, Hausessen, Andere

### F4: To-Do-Liste / Aufgaben

Jeder Bewohner kann melden was er sieht, andere koennen es erledigen.

- [ ] Aufgaben erstellen, zuweisen, abhaken, loeschen
- [ ] Filter: offen / meine / erledigt / alle
- [ ] Karten-Referenz: Pin auf der 3D-Karte setzen
- [ ] Aufgabenstatus tracken (offen, in Arbeit, erledigt)
- [ ] Wiederkehrende Aufgaben

**Beispiele im Haus:**
- Treppenhaus reinigen, Waschkueche reinigen, Trocknungsraum reinigen

**Beispiele ums Haus:**
- Wege vom Laub befreien, Asthaufen entfernen, Baeume zurueckschneiden, Aprikosen pfluecken, Sauna reinigen

### F5: Putzplan

- [ ] 6 WGs in monatlicher Rotation
- [ ] Zustaendigkeit: Treppenhaus + Waschkueche (gehoert zusammen)
- [ ] Automatische Anzeige: "Diesen Monat dran: WG X"
- [ ] Historie + Vorschau kommender Monate

### F6: Hauswart / Ticketing-System

Meldungen direkt aus dem 3D-Modell heraus erstellen.

- [ ] Reparatur-Tickets erstellen (mit Beschreibung, Foto, Dringlichkeit)
- [ ] Tickets im 3D-Modell am betroffenen Ort sichtbar
- [ ] Ticket-Status verfolgen (gemeldet, in Bearbeitung, erledigt)
- [ ] Zustaendigkeiten zuweisen
- [ ] Kommentare / Updates auf Tickets
- [ ] Benachrichtigungen bei Statusaenderungen

### F7: Bewohnenden-Accounts

- [x] Login pro Person (via NextAuth Credentials)
- [x] Erstanmeldungs-Passwort-Setup (Token-Workflow)
- [ ] Zuordnung zu einer der 6 WGs
- [ ] Personalisierte Navigation
- [ ] Avatare fuer jeden User
- [ ] Avatar-Personalisierung

### F8: Sauna

- [ ] Status "Sauna wird geheizt" setzen -> Push-Benachrichtigung an alle
- [ ] Echtzeit-Temperaturanzeige vom Sensor (z.B. "78°C")
- [ ] Integration Temperatur-Sensor (noch zu klaeren: MQTT, API, Shelly)
- [ ] Mini-Widget auf Dashboard
- [ ] Optional: Sauna-Gebaeude auf 3D-Karte zeigt Status

### F9: Gaestewohnwagen - Buchungssystem

- [ ] Kalenderansicht (belegt/frei)
- [ ] Buchung: Gaestename, Datum von/bis, wer einlaedt
- [ ] Konflikterkennung (keine Doppelbuchungen)
- [ ] Optional: Status auf 3D-Karte sichtbar

### F10: Wissensdatenbank

- [ ] Artikel erfassen (z.B. "Wo ist der Hauptwasserhahn?", "Muellabfuhr-Termine")
- [ ] Kategorien / Tags
- [ ] Suchfunktion
- [ ] Von allen Bewohnern editierbar (Wiki-Stil)

### F11: Push-Benachrichtigungen

- [ ] Neue/aktualisierte Sitzungen
- [ ] Neue Aufgaben / Zuweisungen
- [ ] Erinnerungen (z.B. Putzdienst)
- [ ] Sauna wird eingeheizt
- [ ] Gaestewohnwagen-Buchungsbestaetigung

### F12: Gamification / Spass-Faktor

Keine Punkte oder Ranglisten - eher spielerisch und spassig.

- [ ] Avatare im 3D-Modell sichtbar
- [ ] Sauna-Temperatur-Tracking als Fun-Feature
- [ ] Evtl. saisonale Elemente

## Noch offen / Moegliche Erweiterungen

- Schwarzes Brett / Ankuendigungen
- Einkaufsliste
- Raumreservation (z.B. Kulturspinnerei-Saal)
- Chat / Nachrichten
- Dokumentenablage
- Finanzen / Kasse
- Waschmaschinen-Reservation
- Sauna-Reservation (Zeitfenster buchen?)

## Nicht-funktionale Anforderungen

- [ ] PWA (installierbar, offline-faehig)
- [ ] Mobile-first (primaer Smartphone)
- [ ] Einfache, intuitive Bedienung
- [ ] Schnelle Ladezeiten
- [ ] Datenschutz: nur Bewohner haben Zugang

## Architektur-Entscheide

| Datum | Entscheid | Begruendung |
|-------|-----------|-------------|
| 2026-04-10 | CLAUDE.md + requirements.md als zentrale Doku | Bruecke zwischen Yves und Alains Claude-Sessions |
| 2026-04-10 | TypeScript (strikt, kein any) | Typsicherheit, 2-Personen-Zusammenarbeit, Claude arbeitet praeziser |
| 2026-04-10 | Branch-Workflow mit Claude als Merge-Helfer | Feature-Branches, Claude prueft Konflikte, fragt bei Unklarheiten |
| 2026-04-10 | Next.js 14+ (App Router) | Full-Stack, API Routes integriert, kein separater Backend-Server |
| 2026-04-10 | PostgreSQL + Prisma ORM | Typsichere Queries, automatische Migrationen |
| 2026-04-10 | React Three Fiber fuer 3D | Deklaratives 3D in React, passt zu Next.js |
| 2026-04-10 | NextAuth.js fuer Auth | Credentials Provider, Erstanmeldungs-Workflow |
| 2026-04-10 | Tailwind CSS | Schnelles Prototyping, utility-first |
| 2026-04-10 | Docker + Docker Compose auf Infomaniak VPS | Reproduzierbare Umgebung, einfaches Deployment |
| 2026-04-10 | GitHub Actions Auto-Deploy bei Push auf main | Automatisches Deployment, kein manueller Aufwand |
| 2026-04-10 | Migration von Vite auf Next.js | Vite-Prototyp hatte kein Backend; Next.js bietet Full-Stack |

## Priorisierung

> Was kommt als naechstes?

1. Alains Prototyp-Seiten auf Next.js portieren (Code in Git-History)
2. Benutzerverwaltung mit WG-Zuordnung
3. Sitzungen / Traktanden / Protokolle
4. Putzplan
5. Aufgaben mit Karten-Pins
6. Hauswart-Ticketing
7. Sauna + Gaestewohnwagen
8. 3D-Modell (iterativ aufbauen)
9. Wissensdatenbank
10. Push-Benachrichtigungen
11. Gamification / Spass-Faktor

> Priorisierung wird mit Alain abgestimmt.

## Changelog

| Datum | Aenderung | Wer |
|-------|-----------|-----|
| 2026-04-10 | Prototyp erstellt (Vite + React, 10 Seiten, Mock-Daten) | Alain |
| 2026-04-10 | Initiale Dokumentationsstruktur erstellt | Yves |
| 2026-04-10 | Anforderungen erfasst, Vision geschaerft | Yves |
| 2026-04-10 | Tech Stack definiert (Next.js, Prisma, R3F, Docker) | Yves |
| 2026-04-10 | Server-Setup-Anleitung erstellt | Yves |
| 2026-04-10 | App-Skeleton erstellt (Next.js, Auth, Docker, CI/CD) | Yves |
| 2026-04-10 | Migration von Vite auf Next.js auf main | Server-Session |
| 2026-04-10 | CLAUDE.md und requirements.md zusammengefuehrt (Alains + Yvess Kontext) | Yves |
| 2026-09-26 | Cleanup vor Redesign (Branch `cleanup`): Beschaffung (/einkauf) entfernt, Wetter + Aare von Home entfernt, Drohne entschaerft (kein Triple-Tap mehr, Start/Stop nur im Hamburger-Menu mit Bestaetigung, Auto-Landung nach 30 Min), Polling-Intervalle verlaengert + pausiert im Hintergrund-Tab, Hintergrund-Partikel und backdrop-blur reduziert, jsPDF lazy geladen | Alain |
| 2026-09-26 | Performance: Profilbilder aus allen Listen-Endpoints entfernt (waren Base64 im JSON, /api/users = mehrere MB). Neu `avatarUpdatedAt`-Spalte (Migration 0097) + Bild-Endpoint `/api/users/[id]/avatar` mit Browser-Cache | Alain |
| 2026-09-26 | Home: Protokoll-Pin aus der Pinnwand entfernt; Notification-Badge wieder auf der Glocke (war nach Blur-Entfernung auf den S-Button gerutscht); Spinnerei-Titel HTML-Entities dekodiert | Alain |
| 2026-09-26 | Home: Kachel "Kochen heute" fuer die eigene WG (Zimmer → WG, Fallback zuletzt besuchte WG). Ein-Klick "Dabei / Nicht dabei" und "Ich koche" (Abendessen), nutzt die bestehenden Kochplan-Endpoints. Respektiert den WG-Unlock (Option 1): ohne Unlock nur "Entsperren"-Hinweis. Neuer Lese-Endpoint /api/home/wg-kochen | Alain |
| 2026-09-26 | Aktivitaeten mit Publikum: Alle (Standard) / bestimmte WGs / bestimmte Personen (Migration 0098: audienceType + M2M). Nur das Publikum + Ersteller sehen die Aktivitaet (Liste, Home-Kachel, Anmelden, Kommentare, Push). Neuer Endpoint /api/wgs fuer den Picker | Alain |
| 2026-09-26 | Termine mit Publikum (gleiche Mechanik wie Aktivitaeten, Migration 0099). Helper nach src/lib/audience.ts verallgemeinert; /api/termine Liste + Detail filtern, Push geht nur ans Publikum | Alain |
| 2026-09-26 | Hotfix: pre-migrate.js legt auch das Schema von 0098/0099 idempotent an (Migrationen liefen auf dem Server erneut nicht → Termine/Aktivitaeten-Listen leer). 0098/0099 mit Constraint-Guards, Migrations-Status wird beim Start geloggt | Alain |
| 2026-09-26 | Home individuell anordenbar: Bloecke (Termine, Aktivitaeten, Sauna, Aufgaben, Putzen, Kochen, Kaffee, Spinnerei, Pinnwand, bis 3 Trennlinien) verschieben/ausblenden via "Anpassen"-Modus; Termine/Aktivitaeten mit 1/3/5 Eintraegen. Gespeichert in users.homeLayout (Migration 0100), API /api/home/layout. Waesche-Timer bleibt fix | Alain |
| 2026-09-26 | Home-Anpassen: Textlink "Uebersicht anpassen" statt Pille (kaum Hoehe), Drag & Drop per Griff (Pointer-Events, iOS-tauglich) zusaetzlich zu den Pfeilen | Alain |
| 2026-09-26 | Home-Kachel heisst "Kochplan"; zeigt wahlweise 1/2/3 Tage (Anpassen-Leiste), "Ich koche" pro Tag; /api/home/wg-kochen?days=N | Alain |
| 2026-09-27 | Meine WG: Oatly-Hafermilch-Kasse (/meine-wg/[slug]/hafermilch, Migration 0101). Bestellungen (Datum, Kartons, Preis, Kaeufer:in) werden gleichmaessig auf die Mittrinkenden verteilt (Snapshot pro Bestellung), "Wer zahlt wem" mit wenigsten Zahlungen, "Bezahlt ✓" vertrauensbasiert, Verlauf, Dashboard-Kachel mit eigener Bilanz. Bewusst produktspezifisch (User-Entscheid gegen generische Kasse) | Alain |
| 2026-09-27 | Hafermilch: Einheiten Karton 6 x 1.5 l, Karton 6 x 1 l, Packung 1.5 l, Packung 1 l — je eigener Standardpreis in den Einstellungen (Migration 0102), Preis pro Bestellung frei anpassbar | Alain |
| 2026-09-27 | Migration 0103: einmaliger Daten-Import fuer Alains WG (Mittrinkende Dällen/Nici/Davina/Ambar/RO, 6 Bestellungen = 11 Kartons). Idempotent, ueberspringt sich selbst bei unklaren Namen | Alain |
| 2026-09-27 | Migration 0104: Ambars Oatly-Bestellungen (21.07. 2 Kartons, 31.08. 1 Karton) importiert | Alain |
| 2026-09-27 | Hafermilch: Verbrauchsstatistik (Ø Flaschen/Liter pro Kopf und Woche, Reichweite des Vorrats, Lieferungen unterwegs). Lieferzeit einstellbar (Default 2 Tage), Vorrat mit Datum erfassbar (Migration 0105, Seed: 3 Flaschen am 27.09.) | Alain |
| 2026-09-27 | Hafermilch: "Wer zahlt wem" paarweise verrechnet statt "wenigste Zahlungen" (war korrekt, aber unverstaendlich: Dritte sollten Ambar statt Alain zahlen) | Alain |
| 2026-09-27 | Hafermilch: "Unterwegs"-Anzeige und Lieferzeit-Einstellung aus der UI entfernt (User-Wunsch); Vorrat einfach eintragen. Lieferzeit bleibt intern 2 Tage | Alain |
| 2026-09-27 | Dashboard-Kachel heisst "Milchbüechli" (Oatly-Kasse): Bilanz + Vorrat/Reichweite + Ø-Konsum + Spruch je nach Fuellstand. Rechenlogik dedupliziert Teilnehmer-IDs pro Bestellung | Alain |
| 2026-09-27 | Kachel heisst "Oatly-Milchbüechli" (Oatly muss sichtbar sein). Inhalt bewusst knapp: Gesamtbetrag (bekommst/schuldest) + Vorrat/Reichweite + Ø-Konsum + Spruch. Eine Aufschluesselung pro Person war kurz drin und wurde auf Alains Wunsch wieder entfernt (zu viele Infos, steht auf der Oatly-Seite) | Alain |
| 2026-09-27 | Oatly-Kachel im Stil der anderen Kacheln (Kachel in Kachel wie Kochplan/Aemtli): zwei Innenkarten "Zu gut/Schulden CHF x" und "Vorrat n Flaschen · reicht ~N Tage", darunter Ø-Konsum + Spruch — nichts mehr abgeschnitten | Alain |
| 2026-11-11 | Sauna: neuer Fuehler (Tuya) liefert via Home Assistant jede Minute Temperatur + Luftfeuchte an `/api/sauna/ingest` (Bote auf Yves Mac mini). Zweiter Temperaturfuehler "UNTEN" aus der Anzeige entfernt, dafuer Feuchte auf Sauna-Seite, im Verlauf und in der Home-Kachel. Neue Spalte `humidityPct` (Migration 0110); `tempBottomC` bleibt als unbenutzte Spalte. | Yves |
| 2026-11-12 | Sauna-Kachel auf dem Homescreen wieder gleich hoch wie AUFGABEN/PUTZEN: nur noch Temperatur (ganze Grad) + Status. Feuchte und Kurve nur noch auf der Sauna-Seite (User-Wunsch) | Yves |
| 2026-12-17 | Redesign Schritt 1 (Branch `redesign`, noch nicht auf main): neuer Start im Look "Haus bei Nacht" (Nachtblau, Türkis, Bernstein, Flieder, Space Grotesk). Waschküche als Widget mit drei Bullaugen (Trommel dreht, Restzeit in der Mitte, "fertig" bis ausgeräumt), neu mit Tumbler (Schnellwahl 30/60/90/120 Min. + eigene Zeit). Start = frei belegbare Widgets klein/gross (users.homeLayout.sizes), Anpassen direkt auf dem Start. "Alles"-Sheet ersetzt Hamburger-Menu (Benachrichtigungen, alle Bereiche, TWINT, Extras inkl. Drohne). Neue Navigation: Start, Termine, Meine WG, Alles. Pinnwand hat eine eigene Seite /pinnwand. Unterseiten haben noch den alten Look | Alain |
