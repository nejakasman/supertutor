# Tehnični načrt: US-13 – Dodajanje tutorja

**Status:** Izpolnjeno (2026-12-06)

## 1. Povzetek

Funkcionalnost se implementira v obstoječi arhitekturi:

- Node.js + Express 5,
- strežniško generirane EJS strani,
- SQLite prek `better-sqlite3` (sinhroni klici),
- sejna avtentikacija,
- CommonJS moduli.

Načrt ne uvaja novega ogrodja, REST API-ja, TypeScripta ali drugačne avtentikacije. Prav tako ne spreminja migracij, Dockerja, CI cevovoda ali obstoječega računa koordinatorja.

Ključne odločitve:

- novi tutor mora imeti e-pošto z domeno `@student.um.si`;
- vloga `tutor` je trdo nastavljena na strežniku;
- geslo generira sistem z `crypto.randomBytes`, shrani se samo bcrypt hash, čisto geslo pa se prikaže enkrat;
- uporabnik in povezave s predmeti se ustvarijo v eni transakciji;
- vse koordinatorjeve poti, vključno z `/koordinator/pregled`, so zaščitene z vlogo `koordinator`;
- `najdiTutorje()` vrne samo `id`, `ime` in `priimek`.

## 2. Podatkovni model

Uporabljene so obstoječe tabele; migracija ni potrebna.

### 2.1 `uporabnik`

| Stolpec | Uporaba |
|---|---|
| `id` | identifikator novega tutorja |
| `ime`, `priimek` | vnos koordinatorja |
| `email` | vnos koordinatorja; normaliziran in edinstven |
| `geslo_hash` | bcrypt hash naključno generiranega začasnega gesla |
| `vloga` | vedno `tutor` |
| `smer` | `NULL` (US-13 ne zahteva smeri) |

### 2.2 `predmet`

| Stolpec | Uporaba |
|---|---|
| `id` | izbira predmetov v obrazcu |
| `naziv` | prikaz v obrazcu |

### 2.3 `tutor_predmet`

| Stolpec | Uporaba |
|---|---|
| `tutor_id` | ID novo ustvarjenega tutorja |
| `predmet_id` | ID izbranega predmeta |

Povezave se vstavijo v isti transakciji kot uporabnik. Sestavljeni primarni ključ `(tutor_id, predmet_id)` preprečuje podvojene povezave.

## 3. Spremembe modelov

### 3.1 `backend/models/predmet.js`

Dodati je treba tri funkcije.

#### `najdiVse()`

Namen: vrne vse predmete za obrazec.

```sql
SELECT id, naziv FROM predmet ORDER BY naziv
```

Rezultat se uporabi v pogledu `dodaj-tutorja.ejs`.

#### `najdiPoIdji(ids)`

Namen: preveri, kateri izmed izbranih predmetov obstajajo.

- Vhod: polje že strogo validiranih pozitivnih celih števil, brez duplikatov. Validacijo in deduplikacijo opravi `ustvariTutorja` pred klicem.
- Če je polje prazno, vrne prazno polje.
- Zgradi se toliko vezanih parametrov `?`, kolikor je validiranih ID-jev.
- Vrednosti se vežejo kot parametri; v SQL se ne lepi uporabniški vnos.

```sql
SELECT id FROM predmet WHERE id IN (?, ?, ...)
```

Število vprašajev se določi iz dolžine že validiranega polja, ne iz surovega vnosa.

#### `nastaviPredmeteTutorja(tutorId, predmetIds)`

Namen: vstavi povezave v `tutor_predmet`.

- Za vsak ID se izvede `INSERT INTO tutor_predmet (tutor_id, predmet_id) VALUES (?, ?)`.
- Funkcija sama ne odpira transakcije; kliče se znotraj transakcije v `uporabnik.ustvariTutorja`.
- Ob napaki (npr. tuj ključ) izjema propagira in povzroči rollback zunanje transakcije.

