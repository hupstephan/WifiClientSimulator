# Wensenlijst en controle

Alles wat de gebruiker heeft gevraagd, in eigen woorden samengevat. Een aparte controleur loopt deze lijst na als de gebruiker daarom vraagt.

## Basis
1. Plattegronden inladen; de knop heet "Plattegrond uploaden".
2. Gegevens van een access point invullen.
3. Virtuele mensen neerzetten die Teams gebruiken, mailen, webbrowsen of bellen, en die rondlopen.
4. Zien of fast roaming goed werkt en wat de responstijden zijn.
5. Opensource te delen, met uitleg over het gebruik.
6. Meerdere verdiepingen, elk met een eigen plattegrond.
6a. Eigen kopje "Gebouw" met alle verdiepingen.
6b. Schaal instellen is verplicht na het uploaden van een nieuwe verdieping of plattegrond.

## Muren en deuren
7. Een deur gaat open als iemand erdoorheen loopt.
8. Automatisch muren herkennen: buitenmuur, binnenmuur, glas, deur. Demping daarna zelf bij te werken.
8b. Deuren worden goed herkend (draaiboog, dubbele deur, doorlopende muurlijn). Muren die hetzelfde getekend zijn krijgen dezelfde invulling.
8c. Met Ctrl+klik meerdere muren kiezen en ze in één keer op een ander materiaal zetten, zoals glas.
8a. Een gebied aangeven waar de wifi goed moet zijn, zelf getekend of automatisch geselecteerd, met een gevoeligheidsschuif van 1 tot 10 in stappen van 0,5. De muurherkenning heeft dezelfde schaal.

## Mensen
9. Aantal mensen instellen, vast of lopend, en mensen op de plattegrond vastzetten.
10. Mensen zijn kleine puntjes. Groen als ze hun waarden halen, oranje en rood boven instelbare grenzen: standaard groen onder 150 ms en tot 1% verlies, oranje daarboven (ook bij 250 ms), rood boven 500 ms of 5%.
11. Een persoon kan een mobiel met achtergronddata én een laptop hebben.
12. Aantallen per combinatie: laptop, tablet, smartphone en combinaties.
13. Klik op een puntje toont de naam.
14. Iedereen heeft een willekeurige voor- en achternaam die daarna gelijk blijft.
15. Bellen op -73 dBm mag geen 10,0 opleveren.
16. Instellen onder welke waarde x een apparaat een nieuw AP zoekt; het nieuwe AP moet beter zijn dan x.
16a. Mensen lopen niet buiten het wifigebied en niet door een uitgezonderd gebied.

## Access points
17a. Per AP aangeven of het 802.11r, k en v ondersteunt.
17b. Wi-Fi-generatie kiezen: Wi-Fi 4, 5, 6, 6E of 7, met alleen de opties die daarbij horen.
17. Per AP het aantal radio's/streams voor MIMO instellen.
18. Kanalenplan maken.
19. Guard interval van 800 naar 400 ns en het effect zien.
20. Vergelijken: 1 AP met 8 streams tegenover 2 AP's met 4.
21. OFDM en OFDMA: verschil in airtime en pakketverlies zien.
22. AP's automatisch plaatsen op EIRP; alleen rondom stralende plafond-AP's. Dekking: -67 dBm bellen, -70 snelle data, -75 trage data.
23. Laagste datasnelheid per AP én vooraf bij automatisch plaatsen.
24. Specifieke kanalen wel of niet toestaan; inrichting zoals bij Extreme.

24a. Het kanaalnummer staat zonder "k" in een klein blokje naast het AP: 2,4 GHz boven, dan 5 GHz, dan 6 GHz. In de kaartweergave uit te zetten, zodat je alleen het AP ziet.

