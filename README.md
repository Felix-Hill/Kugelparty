# Murmelkreis

Ein Partyspiel für 2 bis 16 Handys. Alle sitzen im Kreis und halten ihr Handy flach wie ein Tablett. Kippst du die Kugel nach links, rollt sie auf das Handy der Person, die links von dir sitzt. Mit einem Ruck nach oben wirfst du sie zu jemandem gegenüber.

Ein Computer startet das Spiel, die Handys öffnen es im Browser. Auf den Handys muss nichts installiert werden.

**Inhalt:** [Was du brauchst](#was-du-brauchst) · [Starten](#starten) · [So wird gespielt](#so-wird-gespielt) · [Einstellungen](#was-die-einstellungen-machen) · [Eigene Bilder und Sprüche](#eigene-bilder-gifs-und-sprüche) · [Dateien](#was-welche-datei-macht) · [Probleme](#wenn-etwas-nicht-klappt)

## Was du brauchst

| Was | Wofür |
|---|---|
| Einen Computer (Windows, Mac oder Linux) | Er verbindet die Handys und muss beim Spielen anbleiben. **Nur einer für die ganze Gruppe.** |
| [Node.js](https://nodejs.org), Version 18 oder neuer | Damit läuft das Spiel auf dem Computer. **Unter Windows lädt `start.bat` es selbst herunter**, auf Mac und Linux musst du es installieren. |
| 2 bis 16 Handys mit Bewegungssensoren | Am besten mit Chrome (Android) oder Safari (iPhone). |
| Ein gemeinsames WLAN | Computer und Handys müssen im selben Netz sein. |
| Internet beim ersten Start | Dann werden Node.js (etwa 40 MB) und zwei kleine Zusatzpakete geladen. |

## Starten

### Beim ersten Mal

Das macht nur die Person, auf deren Computer das Spiel läuft. Alle anderen scannen später nur den QR-Code.

**Windows**

1. Hier auf GitHub auf **Code → Download ZIP** klicken.
2. Rechtsklick auf die ZIP-Datei, dann **Alle extrahieren**.
3. Im neuen Ordner `start.bat` doppelklicken. Warnt Windows, auf **Weitere Informationen → Trotzdem ausführen** klicken.
4. Fragt das Fenster, ob es Node.js herunterladen soll, **J** drücken. Es kommt von nodejs.org und landet nur im Spielordner, installiert wird nichts.
5. Fragt die Windows-Firewall nach Node.js, den Zugriff erlauben. Sonst kommen die Handys nicht durch.

**Mac und Linux**

1. [Node.js](https://nodejs.org) installieren (die Version mit „LTS“).
2. Auf **Code → Download ZIP** klicken und die Datei entpacken.
3. Ein Terminal im Projektordner öffnen und das hier eingeben:
   ```
   npm install
   npm start
   ```

### Jedes Mal

1. `start.bat` doppelklicken (Mac und Linux: `npm start`). Das Fenster offen lassen, sonst ist das Spiel aus.
2. Mit jedem Handy den **QR-Code** im Fenster scannen.
3. Der Browser warnt vor der Seite. Über **Erweitert** oder **Details** trotzdem öffnen.
4. Namen eingeben, **Mitspielen** tippen und den Zugriff auf die Bewegungssensoren erlauben. **Wer zuerst beitritt, ist Admin.**
5. Am besten die Bildschirmdrehung am Handy sperren.

### Wer ist Admin?

Nur der Admin kann das Spiel starten und einstellen. Admin wird automatisch, wer als Erstes beitritt. In der Lobby hat er eine 👑 vor dem Namen.

- **Weitergeben:** Admin → Mitspieler → **Zum Admin machen**.
- **Admin weg?** Verliert der Admin länger als etwa 8 Sekunden die Verbindung, übernimmt die Person, die am längsten dabei ist.

### Beenden

Zum Beenden das Fenster schließen oder Strg+C drücken.

**Warum die Warnung?** Handys geben ihre Bewegungssensoren nur für verschlüsselte Seiten frei. Das Zertifikat dafür erstellt dein Computer selbst, deshalb kennt der Browser es nicht.

## So wird gespielt

1. **Plätze festlegen:** Der Admin startet die Sitzplatzauswahl. Entweder tippen alle reihum, oder die Handys messen per Kompass. Antippen ist genauer.
2. **Kreis bekommen:** Hast du einen Kreis auf dem Bildschirm, ruf laut nach einer Kugel.
3. **Punkt holen:** Roll die Kugel in deinen Kreis und gib sie dann weiter. Erst beim Weitergeben zählt der Punkt.
4. **Nicht fallen lassen:** Rollt die Kugel hinten vom Handy, hast du es vergeigt.

| Bewegung | Was passiert |
|---|---|
| Nach links oder rechts kippen | Die Kugel rollt zur Person neben dir. |
| Kugel nach vorne rollen, dann das Handy kurz nach oben rucken | Du wirfst sie zu jemandem gegenüber. Geht nur, solange mindestens 4 Leute im Spiel sind. |
| Auf dem Bildschirm nach oben wischen | Wirft auch, falls der Ruck nicht klappt. |
| Nach hinten kippen | Die Kugel fällt runter. |

## Was die Einstellungen machen

Der Admin findet sie unter **Spiel zusammenstellen**. Alles lässt sich kombinieren und wird gespeichert.

| Einstellung | Was sie macht |
|---|---|
| Murmeln | 1 bis 8 Kugeln gleichzeitig. Fliegen Leute raus, werden es weniger. |
| Kreise gleichzeitig | Wie viele Kreise es gibt. Automatisch heißt: einer pro Kugel. |
| Murmelsorten | Eine Sorte oder drei: klein (3 Punkte), mittel (2) und groß (1). Jede braucht ihren eigenen Kreis. |
| Bombe | **Tickende Bombe:** Niemand weiß, wann sie knallt. **Heiße Kartoffel:** Du siehst die Zeit, und mit jeder Weitergabe wird sie kürzer. |
| Bombenzeit und „Bombe im Kreis“ | Wie lange die Bombe hält, und ob ein Kreis Sekunden dazugibt oder die Zeit ganz zurücksetzt. |
| Mehrere Kreise mit derselben Murmel | Ob du mehrere Punkte sammeln darfst, bevor du die Kugel abgibst. |
| Punkte | Jeder für sich oder als Team mit Rekord. |
| Leben und Rausfliegen | Aus, sofort raus oder 2 bis 5 Leben. Im Team gehören die Leben allen zusammen. |
| Wer gewinnt? | Wer übrig bleibt oder wer die meisten Punkte hat. Ohne Leben zählen immer die Punkte. |
| Minuspunkte | Abzug für jeden Patzer. |
| Zeitlimit für Kreise | Kommt keine Kugel rechtzeitig in den Kreis, ist das ein Patzer. |
| Rüberwerfen zu | Zu wie vielen Leuten gegenüber du werfen kannst. |
| Runde verloren, wenn … | Ohne Leben: bei der ersten verlorenen Kugel oder erst, wenn alle weg sind. |
| Vorderkante | **Wand:** Die Kugel prallt vorne ab. **Offen:** Sie kann auch vorne runterfallen. |

Über den Knopf **Admin** unten links gibt es außerdem:

- Tempo der Kugel, Größe der Kreise und wie kräftig der Ruck zum Werfen sein muss
- Runde oder Lobby neu starten
- Mitspieler entfernen oder zum Admin machen
- alle Einstellungen auf Standard setzen

Während der Admin dort etwas umstellt, macht das Spiel für alle Pause.

## Eigene Bilder, GIFs und Sprüche

Das geht direkt am Handy, in der Lobby, bei der Sitzordnung und nach jeder Runde:

- **Eigene Kugelbilder:** Foto aussuchen und zurechtschieben. Ab der nächsten Runde rollt es auf den Kugeln mit.
- **Eigene Rausschmeißer:** Bilder, GIFs (bis 5 MB) und Sprüche für alle, die rausfliegen oder verlieren. Ein Tipp auf ein Bild zeigt, wie es aussieht.

Jeder kann 5 Kugelbilder, 5 Rausschmeißer-Bilder und 10 Sprüche hinzufügen, der Admin mehr. Löschen kann man die eigenen, der Admin alle. Alles kommt gleich oft dran.

Eigene Bilder, GIFs und Sprüche gelten nur, solange das Spiel läuft. Sie werden nirgends gespeichert: Wird das Fenster am Computer geschlossen, sind sie weg. Über mehrere Runden bleiben sie erhalten.

Die eingebauten Sprüche stehen in `sprueche.json` und bleiben immer.

## Was welche Datei macht

| Datei oder Ordner | Was sie macht |
|---|---|
| `start.bat` | Startet das Spiel unter Windows. Fehlt Node.js, lädt es das auf Nachfrage herunter, und beim ersten Mal auch die Zusatzpakete. |
| `server.js` | Das Programm auf dem Computer. Es verbindet die Handys, merkt sich, wer welche Kugel hat, und zählt Punkte, Leben und die Bombenzeit. |
| `public/index.html` | Alles, was auf den Handys läuft: Menüs, Kugel, Sensoren und Töne. |
| `public/affe.jpg` | Der Affe, der einen auslacht. |
| `sprueche.json` | Die eingebauten Sprüche. |
| `package.json`, `package-lock.json` | Liste der Zusatzpakete: `qrcode` für den QR-Code, `selfsigned` für das Zertifikat. |
| `.gitignore`, `.gitattributes` | Regeln für Git, zum Beispiel, was privat bleibt. |

Diese Dateien entstehen erst beim Benutzen. Sie bleiben auf deinem Computer und kommen nicht auf GitHub:

| Datei oder Ordner | Inhalt |
|---|---|
| `einstellungen.json` | Gespeicherte Einstellungen und Team-Rekorde |
| `cert/` | Das Zertifikat für die verschlüsselte Verbindung |
| `node_modules/` | Die geladenen Zusatzpakete |
| `node/` | Node.js, falls `start.bat` es heruntergeladen hat |

## Wenn etwas nicht klappt

| Problem | Lösung |
|---|---|
| Node.js lässt sich nicht herunterladen | Internet prüfen und `start.bat` noch einmal starten. Klappt es nicht, Node.js von [nodejs.org](https://nodejs.org) selbst installieren: die Version mit „LTS“, dann immer auf „Weiter“. |
| Virenschutz oder Windows blockiert `start.bat` | „Trotzdem ausführen“ wählen oder Node.js selbst installieren. Dann muss `start.bat` nichts mehr herunterladen. |
| „Port 8443 ist belegt“ | Das Spiel läuft schon in einem anderen Fenster. |
| Handy findet die Seite nicht | Ist es im gleichen WLAN? VPN ausschalten und Node.js in der Firewall erlauben. In Gäste-WLANs sehen sich Geräte oft nicht. |
| Kugel bewegt sich nicht | Bewegungssensoren im Browser erlauben. Brave blockiert sie, nimm lieber Chrome oder Safari. |
| Sitzordnung stimmt nicht | Der Admin tippt zwei Namen an, um sie zu tauschen, oder nimmt „Reihum tippen“. |
| Werfen klappt nicht | Die Kugel muss vorne in der Wurfzone sein, und es müssen mindestens 4 Leute im Spiel sein. |
| Bildschirm dreht sich | Bildschirmdrehung am Handy sperren. |
| Die falsche Person ist Admin | Sie gibt es weiter: Admin → Mitspieler → Zum Admin machen. Oder `start.bat` neu starten und als Erstes beitreten. |

## Bildnachweis

`public/affe.jpg`: [Affen-Selfie](https://commons.wikimedia.org/wiki/File:Macaca_nigra_self-portrait.jpg) eines Schopfmakaken, auf Wikimedia Commons als gemeinfrei gekennzeichnet (gedreht und zugeschnitten).