### 3.2 `backend/models/uporabnik.js`

#### 3.2.1 Sprememba `najdiTutorje()`

Obstoječa poizvedba `SELECT *` se nadomesti z omejenim izborom:

```sql
SELECT id, ime, priimek
FROM uporabnik
WHERE vloga = 'tutor'
ORDER BY priimek, ime
```

S tem `najdiTutorje()` ne vrača `geslo_hash`. Obstaja le ena uporaba v `backend/routes/student.js`, ki bere `id`, `ime` in `priimek`, zato sprememba ne pokvari pogleda. Pred spremembo je treba s pregledom `grep` potrditi, da drugi klici ne pričakujejo dodatnih stolpcev.

#### 3.2.2 Pomožna funkcija za normalizacijo e-pošte

Interna funkcija:

```js
function normalizirajEmail(email) {
  return String(email || '').trim().toLowerCase();
}
```

Uporablja se v `ustvariTutorja`. Obstoječe registracije se ne spreminja, ker ni del US-13; morebitna kasnejša poenotitev je ločena naloga.

#### 3.2.3 Generiranje začasnega gesla

Interna funkcija:

```js
function generirajZacasnoGeslo() {
  return crypto.randomBytes(12).toString('base64url');
}
```

- 12 bajtov pomeni 96 bitov entropije.
- Rezultat je 16 znakov base64url.
- Geslo ni shranjeno v bazi v čisti obliki.
- Geslo se nikoli ne zapiše v dnevnik.
- Geslo se ne pošlje v URL-ju, seji, piškotku ali obrazcu.
- Po izrisu uspešnega pogleda se čisto geslo ne hrani za ponovno uporabo.

Za hashiranje se uporabi obstoječi pristop projekta: `bcrypt.hashSync(geslo, 10)`.

#### 3.2.4 Nova funkcija `ustvariTutorja({ ime, priimek, email, predmetIds })`

Namen: validira vnos, ustvari tutorja in poveže predmete kot eno operacijo.

**Vhod:**

- `ime` – niz,
- `priimek` – niz,
- `email` – niz,
- `predmetIds` – polje ID-jev (lahko tudi ena sama vrednost; normalizira se v polje).

**Validacija pred transakcijo:**

1. `ime = String(ime || '').trim()`; če je prazen ali daljši od 100 znakov, vrni `{ uspeh: false, napaka: ... }`.
2. `priimek = String(priimek || '').trim()`; enako kot zgoraj.
3. `email = normalizirajEmail(email)`; preveri:
   - ni prazen,
   - ni daljši od 254 znakov,
   - ustreza `/^[^\s@]+@student\.um\.si$/`.
4. Normaliziraj `predmetIds` v polje:
   - `Array.isArray(predmetIds) ? predmetIds : [predmetIds]`.
5. **Strogo validiraj vsako vrednost pred deduplikacijo:**
   - dovoljena sta število ali niz;
   - niz se obreže (`trim`) in mora ustrezati `/^\d+$/`; prazni niz, predznak, decimalna pika, eksponentni zapis in druge oblike so neveljavne;
   - pretvorjena vrednost mora biti varno celo število (`Number.isSafeInteger`) in večja od 0;
   - logične vrednosti, `null`, `undefined`, polja, objekti, `NaN` in `Infinity` so neveljavni;
   - če je katerakoli vrednost neveljavna, vrni `{ uspeh: false, napaka: 'Izbran predmet ni veljaven.' }`. Neveljavnih vrednosti se ne odstrani tiho.
6. Šele po uspešni validaciji odstrani duplikate (npr. `Set`).
7. Če po validaciji ni nobenega ID-ja, vrni `{ uspeh: false, napaka: 'Izberi vsaj en predmet.' }`.
8. Preveri, ali e-pošta že obstaja prek `najdiPoEmailu(email)`; če obstaja, vrni `{ uspeh: false, napaka: 'Uporabnik s to e-pošto že obstaja.' }`.
9. Generiraj geslo in izračunaj hash.

