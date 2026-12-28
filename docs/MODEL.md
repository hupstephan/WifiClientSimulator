# Het rekenmodel

De getallen met **aanname** zijn redelijke startwaarden, geen meetresultaten. Vervang ze door eigen metingen als je die hebt.

## Signaal

`RSSI = zendvermogen + antennewinst - FSPL(1 m) - 10 * n * log10(afstand) - muren + schommeling`

- FSPL op 1 m: `20 * log10(MHz) - 27,55`.
- `n` is de padverliesexponent. Vrije ruimte is 2, standaard hier 2,5 (**aanname**), omdat muren apart meetellen.
- De afstand is driedimensionaal, met de client op 1,1 m hoogte.
- De schommeling is een traag variërende ruis, standaard 2 dB (**aanname**).
- Demping per materiaal (2,4 / 5 / 6 GHz, **aanname**, aan te passen per materiaal en per muur): buitenmuur 12/18/22, gips 3/4/5, steen 6/10/12, beton 12/20/24, gewoon glas 3/6/7, HR-glas met coating 15/25/28, deur 3/4/5 dB. Gepubliceerde tabellen lopen flink uiteen [1][2].
- Een open deur dempt niet. Een deur gaat open als iemand erdoorheen loopt.

## Verdiepingen

- Elke vloer kost extra (2,4 / 5 / 6 GHz, **aanname**): beton 15/20/23 dB, hout 8/11/13 dB.
- Muren tellen alleen mee op het stuk van de lijn dat door die verdieping loopt.
- De trap gaat 0,35 m/s omhoog, de lift 1 m/s. In de lift komt er 12/20/24 dB demping bij (**aanname**). Wachten op de lift zit er niet in.
- Openingen zoals een trapgat of vide verlagen de demping niet.

## Ruis en datasnelheid

- Ruis: `-174 + 10 * log10(bandbreedte in Hz) + 7 dB` ruisgetal. Dat is -94 dBm bij 20 MHz.
- Radio's op een overlappend kanaal die de eigen AP niet hoort, tellen mee als interferentie, naar de tijd dat ze zelf zenden.
- Snelheid: `subcarriers * bits per subcarrier * streams / (symbooltijd + guard interval)`.
  - Wi-Fi 4 en 5: symbooltijd 3,2 µs, guard interval 0,4 of 0,8 µs. Wi-Fi 4 gaat tot MCS 7, 40 MHz en 4 streams. Een Wi-Fi 5-AP werkt op 2,4 GHz als Wi-Fi 4.
  - Wi-Fi 6 en 7: symbooltijd 12,8 µs, guard interval 0,8, 1,6 of 3,2 µs. 0,4 µs bestaat hier niet [3].
- Lange reflecties: het deel van de energie dat na het guard interval binnenkomt, werkt als extra ruis. Model: exponentieel profiel met de ingestelde lengte (standaard 50 ns, **aanname**).
- Wi-Fi 5 gaat op 20 MHz tot MCS 8, en 320 MHz geldt alleen voor Wi-Fi 7-clients.
- De SNR-drempels per MCS zijn een **aanname** aan de voorzichtige kant.
- Antenneverschil per soort apparaat: laptop 0 dB (de maat), tablet -2 dB, telefoon -7 dB, instelbaar bij Clients. Het geldt voor ontvangen en zenden. De kaart, de dekking en automatisch plaatsen rekenen met het apparaat dat je bij "Seen by" kiest (standaard laptop).
- Uplink wordt apart berekend met het lagere zendvermogen van de client.

## Airtime

Elke zendbeurt kost wachttijd (38, 66 of 100 µs voor spraak, video en data), 92 µs voor preamble en bevestiging, en de data zelf. De opbouw per radio:

| Deel | Betekenis |
|---|---|
| Data | De nuttige inhoud |
| Overhead | Wachten, preamble en bevestiging |
| Opnieuw verzonden | Hertransmissies door zwak signaal of botsingen |
| Beacons | 12 korte beheerframes per seconde per SSID, op de laagste snelheid |
| Andere AP's | Zendtijd van AP's op hetzelfde kanaal die elkaar boven -82 dBm horen (-72 met BSS coloring) |
| Buren en storing | Ingesteld bij Netwerk |

