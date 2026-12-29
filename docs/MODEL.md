# Het rekenmodel

In versie 0.29 zijn bereik, muren, roaming en WMM naast gepubliceerde bronnen gelegd (nummers 9 tot en met 20 onderaan). De getallen met **aanname** zijn redelijke startwaarden, geen meetresultaten. Vervang ze door eigen metingen als je die hebt.

## Signaal

`RSSI = zendvermogen + antennewinst - FSPL(1 m) - 20 * log10(min(afstand, 10)) - 10 * n * log10(afstand / 10, alleen voorbij 10 m) - muren + schommeling`

- FSPL op 1 m: `20 * log10(MHz) - 27,55`.
- De opbouw komt uit het kantoormodel van de Wi-Fi-standaardgroep IEEE TGax [9]: vrije ruimte tot 10 m, daarna steiler. TGax rekent daarna met 3,5; hier is `n` standaard 3 (**aanname**), omdat inrichting en muren anders dubbel tellen.
- Controle op 5,5 GHz tegen ITU-R P.1238-13 [10], verlies in dB bij een antenneversterking van 0:

| Afstand | Dit model, vrij | Dit model, 1 gipswand | ITU kantoor, vrij zicht | ITU kantoor, geen vrij zicht |
|---|---|---|---|---|
| 5 m | 61 | 65 | 60 | 65 |
| 10 m | 67 | 71 | 64 | 72 |
| 20 m | 76 | 80 | 69 | 79 |
| 30 m | 82 | 86 | 71 | 83 |
| 50 m | 88 | 92 | 75 | 89 |

  De ITU geeft zelf een spreiding van 4 tot 5 dB. In een grote lege hal met vrij zicht is dit model dus aan de voorzichtige kant; zet daar `n` op 2.
- De afstand is driedimensionaal, met de client op 1,1 m hoogte.
- De schommeling is een traag variërende ruis, standaard 2 dB (**aanname**).
- Demping per materiaal (2,4 / 5 / 6 GHz), ongeveer het midden van de bronnen, aan te passen per materiaal en per muur: buitenmuur 14/21/26, gips 3/4/5, steen 8/12/15, beton 15/26/30, gewoon glas 3/5/6, HR-glas met coating 23/27/30, deur 3/4/6 dB. De bronnen lopen flink uiteen: voor een enkele bakstenen muur op 5 GHz van 5 dB (berekend uit ITU-R P.2040 [13]) tot 15 dB (Huawei, 12 cm [11]). Gemeten op 6,75 GHz [12]: gipswand 2, helder glas 4, houten deur 6, betonblokken 13, HR-glas 30 tot 34 dB. Reken op 5 dB of meer verschil met een echte muur en meet het na.
- Een open deur dempt niet. Een deur gaat open als iemand erdoorheen loopt. De heatmap rekent dezelfde open deuren mee. Naast de rechte lijn door de opening telt ook het signaal dat om de rand van de opening buigt (scherpe rand, ITU-R P.526), als dat sterker is dan dwars door de muur.
- Automatisch plaatsen zoekt eerst hoeveel AP's nodig zijn en verdeelt ze daarna. Daarbij mag de dekking op de gevraagde waarde tot ongeveer 98% zakken, plekken onder −75 dBm worden daarbij zwaar afgestraft.

## Verdiepingen

- Elke vloer kost extra (2,4 / 5 / 6 GHz): beton 14/19/22 dB, hout 5/7/9 dB. De ITU noemt voor kantoren 14 dB op 2,4 GHz, 16 op 5,2 en 22 op 5,8 GHz, en voor een houten vloer 5 en 7 dB [10]. De waarden voor 6 GHz zijn een **aanname**.
- Muren tellen alleen mee op het stuk van de lijn dat door die verdieping loopt.
- De trap gaat 0,35 m/s omhoog, de lift 1 m/s. In de lift komt er 12/20/24 dB demping bij (**aanname**). Wachten op de lift zit er niet in.
- Openingen zoals een trapgat of vide verlagen de demping niet.

