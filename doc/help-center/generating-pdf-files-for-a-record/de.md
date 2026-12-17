---
title: Erstellen von PDF-Dateien für einen Datensatz
category: general
status: published
position: 50
id: 61504
---

Aam Digital erstellt aus Vorlagen Dokumente für Ihre Datensätze: Verträge, Bescheinigungen, Briefe oder Listen, ausgefüllt mit den Daten eines oder mehrerer Datensätze. Sie laden eine Vorlage (eine Office-Datei mit Platzhaltern) einmal hoch und verwenden sie für jeden Datensatz wieder.

Sie können normale Office-Dateien (z. B. .docx, .xlsx, .pptx oder deren offene Alternativen .odt, .ods, .odp) als Vorlagen verwenden. Die erstellte Datei ist ein PDF oder, wenn Sie sie vor dem Versand oder Druck noch anpassen möchten, eine bearbeitbare Datei im Format Ihrer Vorlage.

In dieser Anleitung

1. bereiten Sie eine Vorlagendatei mit Platzhaltern vor,

2. fügen Sie in Aam Digital eine Exportvorlage hinzu und laden Ihre Vorlagendatei hoch,

3. erstellen Sie Dateien aus der Vorlage, für einen Datensatz oder für mehrere auf einmal.

Siehe auch die Hinweise zu erweiterten Vorlagenfunktionen am Ende dieser Anleitung.

## **1. Platzhalter in Ihrer Vorlage**

Ihre Vorlage muss Platzhalter enthalten, die das System durch echte Daten ersetzt.

Ein Platzhalter muss mit der **Feld-ID** eines Feldes in der Datenstruktur des Datensatzes übereinstimmen. Im Dokument steht ein Platzhalter in geschweiften Klammern { }, und der ID wird „d.“ vorangestellt (für „Daten des Datensatzes“). Zum Beispiel wird `{d.name}` durch den Wert im Feld „Name“ des Datensatzes ersetzt.

So finden Sie die **Feld-ID** eines Feldes, zum Beispiel für den Namen eines Kindes:

1. Öffnen Sie die Liste oder einen Datensatz dieses Datensatztyps (z. B. **Kinder** im Hauptmenü)

2. Klicken Sie oben rechts auf das Drei-Punkte-Menü und wählen Sie **Datenstruktur konfigurieren**

3. Öffnen Sie den Tab **Detail-Ansicht & Felder**

4. Klicken Sie beim gewünschten Feld auf **Feld bearbeiten**

5. Kopieren Sie den Text aus **Feld-ID (schreibgeschützt)**

![Die Einstellungen des Feldes „Name“ mit der markierten Feld-ID „name“](field-id.de.png)

Verwenden Sie diese Feld-ID in Ihrer Vorlage, z. B. als `{d.name}`. Welche Felder und IDs es gibt, hängt davon ab, wie Ihr System eingerichtet ist.

### Platzhalter aus verknüpften Datensätzen

Wenn ein Datensatz ein Feld hat, das auf einen anderen Datensatz verweist (zum Beispiel ein Feld „school“, das mit einer Schule verknüpft ist), können Sie in Ihrer Vorlage auch die Angaben des verknüpften Datensatzes verwenden. Hängen Sie dazu die Feld-ID eines Feldes des verknüpften Datensatzes an die Feld-ID der Verknüpfung an:

- `{d.school.name}`: der Name der verknüpften Schule
- `{d.school.address}`: ihre Adresse

