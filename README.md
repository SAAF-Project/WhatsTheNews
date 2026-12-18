# SAAF RSS Nieuwsapp

## Doel / Purpose

Kleine Node-app met de Anthropic SDK als gelockte dependency die nieuws uit een gekozen tijdsvenster ophaalt uit RSS-feeds, per onderwerp groepeert en als HTML teruggeeft.

## Invoer en uitvoer / Inputs and outputs

Kies feeds, tijdsvenster, categoriefilter en weergave in het lokale formulier.
Het HTML-rapport toont de artikelen met bronlinks en de status van de gekozen feeds.
Bij gedeeltelijke dekking staan de geslaagde en mislukte bronnen bij het rapport.

## Geconfigureerde bronnen (live bereikbaarheid niet door CI getoetst)

- DNB: officiële RSS-feed
- AFM: officiële RSS-feed
- FD: configureerbare feed via `FD_FEED_URL`
  - standaard gebruikt de app een Google News-zoekfeed voor `site:fd.nl`
- NCSC Nieuws: officiële feed over cyberdreigingen en digitale weerbaarheid
- NCSC Advisories: officiële feed met security advisories
- ECB Press: officiële feed met ECB-persberichten en speeches
- BIS Press: officiële feed met BIS-persberichten
- NIST Cybersecurity: officiële feed met cybersecurity-updates en standaarden

## Starten / Quick start

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm start
```

Open daarna `http://localhost:3000/`. Gebruik Node 24 of 26; CI toetst beide versies. De standaardlistener is alleen lokaal (`127.0.0.1`). Dit prototype heeft geen login of kostenlimiet; stel het niet zonder aanvullende toegangscontrole als gedeelde dienst beschikbaar.

### Starten met Claude AI-categorisatie

De app kan artikelen via de Anthropic API automatisch categoriseren. Daarvoor is een API-sleutel nodig.

**Optie 1 — inline (eenmalig):**

```bash
ANTHROPIC_API_KEY=sk-ant-... npm start
```

**Optie 2 — via een `.env`-bestand (aanbevolen):**

Maak een bestand `.env` aan in de projectmap:

```
ANTHROPIC_API_KEY=sk-ant-...
```

Start daarna gewoon met:

```bash
npm start
```