**Transakcija:**

```js
class NapakaPredmeta extends Error {}

const transakcija = db.transaction((podatki) => {
  // 1. preveri obstoj vseh predmetov; ob neuspehu vrzi NapakaPredmeta
  // 2. vstavi uporabnika
  // 3. vstavi povezave
});
```

Koraki znotraj transakcije:

1. `predmet.najdiPoIdji(predmetIds)`; če se število najdenih ID-jev razlikuje od števila poslanih, **vrzi `NapakaPredmeta('Izbran predmet ne obstaja.')`**. Ne vračaj `{ uspeh: false }`, ker bi to pomenilo uspešen zaključek transakcije in morebitnih predhodnih sprememb ne bi razveljavilo.
2. Vstavi uporabnika:
   - `ime`, `priimek`, normaliziran `email`, `geslo_hash`,
   - `vloga: 'tutor'`,
   - `smer: null`.
3. Preberi `lastInsertRowid`.
4. Pokliči `predmet.nastaviPredmeteTutorja(tutorId, predmetIds)`.
5. Vrni `{ id: tutorId }`.

Vsaka izjema znotraj transakcije, tudi pri vstavljanju uporabnika ali povezav, povzroči rollback. Tako ne nastane uporabnik brez povezav niti delni zapis.

**Zunanji `try/catch`:**

- če je ulovljena `NapakaPredmeta`, vrni `{ uspeh: false, napaka: err.message }` z razumljivim slovenskim sporočilom;
- če je napaka kršitev edinstvenosti e-pošte (`SQLITE_CONSTRAINT_UNIQUE`), vrni `{ uspeh: false, napaka: 'Uporabnik s to e-pošto že obstaja.' }`;
- sicer vrni `{ uspeh: false, napaka: 'Tutorja ni bilo mogoče dodati.' }`;
- ob uspehu vrni `{ uspeh: true, id, geslo }`, kjer je `geslo` čisto začasno geslo samo za enkratni prikaz.

**Pomembno:** funkcija ne sprejema parametra `vloga`. Tudi če klicatelj posreduje dodatno lastnost `vloga`, se ta ignorira in v bazi ostane `tutor`.

#### 3.2.5 Izvoz

V `module.exports` se doda `ustvariTutorja`. `najdiTutorje`, `najdiPoEmailu`, `ustvari` in `najdiPoId` ostanejo.

## 4. Transakcijsko izvajanje

`better-sqlite3` ponuja sinhrono `db.transaction(fn)`:

- vsi `INSERT` klici znotraj funkcije so del iste transakcije;
- izjema povzroči samodejni rollback;
- uspešen zaključek pomeni commit.

Neobstoječ predmet se ne obravnava z vračilom `{ uspeh: false }` znotraj transakcijske funkcije, ker bi se transakcija v tem primeru zaključila uspešno in morebitne predhodne spremembe ne bi bile razveljavljene. Namesto tega transakcijska funkcija vrže nadzorovano izjemo `NapakaPredmeta`, ki jo zunanja funkcija ujame in pretvori v razumljivo napako.

Enako velja za napake pri vstavljanju uporabnika ali povezav: vsaka izjema sproži rollback. Če vstavljanje povezave v `tutor_predmet` spodleti, se razveljavi tudi vstavljanje uporabnika. Tako ne nastane tutor brez predmetov ali uporabnik brez pričakovanih povezav.

Validacija predmetov se izvede znotraj transakcije pred vstavljanjem uporabnika. S tem se zmanjša časovno okno med preverjanjem in vstavljanjem, čeprav je SQLite v tem projektu sinhron in enoprocesen.

## 5. Spremembe poti

### 5.1 Nova datoteka `backend/routes/koordinator.js`

