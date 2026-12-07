# Specifikacija: US-13 – Dodajanje tutorja

## Metadata

| Podatek | Vrednost |
|---|---|
| ID specifikacije | 002-dodajanje-tutorja |
| Uporabniška zgodba | US-13 |
| Funkcionalnost | vloga koordinatorja (upravljanje tutorjev) |
| Uporabniška vloga | Koordinator |
| Status | Izpolnjeno (2026-12-06) |
| Datum | 2026-12-06 |
| Povezana dokumentacija | `docs/05-uporabniske-zgodbe.md`, `docs/02-funkcionalnosti-in-obseg.md`, `docs/03-podatkovni-model.md`, `docs/07-pregled-projekta.md` |

## 1. Namen in uporabniška zgodba

Kot koordinator želim dodati novega tutorja v sistem, da lahko ta začne ponujati tutorske ure.

Funkcionalnost koordinatorju omogoča, da vnese ime, priimek in fakultetni e-poštni naslov novega tutorja ter izbere vsaj en predmet, ki ga bo tutor predajal. Sistem samodejno določi vlogo `tutor`, ustvari varno naključno začasno geslo, shrani samo njegov bcrypt hash in geslo koordinatorju prikaže natanko enkrat. Ustvarjanje uporabnika in povezav s predmeti se izvede transakcijsko. Nov tutor se takoj pojavi na obstoječem seznamu tutorjev, ki ga vidijo študenti.

## 2. Obseg

### V obsegu

- obrazec za dodajanje tutorja, dostopen samo koordinatorju;
- vnos imena, priimka in fakultetnega e-poštnega naslova;
- izbira vsaj enega obstoječega predmeta;
- samodejna dodelitev vloge `tutor` na strežniku;
- generiranje varnega naključnega začasnega gesla;
- shranjevanje samo bcrypt hasha gesla;
- enkratni prikaz gesla koordinatorju po uspešnem dodajanju;
- transakcijsko ustvarjanje uporabnika in povezav v `tutor_predmet`;
- takojšnja vidnost novega tutorja na `/student/tutorji`;
- preverjanje prijave in vloge `koordinator` na vseh koordinatorjevih poteh, vključno z obstoječim `/koordinator/pregled`;
- omejitev `najdiTutorje()` na potrebne stolpce brez `geslo_hash`;
- testi modelov, pogledov in koordinatorjevega middleware po obstoječem vzorcu `node:test`, brez novih odvisnosti.

### Izven obsega

- urejanje ali odstranjevanje obstoječih tutorjev – to sodi v širše upravljanje tutorjev, ki v dokumentaciji ni podrobneje razdelano in ni del US-13;
- upravljanje predmetov (dodajanje/odstranjevanje predmetov) – US-14;
- pregled vseh terminov, študentov in zapiskov – US-15;
- ustvarjanje ali spreminjanje računa koordinatorja;
- dodajanje novega seed uporabnika;
- pošiljanje gesla po e-pošti;
- samodejna menjava gesla ob prvi prijavi;
- pozabljeno geslo oziroma ponastavitev gesla;
- prijava kot tutor z začasnim geslom prek ločenega toka;
- CSRF zaščita in omejevanje števila poskusov (rate limiting);
- spremembe migracij, podatkovnega modela, Dockerja, CI cevovoda ali načina avtentikacije.

## 3. Predlog pravila za e-poštno domeno

Pred določitvijo pravila so bili pregledani obstoječi podatki in obstoječa registracija:

| Vir | Ugotovitev |
|---|---|
| `backend/models/seed.js` | Testni tutor ima e-pošto `tutor1@student.um.si`. |
| `backend/routes/auth.js` | Registracija sprejme samo naslove, ki se končajo na `@student.um.si`. |
| `docs/01-zasnova-resitve.md` | Navaja, da mora biti tutor dejanski študent, ki tutorstvo izvaja. |
| `docs/04-arhitektura-in-tehnoloski-sklad.md` | Prav tako navaja, da tutorje dodaja koordinator, ker mora biti tutor dejanski študent. |