Kann das Feld mehrere Datensätze verknüpfen, verwenden Sie die Listen-Syntax von carbone: `{d.children[0].name}` für den ersten oder `{d.children[i].name}` in einer Tabellenzeile, um alle aufzulisten (siehe [carbone.io Dokumentation](https://carbone.io/documentation.html#repetitions)).

Standardmäßig stehen nur Datensätze zur Verfügung, die _direkt_ mit dem Datensatz verknüpft sind. Ist eine Patenschaft mit einem Kind verknüpft und das Kind mit einer Familie, kann die Vorlage die Angaben des Kindes verwenden (`{d.child.name}`), aber nicht die der Familie. Um auch die Verknüpfungen verknüpfter Datensätze zu erreichen (z. B. `{d.child.family.address}`), stellen Sie **Ebenen verknüpfter Datensätze** in der Exportvorlage (siehe Schritt 2) auf 2. Wählen Sie die niedrigste Ebene, die Ihre Vorlage braucht: Jede Ebene fügt jeder erstellten Datei mehr Daten hinzu.

### Platzhalter aus Datensätzen, die auf den Datensatz verweisen

Um Datensätze aufzulisten, die _auf_ den Datensatz verweisen, zum Beispiel die Unteraufgaben einer Aufgabe, fügen Sie diese in der Exportvorlage unter **Mitzuberücksichtigende zugehörige Datensätze** hinzu (siehe Schritt 2). Das Formular der Vorlage zeigt dann für jeden Eintrag den passenden Platzhalter an, z. B. `{d._related.Todo.parentTask[i].subject}` in einer Tabellenzeile.

### Platzhalter aus Ihrem eigenen Benutzerprofil

Neben den Feldern eines ausgewählten Datensatzes können Sie auch Daten aus Ihrem eigenen Benutzerprofil einfügen. Zum Beispiel, um einen Brief vorzubereiten, der mit Ihrem Namen endet, und Ihren Kolleg:innen zu ermöglichen, dieselbe Vorlage zu verwenden, wobei ihr eigener Name automatisch eingefügt wird.

Verwenden Sie dafür `{c.user.name}`. „c.user.“ ist ein festes Präfix, gefolgt von einer beliebigen Feld-ID des Datensatzes, der mit Ihrem eigenen Benutzerkonto verknüpft ist.

## **2. Ihre Vorlage hochladen**

1. Öffnen Sie im Hauptmenü **Admin** > **Admin Overview**

2. Wählen Sie **Datei-Vorlagen (PDF-Generierung)** und klicken Sie auf **Neu**

3. Geben Sie einen **Titel** für die Vorlage ein und wählen Sie unter **Verfügbare Datensatztypen**, d. h. für welche Arten von Datensätzen Sie mit dieser Vorlage Dateien erstellen können

4. Laden Sie Ihre Vorlage im Feld **Template-Datei** hoch

5. Geben Sie im Feld **Dateiname der generierten Dateien** ein Muster ein. Auch hier können Sie Platzhalter verwenden, z. B. `vertrag_{d.name}`. Die Dateiendung wird automatisch ergänzt.

6. Optional: Stellen Sie **Ebenen verknüpfter Datensätze** und **Mitzuberücksichtigende zugehörige Datensätze** für Platzhalter aus anderen Datensätzen ein (siehe Schritt 1)

7. Optional: Aktivieren Sie **Vorlage für Gruppe von Datensätzen**, wenn die Vorlage mehrere Datensätze in einem Dokument auflistet (siehe „Ein Dokument für mehrere Datensätze erstellen“ unten)

8. Klicken Sie auf **Speichern**

![Das Formular einer Exportvorlage mit Titel, Datensatztypen, Ebenen verknüpfter Datensätze und Dateiname](export-template.de.png)

## **3. Datei aus Vorlage generieren**

In unserem Beispiel haben wir „Kind“ als Datensatztyp ausgewählt, für den die Vorlage entworfen wurde.

1. Öffnen Sie den Kind-Datensatz, für den Sie ein Dokument erstellen möchten

2. Klicken Sie oben rechts auf das Drei-Punkte-Menü und wählen Sie **Datei generieren**

3. Wählen Sie im Feld **Template** die Vorlage aus, die Sie erstellt haben

4. Wählen Sie unter **Dateiformat** zwischen **PDF** und **Bearbeitbare Datei** (im Format Ihrer Vorlage, z. B. .docx). Diese Auswahl erscheint nur bei Vorlagen im Format .docx, .xlsx, .pptx, .odt, .ods oder .odp (nicht bei den älteren Formaten .doc, .xls und .ppt).

5. Klicken Sie auf **Datei generieren**

   ![Der Dialog „Datei aus Template generieren“ mit ausgewähltem Template und der Wahl zwischen PDF und bearbeitbarer Datei](generate-file.de.png)

Das Dokument wird erstellt, die Platzhalter werden durch die echten Daten ersetzt.

## **Dateien für mehrere Datensätze erstellen**

Sie können Dateien für viele Datensätze auf einmal erstellen, zum Beispiel einen Brief für jedes Kind einer Klasse.

1. Klicken Sie in einer Liste oben rechts auf das Drei-Punkte-Menü und wählen Sie **Massen-Bearbeitung**

2. Wählen Sie die Datensätze mit den Kontrollkästchen aus

3. Wählen Sie bei **Massenaktion auswählen** die Aktion **Datei generieren**

4. Wählen Sie das **Template**

5. Wählen Sie unter **Mehrere Datensätze**, wie Sie die Dateien erhalten möchten:
   - **.zip-Datei mit jeweils einer Datei pro Datensatz erstellen**
   - **Alle Datensätze in einer einzigen PDF-Datei zusammenfassen.** – ein PDF mit den Seiten aller Datensätze. Das ist nur im Format **PDF** möglich; bearbeitbare Dateien erhalten Sie immer als .zip-Datei.

6. Klicken Sie auf **Datei generieren**

   ![Der Dialog „Datei aus Template generieren“ für mehrere ausgewählte Datensätze, mit der Wahl des Dateiformats und für mehrere Datensätze](generate-files-several-records.de.png)

### Ein Dokument für mehrere Datensätze erstellen

Wenn Sie ein Dokument möchten, das alle ausgewählten Datensätze auflistet, zum Beispiel eine Tabelle aller ausgewählten Personen, verwenden Sie eine Vorlage mit einer Liste.

1. Verwenden Sie in der Vorlage die Listen-Syntax von carbone mit `d` als Liste der Datensätze, z. B. `{d[i].name}` in einer Tabellenzeile (siehe [carbone.io Dokumentation](https://carbone.io/documentation.html#repetitions))

2. Aktivieren Sie **Vorlage für Gruppe von Datensätzen** in der Exportvorlage (siehe Schritt 2)

Wenn Sie mehrere Datensätze auswählen, wird eine solche Vorlage als einzelne Datei erstellt, und Sie müssen unter **Mehrere Datensätze** nichts auswählen. Für einen einzelnen Datensatz wird sie nicht angeboten.

Gut zu wissen:

- Sie sehen nur die Vorlagen, die für den Datensatztyp erstellt wurden, mit dem Sie arbeiten.
- Wenn **Datei generieren** gar nicht erscheint, fragen Sie Ihre:n Systemadministrator:in, ob die Dateigenerierung für Ihr System eingerichtet ist.
- Datensätze, die Sie nicht sehen dürfen, stehen den Platzhaltern nicht zur Verfügung, ihre Felder bleiben leer.
- Platzhalter aus verknüpften Datensätzen werden für jede erstellte Datei neu abgefragt. Halten Sie **Ebenen verknüpfter Datensätze** so niedrig wie möglich, vor allem wenn Sie viele Dateien auf einmal erstellen.

## Erweiterte Vorlagen: Formatierung und spezielle Platzhalter

Die Dateigenerierung basiert auf der Open-Source-Software [**_carbone.io_**](http://carbone.io)

Sie können alle Formatierer und speziellen Platzhalter verwenden, die das System bereitstellt. Zum Beispiel:

- Dropdown-Felder benötigen ein zusätzliches `.label`: z.B. `{d.category.label}`

- [das aktuelle Datum beim Erstellen der Datei einfügen](https://carbone.io/documentation/design/formatters/date.html#current-date): `{c.now:formatD('YYYY-MM-DD')}`

- [Datum formatieren oder Berechnungen mit Datumswerten durchführen](https://carbone.io/documentation/design/formatters/date.html#formatd-patternout-patternin)

- Teile einer Adresse eines „location“-Feldes verwenden: \
  `{d.address.road} {d.address.house_number} `\
  `{d.address.postcode} {d.address.city}`
  - wobei `address` die Feld-ID des „location“-Felds ist

  - Damit können Sie eine Adresse beispielsweise für Postsendungen auch in mehreren Zeilen formatieren

- [Text abhängig von Bedingungen anzeigen](https://carbone.io/documentation/design/conditions/inline-conditions.html)

- ... und vieles mehr: siehe [carbone.io Dokumentation](https://carbone.io/documentation/design/overview/getting-started.html)

Einige Funktionen sind etwas technisch, aber schauen Sie in die Nutzerdokumentation zu [carbone.io](http://carbone.io) Vorlagen und probieren Sie sie gerne aus.
