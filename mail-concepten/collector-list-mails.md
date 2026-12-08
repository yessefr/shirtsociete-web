# Collector List: mailconcepten (Engels, voor review)

Verstuurd via de functie `drop-send`, alleen voor de ingelogde admin (ADMIN_EMAIL, geen wachtwoord nodig). Pas per drop de teksten aan; geen kortingen of aantallen noemen die niet kloppen.

## 1. Drop-aankondiging (1 uur voor Instagram)
**Subject:** New shirts just landed: first access for you
**eyebrow:** Collector List
**heading:** [Aantal] new shirts<br>live now
**lines:**
- Hello collector, as promised: you see them first.
- [Highlight shirt 1: club, season, maat, prijs]
- [Highlight shirt 2: ...]
- Every shirt is one of one. First come, first served.
**highlight:** [Het duurste of zeldzaamste shirt]
**ctaText:** See the new shirts
**ctaUrl:** https://shirtsociete.com/?p=shop&sort=new&utm_source=collector-list&utm_medium=email&utm_campaign=[datum]

JSON-voorbeeld voor `drop-send` (de admin stuurt zelf je login mee):
```json
{"secret":"<SEND_SECRET>","subject":"New shirts just landed: first access for you","eyebrow":"Collector List","heading":"[N] new shirts<br>live now","lines":["Hello collector, as promised: you see them first.","[shirt 1]","[shirt 2]","Every shirt is one of one. First come, first served."],"highlight":"","ctaText":"See the new shirts","ctaUrl":"https://shirtsociete.com/?p=shop&sort=new&utm_source=collector-list&utm_medium=email&utm_campaign=DATUM","testEmail":"jouw@adres.nl"}
```
Eerst altijd met `testEmail` naar jezelf.

## 2. Beurs-nafollow (dag na een beurs, voor bezoekers die zich aanmeldden)
**Subject:** Good to meet you at [beurs]
**lines:** Thanks for stopping by our table. Here is what we still have from the fair: [3 shirts]. Not found what you wanted? Add it to our Want List and we search for it.
**ctaUrl:** https://shirtsociete.com/want-list.html?utm_source=collector-list&utm_medium=email&utm_campaign=[beurs]

## 3. Won't-miss reminder (3 dagen voor een beurs)
**Subject:** See us at [beurs], [datum]
**lines:** We bring [aantal, alleen als het klopt] shirts, including [highlight]. Want one reserved to look at? Reply to this email.

## Let op (aanbeveling)
De mailtemplate in `drop-send.js` heeft geen afmeldlink. Voor een mailinglijst is die verplicht (AVG/e-privacywet). Voorstel: afmeldfunctie `drop-unsubscribe` bouwen; dat vraagt een Netlify-deploy en een SQL-wijziging die jij moet draaien. Zeg het als ik dat moet voorbereiden.

## 4. Genk en Amsterdam (december 2026), klaar in de admin
Knoppen "Test Genk + Amsterdam mail" en "Send Genk + Amsterdam mail" in de admin, tab Drop Signups. De tekst staat in `popupPayload()` in `admin.html`.
**Subject:** See the shirts in person: Genk and Amsterdam this December
**heading:** Two chances to see the shirts in person
**lines:** Genk (Gacha Cultured, First Contact, zondag 13 december) en de Amsterdam pop-up (26 tot 29 december, Prinsengracht 234, samen met Het Shirthuis en TheKitman97, gratis entree, pinnen en contant).
**highlight:** openingstijden per dag
**ctaUrl:** https://shirtsociete.com/journal/amsterdam-football-shirt-popup-store/ (met utm campagne `genk-amsterdam-2026`)
Verzending: van info@shirtsociete.com, één mail per persoon, afgemelde adressen overgeslagen, één verzoek per adres zodat een lange lijst niet tegen de tijdslimiet van de functie loopt.