**Predlagano pravilo:** novi tutor mora imeti e-poštni naslov z domeno `@student.um.si`, enako kot pri obstoječi študentski registraciji.

**Utemeljitev:**

- skladno z obstoječimi podatki v `seed.js`;
- skladno z obstoječo registracijo in dokumentacijo, da je tutor študent;
- preprečuje dodajanje poljubnih zunanjih računov;
- ne zahteva spremembe podatkovnega modela ali migracije.

**Normalizacija:** e-poštni naslov se pred preverjanjem in shranjevanjem obreže (`trim`) in pretvori v male črke (`toLowerCase`). S tem se prepreči, da bi se `Ana@student.um.si` in `ana@student.um.si` obravnavala kot različna naslova.

**Kasnejša razširitev:** če bi sistem moral podpirati tudi tutorske račune zaposlenih (npr. `@um.si`), je treba to uvesti z ločeno odločitvijo in ADR-jem, ne pa tiho razširiti pravila v tej zgodbi.

## 4. Poslovna pravila

| ID | Pravilo |
|---|---|
| BR-1 | Dodajanje tutorja je dovoljeno samo prijavljenemu uporabniku z vlogo `koordinator`. |
| BR-2 | Koordinator mora vnesti ime, priimek in e-poštni naslov; vsa tri polja so obvezna. |
| BR-3 | E-poštni naslov mora ustrezati domeni `@student.um.si` in biti po normalizaciji edinstven. |
| BR-4 | Koordinator mora izbrati vsaj en predmet. |
| BR-5 | Vsi vhodni ID-ji predmetov morajo biti veljavni pozitivni celi zapisi. Neveljaven ID (negativno ali decimalno število, nič, neštevilčna vrednost ali neveljaven zapis) zavrne celoten zahtevek; neveljavnih vrednosti se ne odstrani tiho. Po validaciji se odstranijo duplikati, nato se preveri še obstoj vseh ID-jev v tabeli `predmet`. |
| BR-6 | Vloga novega uporabnika je vedno `tutor`; vloge ni mogoče določiti prek obrazca ali poljubnega vnosa. |
| BR-7 | Sistem ustvari naključno začasno geslo z zadostno entropijo in shrani samo njegov bcrypt hash. |
| BR-8 | Začasno geslo se koordinatorju prikaže natanko enkrat, po uspešnem dodajanju. Nikoli se ne zapiše v dnevnik, ne pošlje v URL-ju, seji, piškotku ali obrazcu ter se po izrisu uspešnega pogleda ne hrani za ponovno uporabo. |
| BR-9 | Ustvarjanje uporabnika in vseh povezav v `tutor_predmet` je ena atomska transakcija. Neobstoječ predmet ali napaka pri vstavljanju uporabnika oziroma povezav sproži nadzorovano izjemo in rollback; zunanja funkcija izjemo pretvori v razumljivo napako. |
| BR-10 | Po uspešni transakciji se nov tutor takoj pojavi v `najdiTutorje()` in na `/student/tutorji`. |
| BR-11 | `najdiTutorje()` vrne samo podatke, potrebne za prikaz seznama, in ne vrača `geslo_hash`. |
| BR-12 | Ob napaki se obrazec ponovno izriše z napako in ohranjenimi vnesenimi podatki; ob uspehu se prikaže ločen uspešen pogled. |
| BR-13 | Začetno geslo ni obvezno polje obrazca; koordinator ga ne vnaša. |
| BR-14 | Račun koordinatorja ostane nespremenjen; nov seed uporabnik se ne dodaja. |
| BR-15 | Ponovna oddaja obrazca z isto e-pošto ne ustvari drugega tutorja; zaradi edinstvene e-pošte se prikaže napaka. |

## 5. Sprejemni kriteriji

### AC-1 – Obrazec je dostopen samo koordinatorju

**Given** je prijavljen uporabnik z vlogo `koordinator`
**When** odpre `/koordinator/tutorji/nov`
**Then** vidi obrazec za dodajanje tutorja.

