# CLAUDE.md - Projektkontext fuer Claude Code

## Projekt

**via1-app** - Web-App zur Organisation einer Hausgemeinschaft. Geteiltes Projekt von Alain und Yves (Brueder, Nachname d'Allengarnier).

Kernmodule: Benutzerverwaltung, Sitzungen/Protokolle/Traktanden, Hauswart-Ticketing, Aufgabenorganisation, Wissensdatenbank, Gamification (Avatare, Punkte etc.).

**Zentrales UI-Konzept:** Interaktives 3D-Modell von Haus und Umgebung. Avatare in Wohnungen sichtbar, Tickets/Aufgaben ortsbezogen als Marker. Bewohner koennen Dinge melden ("hier liegt ein Asthaufen"), andere erledigen sie. Kein Punkte-/Ranglisten-System - eher spassig und spielerisch (z.B. Sauna-Temperatur-Tracking).

## Mitarbeiter

- **Alain** (GitHub: daellengarnier) - Hat den urspruenglichen Prototyp erstellt
- **Yves** (GitHub: yvesgarnier) - Server-Setup, Deployment, Infrastruktur

Alain und Yves sind Brueder. Beide arbeiten via Claude Code am Repository. Diese Datei dient als zentrale Wissensbasis, damit Claude bei jeder Session den aktuellen Stand kennt.

## Tech Stack

- **Sprache:** TypeScript (strikt, kein `any`)
- **Framework:** Next.js 14+ (App Router)
- **Datenbank:** PostgreSQL + Prisma ORM
- **3D:** Three.js via React Three Fiber (@react-three/fiber) + @react-three/drei
- **Auth:** NextAuth.js (Auth.js) - Credentials Provider mit Erstanmeldungs-Passwort-Setup
- **Styling:** Tailwind CSS
- **Deployment:** Docker + Docker Compose auf Infomaniak VPS
- **CI/CD:** GitHub Actions -> Auto-Deploy via SSH auf VPS bei Push auf `main`
- **Domain:** app.felsenau.org
- **Reverse Proxy:** Nginx mit SSL (Let's Encrypt)

> **Warum diese Wahl?**
> - Next.js: Full-Stack (Frontend + API Routes), kein separater Backend-Server noetig
> - PostgreSQL + Prisma: Typsichere DB-Queries, automatische Migrationen, bewaehrt und robust
> - React Three Fiber: 3D deklarativ in React schreiben (passt zu Next.js), riesiges Oekosystem
> - Docker: Reproduzierbare Umgebung, einfaches Deployment, isolierte Services
> - Tailwind: Schnelles UI-Styling, gut fuer Prototyping

## Aktueller Stand

**Alains Prototyp (Vite + React, in Git-History als Commit 193d208):**
Alain hat einen vollstaendigen Prototyp mit Mock-Daten erstellt. Folgende Seiten existierten:
- Dashboard (Uebersicht), 3D-Karte (Three.js in iframe), Termine/Sitzungen mit Traktanden + Protokoll, Aufgaben mit Karten-Pins, Putzplan (WG-Rotation), Sauna (Heiz-Status + Temperatur), Gaestewohnwagen (Buchungssystem), Profil, Login
- Design-System: Dunkles Theme (#0a0a0a), Akzent #b8f068 (Gruen), #ff6b2b (Orange), isometrischer Stil, Space Mono + DM Sans Schriften, Mobile-first

**Migration auf Next.js (aktueller Stand):**
Das Projekt wurde auf Next.js 14+ migriert. Aktuell vorhanden:
- Next.js App-Skeleton mit Prisma, NextAuth, Tailwind
- Erstanmeldungs-Passwort-Setup-Workflow
- Docker + Nginx Deployment-Config
- GitHub Actions Auto-Deploy
- Alains Prototyp-Seiten muessen noch auf Next.js portiert werden (Code in Git-History vorhanden)

## Haus-Kontext

- **Adresse:** Spinnereiweg 17, 3004 Bern (Spinnerei / Via Felsenau)
- **Bewohner:** ca. 25 Personen
- **Gebaeude:** Dreieckiger/keilfoermiger Holzbau, 3 Stockwerke + UG
  - **Glaspyramide** (Wintergarten) im Zentrum, geht vom UG bis zum Dach durch
  - **Nord-Fluegel:** Abgerundete Form (Faecher), linke Seite. **Um einen halben Stock tiefer versetzt als Ost-Fluegel** (Splitlevel, wegen Hanglage)
  - **Ost-Fluegel:** Gerade Form, rechte Seite mit Balkonen
- **6 Wohngemeinschaften:**

  | Ebene | Nord (abgerundet) | Ost (gerade) |
  |-------|-------------------|-------------|
  | 2. OG | Family-WG (5 Zi) | Bonzen (4 Zi) |
  | 1. OG | Dreiecksbar (5 Zi) | Kleenex (5 Zi) |
  | EG | Nordwind (5 Zi) | Ostblock (5 Zi) |

- **Gemeinschaftsraeume (UG/EG):**
  - Pyramiden-Wintergarten (Zentrum)
  - Grotte (unter der Pyramide)
  - Saal (Gemeinschaftsraum)
  - Bar
  - Amphitheater
- **Rollen:** Admin (1 pro WG), Member (Standard-Bewohner)

## Projektstruktur

```
via1-app/
├── .github/workflows/deploy.yml   # Auto-Deploy bei Push auf main
├── docs/server-setup.md           # Server-Einrichtungsanleitung
├── nginx/nginx.conf               # Reverse Proxy Config
├── prisma/
│   ├── schema.prisma              # Datenbankschema
│   └── seed.ts                    # Erstbenutzer (Alain, Yves)
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── auth/[...nextauth]/route.ts  # Auth-Endpunkt
│   │   │   └── setup/route.ts               # Passwort-Setup-API
│   │   ├── login/page.tsx         # Login-Seite
│   │   ├── setup/[token]/page.tsx # Erstanmeldungs-Passwort-Setup
│   │   ├── globals.css            # Tailwind Imports
│   │   ├── layout.tsx             # Root Layout
│   │   └── page.tsx               # Startseite
│   ├── lib/
│   │   ├── auth.ts                # NextAuth Konfiguration
│   │   └── prisma.ts              # Prisma Client Singleton
│   └── types/
│       └── next-auth.d.ts         # NextAuth Type Extensions
├── .env.example                   # Environment-Template
├── docker-compose.yml             # Docker Services (db, app, nginx)
├── Dockerfile                     # Multi-stage Next.js Build
├── CLAUDE.md                      # Diese Datei
└── requirements.md                # Anforderungen und Entscheide
```

## Workflow / Zusammenarbeit

Alain und Yves arbeiten beide via Claude Code am Repo. So laeuft die Zusammenarbeit:

### Entwicklungsprozess

1. **Feature-Branches:** Jede Aenderung auf einem eigenen Branch (nie direkt auf `main`)
2. **Aenderungen committen & pushen** auf den eigenen Branch
3. **Wenn fertig:** Claude prueft ob der Branch sauber auf `main` gemerged werden kann

### Merge-Prozess (Aufgabe fuer Claude)

Bevor ein Branch auf `main` gemerged wird, prueft Claude:

1. **Branches vergleichen:** `git diff main...<branch>` - Was hat sich geaendert?
2. **Konflikte pruefen:** Gibt es Merge-Konflikte mit `main`?
3. **Entscheidung:**
   - **Keine Konflikte, sinnvolle Aenderungen:** Direkt mergen auf `main`
   - **Einfache Konflikte** (z.B. verschiedene Stellen geaendert): Claude loest sie selbststaendig und merged
   - **Inhaltliche Konflikte** (z.B. gleiche Stelle anders geaendert, widersprüchliche Entscheide, Architektur-Fragen): **Claude fragt den User** bevor er merged. Nie stillschweigend eine Version bevorzugen!
4. **Nach dem Merge:** CLAUDE.md und requirements.md aktualisieren falls noetig

### Auto-Deploy auf Server

Nach einem Merge auf `main` passiert automatisch:

1. GitHub Actions Workflow wird getriggert (`.github/workflows/deploy.yml`)
2. GitHub verbindet sich via SSH zum Infomaniak VPS
3. Auf dem Server: `git pull origin main` + `docker compose up -d --build`
4. Prisma-Migrationen werden ausgefuehrt
5. Die Aenderungen sind live unter `app.felsenau.org`

**Wichtig:** Weil `main` direkt deployed wird, muss der Code vor dem Merge funktionieren. Kaputte Aenderungen auf `main` = kaputte Live-App.

### Dokumentation als Bruecke

- **CLAUDE.md** und **requirements.md** sind die Bruecke zwischen Alains und Yves' Sessions
- **Changelog in requirements.md** fuehren, damit der andere sieht was sich geaendert hat
- Beide Dateien nach relevanten Aenderungen aktualisieren

### Wichtig fuer Claude

- **Vor jeder Aenderung:** `CLAUDE.md`, `requirements.md` und `ideenliste.md` lesen um den aktuellen Stand zu kennen
- **Bei Fragen zu Ideen/Features:** GitHub Issues im Repo pruefen - Bewohner melden Ideen/Bugs ueber die App, die als Issues landen
- **Nach relevanten Aenderungen:** Dokumentation aktualisieren (CLAUDE.md, requirements.md, ideenliste.md, README.md)
- **Bei Konflikten:** Immer den User fragen, nie stillschweigend eine Version bevorzugen
- **Learnings und Sackgassen** dokumentieren, damit der andere davon profitiert
- **Vor dem Merge auf main:** Pruefen ob der Code sinnvoll ist und keine offensichtlichen Fehler hat

## Konventionen

- Dokumentation in Deutsch (Code und Variablen auf Englisch)
- `CLAUDE.md` ist die zentrale Anlaufstelle fuer Claude Code - hier steht alles, was Claude wissen muss
- `requirements.md` haelt alle Anforderungen, Entscheide und offene Fragen fest
- `ideenliste.md` sammelt Ideen und Einfaelle (locker, unstrukturiert)
- **GitHub Issues** pruefen wenn nach Ideen/Bugs gefragt wird (Issues werden auch ueber die App erstellt)
- Commits: klar und beschreibend, auf Englisch
- Branching: Feature-Branches, kein direkter Push auf `main`
- TypeScript: strikter Modus, kein `any`

## Design-System "Haus bei Nacht" (Redesign ab 2026-12, Branch `redesign`)

- Farben als Tailwind `night-*` (tailwind.config.ts): Hintergrund `night-bg` #0e1116, Karten `night-card` #161a22 mit Rand `night-line`, Text `night-text`, gedämpft `night-muted`.
- Akzente mit fester Bedeutung: `night-aqua` #62d0ff = Wasser/Aktion, `night-amber` #ffb547 = fertig/warm (Sauna), `night-lilac` #b9a4ff = Spinnerei, `night-bean` #c8a37a = Kaffee.
- Schrift: Space Grotesk (`font-grotesk`) für Titel und Zahlen, Inter für Text.
- Karten `rounded-[24px]`, Knöpfe rund (`rounded-full`), Touch-Ziele mind. 44 px.
- Komponenten in `src/components/v2/`: `HomeV2` (Start), `LaundryWidget` (Waschküche + Tumbler), `widgets.tsx` (alle Start-Widgets), `AllesSheet`, `BottomNavV2`, `Sheet`.
- Neues Widget = Eintrag in `HOME_BLOCK_IDS`/`DEFAULT_WIDGET_SIZES` (home-layout.ts) + Fall in `Widget()` und `WIDGET_LABELS` (widgets.tsx).
- Alte Komponenten (`HomeScreen`, `BottomNav`, `HamburgerMenu`, `LaundryTimers`) sind noch im Repo, aber nicht mehr eingebunden. Löschen, sobald alle Seiten umgestellt sind.

## Design-System (von Alains Prototyp, alt)

- Hintergrund: `#0a0a0a` (sehr dunkel)
- Panels: halbtransparent mit Gradient
- Akzent: `#b8f068` (Gruen), Sekundaer: `#ff6b2b` (Orange)
- Isometrische Schatten: `--iso-shadow`, `--iso-shadow-lg`
- Glow-Effekte: `--glow-green`, `--glow-orange`
- Cards: `perspective(800px) rotateX(0.5deg)`, `.card.iso` mit gruenem Border-Left + Glow
- Schriften: Space Mono (mono/labels) + DM Sans (body)
- Mobile-first, max-width 560px

> **TODO:** Design-System auf Tailwind uebertragen.

## Learnings

> Hier werden Erkenntnisse festgehalten, die fuer zukuenftige Sessions relevant sind.

- Alain hat bereits einen funktionierenden Prototyp erstellt bevor Yves dazukam. Immer zuerst `main` pruefen ob schon Code existiert.
- npm-Pfad auf Alains Mac: `/opt/homebrew/bin/npm` (PATH-Issue)
- **PostgreSQL Enum-Werte:** Neue Enum-Werte (`ALTER TYPE ... ADD VALUE`) muessen in einer separaten Migration committed werden, BEVOR sie in Tabellen verwendet werden. Sonst Fehler `55P04 unsafe use of new value`. Also: Migration 1 = Enum erweitern, Migration 2 = Enum verwenden.
- **Docker Build Cache:** `--no-cache` dauert 4-5 Min. Besser: `CACHEBUST` Build-Arg im Dockerfile um nur ab `COPY . .` neu zu bauen.
- **Fehlgeschlagene Prisma-Migration:** Manuell aus `_prisma_migrations` loeschen: `DELETE FROM _prisma_migrations WHERE migration_name = '...';`
- **Eine gescheiterte Migration blockiert ALLE folgenden (P3009), still (Sept 2026):** Der Container startet trotzdem (`migrate deploy || echo WARN`), die App laeuft dann gegen ein altes Schema — Symptome tauchen erst auf, wenn spaeter eine Migration eine Spalte hinzufuegt, die der Code braucht (hier: 0095 scheiterte, 0096/0097 liefen nie, 0097 fehlte → /api/profile + Meine WG 500). `prisma/pre-migrate.js` loest seither fehlgeschlagene Eintraege automatisch und legt kritische Spalten idempotent an. Regeln: Daten-Aufraeum-Migrationen immer in `DO $$ ... EXCEPTION WHEN OTHERS` wrappen; `ADD COLUMN IF NOT EXISTS`; nach jedem Deploy mit Migration einmal `docker compose logs app | grep -i migrat` anschauen. **Bis die Ursache auf dem Server geklaert ist: jede neue Migration, deren Spalte/Tabelle der Code sofort braucht, zusaetzlich in `ENSURE_SQL` in `prisma/pre-migrate.js` eintragen** (idempotent, FK-Constraints ueber `pg_constraint`-Guard) — sonst laeuft der neue Code gegen ein altes Schema (passiert am 26.09. zweimal: 0097, dann 0098/0099).
- **Performance auf Mobile (Sept 2026):** Die App fuehlte sich "langsam" an. Ursachen: (1) Home feuerte ~17 Requests beim Mount + 5 Polling-Schleifen (Drohne 12s, Sauna 15s, Waesche 30s ...) von ~25 offenen PWAs → Dauerlast auf dem VPS; (2) `backdrop-filter: blur()` auf vielen kleinen Elementen (Pinnwand-Notizen, Header-Badges) + 15 geblurrte animierte Partikel → Scroll-Jank auf iOS. Regel ab jetzt: Polling ≥ 60s ausser auf der Detailseite der Sache selbst, `if (document.hidden) return` in jedem Intervall, `backdrop-filter` nur fuer einzelne grosse Flaechen (Overlays), nie fuer Listen-Elemente.
- **Profilbilder nie im Listen-JSON (Sept 2026):** `users.avatar` ist eine Base64-Data-URL (bis 700 KB). `/api/users` lieferte alle 25 Bewohner:innen inkl. Bild = mehrere MB pro Aufruf, geladen bei jedem Termine-Tab und jeder Termin-Detailseite — das war der Hauptgrund fuer die 2-4 s Verzoegerung beim Navigieren. Regel: in Prisma-Selects immer `USER_AVATAR_SELECT` + `withAvatarUrl()` aus `src/lib/avatar.ts` verwenden, nie `avatar: true`. Das Bild kommt ueber `/api/users/[id]/avatar?v=<avatarUpdatedAt>` mit immutable-Cache.
- **Let's Encrypt:** Der `certbot`-Container in docker-compose hatte kein Command und hat nie erneuert → Cert lief ab. Jetzt: Renewal-Loop im Container + `certbot renew` im Deploy-Workflow.

- **Home-Bloecke (Sept 2026):** `HomeScreen.tsx` rendert die Kacheln als Bloecke ueber `HomeLayoutGrid` in der pro Person gespeicherten Reihenfolge (`users.homeLayout`, Typen/Defaults in `src/lib/home-layout.ts`). Neue Kachel = neue ID in `HOME_BLOCK_IDS` + Label + Eintrag in `DEFAULT_HOME_LAYOUT.order` + `blocks`-Definition in HomeScreen (Groesse half/third/full). Bestehende Layouts bekommen neue Bloecke automatisch hinten angehaengt (`normalizeHomeLayout`).

## Sackgassen / Was nicht funktioniert hat

> Hier werden Ansaetze dokumentiert, die verworfen wurden - inkl. Grund. Das verhindert, dass wir denselben Fehler zweimal machen.

- **Vite + React Router** als Framework -> Migriert auf Next.js (Full-Stack, API Routes integriert, kein separater Backend-Server noetig)
- **Triple-Tap-Easter-Egg als Trigger fuer die Drohne** -> Unsichtbarer 160px-Hotspot ueber der Pyramide wurde staendig versehentlich ausgeloest (Flug + Push an alle). Ersetzt durch bewussten Button im Hamburger-Menu mit Bestaetigung + Auto-Landung nach 30 Min.
- **Beschaffung (/einkauf) auf Haus-Ebene** -> wurde nicht genutzt, entfernt (Sept 2026). Die WG-interne Einkaufsliste unter /meine-wg bleibt.
- **Wetter + Aare-Temperatur auf Home** -> nette Spielerei, aber nicht genutzt und zwei externe Requests pro Home-Load. Entfernt.
- **"Wenigste Zahlungen" (Greedy-Settlement) in der Oatly-Kasse** -> mathematisch korrekt, aber fuer die WG unverstaendlich ("weshalb soll Nici Ambar zahlen, Ambar schuldet doch Alain?"). Ersetzt durch paarweise Verrechnung: jede Person schuldet jeder Kaeuferin ihren Anteil, gegenseitig verrechnet. Mehr Zahlungen, aber jede einzelne ist erklaerbar.
- **Generische WG-Kasse (Splitwise-artig)** -> vorgeschlagen, von Alain abgelehnt; gewuenscht war explizit eine Oatly-Hafermilch-Kasse (`src/lib/hafermilch.ts`). Die Rechenlogik (computeBalances/settle) ist trotzdem produktneutral und koennte spaeter fuer eine Kasse wiederverwendet werden. Neue Notification-Kinds brauchen einen Enum-Wert (separate Migration!) — deshalb nutzt die Kasse den bestehenden Kind `WG_EINKAUF_COMMENT` (steuert nur die Pref notifyMeineWg).

## Offene Fragen

- ~~Was genau ist der Zweck / die Vision von via1-app?~~ -> Geklaert: Hausgemeinschafts-Organisation
- ~~Welcher Tech Stack soll verwendet werden?~~ -> Geklaert: Next.js + PostgreSQL + Prisma + R3F (siehe Tech Stack)
- ~~Hosting / Deployment - wo soll die App laufen?~~ -> Geklaert: Infomaniak VPS, Docker, app.felsenau.org
- ~~Authentifizierung?~~ -> NextAuth.js, Credentials, Erstanmeldungs-Workflow
- Gibt es bestehende Designs oder Mockups?
- Soll es eine native App geben oder reicht eine responsive Web-App?
- Sollen Bewohner eigene Avatare hochladen oder aus vordefinierten waehlen?
- 3D-Modell: Wer erstellt das Modell? Gibt es Grundrisse/Plaene vom Haus?
- Wie detailliert soll das 3D-Modell sein? (Jedes Zimmer vs. nur Wohnungen/Stockwerke)
- Sauna-Temperatur: Gibt es einen Sensor oder wird manuell eingetragen? (Shelly? MQTT? API?)
- App-Name: Noch nicht definiert (Domain ist app.felsenau.org)

## Deployment

- **VPS:** Infomaniak VPS, Zugang via SSH (Server stellt SSH-Key)
- **Domain:** app.felsenau.org
- **Auto-Deploy:** GitHub Actions Workflow, triggered bei Push auf `main`
- **Ablauf:** Claude merged PR auf `main` -> GitHub Action baut Docker Image -> Deploy via SSH auf VPS
- **Rollback:** Vorheriges Docker Image taggen, bei Problemen darauf zurueckswitchen (dokumentiert in `docs/server-setup.md`)

### Erstbenutzer

Beim ersten Setup werden 2 User angelegt:
- **Alain** 
- **Yves**

Beide muessen bei Erstanmeldung ein Passwort setzen (Einladungs-/Setup-Token-Workflow).

## Wichtige Befehle

```bash
# Lokal entwickeln
npm run dev              # Next.js Dev-Server (http://localhost:3000)
npm run build            # Production Build
npm run lint             # ESLint
npx prisma migrate dev   # DB-Migration ausfuehren
npx prisma studio        # DB-GUI

# Docker (lokal oder Server)
docker compose up -d     # Alle Services starten
docker compose down      # Alle Services stoppen
docker compose logs -f   # Logs anzeigen
docker compose up -d --build  # Rebuild und starten
```