- Gewone data (TCP) past zich aan de vrije zendtijd aan. Spraak en video doen dat maar beperkt en verliezen dan pakketten.
- **OFDMA**: clients met data in de wachtrij delen de overhead van een zendbeurt, tot 4 clients op 20 MHz, 6 op 40 en 8 op 80 MHz, met 50 µs extra voor aansturing (**aanname**). NIST zag dat consumenten-AP's OFDMA pas gebruiken vanaf twee zendende clients met elk ruim 100 pakketten per seconde [4]. De winst in de praktijk hangt dus sterk af van het merk.
- **MU-MIMO**: vanaf Wi-Fi 5, alleen voor stilstaande clients met sterk signaal en grote downloads. Winst 35% bij 2 clients, hoogstens 60% (**aanname**). Zebra noemt gemiddeld ongeveer 50% bij 4 tot 6 apparaten en 20% bij meer [5].
- **Meer antennes dan de client heeft**: beamforming en betere ontvangst leveren een deel van de theoretische antennewinst op (50% omlaag, 70% omhoog, **aanname**).
- **Dubbele radio**: het AP verdeelt clients over beide radio's.

Responstijd = twee keer de wifi-vertraging, die groeit met `bezetting / (1 - bezetting)`, plus de ingestelde responstijd van internet.

## Roaming

1. Onder de drempel (standaard -70 dBm, MacBook -75 dBm [6]) gaat de client scannen: 1,3 tot 2,2 s, of 0,15 tot 0,3 s met 802.11k (**aanname**).
2. Hij stapt alleen over als het nieuwe AP zelf sterker is dan de drempel (of het huidige signaal al 10 dB onder de drempel zit, **aanname**) en duidelijk beter is dan het huidige, gemeten in gewone dB. Voldoen er meer, dan heeft 5 of 6 GHz de voorkeur boven 2,4 GHz (**aanname**: 8 en 10 dB). Standaard is dat 8 dB, MacBook 12 dB [6]. Onder -76 dBm scant hij korter en vaker (**aanname**).
   Een zwak signaal verbreekt de verbinding niet. Eerst zakt de snelheid en stijgt het verlies. Kan de client de beacons niet meer lezen, dan zoekt hij met spoed (0,1 tot 0,4 s) en neemt hij elk AP dat minstens 3 dB sterker is. Boven -85 dBm verbreekt de verbinding nooit, welke minimumsnelheid je ook kiest (**aanname**, op verzoek): de client valt terug op 20 MHz, zendt steeds opnieuw en de responstijd loopt op, tot ongeveer 500 ms. Om het schommelen van het signaal op te vangen, ligt de echte grens op -88 dBm. Pas na 5 s daaronder geeft hij de verbinding op (**aanname**; op een ath10k-client is 5 tot 6 s waargenomen, zie patchwork.kernel.org 25579510). De eisen van een gebied kleuren alleen de client en hebben geen invloed op de verbinding.
3. De onderbreking is de som van deze stappen (**aanname**):

| Stap | Tijd |
|---|---|
| Authenticatie en reassociatie | 15 ms |
| SAE (alleen WPA3-SAE) | 45 ms |
| 802.1X/EAP | 9 keer de RADIUS-responstijd + 60 ms |
| 4-way handshake | 25 ms |
| **Of met 802.11r, in plaats van alles hierboven** | 30 ms |
| Wachttijd en hertransmissies, altijd | 3 tot 15 ms, plus 40 ms bij zwak signaal |

AP's met een profiel volgen de 802.11r-, k- en v-instelling van dat profiel. Voor AP's zonder profiel geldt het volgende. Per AP is aan te geven of het 802.11r, k en v kan. 802.11r telt alleen als het netwerk, het apparaat, het oude en het nieuwe AP het kunnen. Voor 802.11k en v telt het AP waar het apparaat op zit. MLO (Wi-Fi 7) is niet gemodelleerd.