**Given** uporabnik ni prijavljen ali nima vloge `koordinator`
**When** poskusi odpreti katero koli koordinatorjevo pot, vključno z `/koordinator/pregled`
**Then** je preusmerjen na `/prijava` in ne vidi koordinatorjevih podatkov.

### AC-2 – Vnos imena, priimka in e-pošte

**Given** je koordinator na obrazcu
**When** vnese ime, priimek in veljaven fakultetni e-poštni naslov
**Then** sistem vnos sprejme in ga uporabi pri ustvarjanju tutorja.

### AC-3 – Samodejna dodelitev vloge `tutor`

**Given** koordinator odda veljaven obrazec
**When** sistem ustvari uporabnika
**Then** je v stolpcu `vloga` shranjena vrednost `tutor`, ne glede na morebitne dodatne podatke v zahtevi.

### AC-4 – Izbira vsaj enega predmeta

**Given** je koordinator na obrazcu
**When** ne izbere nobenega predmeta
**Then** sistem dodajanja ne izvede in prikaže napako, da je treba izbrati vsaj en predmet.

**Given** koordinator izbere enega ali več obstoječih predmetov
**When** odda obrazec
**Then** se za novega tutorja ustvarijo povezave v tabeli `tutor_predmet`.

### AC-5 – Varno začasno geslo

**Given** koordinator odda veljaven obrazec
**When** sistem ustvari tutorja
**Then**:

- ustvari se naključno začasno geslo z zadostno entropijo;
- v bazi se shrani samo bcrypt hash gesla;
- koordinatorju se geslo prikaže enkrat na uspešnem pogledu, ki je neposredni odgovor na POST;
- geslo se nikoli ne zapiše v dnevnik;
- geslo se ne pošlje v URL-ju, seji, piškotku ali obrazcu (niti v skritem polju);
- geslo se po izrisu uspešnega pogleda ne hrani za ponovno uporabo;
- ponovna oddaja obrazca ne ustvari drugega tutorja;
- odgovor vsebuje `Cache-Control: no-store`.

### AC-6 – Uspešno dodajanje in takojšnja vidnost

**Given** so vsi vnosi veljavni
**When** koordinator odda obrazec
**Then**:

- uporabnik in vse povezave s predmeti so shranjeni v eni transakciji;
- koordinator vidi potrditev z imenom, priimkom, e-pošto in začasnim geslom;
- nov tutor se takoj pojavi na seznamu `/student/tutorji`.

### AC-7 – Neveljavni vnosi

**Given** koordinator odda obrazec z manjkajočim imenom, priimkom, e-pošto ali brez predmeta
**When** sistem preveri vnos
**Then** se nič ne shrani, obrazec se ponovno izriše z ustrezno napako, vneseni podatki pa se ohranijo.

### AC-8 – Neveljavna ali podvojena e-pošta

**Given** koordinator vnese e-pošto z napačno domeno ali e-pošto, ki po normalizaciji že obstaja
**When** odda obrazec
**Then** sistem dodajanja ne izvede, prikaže razumljivo napako in ne ustvari novega uporabnika.

### AC-9 – Neveljaven ali neobstoječ predmet

**Given** je v zahtevo poslan neveljaven ID predmeta (negativno število, decimalno število, nič, neštevilčna vrednost ali neveljaven zapis)
**When** sistem preveri vnos
**Then** celoten zahtevek zavrne, neveljavne vrednosti ne odstrani tiho in ne izvede nobenega vstavljanja.

**Given** so vsi ID-ji po obliki veljavni, a eden ali več ne obstaja v tabeli `predmet`
**When** transakcija preveri obstoj
**Then** transakcijska funkcija sproži nadzorovano izjemo, transakcija se rollbacka, uporabnik in povezave pa se ne shranijo; zunanja funkcija vrne razumljivo napako.

### AC-10 – Atomskost ob napaki

**Given** vstavljanje uporabnika ali povezav s predmeti spodleti
**When** transakcija naleti na napako
**Then** se celotna transakcija rollbacka in v bazi ne ostane delni zapis.