#### Middleware `zahtevajKoordinatorja`

```js
function zahtevajKoordinatorja(req, res, next) {
  if (!req.session || !req.session.uporabnik || req.session.uporabnik.vloga !== 'koordinator') {
    return res.redirect('/prijava');
  }
  next();
}
```

Router je montiran na `/koordinator`, zato se na začetku uporabi `router.use(zahtevajKoordinatorja)`. S tem so zaščitene vse poti v routerju, vključno s pregledom in obrazcem, brez pozabljene posamezne zaščite. Ker je middleware omejen na ta router, ne vpliva na študentske in tutorske poti.

Za neposredno testiranje se middleware izvozi:

```js
module.exports = router;
module.exports.zahtevajKoordinatorja = zahtevajKoordinatorja;
```

#### `GET /pregled` (polna pot `/koordinator/pregled`)

- Zaščita: `router.use(zahtevajKoordinatorja)`.
- Obstoječe sporočilo se ohrani, doda pa se povezava na `/koordinator/tutorji/nov` in odjava.
- Pot se premakne iz `backend/app.js` v ta router, da je zaščita na enem mestu in da ne ostane nezaščitena inline pot.

#### `GET /tutorji/nov` (polna pot `/koordinator/tutorji/nov`)

- Zaščita: `router.use(zahtevajKoordinatorja)`.
- Prebere `predmet.najdiVse()`.
- Izriše `dodaj-tutorja` s podatki `{ napaka: null, podatki: {}, predmeti }`.

#### `POST /tutorji` (polna pot `/koordinator/tutorji`)

- Zaščita: `router.use(zahtevajKoordinatorja)`.
- Prebere `ime`, `priimek`, `email` in `predmeti` iz `req.body`.
- Normalizira `predmeti` v polje:
  ```js
  const predmetIds = [].concat(req.body.predmeti || []);
  ```
  S tem se en sam checkbox ne obravnava kot niz, ki bi se napačno razširil. Vrednosti se ne filtrirajo; model jih strogo validira in ob neveljavni vrednosti zavrne celoten zahtevek.
- Sestavi `podatki` za ponovni izris:
  ```js
  { ime, priimek, email, predmeti: predmetIds }
  ```
- Pokliče `uporabnik.ustvariTutorja({ ime, priimek, email, predmetIds })`.
- Ob neuspehu ponovno izriše `dodaj-tutorja` z `{ napaka, podatki, predmeti: predmet.najdiVse() }`.
- Ob uspehu se pred izrisom nastavi `Cache-Control: no-store` in izriše `tutor-dodan` z:
  - normaliziranim imenom, priimkom in e-pošto,
  - `geslo: rezultat.geslo`.
- Uspeh se izriše neposredno kot odgovor na POST. Geslo se ne doda v preusmeritveni URL, sejo, piškotek ali obrazec (tudi ne v skrito polje) in se po izrisu ne hrani za ponovno uporabo. Če koordinator stran osveži, brskalnik ponovno odda obrazec; zaradi edinstvene e-pošte se ne ustvari drug uporabnik, ampak se prikaže napaka o obstoječi e-pošti. Pogled zato vsebuje opozorilo, da si je treba geslo takoj zabeležiti.

### 5.2 `backend/app.js`

- Dodati `const koordinatorRoutes = require('./routes/koordinator');`.
- Dodati `app.use('/', koordinatorRoutes);`.
- Odstraniti obstoječo inline pot:
  ```js
  app.get('/koordinator/pregled', zahtevajPrijavo, ...);
  ```
- `zahtevajPrijavo` ostane za obstoječe študentske in tutorske preglede; ne spreminja se.

## 6. Spremembe pogledov

### 6.1 Nova predloga `backend/views/dodaj-tutorja.ejs`

Vsebuje:

