# Murmelkreis

Ein Murmelspiel für 2 bis 16 Handys im selben WLAN. Alle sitzen im Kreis und halten ihr Handy flach wie ein Tablett. Kippst du die Murmel nach links, rollt sie auf das Handy der Person, die links von dir sitzt. Mit einem Ruck nach oben wirfst du sie zur Person gegenüber. Werfen geht nur, solange mindestens 4 Leute im Spiel sind.

Ein Computer ist der Server. Auf den Handys läuft alles im Browser, dort muss nichts installiert werden.

## Starten

1. [Node.js](https://nodejs.org) installieren (Version 18 oder neuer).
2. Dieses Projekt herunterladen (**Code → Download ZIP**) und entpacken.
3. Unter Windows `start.bat` doppelklicken. Auf Mac und Linux im Projektordner:
   ```
   npm install
   npm start
   ```
4. Beim ersten Start im Fenster **Admin-Name und PIN** festlegen.
5. Den QR-Code mit allen Handys scannen und einen Namen eingeben. Wer den Admin-Namen eingibt, wird nach der PIN gefragt.

Der Browser warnt vor dem Zertifikat, weil es auf dem eigenen Computer erstellt wurde. Über „Erweitert“ bzw. „Details“ geht es trotzdem weiter. Ohne HTTPS geben Handys ihre Bewegungssensoren nicht frei.

## Spielen

1. Der Admin startet die Sitzplatzauswahl, per Kompass oder durch Antippen reihum. Antippen ist genauer.
2. Unter **Spiel zusammenstellen** wählt er die Regeln und startet die Runde.
3. Wer einen gelben Kreis auf dem Bildschirm hat, ruft nach einer Murmel, rollt sie hinein und gibt sie weiter. Das gibt Punkte.
4. Fällt die Murmel hinten runter, hat man es vergeigt.

Kombinieren lassen sich unter anderem:

- eine oder drei Murmelsorten, 1 bis 8 Murmeln, 1 bis 8 Kreise
- tickende Bombe oder heiße Kartoffel mit einstellbarem Zünder
- Leben, sofortiges Rausfliegen und Minuspunkte
- Punkte einzeln oder als Team mit Rekord
- Gewinner: wer übrig bleibt oder wer die meisten Punkte hat
- Zeitlimit für Kreise, Wurfziele und offene Vorderkante

## Admin ändern

Im Spiel über **Admin → Admin-Name und PIN**. PIN vergessen? Die Datei `admin.json` löschen und den Server neu starten, dann wird beides neu abgefragt.

`admin.json`, `einstellungen.json` und der Ordner `cert` bleiben auf dem eigenen Computer. Sie stehen in `.gitignore` und gehören nicht ins Repository.

## Eigene Sprüche und GIFs

Die Sprüche für den Verlierer stehen in `sprueche.json` und lassen sich dort ändern. Alle Sprüche und Bilder kommen gleich oft dran.

Am einfachsten geht es am Handy über **Eigene Rausschmeißer**: Bilder und GIFs (bis 5 MB) hochladen und Sprüche eintippen. Ein Tipp auf ein Bild zeigt, wie es aussieht. Löschen kann man die eigenen, der Admin alle. Die Sprüche vom Handy landen in `eigene-sprueche.json` und bleiben wie die Bilder auf dem eigenen Computer.

Am Computer geht es auch: GIFs in den Ordner `public/gifs` legen genügt, sie sind ab dem nächsten Patzer dabei. Die GIFs stehen in `.gitignore`, weil die meisten urheberrechtlich geschützt sind.

## Eigene Kugelbilder

Jeder kann vom Handy aus Fotos auf die Kugeln legen: **Eigene Kugelbilder → Foto aussuchen**, zurechtschieben, fertig. Der Knopf ist in der Lobby, bei der Sitzordnung und nach jeder Runde da. Ab der nächsten Runde rollen die Bilder mit, alle gleich oft. Jeder kann 5 Bilder hochladen, der Admin mehr, insgesamt sind 40 Platz. Löschen kann man die eigenen, der Admin alle.

Am Computer geht es auch: Bilder in den Ordner `public/kugeln` legen. Der Ordnerinhalt steht in `.gitignore` und bleibt auf dem eigenen Computer.

## Wenn etwas nicht klappt

| Problem | Lösung |
|---|---|
| Handy findet die Seite nicht | Gleiches WLAN? VPN ausschalten und Node.js in der Firewall erlauben. Gäste-WLANs sperren Geräte oft voneinander ab. |
| Murmel bewegt sich nicht | Bewegungssensoren im Browser erlauben. Brave blockiert sie, Chrome und Safari sind die bessere Wahl. |
| Sitzordnung stimmt nicht | Zwei Namen antippen, um sie zu tauschen, oder „Reihum tippen“ benutzen. |
| Bildschirm dreht sich | Bildschirmdrehung am Handy sperren. |

## Bildnachweis

`public/affe.jpg`: [Affen-Selfie](https://commons.wikimedia.org/wiki/File:Macaca_nigra_self-portrait.jpg) eines Schopfmakaken, auf Wikimedia Commons als gemeinfrei gekennzeichnet (gedreht und zugeschnitten).
