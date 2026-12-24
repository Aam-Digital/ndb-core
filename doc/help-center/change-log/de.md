---
title: Änderungsverlauf von Datensätzen anzeigen (Änderungsprotokoll)
category: general
status: published
description: Sehen Sie, wer einen Datensatz erstellt, bearbeitet oder gelöscht hat, und finden Sie gelöschte Datensätze.
position: 60
id: 111828
---

Aam Digital kann ein **Änderungsprotokoll** Ihrer Datensätze führen: wer einen Datensatz erstellt, bearbeitet oder gelöscht hat, wann und welche Werte sich geändert haben. Sie können den Verlauf eines einzelnen Datensatzes ansehen, und Administrator:innen können alle Änderungen durchsuchen. Das hilft auch dabei, einen gelöschten Datensatz wiederzufinden.

> **Hinweis:** Das Änderungsprotokoll muss für Ihr System aktiviert sein. Wenn Sie die Meldung „Diese Funktion ist derzeit für Ihr System nicht aktiviert.“ sehen, wenden Sie sich an Ihre:n Systemadministrator:in.

## Den Verlauf eines Datensatzes ansehen

1. Öffnen Sie den Datensatz, zum Beispiel das Profil einer teilnehmenden Person.
2. Klicken Sie oben im Datensatz auf **⋮** (**Weitere Aktionen**).
3. Wählen Sie **Änderungsprotokoll anzeigen**.

![Änderungsprotokoll eines Datensatzes mit einer aufgeklappten Änderung](change-log-record-dialog.de.png)

Der Dialog zeigt, wer den Datensatz **Erstellt** hat und von wem die **Letzte Aktualisierung** stammt, darunter eine Liste der Änderungen, die neueste zuerst. Jeder Eintrag zeigt die Aktion (**Erstellt**, **Aktualisiert** oder **Gelöscht**), wer sie ausgeführt hat und wann. Klicken Sie auf einen Eintrag, um jedes geänderte **Feld** mit seinem Wert davor (**Vor**) und danach (**Nach**) zu sehen.

Dateien haben eigene Einträge, wenn sie hochgeladen, ersetzt oder entfernt wurden, mit Typ und Größe der Datei. Die alte Datei selbst können Sie über das Änderungsprotokoll nicht öffnen.

Gut zu wissen:

- Es werden nur Änderungen angezeigt, die bereits mit dem Server synchronisiert wurden.
- **Initialer Datenstand** zeigt den Datensatz zu dem Zeitpunkt, an dem das Änderungsprotokoll aktiviert wurde. Frühere Änderungen sind nicht erfasst.
- Wenn Sie diesen Datensatz mit einem anderen verknüpfen (z. B. eine Notiz hinzufügen), erscheint das im Änderungsprotokoll des anderen Datensatzes.

## Alle Änderungen ansehen und gelöschte Datensätze finden (Administrator:innen)

1. Öffnen Sie im Hauptmenü **Admin** > **Admin Overview**.
2. Öffnen Sie den Abschnitt **Export und Backups**.
3. Klicken Sie auf **Änderungsprotokoll**.

![Änderungsprotokoll im Admin-Bereich mit den Änderungen aller Datensätze](change-log-admin-list.de.png)

Die Tabelle listet alle Änderungen auf, die neueste zuerst: **Wann**, **Datensatztyp**, **Datensatz**, **Aktion**, **Geändert von** und **Geänderte Felder**. Mit den Filtern **Datensatztyp**, **Aktion**, **Geändert von**, **Datumsbereich** (z. B. **Letzten Monat**) und **Zugehöriger Datensatz** (geben Sie eine Datensatz-ID wie `Child:123` ein) können Sie die Liste eingrenzen.

**Tipp:** Klicken Sie in einer beliebigen Liste von Datensätzen neben dem Titel auf **⋮** und wählen Sie **Änderungsprotokoll**, um nur die Änderungen dieses Datensatztyps zu sehen.

So finden Sie einen gelöschten Datensatz:

1. Setzen Sie **Aktion** auf **Gelöscht**.
2. Suchen Sie den Datensatz: Statt seines Namens steht dort „nicht verfügbar“ mit seiner Datensatz-ID und „Datensatz entfernt“.
3. Klicken Sie auf die Zeile, um den vollständigen Verlauf dieses Datensatzes vor dem Löschen zu sehen.

![Änderungsprotokoll, gefiltert auf gelöschte Datensätze](change-log-deleted-records.de.png)

**Kann ein gelöschter Datensatz wiederhergestellt werden?** Nicht über das Änderungsprotokoll. Direkt nach dem Löschen können Sie in der Meldung unten am Bildschirm auf **Rückgängig machen** klicken (sie verschwindet nach wenigen Sekunden). Später wenden Sie sich bitte an Ihre:n Systemadministrator:in.

## Wer kann das Änderungsprotokoll sehen?

Nur Nutzer:innen, deren Rolle das Lesen der Änderungsdaten erlaubt (meist Administrator:innen), sehen den detaillierten Verlauf und die Seite des Änderungsprotokolls. Alle anderen sehen im Dialog des Datensatzes weiterhin **Erstellt** und **Letzte Aktualisierung**.