- naslov »Dodaj tutorja«;
- povezavo nazaj na `/koordinator/pregled` in odjavo;
- prikaz napake, če obstaja;
- obrazec `POST /koordinator/tutorji` z:
  - `ime` (besedilno polje, obvezno),
  - `priimek` (besedilno polje, obvezno),
  - `email` (e-poštno polje, obvezno),
  - seznam predmetov kot checkboxe z `name="predmeti"` in `value="<%= p.id %>"`;
- ohranitev vnesenih vrednosti prek `podatki`;
- ohranitev izbranih predmetov: primerjava `String(p.id)` z normaliziranim poljem `podatki.predmeti`;
- opozorilo, da bo geslo prikazano samo enkrat;
- sporočilo in onemogočen gumb, če v bazi ni predmetov;
- **brez** polja `name="geslo"` in **brez** polja `name="vloga"`.

Vsi dinamični podatki se izpišejo z `<%= ... %>`.

### 6.2 Nova predloga `backend/views/tutor-dodan.ejs`

Vsebuje:

- naslov »Tutor je bil dodan«;
- ime, priimek in e-pošto novega tutorja;
- začasno geslo v `<code><%= geslo %></code>`;
- jasno opozorilo, da se geslo prikaže samo enkrat in da si ga je treba takoj zabeležiti;
- povezavi na `/koordinator/pregled` in `/koordinator/tutorji/nov`;
- brez gesla v URL-jih, obrazcih ali skritih poljih.

### 6.3 Obstoječi pogled `backend/views/seznam-tutorjev.ejs`

Pogled se ne spreminja. Že zdaj bere `t.ime` in `t.priimek` ter `t.id`, zato po omejitvi `najdiTutorje()` na `id, ime, priimek` deluje nespremenjeno. Prikaz predmetov na tem seznamu ni del US-13.

### 6.4 Koordinatorjev pregled

Če se ohrani `res.send` v `routes/koordinator.js`, se doda povezava »Dodaj tutorja«. Če se uvede ločen pogled, mora vsebovati isto povezavo. Za minimalni obseg zadošča `res.send`, skladen z obstoječima študentskim in tutorskim pregledom v `app.js`.

## 7. Ravnanje z geslom

| Korak | Ukrep |
|---|---|
| Generiranje | `crypto.randomBytes(12).toString('base64url')` – 96 bitov entropije, 16 znakov. |
| Hashiranje | `bcrypt.hashSync(geslo, 10)`, enako kot pri obstoječi registraciji. |
| Shranjevanje | V `uporabnik.geslo_hash` se shrani samo hash. |
| Prikaz | Čisto geslo se posreduje samo v odgovor uspešnega POST-a in se izriše v `tutor-dodan.ejs`. |
| Prepovedi | Brez zapisa v URL, piškotek, sejo, `console.log` ali druge dnevnike. |
| Predpomnjenje | Na uspešnem odgovoru se nastavi `Cache-Control: no-store`. |
| Izguba gesla | Ni predvidene ponastavitve; koordinator mora geslo zabeležiti. To je dokumentirana omejitev. |

## 8. Validacija in obravnavanje napak

Validacija je v modelu `ustvariTutorja`, ker gre za poslovno pravilo, ki mora veljati ne glede na HTTP plast. Route poskrbi za branje obrazca, normalizacijo `predmeti` v polje in izris napake.

| Primer | Odgovor |
|---|---|
| Prazno ime ali priimek | Obrazec z napako, nič shranjeno. |
| Napačna domena e-pošte | Obrazec z napako, nič shranjeno. |
| Podvojena e-pošta | Obrazec z napako, nič shranjeno. |
| Brez predmeta | Obrazec z napako, nič shranjeno. |
| Neveljaven ID predmeta | Obrazec z napako »Izbran predmet ni veljaven.«; neveljavna vrednost se ne odstrani tiho in nič se ne shrani. |
| Neobstoječ predmet | V transakciji se vrže `NapakaPredmeta`; rollback, zunanja funkcija vrne »Izbran predmet ne obstaja.« |
| Napaka pri vstavljanju uporabnika ali povezav | Rollback; splošna napaka »Tutorja ni bilo mogoče dodati.« |
| Uspeh | `tutor-dodan.ejs` z začasnim geslom. |

