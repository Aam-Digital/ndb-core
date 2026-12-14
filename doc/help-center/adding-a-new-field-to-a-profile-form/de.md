---
title: Hinzufügen eines neuen Feldes zu einem Profilformular
category: administration
status: published
position: 20
id: 65046
slug: 1787906007-hinzufugen-eines-neuen-feldes-zu-einem-profilformular
syncHash: bb1569dcd8d0
---

*Aam Digital ist äußerst anpassbar und Sie können die Felder und Datenstrukturen Ihrer Datensatztypen ganz einfach ändern (z.B. ein zusätzliches Telefonnummernfeld zum "Schüler"-Profil hinzufügen - oder alles andere daran anpassen). Sie können sogar beliebig viele neue "Datensatztypen" erstellen, um Ihr spezielles Projekt zu verwalten (z.B. "Schule", "Dorf" oder andere Listen von verwandten Datensätzen mit eigenen Profilen hinzufügen).*

In dieser Anleitung erklären wir, wie Sie das Formular eines bestehenden Datensatztyps ändern können. Als Beispiel führen wir Sie hier durch den Prozess, ein Feld "Name der Mutter" zum Datensatztyp "Kinder" hinzuzufügen. (Sie können dies auch in unserem interaktiven Demosystem nachverfolgen: [demo.aam-digital.com](https://demo.aam-digital.com/))

## Neues Feld hinzufügen

1. Öffnen Sie die Admin-Oberfläche für den gewünschten Datensatztyp:

   1. Navigieren Sie zur Liste der Kinder (oder öffnen Sie die Detailansicht eines Kindes)

   2. Klicken Sie auf das Dreipunkt-Menü oben rechts

   3. Wählen Sie "Datenstruktur bearbeiten" aus

      ![](image-1.png)

2. Wechseln Sie zum Bereich "Detailansicht" in der Admin-Oberfläche:

   1. ![](image-2.png)

      Nun sehen Sie eine Vorschau Ihrer Profilansicht für diesen Datensatztyp. Sie können hier die Felder und das Layout bearbeiten, indem Sie Elemente per Drag & Drop verschieben.

3. Ziehen Sie das Block-Element "Neues Feld erstellen" aus der Seitenleiste rechts an die Stelle im Formular, an der Sie das neue Feld sehen möchten

   ![](image-3.png)

4. Wenn Sie dieses Element in die Formularvorschau legen, öffnet sich ein Popup zur Konfiguration des neu erstellten Feldes.

   1. Geben Sie eine "Bezeichnung" an (der Text, der den Nutzer:innen angezeigt wird)

   2. Wählen Sie einen "Typ" aus. Für unser Beispiel ist das einfach "Text".

   3. *Der Typ bestimmt, welche Art von Daten in diesem Feld eingegeben werden können. Neben einfachem Text können Sie auch Dropdown-Felder, Verknüpfungen zu anderen Datensätzen, Dateianhänge oder andere spezielle Feldtypen definieren.*

      ![](image-4.png)

   4. Speichern Sie das Popup-Formular. Ihr neues Feld wird nun in der Vorschau angezeigt.

## Feld in Listen-Ansicht anzeigen

1. Sie können das neue Feld auch in der Liste aller Datensätze anzeigen lassen.

   1. *Diese Schritte zur Anzeige des Feldes in der Liste sind optional. Sie können das Feld auch nur im Detailprofil hinzufügen und diesen Schritt überspringen.*

   2. Wechseln Sie zur "Listenansicht" auf der linken Seite der Admin-Oberfläche, um das neue Feld auch in der gesamten Übersichtstabelle aller Kinder anzuzeigen

   3. ![](image-5.png)

      Klicken Sie auf die "+"-Schaltfläche am unteren Rand der Seite, unterhalb der Vorschau der aktuell angezeigten Tabellenspalten

      ![](image-6.png)

   4. Aktivieren Sie den "Schalter", indem Sie auf den Namen Ihres neuen Feldes klicken, um es in dieser Listenansicht anzuzeigen

      ![](image-7.png)


1. Speichern Sie die gesamte Admin-Ansicht über die "Speichern"-Schaltfläche oben rechts auf der Seite

   ![](image-8.png)

2. Sie können Ihr neues Feld nun jedes Mal verwenden, wenn Sie einen "Kinder"-Datensatz erstellen oder bearbeiten.