De grens van 150 ms waarboven een roam "traag" heet, is een gangbare richtlijn voor spraak.

## Gesprekskwaliteit

Een vereenvoudigd E-model (gebaseerd op ITU-T G.107), met 40 ms jitterbuffer en een codec die redelijk tegen verlies kan. "Goed" is een MOS van 3,8 of hoger. Een roam onder 150 ms rekent het model als niet merkbaar (**aanname**, een gangbare richtlijn voor spraak). Die grens is hard: rond 150 ms maakt een paar milliseconden dus veel uit. Duurt hij langer, dan telt hij als onderbreking zolang hij duurt; daarna bepaalt alleen de verbinding met het nieuwe AP de score. Pakketverlies loopt op onder ongeveer 12 dB SNR (**aanname**), dus een client die te laat roamt heeft vooral vóór de roam last.

## Cijfer en oorzaken

Bij bellen en Teams is het cijfer de MOS, omgerekend naar 0 tot 10. Bij ander gebruik telt hoe snel een webpagina opent. Daarna gaat er 0,6 punt af per dB onder de ontwerpgrens (-67 dBm voor bellen en Teams, -70 voor data, -75 voor achtergronddata; de aftrek is een **aanname**). Onder 8 zoekt het model de oorzaak, in deze volgorde: verbinding weg, plakkende client, roam, drukte, zwak signaal, storing, internet.

## Mensen met meer apparaten

Elk apparaat heeft een eigen verbinding, airtime en roaminggedrag, op dezelfde plek als zijn eigenaar. Achtergronddata is 8% van de tijd actief met 2 Mbps omlaag en 0,5 Mbps omhoog (**aanname**). Een laptop blijft ook tijdens het lopen verbonden.

Op de kaart bepaalt het slechtste apparaat de kleur. Standaard: oranje boven 150 ms vertraging (heen en terug) of 1% pakketverlies, rood boven 500 ms of 5%, of zonder verbinding. Pakketverlies is gemiddeld over ongeveer 2 seconden.

## Automatisch plaatsen en kanalen

- Plaatsen: steeds de plek kiezen die de meeste nieuwe vloer dekt, daarna bijschuiven en overbodige AP's weghalen. Doel: 97% van de vloer. Rondom stralende plafond-AP's; de gerichte vorm van echte plafondantennes zit er niet in.
- Kanalen: AP's die elkaar het hardst horen, of samen sterk bij mensen op de vloer binnenkomen, krijgen eerst een vrij kanaal, daarna wordt net zo lang geruild tot het niet beter wordt.
- EIRP-grenzen in Europa: 20 dBm op 2,4 GHz, 23 dBm op 5150-5350 MHz, 30 dBm op 5470-5725 MHz en 23 dBm binnen op 5945-6425 MHz [7].

## Advies

De adviezen volgen vaste regels op wat er in de simulatie gebeurde: trage roams (boven 150 ms), dekking onder 95%, weggevallen verbindingen, een radio die gemiddeld meer dan 50% bezet is, veel beacons, plakkende clients, WMM uit, trage internetverbinding en ontwerpfouten. Een test rekent 10 minuten met en zonder de aanpassing, met dezelfde looproutes. Een extra AP komt op de plek die de zwakke punten het meest helpt.

## Gebied

Is er een gebied aangegeven, dan tellen alleen vloer daarbinnen (en bereikbaar) mee voor dekking, automatisch plaatsen, kanalen, vermogen en advies. Mensen lopen alleen binnen het gebied en nooit door een uitgezonderd stuk. Een routestop die erbuiten ligt of zonder deur onbereikbaar is, schuift naar de dichtstbijzijnde bereikbare plek. Zonder gebied blijven ze binnen de buitenmuren. Is er een gebied, dan staat ook wie stilzit daarbinnen: wie er ver buiten stond, komt op een willekeurige plek in het gebied.