## Ruis en datasnelheid

- Ruis: `-174 + 10 * log10(bandbreedte in Hz) + 7 dB` ruisgetal. Dat is -94 dBm bij 20 MHz.
- Radio's op een overlappend kanaal die de eigen AP niet hoort, tellen mee als interferentie, naar de tijd dat ze zelf zenden.
- Snelheid: `subcarriers * bits per subcarrier * streams / (symbooltijd + guard interval)`.
  - Wi-Fi 4 en 5: symbooltijd 3,2 µs, guard interval 0,4 of 0,8 µs. Wi-Fi 4 gaat tot MCS 7, 40 MHz en 4 streams. Een Wi-Fi 5-AP werkt op 2,4 GHz als Wi-Fi 4.
  - Wi-Fi 6 en 7: symbooltijd 12,8 µs, guard interval 0,8, 1,6 of 3,2 µs. 0,4 µs bestaat hier niet [3].
- Lange reflecties: het deel van de energie dat na het guard interval binnenkomt, werkt als extra ruis. Model: exponentieel profiel met de ingestelde lengte (standaard 50 ns; de ITU geeft op 5,2 GHz een mediaan van 60 ns voor kantoren en 23 voor woningen [10]).
- Wi-Fi 5 gaat op 20 MHz tot MCS 8, en 320 MHz geldt alleen voor Wi-Fi 7-clients.
- De SNR-drempels per MCS zijn een **aanname** aan de voorzichtige kant.
- Antenneverschil per soort apparaat: laptop 0 dB (de maat), tablet -2 dB, telefoon -7 dB, instelbaar bij Clients. Het geldt voor ontvangen en zenden. De kaart, de dekking en automatisch plaatsen rekenen met het apparaat dat je bij "Seen by" kiest (standaard laptop).
- Uplink wordt apart berekend met het lagere zendvermogen van de client.

## Airtime

Elke zendbeurt kost wachttijd (43, 61 of 110 µs voor spraak, video en data; zonder WMM 102 µs voor alles), 92 µs voor preamble en bevestiging, en de data zelf. De opbouw per radio:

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

### Wat WMM doet

WMM verdeelt verkeer over vier klassen. De klasse met voorrang wacht korter voordat hij mag zenden (standaardwaarden uit [14]):

| Klasse | AIFSN | CWmin / CWmax | Langste zendbeurt |
|---|---|---|---|
| Spraak | 2 | 3 / 7 | 1,5 ms |
| Video | 2 | 7 / 15 | 3 ms |
| Gewone data | 3 | 15 / 1023 | geen extra |
| Achtergrond | 7 | 15 / 1023 | geen extra |

WMM maakt niets sneller als het rustig is. Op een kanaal dat voor 88% bezet was, mat CableLabs [14] voor een videogesprek: als gewone data ongeveer 255 tot 320 ms extra vertraging (99e percentiel), als video 160 tot 195 en als spraak minder dan 10 ms. In dit model krijgt spraak daarom 10% van de extra wachttijd, video 50% en data 100%. Zonder WMM heeft alles 100%. Het model rekent met gemiddelden; de pieken zijn in het echt een paar keer zo hoog.

Responstijd = twee keer de wifi-vertraging, die groeit met `bezetting / (1 - bezetting)`, plus de ingestelde responstijd van internet.

## Roaming