### AC-11 – Podatkovna minimalnost seznama tutorjev

**Given** študent odpre `/student/tutorji`
**When** sistem prebere tutorje
**Then** `najdiTutorje()` vrne samo `id`, `ime` in `priimek` (in morebitne kasneje dogovorjene stolpce), nikoli pa `geslo_hash`.

### AC-12 – Avtomatizirani testi dostopa

**Given** so v projektu na voljo testi z `node:test` in brez `supertest`
**When** se izvedejo testi koordinatorjevega middleware
**Then** so pokriti vsaj štirje primeri: neprijavljen uporabnik, prijavljen študent, prijavljen tutor in prijavljen koordinator; prvi trije so preusmerjeni na `/prijava`, koordinator pa je spuščen naprej z `next()`.

## 6. Validacije

| Polje | Pravilo | Napaka |
|---|---|---|
| `ime` | Obvezno; po `trim` neprazno; največ 100 znakov. | »Ime je obvezno.« / »Ime je predolgo.« |
| `priimek` | Obvezno; po `trim` neprazno; največ 100 znakov. | »Priimek je obvezen.« / »Priimek je predolg.« |
| `email` | Obvezno; po `trim` in `toLowerCase` neprazno; največ 254 znakov; mora se končati na `@student.um.si`; mora imeti neprazen lokalni del. | »E-pošta mora biti @student.um.si naslov.« |
| `email` (edinstvenost) | Po normalizaciji ne sme obstajati v `uporabnik.email`. | »Uporabnik s to e-pošto že obstaja.« |
| `predmeti` | Obvezno; vsaj en ID. Najprej se preveri vsaka vhodna vrednost: dovoljeni so samo pozitivni celi zapisi (število ali niz, ki po `trim` ustreza `/^\d+$/`); negativna, decimalna, ničelna, neštevilčna ali drugače neveljavna vrednost zavrne celoten zahtevek. Neveljavnih vrednosti se ne odstrani tiho. Šele nato se odstranijo duplikati in preveri obstoj vseh ID-jev v `predmet`. | »Izberi vsaj en predmet.« / »Izbran predmet ni veljaven.« / »Izbran predmet ne obstaja.« |
| `vloga` | Vrednost iz zahteve se ignorira; vedno `tutor`. | – |
| `geslo` | Ni uporabniški vnos; generira ga sistem. | – |

Validacija se izvaja na strežniku. HTML atribut `required` je le pomoč uporabniku in ne nadomešča strežniške validacije.

## 7. Robni primeri

1. **Brez predmetov v bazi:** obrazec prikaže sporočilo, da ni predmetov, in onemogoči oddajo; dodajanje ni mogoče.
2. **En sam predmet:** `req.body.predmeti` je lahko niz namesto polja; route ga mora normalizirati v polje.
3. **Podvojeni ID-ji predmetov:** vsi vhodi se najprej validirajo, nato se odstranijo duplikati; povezave se ne podvojijo.
4. **Neveljaven ID predmeta:** negativno, decimalno, ničelno, neštevilčno ali napačno zapisano vrednost zavrne celoten zahtevek; vrednost se ne odstrani tiho.
5. **Neobstoječ predmet:** transakcijska funkcija sproži nadzorovano izjemo, transakcija se rollbacka, zunanja funkcija pa vrne razumljivo napako.
6. **Predmet izbrisan med nalaganjem in oddajo obrazca:** obdelava se zavrne kot neobstoječ predmet.
7. **E-pošta z velikimi črkami ali presledki:** normalizira se; podvojen naslov se zavrne.
8. **E-pošta z napačno domeno:** zavrne se pred kakršnim koli vstavljanjem.
9. **Prazno ime ali priimek (samo presledki):** zavrne se.
10. **Zelo dolg vnos:** zavrne se z ustrezno napako; ne pride do nepričakovane napake baze.
11. **Ponovna oddaja obrazca:** zaradi edinstvene e-pošte se ne ustvari drug uporabnik; prikaže se napaka o obstoječi e-pošti. Geslo se ob ponovni oddaji ne prikaže znova.
12. **Napaka pri vstavljanju uporabnika ali povezav:** transakcija se v celoti rollbacka.
13. **Koordinator ni prijavljen ali je študent/tutor:** preusmeritev na `/prijava`.
14. **Neposreden obisk uspešnega pogleda brez predhodnega POST:** ker se uspeh izriše neposredno kot odgovor na POST, takega ločenega URL-ja ni; ob morebitni ponovni oddaji velja točka 11.
15. **Tutor brez dostopnosti:** pojavi se na seznamu tutorjev, študent pa pri njem vidi prazno stanje prostih terminov; to je obstoječe vedenje in ni predmet te zgodbe.
16. **Testiranje dostopa:** neprijavljen uporabnik, študent in tutor so preusmerjeni; koordinator je spuščen naprej. To je pokrito z avtomatiziranimi testi middleware.

