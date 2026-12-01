# WhatsTheNews: criteria en bewijs

Dit is een voorstel voor controleerbare criteria bij de bestaande negen
repository-standaarden, geen nieuwe SAAF-norm. Eigenaarsacceptatie ontbreekt.
Een niet uitgevoerde controle of modelbeoordeling blijft **niet beoordeeld**.

Voer `npm ci --ignore-scripts --no-audit --no-fund` en `npm test` uit.
CI gebruikt Node 24/26, de bestaande dependency-lock en een alleen-lezen token.
Rapporteer commit, run-URL en Node-versie bij het testresultaat. De fixtures zijn
synthetisch; er zijn geen nieuwsfeeds, echte modelproviders of klanten benaderd.

| ID | Criterium | Bewijs en grens |
|---|---|---|
| WTN-01 [code] | RSS/Atom-fixtures behouden bron, publicatietijd, tekst en veilige bronlink. | `feed-boundaries.test.js`; bestaande RSS- en categorisatietests in `server.test.js` blijven behouden. Geen volledige XML-conformiteit. |
| WTN-02 [code] | Een lege geldige feed is anders dan HTML/fouttekst of een afgebroken feed; HTTP- en transportfouten blijven zichtbaar per bron. Een rapport met alleen uitgevallen bronnen geeft HTTP 502. Een gedeeltelijke meting meldt de ontbrekende brondekking. | Synthetische XML en nagebootste `fetch`-responses; geen bewijs dat huidige live bron-URL's werken. |
| WTN-03 [code] | Onveilige/relatieve/credentialhoudende links worden niet als artikel ingelezen; rendering laat geen actief JavaScript of ongeëscapete artikel-/modeltekst door. | Positieve HTTPS-fixtures en negatieve URI/HTML-cases in beide weergaven; geen volledige browserpenetratietest. |
| WTN-04 [code] | Tijdsvenster en categorie-/bronselectie behouden hun werking. Een expliciete selectie van Overig toont de niet-ingedeelde berichten. Het standaardoverzicht laat deze categorie weg. | Selectiegevallen in `server.test.js` en datumgrenzen in `feed-boundaries.test.js`. Trefwoorden kunnen inhoudelijk onjuist zijn. |
| WTN-05 [code] | Import voor tests leest geen lokale `.env` en start geen listener. Tests hebben geen providersleutel en weigeren netwerkverkeer. | Apart kindproces met een synthetische `.env`, plus fetch/DNS/TCP/HTTPS-weigerproeven. Geen productie-sandboxclaim. |
| WTN-06 [code] | PR-controles voeren dezelfde offline tests uit zonder installscripts, productiesecrets of schrijfrechten. | `.github/workflows/ci.yml`, `package-lock.json`, `test-support/offline.mjs`. Pakketdownload voor installatie is apart van de netwerkgeblokkeerde tests. |
| WTN-07 [llm] | Modelcategorisatie en samenvattingen zijn volledig, juist, brongebonden en bestand tegen instructies in feedtekst. | **Niet beoordeeld**: geen modelrun/evaluatieset uitgevoerd. Synthetische contractvalidatie (WTN-09) bewijst geen inhoudelijke juistheid; expliciet als Overig ingedeelde resultaten vereisen inhoudelijke review. |
| WTN-08 [human] | Een bevoegde eigenaar accepteert bronnen/rechten, providergegevensverwerking, budget, toegangsmodel en verspreiding van rapporten. | **Niet beoordeeld**: eigenaar/CODEOWNERS, licentie, verwerkingsovereenkomst, regio/retentie en bedrijfsautorisatie blijven open. |
| WTN-09 [code] | Alleen normaal voltooide tekstuitvoer met een volledig, uniek, binnen de batch vallend indexbereik en geldige categorienamen/tekstsamenvattingen wordt toegepast. Bij onvolledige uitvoer of providerfouten blijven oorspronkelijke trefwoorden/artikelen intact en is de fallback zichtbaar. | Twaalf tests in `model-output.test.js`, inclusief twee batches, afgebroken `[]`, extra inhoud, dubbele/ontbrekende indexen en een numerieke samenvatting. De volledige lokale suite telt 32 tests. Geen echte providerproef of inhoudelijke modelscore. |

De metadata in `agent.yaml` is beschrijvend (`confirmed: false`). Een groen
testresultaat betekent dat deze fixtures werken op deze commit, niet dat een
nieuwsrapport volledig is of dat het prototype als betaalde bedrijfsdienst klaar is.