1. Onder de drempel (standaard -70 dBm, MacBook -75 dBm [6]) gaat de client scannen: 1,5 tot 3 s, of 0,15 tot 0,55 s met 802.11k. Gemeten [15]: iPhone 3,05 s zonder en 0,18 s met, een spraakbadge 1,71 en 0,56 s. Tijdens het scannen blijft de client verbonden, met iets meer vertraging.
2. Hij stapt alleen over als het nieuwe AP zelf sterker is dan de drempel (of het huidige signaal al 10 dB onder de drempel zit, **aanname**) en duidelijk beter is dan het huidige, gemeten in gewone dB. Voldoen er meer, dan heeft 5 of 6 GHz de voorkeur boven 2,4 GHz (**aanname**: 8 en 10 dB). Standaard is dat 8 dB, MacBook 12 dB. Een telefoon of tablet in rust (standby of achtergronddata) wil 12 dB [6]. Onder -76 dBm scant hij korter en vaker (**aanname**).
   Een zwak signaal verbreekt de verbinding niet. Eerst zakt de snelheid en stijgt het verlies. Kan de client de beacons niet meer lezen, dan zoekt hij met spoed (0,1 tot 0,4 s) en neemt hij elk AP dat minstens 3 dB sterker is. Boven -85 dBm verbreekt de verbinding nooit, welke minimumsnelheid je ook kiest (**aanname**, op verzoek): de client valt terug op 20 MHz, zendt steeds opnieuw en de responstijd loopt op, tot ongeveer 500 ms. Om het schommelen van het signaal op te vangen, ligt de echte grens op -88 dBm. Pas na 5 s daaronder geeft hij de verbinding op (**aanname**; op een ath10k-client is 5 tot 6 s waargenomen, zie patchwork.kernel.org 25579510). De eisen van een gebied kleuren alleen de client en hebben geen invloed op de verbinding.
3. De onderbreking is de som van deze stappen:

| Stap | Tijd |
|---|---|
| Authenticatie en reassociatie | 15 ms |
| SAE (alleen WPA3-SAE) | 45 ms |
| 802.1X/EAP | 9 keer de RADIUS-responstijd + 60 ms |
| 4-way handshake | 20 ms |
| **Of met 802.11r, in plaats van alles hierboven** | 30 ms |
| Wachttijd en hertransmissies, altijd | 3 tot 15 ms, plus 40 ms bij zwak signaal |

Ter vergelijking, uit bronnen:

| Situatie | Dit model | Bronnen |
|---|---|---|
| 802.1X zonder 802.11r | ongeveer 370 tot 380 ms | 119 ms in een lab met een snelle RADIUS [16], 472 ms bij een iPhone [15], 200 tot 1000 ms in handleidingen [17] |
| WPA2-PSK zonder 802.11r | ongeveer 40 tot 50 ms | enkele tientallen ms [18] |
| Met 802.11r | ongeveer 35 tot 45 ms | 2 tot 60 ms in een meting [15], onder 50 ms als vuistregel [17] |

De tijd voor SAE is een **aanname**. 802.11r verkort dus vooral een roam met 802.1X. 802.11k verkort het zoeken, niet de onderbreking zelf. 802.11v is alleen een advies van het AP; de client beslist.

**PMK caching** (instelling, standaard uit): een client die eerder op een AP zat, bewaart de sleutel. Terug naar dat AP kost dan geen 802.1X. Apple-apparaten doen dit ook [6]. Of het in jouw netwerk werkt, hangt af van het merk en de instellingen.

AP's met een profiel volgen de 802.11r-, k- en v-instelling van dat profiel. Voor AP's zonder profiel geldt het volgende. Per AP is aan te geven of het 802.11r, k en v kan. 802.11r telt alleen als het netwerk, het apparaat, het oude en het nieuwe AP het kunnen. Voor 802.11k en v telt het AP waar het apparaat op zit. MLO (Wi-Fi 7) is niet gemodelleerd.

Met WPA2-PSK gebruiken clients geen 6 GHz, want die band vraagt WPA3 of Enterprise.

De grens van 150 ms waarboven een roam "traag" heet, is een gangbare richtlijn voor spraak.

## Gesprekskwaliteit

Een vereenvoudigd E-model (gebaseerd op ITU-T G.107), met 40 ms jitterbuffer en een codec die redelijk tegen verlies kan. "Goed" is een MOS van 3,8 of hoger. Een roam onder 150 ms rekent het model als niet merkbaar (**aanname**, een gangbare richtlijn voor spraak). Die grens is hard: rond 150 ms maakt een paar milliseconden dus veel uit. Duurt hij langer, dan telt hij als onderbreking zolang hij duurt; daarna bepaalt alleen de verbinding met het nieuwe AP de score. Pakketverlies loopt op onder ongeveer 12 dB SNR (**aanname**), dus een client die te laat roamt heeft vooral vóór de roam last.