## 8. Varnostne zahteve

| ID | Zahteva | Uresničitev |
|---|---|---|
| SR-1 | Vse koordinatorjeve poti zahtevajo prijavo in vlogo `koordinator`. | Router je montiran na `/koordinator`, na začetku pa je `router.use(zahtevajKoordinatorja)`; middleware varno preveri obstoj `req.session`, `req.session.uporabnik` in `vloga === 'koordinator'`; manjkajoča seja se obravnava kot neprijavljen uporabnik. Tako so zaščitene vse poti, vključno s `/koordinator/pregled`. |
| SR-2 | Vloge ni mogoče določiti prek vnosa. | Model nastavi `vloga = 'tutor'`; `req.body.vloga` se ne bere. |
| SR-3 | Geslo je kriptografsko varno naključno. | Uporaba `crypto.randomBytes` oziroma `crypto.randomInt`; dovolj entropije (npr. 12 bajtov oziroma vsaj 96 bitov). |
| SR-4 | Shrani se samo hash gesla. | `bcrypt.hashSync(geslo, 10)`; čisto geslo se ne shranjuje v bazo. |
| SR-5 | Geslo se prikaže samo enkrat in se ne shranjuje ali prenaša po nepotrebnih poteh. | Uspešen pogled se izriše neposredno kot odgovor na POST; geslo se ne zapiše v dnevnik, ne doda v URL, sejo, piškotek ali obrazec (tudi ne v skrito polje) in se po izrisu ne hrani za ponovno uporabo. |
| SR-6 | Preprečena je SQL-injekcija. | Parametrizirane poizvedbe `better-sqlite3`; število `?` se določi iz dolžine validiranega polja, vrednosti pa se vežejo kot parametri. |
| SR-7 | Preprečeno je XSS-izrisovanje. | Vse dinamične vrednosti v EJS se izpišejo z `<%= ... %>`. |
| SR-8 | Operacija je atomska. | `db.transaction` zajema preverjanje predmetov, vstavljanje uporabnika in vseh povezav. Neobstoječ predmet se signalizira z nadzorovano izjemo, vsaka napaka pa povzroči rollback. |
| SR-9 | Napake ne razkrivajo notranjih podrobnosti. | Uporabniku se prikažejo slovenska splošna sporočila; podrobnosti izjem se ne izpišejo. |
| SR-10 | Podatki se prenašajo minimalno. | `najdiTutorje()` ne vrača `geslo_hash`; obrazec ne vsebuje polja za geslo ali vlogo. |
| SR-11 | Edinstvenost e-pošte je zaščitena tudi na ravni baze. | Obstaja `UNIQUE` omejitev na `uporabnik.email`; model poleg predhodnega preverjanja ujame tudi kršitev omejitve. |
| SR-12 | CSRF je dokumentiran kot obstoječa omejitev. | Projekt v času implementacije nima CSRF žetonov; obrazec uporablja sejno avtentikacijo in metodo `POST`. Za produkcijo je priporočena uvedba CSRF zaščite. |
| SR-13 | Odgovor z začasnim geslom se ne predpomni. | Na uspešnem odgovoru se nastavi `Cache-Control: no-store`; geslo se ne shranjuje v predpomnilnik brskalnika ali posrednika. |
| SR-14 | Vsi vhodni ID-ji predmetov so strogo validirani. | Vsaka vrednost se preveri pred deduplikacijo; neveljavna vrednost zavrne celoten zahtevek in se ne odstrani tiho. |