De app laadt `.env` automatisch bij het opstarten. Je API-sleutel vind je op [console.anthropic.com](https://console.anthropic.com) onder **API Keys**. Zonder sleutel valt de app terug op trefwoordgebaseerde categorisatie.

De homepage op `http://localhost:3000/` bevat een formulier waarmee je:

- kunt kiezen welke RSS-feeds worden meegenomen
- een tijdsvenster kunt kiezen uit dag, week, maand, kwartaal, halfjaar of jaar
- categorieen kunt filteren via een tekstveld met suggesties
- eigen categorieen kunt toevoegen als extra trefwoorden voor de indeling
- kunt kiezen tussen AI-categorisatie (Claude) of trefwoordgebaseerde categorisatie

Bij uitval van alle gekozen feeds geeft het rapport HTTP 502 en blijft het aantal berichten onbekend. Als een deel beschikbaar is, toont het rapport de gevonden berichten en vermeldt het de uitgevallen bronnen. Een onbekende feed in de selectie geeft HTTP 400 vóór het ophalen.

## Configuratie

- `ANTHROPIC_API_KEY`: API-sleutel voor Claude AI-categorisatie (optioneel; zonder sleutel worden trefwoorden gebruikt)
- `HOST`: bindadres, standaard `127.0.0.1`; externe toegang vereist aanvullend beheer
- `PORT`: poort van de HTTP-server
- `REPORT_WINDOW_DAYS`: aantal dagen terugkijken, standaard `7`
- `DNB_FEED_URL`: overschrijft de DNB-feed
- `AFM_FEED_URL`: overschrijft de AFM-feed
- `FD_FEED_URL`: overschrijft de FD-feed
- `NCSC_NEWS_FEED_URL`: overschrijft de NCSC-nieuwsfeed
- `NCSC_ADVISORIES_FEED_URL`: overschrijft de NCSC-advisoriesfeed
- `ECB_PRESS_FEED_URL`: overschrijft de ECB-pressfeed
- `BIS_PRESS_FEED_URL`: overschrijft de BIS-pressfeed
- `NIST_CYBERSECURITY_FEED_URL`: overschrijft de NIST-cybersecurityfeed
- `REQUEST_TIMEOUT_MS`: timeout per feedrequest, standaard `12000`

## Testen

```bash
npm test
```

De testbootstrap verwijdert de providersleutel, laadt geen ontwikkelaars-`.env` en blokkeert fetch, DNS, TCP en HTTP. De 34 tests gebruiken synthetische RSS- en Atom-bestanden en nagebootste antwoorden. Installatie via `npm ci` downloadt de gelockte pakketten vóór deze offline controle.

## Werking en beperkingen / Limitations

- Trefwoordindeling met artikelweergave gebruikt geen model. AI-categorisatie en samenvattingsweergave kunnen met een sleutel wel Anthropic aanspreken; ook trefwoordindeling met samenvattingen kan een modeloproep doen. Controleer toestemming, gegevensvoorwaarden en kosten vooraf.
- RSS/Atom-HTML/foutpagina's en afgebroken feeds worden als bronfout getoond; een geldige lege feed blijft leeg. De controle bewaakt root en tagbalans en weigert DTD's. Dit is een beperkte regex-parser, geen volledige XML-validator. Berichten met onbruikbare datum/link worden weggelaten; toekomstige berichten vallen buiten het tijdvenster.
- Het tijdsvenster filtert op publicatiedatum. De app stelt geen maximum aan het aantal artikelen in een feed of rapport. Voor modelsamenvattingen worden per categorie maximaal 15 artikelen gebruikt, met maximaal 200 tekens per fragment.
- Artikel-URL's mogen alleen HTTP(S) zonder ingebedde credentials zijn. Dat maakt de inhoud achter die link niet vertrouwd. Feed- en modeltekst blijven gegevens, geen uitvoeringsopdrachten.
- Bronfouten zijn zichtbaar; een rapport zonder resultaten bewijst geen volledige brondekking. De categorie `Overig` omvat berichten waarvoor de modeluitvoer expliciet `null` geeft of waarvoor trefwoorden geen categorie vinden. Kies `Overig` in de categoriefilter om deze berichten te zien. Zonder categoriekeuze blijft `Overig` buiten het standaardoverzicht. Een modelantwoord moet normaal voltooid zijn, uit tekstblokken bestaan en voor iedere verwachte index precies één geldig resultaat bevatten. Afgebroken/ontbrekende/ongeldige uitvoer en providerfouten behouden de volledige oorspronkelijke trefwoordindeling of bronartikelen, met een zichtbare waarschuwing. Dit bewijst geen inhoudelijke juistheid.
- De provider, datalocatie, bewaartermijn, kostenbeheersing en inhoudelijke modelkwaliteit zijn niet door de synthetische tests beoordeeld. Er is geen duurzaam uitvoerings- of goedkeuringsdossier.

## Standaarden en eigenaarschap

[agent.yaml](agent.yaml) beschrijft het bestaande mandaat met `confirmed: false`; [AUDIT-CRITERIA.md](AUDIT-CRITERIA.md) koppelt controles aan testbewijs en onbekende uitkomsten. [Security notes](#security-notes) beschrijft de toegang en gegevensgrenzen. Dependencies staan in `package.json` en de bestaande `package-lock.json`; `npm ci` verandert deze lock niet en draait geen installscripts. CI gebruikt vastgepinde Actions en alleen leesrechten.

[CODEOWNERS](.github/CODEOWNERS) wijst de huidige repositorybeheerder aan voor tijdelijke review.
Het vaste onderhoudsmandaat en de repositorylicentie vragen afzonderlijke bevestiging.

AI hielp deze gebruikersinstructies bij te werken voor het SAAF-symposium op 8 december 2026.

## Security notes

Follow the [SAAF organization security policy](https://github.com/SAAF-Project/.github/blob/main/SECURITY.md) for private vulnerability reporting and response commitments. Keep credentials, customer records and private exploit details out of public issues and fixtures. Repository-specific technical boundaries follow below; accepted maintenance ownership remains a separate decision.

Deze app is een lokale nieuwsprototype. De standaardhost is `127.0.0.1`.
Er is geen login, rollenmodel, CSRF-bescherming, rate limit of servermatig
kostenplafond. Een bereikbare `/report`-aanvraag kan feeds en eventueel het
geconfigureerde model aanspreken. Een niet-lokale `HOST` vereist eerst een apart
beveiligingsontwerp; publiceren als bedrijfsdienst valt buiten deze versie.

Het CLI-startpad laadt `.env`; imports voor tests/hulpmiddelen doen dat niet.
Bewaar API-sleutels buiten Git. Testen gebruiken synthetische XML en nagebootste
fetch-antwoorden. De testbootstrap verwijdert de providersleutel en blokkeert
fetch/DNS/TCP/HTTP-ingangen; dit is geen productie-netwerksandbox.

Feed-URL's komen uit operatorconfiguratie. Opgehaalde titels, fragmenten, HTML,
links en modelantwoorden blijven onbetrouwbare data. De regex-feedparser is geen
volledige XML-validator; documentgrootte, redirects en endpoint-toegang zijn niet
uitputtend begrensd. Links worden beperkt tot HTTP(S) zonder ingebedde credentials;
HTML-uitvoer wordt ge-escaped. Dat beschermt niet tegen misleidende broninhoud.

AI-categorisatie verstuurt titels en maximaal 250 tekens per fragment naar het
geconfigureerde Anthropic-model. Samenvattingen versturen maximaal 15 artikelen
per categorie met maximaal 200 tekens per fragment. De huidige modelnaam staat
in `server.js`. Modelkwaliteit, promptinjectiebestendigheid, datalocatie, retentie,
budgetcontrole en feitelijke brongetrouwheid zijn niet aangetoond door CI. Voltooiingsstatus, volledige indexdekking en veldtypen worden wel met synthetische modelantwoorden gecontroleerd; geldige vorm is geen bewijs van juiste inhoud.
Trefwoordindeling met artikelweergave gebruikt geen model; samenvattingsweergave
kan ook bij trefwoordindeling een model oproepen zodra een sleutel aanwezig is.

De app heeft geen database of duurzaam bewijsdossier. Configuratie, operationele
logs en geëxporteerde browserrapporten hebben eigen toegangs- en bewaarbeleid
nodig. De dependency-lock reproduceert pakketversies maar verleent geen rechten
op deze repository: een repositorylicentie en geaccepteerd eigenaarschap ontbreken.

## Contribution and recovery note

Thank you for your contribution. In preparation for the SAAF symposium on
8 December 2026, this follow-up preserves the original contributions in
[PR #1](https://github.com/SAAF-Project/WhatsTheNews/pull/1) and merged
[PR #2](https://github.com/SAAF-Project/WhatsTheNews/pull/2), including their
author commits. It was prepared without prior individual coordination.
It repairs incomplete model responses and non-string summaries, using the same
provider/model and existing keyword/article fallback. No live feed or provider
was contacted by the tests. Validation is recorded in the PR and CI; a verified
complete bundle and restored clone are kept privately. Revert the follow-up
commit, or review a first-parent merge revert against later work; do not rewrite
history. Operational ownership and model-quality evaluation remain open.

## Licence

SAAF uses the [MIT licence](LICENSE) for its original work. See [coverage and exceptions](NOTICE.md) for the contributions covered here. Other authors retain their rights.