Sporočila so v slovenščini in ne razkrivajo SQL napak ali notranjih podrobnosti.

## 9. Vrstni red implementacije

1. **Model predmetov:** `najdiVse`, `najdiPoIdji`, `nastaviPredmeteTutorja`.
2. **Model uporabnikov:** omejitev `najdiTutorje`, pomožne funkcije za e-pošto in geslo.
3. **Model uporabnikov:** `ustvariTutorja` z validacijo in transakcijo.
4. **Koordinatorjev router:** middleware, `/koordinator/pregled`, `GET` in `POST` za obrazec; middleware se izvozi za testiranje.
5. **Povezava v `app.js`:** mount routerja in odstranitev nezaščitene inline poti.
6. **Pogleda:** `dodaj-tutorja.ejs` in `tutor-dodan.ejs`.
7. **Modelni testi:** nov test za uporabnika/predmete.
8. **Testi middleware dostopa:** nov test z mock objekti `req`, `res`, `next`, brez `supertest`.
9. **Testi pogledov:** razširitev `views.test.js`.
10. **Dokumentacija:** posodobitev `docs/07-pregled-projekta.md`.
11. **Končno preverjanje:** lint, testi, pokritost, build.

## 10. Načrt testiranja

### 10.1 Modelni testi – nova datoteka `backend/test/uporabnik.test.js`

Uporabiti enak vzorec kot `backend/test/termin.test.js`:

- pred `require('../models/database')` nastaviti `SUPERTUTOR_DB_PATH` na začasno mapo;
- naložiti `../models/migracija`;
- v `beforeEach` počistiti `tutor_predmet`, `predmet` in `uporabnik`;
- v `after` zapreti bazo in odstraniti začasno mapo.

Testi:

1. uspešno ustvari tutorja in vrne začasno geslo;
2. v bazi je vloga `tutor`;
3. `bcrypt.compareSync(geslo, shranjeniHash)` vrne `true`;
4. čisto geslo ni shranjeno v `geslo_hash`;
5. ustvarijo se povezave z vsemi izbranimi predmeti;
6. `najdiPredmetovTutorja` vrne izbrane predmete;
7. prazna izbira predmetov vrne neuspeh in ne ustvari uporabnika;
8. neveljaven ID predmeta (negativen, decimalen, nič, neštevilčen ali napačno zapisan) vrne neuspeh in ne ustvari uporabnika;
9. neobstoječ predmet vrne neuspeh in ne ustvari uporabnika;
10. podvojena e-pošta vrne neuspeh in ne ustvari drugega uporabnika;
11. e-pošta z velikimi črkami in presledki se normalizira ter prepozna kot podvojena;
12. napačna domena e-pošte vrne neuspeh;
13. prazno ime ali priimek vrne neuspeh;
14. dodatna lastnost `vloga: 'koordinator'` se ignorira; ustvarjeni uporabnik je `tutor`;
15. `najdiTutorje()` vrne nov tutor in ne vsebuje `geslo_hash`;
16. ob napaki pri vstavljanju povezav se uporabnik ne shrani (rollback); napako je mogoče simulirati s začasno zamenjavo `predmet.nastaviPredmeteTutorja`, podobno kot test rollbacka obvestila v `termin.test.js`;
17. neobstoječ predmet sproži rollback tudi, če je pred njim že bilo kakšno vstavljanje (preveri se, da število uporabnikov in povezav ostane nespremenjeno).

### 10.2 Testi middleware dostopa – nova datoteka `backend/test/koordinator.test.js`