Per gebied gelden eisen voor signaal, SNR, datasnelheid, responstijd en pakketverlies. Elk apparaat in het gebied wordt daar elke tik aan getoetst. Een gebied kan ook de roamdrempel van de apparaten erbinnen bepalen; in het echt beslist het apparaat zelf. Signalen worden nog steeds door het hele gebouw berekend.

De herkenning loopt vanaf de rand van de tekening vol; wat droog blijft is het gebied. De gevoeligheid van 1 tot 10 verschuift de grens voor donker en licht, en de grootste opening die als dicht geldt: ongeveer 0,6 m bij 1 en 3,3 m bij 10.

## Radioprofiel

De opzet volgt de radioprofielen van ExtremeCloud IQ [8]. Wat het doet in dit model:

| Instelling | Effect |
|---|---|
| Laagste snelheid | Beacons gaan op deze snelheid, en onder het bijbehorende signaal kan de client ze niet meer lezen: 6 Mbps -86, 12 -83, 24 -78, 36 -74, 48 -70, 54 -68 dBm (**aanname**) |
| Toegestane kanalen | Op 5 GHz moeten alle 20 MHz-delen van een breed kanaal aan staan, op 6 GHz alleen het hoofdkanaal |
| Vast kanaal | Het kanalenplan houdt er rekening mee maar verandert het niet |
| Band steering | Het AP weigert 2,4 GHz als 5 of 6 GHz op hetzelfde AP boven -75 dBm binnenkomt |
| Client load balancing | Een AP met duidelijk meer clients of airtime weigert nieuwe clients die een rustiger AP boven -70 dBm horen (**aanname**) |
| Weiger onder SNR | Nieuwe clients met een zwakker signaal krijgen geen antwoord |
| Vermogen afstemmen | Verlaagt elk AP per 1 dB zolang de dekking op het doel blijft |

Radardetectie zelf (DFS-gebeurtenissen) zit er niet in.

## Muren herkennen

Zoekt horizontale en verticale lijnen, voegt dubbele lijnen samen, herkent glas aan drie lijnen of blauw, en deuren aan een kwartcirkel met deurblad die aan een muurlijn vastzit, ook als de lijn onder de deur doorloopt. Een opening tot 1,15 m tussen twee gelijke muren telt ook als deur. Stukken met dezelfde lijnstijl (dikte, aantal lijnen, vulling en tint) krijgen hetzelfde materiaal. Buiten is alles wat vanaf de rand bereikbaar is. Dikte bepaalt gips, steen of beton. Dat is een vermoeden: materiaal is op een tekening niet te zien. Schuine en ronde muren worden niet herkend.

## Bronnen

1. https://interline.pl/Information-and-Tips/Building-Materials-and-Wi-Fi-Signal-Loss-2.4-GHz-and-5-GHz
2. https://applied-ee.github.io/ee-notebook/docs/radio-rf/propagation/indoor-vs-outdoor-propagation
3. https://documentation.meraki.com/MR/WiFi_Basics_and_Best_Practices/Wi-Fi_6_%28802.11ax%29_Technical_Guide
4. https://nvlpubs.nist.gov/nistpubs/ir/2024/NIST.IR.8506.pdf
5. https://docs.zebra.com/us/en/mobile-computers/software/bm-6ghz-for-cisco-wlan-best-practices-guide-ditamap/c-6ghz-multiuser-mimo.html
6. https://support.apple.com/102002
7. https://www.juniper.net/documentation/us/en/hardware/ap-723h/topics/wireless-channel-restrictions.html
8. https://documentation.extremenetworks.com/XIQ/24r4/ug/GUID-63B36E97-B400-440D-A92D-46D3CC0DF5B4.shtml en https://documentation.extremenetworks.com/XIQ/24r4/ug/GUID-7223E7B9-7753-436E-8683-8CC06B929708.shtml

## Wat er niet in zit

Reflecties en multipath, antennerichting, DFS-gebeurtenissen, OKC en PMK-caching, automatische vermogensregeling en MLO, en fouten van specifieke drivers.
