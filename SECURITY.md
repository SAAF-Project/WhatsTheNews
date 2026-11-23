# Beveiligingsgrenzen

Deze app is een lokale nieuwsprototype. De standaardhost is `127.0.0.1`.
Er is geen login, rollenmodel, CSRF-bescherming, rate limit of servermatig
kostenplafond. Een bereikbare `/report`-aanvraag kan feeds en eventueel het
geconfigureerde model aanspreken. Een niet-lokale `HOST` vereist eerst een apart
beveiligingsontwerp; publiceren als bedrijfsdienst valt buiten deze versie.

Meld kwetsbaarheden via private vulnerability reporting als dat op deze repo
beschikbaar is, anders via een reeds vertrouwd privékanaal naar een bestaande
maintainer. Zet geen sleutels, vertrouwelijke feeds of exploiteerbare details in
publieke issues. Een geaccepteerde eigenaar, vaste meldroute en responstermijn
zijn nog niet vastgesteld.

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
budgetcontrole en volledige/valide modelantwoorden zijn niet aangetoond door CI.
Trefwoordindeling met artikelweergave gebruikt geen model; samenvattingsweergave
kan ook bij trefwoordindeling een model oproepen zodra een sleutel aanwezig is.

De app heeft geen database of duurzaam bewijsdossier. Configuratie, operationele
logs en geëxporteerde browserrapporten hebben eigen toegangs- en bewaarbeleid
nodig. De dependency-lock reproduceert pakketversies maar verleent geen rechten
op deze repository: een repositorylicentie en geaccepteerd eigenaarschap ontbreken.
