# SAAF RSS Nieuwsapp

Kleine Node-app zonder externe dependencies die nieuws uit een gekozen tijdsvenster ophaalt uit RSS-feeds, per onderwerp groepeert en als HTML teruggeeft.

## Bronnen

- DNB: officiële RSS-feed
- AFM: officiële RSS-feed
- FD: configureerbare feed via `FD_FEED_URL`
  - standaard staat deze op een nieuws-RSS fallback voor `fd.nl`
- NCSC Nieuws: officiële feed over cyberdreigingen en digitale weerbaarheid
- NCSC Advisories: officiële feed met security advisories
- ECB Press: officiële feed met ECB-persberichten en speeches
- BIS Press: officiële feed met BIS-persberichten
- NIST Cybersecurity: officiële feed met cybersecurity-updates en standaarden

## Starten

```bash
npm start
```

Open daarna `http://localhost:3000/`.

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

- de interface in het Nederlands of Engels kunt tonen
- kunt kiezen welke RSS-feeds worden meegenomen
- een tijdsvenster kunt kiezen uit dag, week, maand, kwartaal, halfjaar of jaar
- categorieen kunt filteren via een tekstveld met suggesties
- eigen categorieen kunt toevoegen als extra trefwoorden voor de indeling
- kunt kiezen tussen AI-categorisatie (Claude) of trefwoordgebaseerde categorisatie

## Configuratie

- `ANTHROPIC_API_KEY`: API-sleutel voor Claude AI-categorisatie (optioneel; zonder sleutel worden trefwoorden gebruikt)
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
