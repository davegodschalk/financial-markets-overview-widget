# Market Overview – Claude-Widget für iPhone/iPad

Ein Home-Screen-Widget für die Claude-App: neun Märkte (S&P 500, Nasdaq-100, FTSE All Cap, MSCI EM, Alphabet, SAP, Meta, Brent, EUR/USD) mit Kurs, Tagesveränderung, Abstand zum 52-Wochen-Hoch und 52-Wochen-Spanne, dazu der CNN Fear & Greed Index.

## Voraussetzungen

- Claude mit Pro-, Max- oder Ultra-Plan (Widgets sind in der Beta)
- Neueste Claude-App, iOS/iPadOS 26.4 oder neuer

## So richtest du es ein

1. Lade `widget.js` und `widget.json` herunter.
2. Öffne in der Claude-App einen neuen, getippten Chat (nicht Sprachmodus).
3. Hänge beide Dateien an und schreibe: „Bau mir aus diesen Dateien ein iPhone-Widget, unverändert.“
4. Erlaube den Zugriff auf query1.finance.yahoo.com und production.dataviz.cnn.io, wenn die Karte danach fragt.
5. Home-Screen gedrückt halten > Bearbeiten > Widget hinzufügen > Claude > „Widgets“ > Widget wählen.

## Daten

- Kurse: Yahoo Finance (inoffizielle Chart-Schnittstelle), Fear & Greed: CNN (inoffiziell). Beide können sich ohne Vorwarnung ändern. Jedes Widget lädt die Daten selbst; das Repository enthält keine Kursdaten.
- Euro-Werte: US-Notierungen werden mit dem aktuellen EUR/USD-Kurs umgerechnet; morgens werden Frankfurt (ab 8:00) und Xetra (ab 9:00) genutzt, abends die US-Nachbörse bis 2:00. Es gilt immer der neueste Kurs.
- Kennzeichen: ohne Kennzeichen = Echtzeit, „15m“ = Xetra oder Frankfurt (15 Min. verzögert), „F“ = Futures (ca. 10 Min. verzögert), „AH“ = US-Nachbörse (bis 2:00 Uhr), Mond = letzter Handel über 45 Min. her.

Keine Anlageberatung.