## Inzicht
24b. Klik met Selecteren op één AP: de kaart toont alleen de dekking van dat AP.
26a. Volg je een persoon, dan krijgt het verbonden AP een dun wit lijntje van 2 punten. Het icoontje zelf blijft hetzelfde donkerblauwe vierkant.
25. Airtime utilisation zien.
26. Klik op een persoon toont hoe goed of slecht de verbinding is.
26b. Klik op een client: bovenin staan zijn cijfers. Responstijd, pakketverlies, kwaliteit, airtime, signaal, noise floor, SNR en datasnelheid, elk met nu, gemiddeld en het uiterste. Roams met laatste, kortste en langste.
26d. Klik op een cijfer in de bovenste balk (bijvoorbeeld de slechtste data rate): je gaat naar de client die dat meemaakte én naar dat punt op de tijdlijn. Werkt in het overzicht en bij één client.
26e. Boven -85 dBm blijft een client altijd verbonden; hij wordt trager (tot ongeveer 500 ms), maar valt niet weg.
26f. Antenneverschil per soort apparaat instelbaar: laptop 0, tablet -2, telefoon -7 dB. De kaart toont wat het gekozen apparaat hoort (Seen by).
26g. Kaart zoals bij Ekahau: kies wat je ziet (signaalsterkte, SNR, datasnelheid, throughput, kanaalgebruik, kanaaloverlap, aantal AP's), en los daarvan 2,4, 5 of 6 GHz.
26j. Channel use kleurt per kanaal het gebied rond elk AP: het AP en kanaal waar een client op die plek vermoedelijk mee verbindt. Kleuren komen automatisch, te beginnen met geel. De bezette zendtijd heet Airtime use.
26h. Menu Show met vinkjes: heatmap, clients, verbindingslijnen, AP's, AP-namen, kanalen naast het AP, muren, gebieden en plattegrond. Staan de AP's uit, dan gaan AP-namen en kanalen ook uit en worden ze grijs; hetzelfde geldt voor verbindingslijnen als de clients uit staan.
26i. Grijs onder een waarde stel je in met een schuifje bij de legenda, per kaartlaag.
26c. Is er niemand gekozen, dan toont de bovenste balk hoe het met iedereen gaat, met de client bij wie het knelt om op te klikken (voorstel). "Connections" telt alle clients met een goede verbinding, niet alleen gesprekken.
27. Terugscrollen in de tijd: waar iemand liep en waar de dips zaten.
28. Totaalbeeld met de top 10 slechtste clients; klikken toont waarom.
29. Kleuren van de signaalsterkte zoals bij Ekahau.
30. Advies: dit zagen we, probeer dit aan te passen en test opnieuw.

30a. Rond een roam is de verbinding slecht vóór het overstappen, niet erna. Zijn alle waarden goed (802.11r, goed signaal), dan loopt de roam zonder merkbaar probleem door.

## Algemeen
30b. Het rechterblok is het planningsblok om in te richten. Het hoofdblok is het overzicht. Boven de kaart: Selecteren (een handje met wijzende vinger) en een keuzemenu met muren, deuren, AP's, personen, gebieden, schaal, trap/lift en uitlijnen.
30c. Bij het verschuiven van een gevoeligheid of klikken op een knop blijft het paneel op dezelfde hoogte staan.
30d. Pauze en afspelen zijn icoontjes (twee streepjes en een pijl); herstarten is een rond pijltje en zet de simulatie meteen op pauze. Ook bij het laden van de pagina staat hij op pauze.
31. Projecten uit oudere versies blijven werken. Geen fouten in de browser. Bruikbaar op smal scherm.
32. Teksten zijn Nederlands en kloppen met wat het programma doet.

## Toegevoegd op 24-12-2026
33. Clients blijven in het getekende gebied, ook wie stilzit. Per gebied vul je minimale waarden in waaraan de clients moeten voldoen; niet meer op de personen zelf.
33a. Met Selecteren ergens in een gebied klikken opent rechts de waarden van dat gebied.
33b. Bij de eisen van een gebied staan groen en oranje. Rood is alles voorbij oranje en heeft geen eigen kolom.
33c. Een client die de eisen niet haalt, blijft gewoon verbonden. De verbinding valt alleen weg als er geen bruikbaar signaal meer is, zo levensecht mogelijk. Op de kaart zijn beide rood, dus geen zwart puntje met kruisje; klikken laat zien of er echt geen verbinding is.
34a. Standaard 1 client. Wi-Fi 4, 5, 6, 6E of 7, geen "gemengd" en geen keuze voor soort laptop. Knoppen: Auto-add altijd, Place on the map alleen bij 1 client, As a group in one spot alleen bij 2 of meer. Geen knop is gemarkeerd.
34. Clients toevoegen met een knop (nu Auto-add): aantal, apparaten en beweging kiezen, toevoegen, herhalen. Bij handmatig plaatsen blijven de instellingen bewaard en kun je doorklikken op de kaart.
35. Per apparaat of per soort apparaat kiezen: Wi-Fi 4, 5, 6, 6E of 7.
36. AP-profielen: nieuwe AP's krijgen het gekozen profiel, en een wijziging in het profiel past alle AP's met dat profiel aan. Functies zoals 802.11r/k/v en PSC staan in het profiel, passend bij de generatie.
35a. Potlood boven de kaart, naast handje, plusje en tandwiel: opent en sluit rechts het planningsblok. Het blok staat standaard open en verdwijnt alleen als je het zelf sluit; de keuze wordt onthouden. Iets aanklikken op de kaart opent het blok ook.
35b. Bovenin alleen het totaalbeeld als vijf metertjes (kwaliteit, eisen, responstijd, roaming, drukste AP) met rood, oranje en groen en de gegevens eronder. De losse cijfers staan bij Overview.
35c. Opzet zoals bij Ekahau, maar wit en fris: tabbladen midden boven, gereedschap erboven, weergave en band in een balk onder de kaart, een lijst met AP's rechts.
35d. Klik op een client: rechts staat alle informatie van die client. De metertjes boven blijven over iedereen gaan.
35e. Slepen kiest meerdere clients in een kader; Shift voegt toe. Rechts hun cijfers samen, en activiteit, beweging en Wi-Fi in één keer aan te passen.
35f. Spatie ingedrukt houden en slepen verschuift de kaart; kort tikken is afspelen of pauze. Rechtsboven op de kaart een navigatieblok met pijlen, plus, min en passend maken.
35g. Rechtsboven Templates: woning, kantoorpand (2 verdiepingen met trap en lift) en school, met muren, deuren, AP's, clients en namen van ruimtes.
35h. Onder Show staat "Client band (GHz)", standaard uit. Aan: in elk rondje staat 2, 5 of 6, zodat je ziet hoe de client verbonden is. De kleur blijft groen, oranje of rood.
35i. Werk je in een template, dan staat dat rechts in de werkbalk boven de kaart, met de naam van het gebouw.
35j. Uitleg in het planningsblok staat achter een i-icoontje bij het kopje; bij aanwijzen, focus of tikken verschijnt de tekst. Feiten en meldingen blijven zichtbaar.
35k. Ctrl+klik kiest meerdere AP's (of clients of muren). Rechts staan ze bij elkaar en zijn ze samen aan te passen: profiel, hoogte, radio's, vermogen, breedte, MIMO en laagste snelheid. De kaart toont hun dekking samen.
35l. Wie een gebied of muur tekent of laat herkennen, ziet die laag vanzelf aangaan onder Show. Hij blijft aan tot je hem zelf uitzet. Dat geldt ook voor AP's en clients.
35m. Herkenning werkt ook op lichte, grijze tekeningen. Deuren worden herkend aan de draaiboog. Muren die even dik getekend zijn, krijgen hetzelfde materiaal.
35n. Deuren plaatsen: plusje, Doors, klik op een muur of een opening. Standaard 1 meter, breedte boven de kaart en achteraf bij de gekozen deur aan te passen.
35o. Na het uploaden van een plattegrond (gebouw of verdieping) zijn schaal én gebied verplicht. De app stelt het gebied zelf voor; je bevestigt het of tekent het zelf. Pas daarna kun je verder.
35p. Rechtsboven, naast Templates, staat een koffieknop naar Ko-fi in de blauwe kleur van Ko-fi. Op een smal scherm alleen het kopje.
35q. Automatisch geplaatste AP's hangen nooit tegen een muur: midden in de kamer of minstens 1 meter eraf (smalle ruimte: in het midden, minstens een halve meter). Het hele gebied telt mee, ook kamers waar geen deur getekend is, en de dekking gaat voor 100%.
35r. De ophanghoogte van een AP telt echt mee, tot 30 meter. Voorheen werd die stilletjes afgekapt op de verdiepingshoogte. Alleen als er een verdieping boven ligt, is die de grens; dat staat er dan bij. Automatisch plaatsen heeft een eigen veld voor de hoogte.
35s. Een nieuw profiel (nieuw, kopie, voor één AP of voor meer AP's tegelijk) vraagt eerst om een naam. Zonder naam, of met een naam die al bestaat, gebeurt er niets.
35t. Map, Overview, Advice, Airtime, Compare en Templates staan onder de meters, boven de rij met selecteren, plus, tandwiel en Planning. Bovenaan staan alleen naam, terug, afspelen, klok, herstarten en de uitgeschreven knop Buy me a coffee.
35u. Roaming, WMM, laagste datasnelheid, bereik en muren zijn gecontroleerd met bronnen van internet; zie MODEL.md.
35v. Klik je op een AP, dan zijn alleen de clients van dat AP gekleurd. De andere zijn grijs.
35w. Startscherm: het kantoor in grijs met een blauwe balk eronder: eigen plattegrond uploaden, een template kiezen, de rondleiding volgen of verder met je eigen project.
35x. Rondleiding: kies een template en loop alle stappen door met een uitgelicht vak en een kaartje. Met het kruisje kies je: hier verder, opnieuw met een eigen plattegrond, terug naar je eigen project of terug naar de rondleiding. Tijdens de rondleiding blijft je eigen project bewaard.
35y. Klik je op een AP, dan toont de tijdlijn onderin hoe dat AP zich gedroeg: zendtijd per radio, data, clients met komst en vertrek, en de responstijd van zijn clients. Met Less maak je hem klein.
35z. Het vorige eigen project blijft in de browser bewaard als je een template, bestand of plattegrond laadt. Via het startscherm haal je het terug, ook na herladen.
35za. Export (naast Compare) bewaart alles in één bestand: gebouw, gebieden, AP's, clients, instellingen en weergave, zonder de gegevens van de lopende simulatie. Op het startscherm open je het met "Upload your project".
35zb. Startscherm: Upload floor plan, Upload your project, Choose a template, Follow the tutorial. Het laatste project uit de browser staat in het menu Templates.
35zc. De rondleiding begint met een leeg vel en vult stap voor stap een kleine bar met pooltafels in. De pooltafels zijn uitgesloten, want daar loopt niemand doorheen.
35zd. In de rondleiding doet de gebruiker elke stap zelf. Het programma controleert het; is het niet goed, dan kan hij het opnieuw proberen of het programma het laten doen. Alleen wat bij de stap hoort is klikbaar.
35ze. De hele website is er in het Engels (standaard), Spaans, Nederlands, Duits en Frans. De keuze staat bovenaan en wordt onthouden.
35zf. Een AP aanklikken laat de tijdlijn onderin klein; met een pijltje vouw je hem zelf uit. De tutorial zegt 'klik op een AP'.
35zg. Automatisch plaatsen verdeelt de AP's gelijkmatig, midden in open ruimtes en in een rechte rij, zoals in het voorbeeld van de bar.
35zh. Gaat een deur open, dan verandert de heatmap mee: achter de deur komt het signaal verder.
35zi. De taalkeuze toont alleen vlaggen (Verenigd Koninkrijk, Spanje, Nederland, Duitsland, Frankrijk), geen namen.
35zj. Per soort apparaat (Devices) én per losse client (rechts, Roaming and antenna) stel je in onder welk signaal hij een nieuw AP zoekt en hoeveel dB dat beter moet zijn, bijvoorbeeld −70 en 5. Het blijft bewaard.
35zk. Het eerste tabblad heet Start (voorheen Map).
35zl. Klik je op een AP, dan zie je de cijfers groot en ruim: rechts een vak per radio, en in de uitgevouwen tijdlijn hoge rijen met grote letters. De legenda maakt daar tijdelijk plaats voor.
35zm. De grijsgrens van Signal strength staat standaard op −67 dBm (zelf te wijzigen met het schuifje).
35zn. Controle door de tester op 28-12-2026: bestaande AP's tellen mee bij Keep existing APs, tutorial te doen op smalle schermen, meer kaart op lage schermen, het dichtstbijzijnde onderdeel wint bij klikken, zelf ingetypte namen worden niet vertaald.
35zo. Een scheve scan of foto (tot ongeveer 6 graden) wordt bij het uploaden vanzelf rechtgezet, met een melding. Een PDF met wachtwoord krijgt een eigen melding.
35zp. Op een telefoon of tablet zoom je de kaart met twee vingers en verschuif je hem ook zo.
36a. Meerdere eigen AP-profielen: nieuw maken per Wi-Fi-versie (bijvoorbeeld Wi-Fi 6), kopiëren en op alle AP's toepassen. Per AP is een ander profiel te kiezen, of een eigen profiel te maken met bijvoorbeeld 8x8 of een extra radio. Zo'n AP houdt zijn profiel als je een profiel op de rest toepast.
36b. Eigen tabblad Devices voor alles per soort apparaat: antenneverschil, wanneer het een nieuw AP zoekt en de Wi-Fi-versie. AP's, muren/gebied en netwerk hebben subtabbladen, zodat alles op een logische plek staat.
37. De interface is Engels.
38. Boven de kaart: handje (selecteren), plusje (muren, deuren, AP's, clients, trap/lift) en tandwiel (schaal, gebied, uitsluiten, uitlijnen). Bij Clients opent rechts het paneel om ze in te stellen.
