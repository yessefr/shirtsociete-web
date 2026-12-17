# Site-audit fase 0 (17 december 2026)

Doel: nulmeting vóór de makeover uit het masterprompt "Shirt Société naar 10 uit 10".
Methode: live meting van de homepage in de ingebouwde browser (alleen lezen), plus lezen van de code en een voorbeeldproductpagina in de repo.

**Beperking:** de screenshots op 390/768/1366/1920 px (licht en donker) kon ik in deze sessie niet vastleggen, want de browser gaf alleen een grijs beeld terug. De scores hieronder zijn dus gebaseerd op metingen en code, niet op een visuele beoordeling. Volgende stap: Yesse (of een volgende sessie) maakt de screenshots en de scores worden bijgewerkt.

## Gemeten (homepage, live)
| Meting | Waarde | Oordeel |
|---|---|---|
| Documentgrootte (verzonden) | 177 KB (bestand zelf ca. 754 KB, 12.700 regels) | Zwaar voor een startpagina, alles zit in één bestand |
| Verzoeken bij laden | 108 | Redelijk |
| Overdracht bij laden | ca. 1,1 MB | Goed |
| DOMContentLoaded / load | 1,15 s / 1,53 s | Goed (wifi, warme cache mogelijk) |
| Afbeeldingen in de pagina | 617, waarvan 609 `loading="lazy"` | Goed |
| Afbeeldingen zonder alt-tekst | 10 | Verbeteren |
| H1-koppen op de pagina | 2 | Maximaal 1 per pagina is schoner |
| Structured data op homepage | 2 blokken ld+json | Uitbreiden (Organization, WebSite, FAQ) |
| Trustpilot-widget aanwezig | Ja | Plaatsing bij koopknop nog te doen |

## Voorbeeldproductpagina (AC Milan 1991-92, statisch gegenereerd)
- Product, Offer, availability, MerchantReturnPolicy, OfferShippingDetails voor 5 regio's, BreadcrumbList, Brand: **compleet**. Sterk voor Google Shopping en AI-assistenten.
- Geen aggregateRating (juist, want we mogen geen reviews verzinnen).
- Geen Trustpilot op de statische productpagina.
- Maten staan niet in cm op de pagina (alleen verwijzing naar de size guide).

## Scores (voorlopig, 1 tot 10)
| Onderdeel | Score | Toelichting |
|---|---|---|
| Techniek en snelheid | 7 | Snel geladen, maar één zwaar bestand en veel inline code |
| SEO en structured data | 8 | Sitemap, schema, collecties, nu ook llms.txt en AI-crawlers (PR #186) |
| Vertrouwen | 6 | Trustpilot aanwezig, maar niet bij de koopknop; geen zekerhedenbalk bevestigd |
| Productpagina | 6 | Schema sterk; mist maten in cm, conditiefoto's en leverdatum bovenaan |
| Beleving en verhaal | 8 | Our Story, beursgalerij, nu Fair Wrapped (PR #185) |
| Mobiel en laptop visueel | n.v.t. | Nog te beoordelen met screenshots |

## Top 10 verbeteringen (voorstel volgorde)
1. Zekerhedenbalk onder de header: tracked DHL, 14 dagen retour, gratis verzending boven 150 euro, Trustpilot-score (alleen echte cijfers).
2. Productpagina "shirtdossier": maten in cm (pit to pit en lengte), conditie, foto van label, verwachte leverdatum, "1 beschikbaar".
3. Trustpilot naast de koopknop op de productpagina en review-uitnodiging na levering.
4. Slechts één H1 per pagina en alt-teksten voor de 10 afbeeldingen zonder alt.
5. Homepage-structuur: nieuwste shirts, collecties, Fair Wrapped, verhaal, Trustpilot, Collector List.
6. Filters en zoeken (club, decennium, maat, conditie, prijs) verbeteren op mobiel.
7. Collector List met vroege toegang tot nieuwe drops.
8. Afbeeldingspijplijn (kleinere, moderne formaten) en index.html stap voor stap opsplitsen. Let op: Supabase-opslag zit bijna vol (0,9 van 1 GB, uiterste datum 31 december 2026).
9. Homepage-schema uitbreiden (Organization, WebSite met zoekfunctie, FAQ).
10. Statische productpagina's: Trustpilot en cm-maten toevoegen via de generator in admin.html.

## Voorstel volgorde pull requests
Eerst #185 (Fair Wrapped) en #186 (AI-crawlers), daarna 1 en 4 samen als kleine PR, dan 2 en 3, dan 5 tot 7.
