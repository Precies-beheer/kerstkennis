# KerstKennis – De Grote Familiequiz

Multiplayer partygame voor 2 tot 16 spelers. De televisie toont het spel, iedereen speelt mee op zijn eigen telefoon. Node.js, Express en Socket.IO, zonder database en zonder externe diensten.

## Een spel starten

1. Open `/tv` op de televisie, of op een laptop met een HDMI-kabel. Kies **Nieuw spel starten**.
2. Scan de gele **host-QR-code** met je eigen telefoon. Kies een naam en een figuur. Je bent nu host en speelt gewoon mee.
3. De anderen scannen de **witte QR-code**, of gaan naar het adres op het scherm en typen de code van vier letters.
4. Kies op je telefoon de lengte en tik op **Start het spel**. Daarna loopt alles vanzelf. Met de gele knop **Host** kun je pauzeren, overslaan, naar de finale gaan of stoppen.

Handig om te weten:

- **Eerst proberen?** Tik in de lobby op *Vijf bots* en zet bij *Meer instellingen* de *Sneltest* aan. Haal de bots daarna weg met *Alle bots weg*.
- **Televisie doet het niet goed?** Open `/tv?compat=1` (zonder effecten) of `/diagnose`. Of open `/tv` op een laptop en vul de spelcode in: het spel gaat verder waar het was.
- **Laptop als host:** klik in de lobby op *Host openen op deze computer*. Zet het tv-venster op het tweede scherm; de toets F geeft volledig scherm.
- **Telefoon valt in slaap of iemand ververst de pagina:** de speler komt vanzelf terug met naam en punten.
- **Ander toestel nodig?** De host tikt bij die speler op *Ander toestel*. Daarna kan die speler drie minuten lang met dezelfde naam opnieuw meedoen.
- **Geen geluid?** Klik op de televisie één keer op *Geluid aanzetten*. Browsers eisen dat.

## Vragen toevoegen

De vragen staan in `data/vragen/*.json`. Zet eigen vragen in `data/vragen/eigen-vragen.json`:

```json
[
  {
    "id": "eigen-001",
    "categorie": "Onze familie",
    "moeilijkheid": "makkelijk",
    "type": "meerkeuze",
    "doelgroep": "iedereen",
    "vraag": "Waar gingen opa en oma op huwelijksreis heen?",
    "antwoorden": ["Texel", "Parijs", "Valkenburg", "Rome"],
    "juist": "Valkenburg",
    "weetje": "Het regende de hele week."
  }
]
```

- `moeilijkheid`: `makkelijk`, `gemiddeld` of `moeilijk`. `doelgroep`: `iedereen`, `jong`, `volwassen` of `oud`.
- `type`: `meerkeuze` (4 antwoorden), `waarnietwaar` (antwoorden precies `"Waar"` en `"Niet waar"`), `schatten` (`juist` is een getal, met `eenheid`; gebruik `"jaartal"` voor jaren) of `volgorde` (4 antwoorden in de juiste volgorde, zonder `juist`).
- Elk `id` mag maar één keer voorkomen. De volgorde van antwoorden wordt in het spel vanzelf door elkaar gehusseld.
- Controleren: `npm run check`. Het spel start niet met een foute vragenbank en vertelt welke vraag niet klopt.

Een vraag komt binnen een spel, en in vervolgspellen met dezelfde groep, maar één keer voor. Pas als alle vragen van een soort op zijn, kan er een terugkomen.

## Installeren op een server (Ubuntu/Debian met systemd)

```bash
curl -fsSL https://raw.githubusercontent.com/Precies-beheer/kerstkennis/main/install.sh | bash
```

Hetzelfde commando werkt het spel later ook bij (een lopend spel stopt dan). Het script gebruikt een eigen map (`/opt/kerstkennis`), een eigen gebruiker, een eigen Node.js en de dienst `kerstkennis` op poort 3090. Staat de firewall ufw aan, dan opent het alleen die poort. De dienst start vanzelf na een herstart en mag maximaal 220 MB geheugen gebruiken.

| Wat | Commando |
| --- | --- |
| Status en log | `systemctl status kerstkennis` en `journalctl -u kerstkennis -n 50` |
| Herstarten | `systemctl restart kerstkennis` |
| Instellingen | `/opt/kerstkennis/app/.env` (zie `.env.example`), daarna herstarten |
| Alles verwijderen | `bash /opt/kerstkennis/app/install.sh weg` |

**Zelf starten zonder script:** `npm ci --omit=dev`, `cp .env.example .env`, `npm start` (Node.js 18 of nieuwer).
**Met PM2:** `pm2 start src/server.js --name kerstkennis && pm2 save && pm2 startup`.
**Eigen subdomein met HTTPS:** zie `deploy/nginx.conf.example`. Zet dan `TRUST_PROXY=1` en `PUBLIC_URL` in `.env`.

## Adressen

| Adres | Doel |
| --- | --- |
| `/` | Startpagina |
| `/tv` | Televisiescherm (`?code=ABCD` opent een bestaand spel, `?compat=1` zonder effecten) |
| `/host` | Host: bedienen en meespelen |
| `/play` | Spelers (`/ABCD` werkt ook als korte link) |
| `/diagnose` | Test of een browser geschikt is |
| `/health` | Controle of de server draait |

## Testen

```bash
npm test                          # vragenbank en complete spellen via Socket.IO
node test/browser.js rondes       # schermen in een echte browser (vereist Playwright); ook: finale, straffen, formaten
```

De schermen zijn getest in Chromium op 720p, 1080p, 4K en telefoonformaat, en de code is geschreven voor oudere browsers (ES5). Op echte Samsung-, LG-, Sony- en Philips-televisies is het niet getest.

Een herstart van de server beëindigt lopende spellen. `deploy/node_modules.tar.gz` bevat de productiepakketten uit `package-lock.json`, zodat installeren op een kleine server weinig geheugen kost.

Alle tekeningen, geluiden en vragen zijn zelf gemaakt. Jingle Bells en Deck the Halls zijn rechtenvrij. `public/js/nosleep.min.js` is van Rich Tibbett (MIT-licentie).

## Spelen zonder tv

Open `/host` op je telefoon, kies **Nieuw spel maken** en laat de rest de QR-code op jouw telefoon scannen, of deel de uitnodiging via WhatsApp. Vragen, straffen, stand, finale en prijzen staan dan op alle telefoons. Geluid klinkt op de telefoon van de host als je dat aanzet. Koppel je later alsnog een tv, dan schakelt het spel vanzelf om.

## Geen browser op de tv? Spiegel een iPhone of iPad

1. Zet op de iPhone of iPad het beeld door met **Synchrone weergave** (bedieningspaneel) en kies de televisie.
2. Open in Safari het adres met `/tv` en kantel het toestel. Tik op **Nieuw spel starten**; daarmee gaan ook het geluid en het wakker houden aan.
3. Laat dit toestel zo liggen, aan de lader. De host en de spelers gebruiken een ander toestel.

Meer beeld: kies in Safari *Deel > Zet op beginscherm* en open het spel vanaf het beginscherm, dan verdwijnen de balken.