Uporabiti obstoječi `node:test`; `supertest` ali druge nove odvisnosti se ne dodajajo. Middleware se izvozi iz `backend/routes/koordinator.js` in testira neposredno z mock objekti.

Pomožna funkcija v testu ustvari:

- `req` z `session` objektom (brez uporabnika ali z uporabnikom določene vloge),
- `res` z `redirect` in `status` kot sledljivima funkcijama,
- `next` kot števec klicev.

Testi:

1. neprijavljen uporabnik (`req.session` brez `uporabnik`) → `res.redirect('/prijava')`, `next` ni klican;
2. prijavljen študent (`vloga: 'student'`) → `res.redirect('/prijava')`, `next` ni klican;
3. prijavljen tutor (`vloga: 'tutor'`) → `res.redirect('/prijava')`, `next` ni klican;
4. prijavljen koordinator (`vloga: 'koordinator'`) → `next()` je klican, preusmeritve ni;
5. manjkajoč `req.session` se obravnava kot neprijavljen uporabnik in ne sproži izjeme.

Ker je router montiran na `/koordinator` in uporablja `router.use(zahtevajKoordinatorja)`, ti testi dokazujejo zaščito vseh poti v routerju, vključno z `/koordinator/pregled`.

### 10.3 Testi pogledov – `backend/test/views.test.js`

Dodati:

1. `dodaj-tutorja.ejs` in `tutor-dodan.ejs` v seznam glavnih predlog;
2. izris obrazca z dvema predmetoma: prisotna polja `ime`, `priimek`, `email`, `predmeti`, pravilna `action`;
3. obrazec ne vsebuje `name="geslo"` in `name="vloga"`;
4. obrazec ohrani izbrane predmete in vnesene podatke;
5. izris napake;
6. izris uspešnega pogleda z geslom in opozorilom;
7. uspešni pogled ne vsebuje gesla v `href` ali `action`;
8. `seznam-tutorjev.ejs` se izriše s tutorji, ki imajo samo `id`, `ime` in `priimek`.

### 10.4 Ročni preizkus

1. Prijaviti se kot koordinator z obstoječim ročno ustvarjenim računom; novega seed uporabnika se ne dodaja.
2. Odpreti `/koordinator/pregled` in klikniti »Dodaj tutorja«.
3. Oddati veljaven obrazec z vsaj enim predmetom.
4. Preveriti, da se prikaže geslo natanko enkrat, da ni v URL-ju in da ima odgovor glavo `Cache-Control: no-store`.
5. Preveriti v bazi, da je `vloga = 'tutor'`, da je `geslo_hash` bcrypt hash in da obstajajo povezave v `tutor_predmet`.
6. Prijaviti se kot novi tutor z e-pošto in prikazanim geslom; preveriti preusmeritev na `/tutor/pregled`.
7. Prijaviti se kot študent in odpreti `/student/tutorji`; nov tutor mora biti na seznamu.
8. Poskusiti neveljavne vnose: brez predmeta, napačna domena, podvojena e-pošta, neveljaven ID predmeta in neobstoječ predmet.
9. Poskusiti odpreti koordinatorjeve poti kot študent ali tutor; pričakovana je preusmeritev na `/prijava`.
10. Preveriti, da `najdiTutorje()` v odgovoru ne vsebuje `geslo_hash` (npr. z začasnim `console.log` v testnem okolju ali z modelnim testom).

## 11. Dokumentacija

Po implementaciji je treba posodobiti:

- `docs/07-pregled-projekta.md` – US-13 označiti kot izpolnjeno in po potrebi dodati vrstico o upravljanju tutorjev;
- `docs/specs/002-dodajanje-tutorja/spec.md`, `plan.md`, `tasks.md` – označiti status in rezultate preverjanja.

Ne spreminjati:

- `docs/05-uporabniske-zgodbe.md` – US-13 je že zapisana;
- `docs/02-funkcionalnosti-in-obseg.md` – vloga koordinatorja že vključuje dodajanje tutorjev;
- `docs/03-podatkovni-model.md` – model se ne spreminja;
- `backend/models/migracija.js` – migracija ni potrebna;
- `backend/models/seed.js` – nov seed uporabnik ni dovoljen;
- `.github/workflows/`, `backend/Dockerfile` in okoljske konfiguracije.

## 12. Tveganja in omejitve

| Tveganje | Obravnava |
|---|---|
| Koordinator izgubi prikazano geslo | Ni ponastavitve gesla; pogled vsebuje jasno opozorilo. Ponastavitev je priporočena kasnejša nadgradnja. |
| Predpomnjenje odgovora z geslom | Na uspešnem odgovoru se nastavi `Cache-Control: no-store`. |
| Ponovna oddaja obrazca po osvežitvi | Edinstvena e-pošta prepreči drug uporabnik; prikaže se napaka. Geslo se ne prikaže ponovno. |
| CSRF | V projektu ni CSRF žetonov; obrazec uporablja sejo in `POST`. Za produkcijo je priporočena uvedba CSRF zaščite. |
| Nezaščitene koordinatorjeve poti | Odpravljeno z `zahtevajKoordinatorja` na vseh poteh, vključno s pregledom. |
| Podvojeni uporabniki ob hkratnih zahtevah | `UNIQUE` omejitev na `email` in transakcija; morebitna kršitev se pretvori v razumljivo napako. |
| Neobstoječ predmet | Preverjanje znotraj transakcije pred vstavljanjem uporabnika; ob neuspehu se vrže nadzorovana izjema in transakcija se rollbacka. |
| Neveljaven ID predmeta | Vsaka vhodna vrednost se strogo preveri pred deduplikacijo; neveljavna vrednost zavrne celoten zahtevek. |
| Delni zapisi | `db.transaction` z rollbackom ob napaki. |
| Razkritje `geslo_hash` | `najdiTutorje()` omejen na `id, ime, priimek`. |
| XSS | EJS ubežni izpis `<%= ... %>`. |
| SQL-injekcija | Parametrizirane poizvedbe; ID-ji se validirajo in vežejo kot parametri. |
| Sprememba `najdiTutorje()` pokvari druge klice | Pred spremembo pregledati vse klice; trenutno je samo `routes/student.js`, ki uporablja `id`, `ime`, `priimek`. |
| Koordinatorjev račun ni v seedu | Ostaja ročno ustvarjen, skladno z dokumentacijo in dogovorom; za testiranje se uporabi obstoječi ročni račun. |
| Prihodnja potreba po `@um.si` | Ločena odločitev in ADR; v tej zgodbi se ne uvaja. |

## 13. Preverjanje kakovosti

V mapi `backend` je treba izvesti:

```bash
npm run lint
npm test
npm run test:coverage
npm run build
```

Pričakovano:

- ESLint brez napak in opozoril;
- vsi obstoječi in novi testi uspešni;
- pokritost novih funkcij v `uporabnik.js`, `predmet.js` in middleware `zahtevajKoordinatorja` je smiselna, vključno z napakami, rollbackom in vsemi štirimi primeri dostopa;
- `node --check` uspe za vse JavaScript datoteke.

Opomba: `eslint.config.js` izključuje mapo `test/**`, zato morebitne slogovne posebnosti testov ne vplivajo na lint, vseeno pa naj bodo testi pisani v obstoječem slogu.

### 13.1 Rezultati preverjanja

- `npm run lint` – brez napak in opozoril.
- `npm test` – 68/68 testov uspešnih.
- Novi modelni testi so v `backend/test/uporabnik.test.js`, testi middleware v `backend/test/koordinator.test.js`, testi pogledov pa v `backend/test/views.test.js`.
- Končno preverjanje kakovosti iz T-15 (pokritost in `npm run build`) še ni izvedeno.