## Cijfer en oorzaken

Bij bellen en Teams is het cijfer de MOS, omgerekend naar 0 tot 10. Bij ander gebruik telt hoe snel een webpagina opent. Daarna gaat er 0,6 punt af per dB onder de ontwerpgrens (-67 dBm voor bellen en Teams, -70 voor data, -75 voor achtergronddata; de aftrek is een **aanname**). Onder 8 zoekt het model de oorzaak, in deze volgorde: verbinding weg, plakkende client, roam, drukte, zwak signaal, storing, internet.

## Mensen met meer apparaten

Elk apparaat heeft een eigen verbinding, airtime en roaminggedrag, op dezelfde plek als zijn eigenaar. Achtergronddata is 8% van de tijd actief met 2 Mbps omlaag en 0,5 Mbps omhoog (**aanname**). Een laptop blijft ook tijdens het lopen verbonden.

Op de kaart bepaalt het slechtste apparaat de kleur. Standaard: oranje boven 150 ms vertraging (heen en terug) of 1% pakketverlies, rood boven 500 ms of 5%, of zonder verbinding. Pakketverlies is gemiddeld over ongeveer 2 seconden.

## Automatisch plaatsen en kanalen

- Plaatsen: steeds de plek kiezen die de meeste nieuwe vloer dekt, daarna bijschuiven en overbodige AP's weghalen. Doel: de hele vloer, tot een extra AP minder dan 0,3% oplevert. Rondom stralende plafond-AP's; de gerichte vorm van echte plafondantennes zit er niet in.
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
| Laagste snelheid | Beacons gaan op deze snelheid, en onder het bijbehorende signaal kan de client ze niet meer lezen: 6 Mbps -86, 12 -83, 24 -78, 36 -74, 48 -70, 54 -68 dBm. Dat ligt tussen de minimumeis van de standaard (6 Mbps -82, 12 -79, 24 -74 [19]) en wat een ontvanger volgens de fabrikant kan (-90, -86 en -82 [20]). Een hogere laagste snelheid begrenst alleen beacons en oude snelheden, niet de datasnelheid van de client [19] |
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

9. https://mentor.ieee.org/802.11/dcn/14/11-14-0980-16-00ax-simulation-scenarios.docx (kantoorformule ook in https://arxiv.org/pdf/1812.00667)
10. https://www.itu.int/dms_pubrec/itu-r/rec/p/R-REC-P.1238-13-202509-I!!PDF-E.pdf
11. https://support.huawei.com/enterprise/en/doc/EDOC1000113315/a0252a0d/signal-attenuation-caused-by-common-obstacles
12. https://arxiv.org/pdf/2405.01362 (NYU, metingen op 6,75 GHz)
13. https://github.com/NC4321/SignalPlan/pull/26 (berekening met ITU-R P.2040)
14. https://www-res.cablelabs.com/wp-content/uploads/2024/04/10100006/Impacts-of-WMM-on-Wi-Fi.pdf
15. https://d2cpnw0u24fjm4.cloudfront.net/wp-content/uploads/Andrew-McHale_Effects-of-11krv.pdf
16. https://mrncciew.com/2014/09/02/cwsp-802-11-roaming-basics/
17. https://sageaxe.com/blog/fast-roaming-802-11kvr
18. https://packetmentor.com/topics/wireless-roaming/
19. https://semfionetworks.com/blog/which-minimum-basic-rate-should-you-use
20. https://onlinedocs.microchip.com/oxy/GUID-9DEF0110-B60A-445F-B120-FC5000EE0D2F-en-US-4/GUID-31F14DA1-B8F2-4E28-A8A9-6188A091A4A5.html

## Wat er niet in zit

Reflecties en multipath, antennerichting, DFS-gebeurtenissen, OKC, automatische vermogensregeling en MLO, en fouten van specifieke drivers.