## 9. Odvisnosti in omejitve

- Uporabljene so obstoječe tabele `uporabnik`, `predmet` in `tutor_predmet`.
- Sprememba podatkovnega modela ali migracije ni potrebna.
- Aplikacija ostaja pri arhitekturi Express + EJS + SQLite + seje.
- Uporabniški vmesnik je strežniško generiran; ločen REST API ni uveden.
- Ustvarjanje tutorja uporablja `better-sqlite3` in sinhrono transakcijo.
- Začasno geslo je namenjeno samo prvi prijavi; sistem ne vsebuje pozabljenega gesla ali prisilne menjave.
- Koordinatorjev račun se ne ustvarja samodejno in se ne dodaja v `seed.js`.
- Testi uporabljajo `node:test` in začasno bazo prek `SUPERTUTOR_DB_PATH`; v projektu ni `supertest`.
- Middleware `zahtevajKoordinatorja` je izvožen za neposredno testiranje z mock objekti `req`, `res` in `next`.

## 10. Avtomatizirano testiranje dostopa

- Uporablja se obstoječi `node:test`; `supertest` ali druge nove odvisnosti se ne dodajajo.
- Middleware `zahtevajKoordinatorja` se izvozi iz `backend/routes/koordinator.js` in testira neposredno z mock objekti `req`, `res`, `next`.
- Pokriti primeri: neprijavljen uporabnik, prijavljen študent, prijavljen tutor in prijavljen koordinator.
- Prvi trije morajo biti preusmerjeni na `/prijava`; koordinator mora sprožiti `next()`.
- Ker router uporablja `router.use(zahtevajKoordinatorja)` in je montiran na `/koordinator`, test middleware dokazuje zaščito vseh poti v tem routerju.

## 11. Odprte odločitve

| Odločitev | Predlog |
|---|---|
| Domena novega tutorja | `@student.um.si`, skladno z registracijo in `seed.js`. |
| Dolžina in oblika gesla | 16 znakov iz `crypto.randomBytes(12).toString('base64url')` (96 bitov entropije). |
| Način enkratnega prikaza gesla | Neposredni izris uspešnega pogleda kot odgovor na POST; brez shranjevanja čistega gesla v sejo ali za ponovno uporabo. |
| Prikaz predmetov na seznamu tutorjev | Izven obsega US-13; seznam ostane nespremenjen. |
| Razvrščanje tutorjev | Priporočeno `ORDER BY priimek, ime`; ni nujno za AC. |
| CSRF zaščita | Izven obsega; dokumentirati kot obstoječo omejitev. |
| Ponastavitev gesla | Izven obsega; če koordinator geslo izgubi, račun ostane brez znanega gesla do kasnejše nadgradnje. |

## 12. Rezultati preverjanja

Implementacija US-13 je zaključena. V mapi `backend` so bili izvedeni:

- `npm run lint` – brez napak;
- `npm test` – 68/68 testov uspešnih (obstoječi testi ter novi modelni testi, testi middleware in testi pogledov).

Modelni testi v `backend/test/uporabnik.test.js` pokrivajo uspešno ustvarjanje, normalizacijo e-pošte, bcrypt hash, vlogo `tutor`, povezave s predmeti, podvojeno e-pošto, napačno domeno, prazno izbiro, neveljavne in neobstoječe predmete ter rollback brez delnih zapisov. Testi middleware v `backend/test/koordinator.test.js` pokrivajo vse štiri primere dostopa in manjkajočo sejo. Testi pogledov v `backend/test/views.test.js` pokrivajo obrazec, ohranitev podatkov, napake in enkratni prikaz gesla.
