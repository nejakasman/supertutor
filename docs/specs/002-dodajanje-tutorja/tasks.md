# Naloge: US-13 – Dodajanje tutorja

Ta dokument pripravlja izvedbo US-13. Implementacija je zaključena; naloge od T-02 do T-14 so opravljene, T-15 (končno preverjanje kakovosti) še ni izvedena.

## Pregled nalog

| ID | Naloga | Status |
|---|---|---|
| T-01 | Priprava specifikacije, načrta in seznama nalog | ✅ Opravljeno (dokumentacija) |
| T-02 | Model predmetov: seznam, preverjanje in povezovanje | ✅ Opravljeno |
| T-03 | Omejitev `najdiTutorje()` na potrebne stolpce | ✅ Opravljeno |
| T-04 | Pomožne funkcije za e-pošto in začasno geslo | ✅ Opravljeno |
| T-05 | Modelna funkcija `ustvariTutorja` s strogo validacijo | ✅ Opravljeno |
| T-06 | Transakcijsko ustvarjanje tutorja in povezav z nadzorovano izjemo | ✅ Opravljeno |
| T-07 | Koordinatorjev middleware in zaščita pregleda | ✅ Opravljeno |
| T-08 | Avtomatizirani testi dostopa do koordinatorjevih poti | ✅ Opravljeno |
| T-09 | Poti za obrazec in oddajo | ✅ Opravljeno |
| T-10 | Povezava routerja v `app.js` | ✅ Opravljeno |
| T-11 | Predlogi za obrazec in uspešen prikaz | ✅ Opravljeno |
| T-12 | Modelni testi | ✅ Opravljeno |
| T-13 | Testi pogledov | ✅ Opravljeno |
| T-14 | Posodobitev projektne dokumentacije | ✅ Opravljeno |
| T-15 | Končno preverjanje kakovosti | ☐ Načrtovano |

---

## T-01 – Priprava specifikacije, načrta in seznama nalog

**Cilj:** dokumentirati uporabniško zgodbo, pravila, validacije, robne primere, varnostne zahteve, tehnični načrt in naloge.

**Datoteke:**

- `docs/specs/002-dodajanje-tutorja/spec.md`
- `docs/specs/002-dodajanje-tutorja/plan.md`
- `docs/specs/002-dodajanje-tutorja/tasks.md`

**Način preverjanja:**

- pregled, da so dokumentirani vsi kriteriji US-13;
- pregled, da so opisani e-poštna domena, geslo, transakcija z nadzorovano izjemo, stroga validacija ID-jev predmetov, vloge in omejitev `najdiTutorje()`;
- pregled, da so opisani avtomatizirani testi dostopa brez novih odvisnosti;
- preveritev, da se dokumenti sklicujejo na dejanske datoteke in obstoječe vzorce projekta.

---

## T-02 – Model predmetov: seznam, preverjanje in povezovanje

**Cilj:** omogočiti obrazcu prikaz vseh predmetov, validacijo izbranih ID-jev in vstavljanje povezav.

**Datoteka:**

- `backend/models/predmet.js`

**Implementacija:**

- `najdiVse()` – vrne `id` in `naziv` vseh predmetov, urejeno po nazivu;
- `najdiPoIdji(ids)` – vrne obstoječe predmete za podane že strogo validirane ID-je; uporablja parametrizirano poizvedbo `IN (?, ...)`;
- `nastaviPredmeteTutorja(tutorId, predmetIds)` – vstavi povezave v `tutor_predmet`;
- vse tri funkcije se izvozijo v `module.exports`.

**Način preverjanja:**

```bash
cd backend
node -e "const p=require('./models/predmet'); console.log(typeof p.najdiVse, typeof p.najdiPoIdji, typeof p.nastaviPredmeteTutorja)"
```

Pričakovano: `function function function`.

Dodatno po T-12: modelni testi preverijo, da se povezave pravilno ustvarijo in da neobstoječ ID ne ustvari zapisa.

---

## T-03 – Omejitev `najdiTutorje()` na potrebne stolpce

**Cilj:** preprečiti, da bi seznam tutorjev vračal `geslo_hash`.

**Datoteka:**

- `backend/models/uporabnik.js`

**Implementacija:**

- poizvedbo `SELECT *` zamenjati z:
  ```sql
  SELECT id, ime, priimek
  FROM uporabnik
  WHERE vloga = 'tutor'
  ORDER BY priimek, ime
  ```
- pred spremembo pregledati vse klice `najdiTutorje` in potrditi, da ne pričakujejo drugih stolpcev.

**Način preverjanja:**

```bash
cd backend
grep -R "najdiTutorje" -n --exclude-dir=node_modules --exclude-dir=coverage .
npm test -- --test-name-pattern="tutor"
```

Pričakovano: edini produktivni klic je v `backend/routes/student.js` in uporablja `id`, `ime`, `priimek`; obstoječi testi seznama tutorjev uspejo.

---

## T-04 – Pomožne funkcije za e-pošto in začasno geslo

**Cilj:** poenotiti normalizacijo e-pošte in varno generiranje gesla.

**Datoteka:**

- `backend/models/uporabnik.js`

**Implementacija:**

- interna funkcija `normalizirajEmail(email)` – `trim` in `toLowerCase`;
- interna funkcija `generirajZacasnoGeslo()` – `crypto.randomBytes(12).toString('base64url')`;
- dodati `require('crypto')` in `require('bcryptjs')`, če še nista uvožena;
- funkciji nista javno izvoženi, uporablja ju `ustvariTutorja`;
- geslo se nikoli ne zapiše v dnevnik, ne doda v URL, sejo, piškotek ali obrazec.

**Način preverjanja:**

```bash
cd backend
npm run lint
```

Pričakovano: ESLint brez napak; generirano geslo ima 16 znakov in zadostno entropijo (preveri se posredno v T-12).

---

## T-05 – Modelna funkcija `ustvariTutorja` s strogo validacijo

**Cilj:** na enem mestu validirati vnos in pripraviti podatke za transakcijo.

**Datoteka:**

- `backend/models/uporabnik.js`

**Implementacija:**

- funkcija `ustvariTutorja({ ime, priimek, email, predmetIds })`;
- validacija:
  - obvezno in neprazno ime ter priimek, največ 100 znakov;
  - normalizirana e-pošta, največ 254 znakov, ujemanje z `/^[^\s@]+@student\.um\.si$/`;
  - `predmetIds` se najprej normalizira v polje;
  - **vsaka vrednost se strogo preveri pred deduplikacijo:** dovoljeni so samo pozitivni celi zapisi (število ali niz, ki po `trim` ustreza `/^\d+$/`, in `Number.isSafeInteger`); negativno, decimalno, ničelno, neštevilčno ali drugače neveljavno vrednost se zavrne z napako »Izbran predmet ni veljaven.«; neveljavnih vrednosti se ne odstrani tiho;
  - šele po uspešni validaciji se odstranijo duplikati;
  - vsaj en predmet;
  - predhodno preverjanje podvojene e-pošte prek `najdiPoEmailu`;
- ob napaki vrne `{ uspeh: false, napaka: '...' }`;
- vloga se ne sprejema kot parameter; nastavljena je na `tutor`;
- v `module.exports` dodati `ustvariTutorja`.

**Način preverjanja:**

```bash
cd backend
node -e "const u=require('./models/uporabnik'); console.log(typeof u.ustvariTutorja)"
```

Pričakovano: `function`.

Podrobni scenariji, vključno z neveljavnimi ID-ji, se preverijo v T-12.

---

## T-06 – Transakcijsko ustvarjanje tutorja in povezav z nadzorovano izjemo

**Cilj:** zagotoviti, da se uporabnik in povezave shranijo ali pa nič, tudi ob neobstoječem predmetu.

**Datoteka:**

- `backend/models/uporabnik.js`

**Implementacija:**

- definirati nadzorovano izjemo, npr. `class NapakaPredmeta extends Error {}`;
- `db.transaction` ovije:
  1. preverjanje obstoja vseh predmetov prek `predmet.najdiPoIdji`; ob neuspehu se **vrže `NapakaPredmeta('Izbran predmet ne obstaja.')`**, ne vrne `{ uspeh: false }`;
  2. vstavljanje uporabnika z `vloga = 'tutor'` in `smer = null`;
  3. vstavljanje povezav prek `predmet.nastaviPredmeteTutorja`;
- vsaka izjema znotraj transakcije, tudi pri vstavljanju uporabnika ali povezav, povzroči rollback;
- zunanji `try/catch`:
  - `NapakaPredmeta` pretvori v `{ uspeh: false, napaka: err.message }`;
  - kršitev `UNIQUE` pretvori v razumljivo napako o obstoječi e-pošti;
  - druge napake pretvori v splošno sporočilo »Tutorja ni bilo mogoče dodati.«;
- ob uspehu vrne `{ uspeh: true, id, geslo }`.

**Način preverjanja:**

```bash
cd backend
npm test -- --test-name-pattern="tutor"
```

Pričakovano: testi uspešnega ustvarjanja, neobstoječega predmeta in rollbacka uspejo.

Dodatno ročno:

1. v začasni bazi ustvariti dva predmeta;
2. poklicati `ustvariTutorja` z enim predmetom;
3. preveriti `uporabnik` in `tutor_predmet`;
4. poklicati z neobstoječim ID-jem in preveriti, da se število uporabnikov ne poveča;
5. simulirati napako pri vstavljanju povezav in preveriti, da se uporabnik ne shrani.

---

## T-07 – Koordinatorjev middleware in zaščita pregleda

**Cilj:** preprečiti dostop do koordinatorjevih poti vsem razen koordinatorjem.

**Datoteka:**

- `backend/routes/koordinator.js` (nova)

**Implementacija:**

- middleware `zahtevajKoordinatorja`, ki varno preveri obstoj `req.session`, `req.session.uporabnik` in `vloga === 'koordinator'`;
- ob neuspehu preusmeri na `/prijava`;
- router na začetku uporabi `router.use(zahtevajKoordinatorja)`, s čimer so zaščitene vse poti v routerju;
- middleware izvoziti za neposredno testiranje:
  ```js
  module.exports = router;
  module.exports.zahtevajKoordinatorja = zahtevajKoordinatorja;
  ```
- `GET /koordinator/pregled` premakniti iz `app.js` v ta router in ga zaščititi;
- v pregled dodati povezavo na `/koordinator/tutorji/nov` in odjavo.

**Način preverjanja:**

- `npm run lint`;
- ročno: kot študent ali tutor odpreti `/koordinator/pregled` in `/koordinator/tutorji/nov`; pričakovana je preusmeritev na `/prijava`;
- kot koordinator se pregled odpre in vsebuje povezavo do obrazca;
- avtomatizirani testi v T-08.

---

## T-08 – Avtomatizirani testi dostopa do koordinatorjevih poti

**Cilj:** dokazati, da middleware `zahtevajKoordinatorja` pravilno prepušča samo koordinatorja.

**Datoteka:**

- `backend/test/koordinator.test.js` (nova)

**Priprava:**

- uporabiti obstoječi `node:test` in `node:assert/strict`;
- **ne dodajati** `supertest` ali drugih novih odvisnosti;
- middleware uvoziti iz `backend/routes/koordinator.js`;
- pomožna funkcija ustvari mock `req` (s `session`), `res` (z `redirect`, ki zabeleži cilj) in `next` (števec klicev).

**Testi:**

1. neprijavljen uporabnik → `res.redirect('/prijava')`, `next` ni klican;
2. prijavljen študent → `res.redirect('/prijava')`, `next` ni klican;
3. prijavljen tutor → `res.redirect('/prijava')`, `next` ni klican;
4. prijavljen koordinator → `next()` je klican, preusmeritve ni;
5. manjkajoč `req.session` se obravnava kot neprijavljen uporabnik in ne sproži izjeme.

**Način preverjanja:**

```bash
cd backend
npm test -- --test-name-pattern="koordinator"
npm test
```

Pričakovano: vsi štirje primeri dostopa in vsi obstoječi testi uspejo.

---

## T-09 – Poti za obrazec in oddajo

**Cilj:** omogočiti prikaz obrazca in obdelavo oddaje.

**Datoteka:**

- `backend/routes/koordinator.js`

**Implementacija:**

- `GET /koordinator/tutorji/nov`:
  - zaščita z `router.use(zahtevajKoordinatorja)`;
  - prebere `predmet.najdiVse()`;
  - izriše `dodaj-tutorja` z `{ napaka: null, podatki: {}, predmeti }`.
- `POST /koordinator/tutorji`:
  - zaščita z `router.use(zahtevajKoordinatorja)`;
  - prebere `ime`, `priimek`, `email`, `predmeti`;
  - normalizira `predmeti` v polje z `[].concat(req.body.predmeti || [])`;
  - vrednosti ne filtrira; model jih strogo validira in ob neveljavni vrednosti zavrne celoten zahtevek;
  - pokliče `uporabnik.ustvariTutorja`;
  - ob neuspehu ponovno izriše obrazec z napako in ohranjenimi podatki;
  - ob uspehu nastavi `Cache-Control: no-store` in izriše `tutor-dodan` z imenom, priimkom, e-pošto in začasnim geslom;
  - gesla ne doda v URL, sejo, piškotek ali obrazec;
  - ponovna oddaja obrazca zaradi edinstvene e-pošte ne ustvari drugega tutorja.

**Način preverjanja:**

- `npm run lint`;
- ročno: oddati veljaven obrazec in preveriti uspešen pogled;
- ročno: oddati obrazec brez predmeta in preveriti napako ter ohranjene podatke;
- ročno: oddati obrazec z neveljavnim ID-jem predmeta in preveriti, da se ne shrani nič;
- preveriti, da v naslovu ni gesla;
- v razvijalskih orodjih preveriti, da ima uspešen odgovor glavo `Cache-Control: no-store`.

---

## T-10 – Povezava routerja v `app.js`

**Cilj:** aktivirati koordinatorjeve poti in odstraniti nezaščiteno inline pot.

**Datoteka:**

- `backend/app.js`

**Implementacija:**

- dodati `const koordinatorRoutes = require('./routes/koordinator');`;
- dodati `app.use('/', koordinatorRoutes);`;
- odstraniti obstoječo inline pot `app.get('/koordinator/pregled', ...)`;
- obstoječih študentskih in tutorskih poti ne spreminjati.

**Način preverjanja:**

```bash
cd backend
node --check app.js
npm run lint
npm test
```

Pričakovano: aplikacija se zažene, `/koordinator/pregled` je zaščiten, obstoječe poti delujejo.

---

## T-11 – Predlogi za obrazec in uspešen prikaz

**Cilj:** omogočiti vnos podatkov in enkratni prikaz gesla.

**Datoteke:**

- `backend/views/dodaj-tutorja.ejs` (nova)
- `backend/views/tutor-dodan.ejs` (nova)

**Implementacija `dodaj-tutorja.ejs`:**

- obrazec `POST /koordinator/tutorji`;
- polja `ime`, `priimek`, `email`;
- checkboxi `name="predmeti"` z vrednostmi ID-jev;
- prikaz napake;
- ohranitev vnesenih podatkov in izbranih predmetov;
- opozorilo o enkratnem prikazu gesla;
- sporočilo in onemogočen gumb, če ni predmetov;
- brez polja za geslo in brez polja za vlogo.

**Implementacija `tutor-dodan.ejs`:**

- prikaz imena, priimka in e-pošte;
- začasno geslo v `<code>`;
- opozorilo, da se geslo prikaže samo enkrat in se ne shrani za ponovno uporabo;
- povezavi na koordinatorjev pregled in nov obrazec;
- brez gesla v URL-jih, obrazcih ali skritih poljih.

**Način preverjanja:**

```bash
cd backend
npm test -- --test-name-pattern="tutorja|tutor-dodan|dodaj-tutorja"
```

Pričakovano: testi izrisa obrazca, napake in uspešnega pogleda uspejo.

---

## T-12 – Modelni testi

**Cilj:** pokriti uspešne, neuspešne in robne scenarije modela.

**Datoteka:**

- `backend/test/uporabnik.test.js` (nova)

**Priprava:**

- enak vzorec kot `backend/test/termin.test.js`;
- `SUPERTUTOR_DB_PATH` pred `require('../models/database')`;
- `require('../models/migracija')`;
- `beforeEach` počisti `tutor_predmet`, `predmet` in `uporabnik`;
- `after` zapre bazo in odstrani začasno mapo.

**Testi:**

1. uspešno ustvari tutorja in vrne začasno geslo;
2. shranjena vloga je `tutor`;
3. `bcrypt.compareSync` potrdi hash;
4. čisto geslo ni shranjeno;
5. povezave z izbranimi predmeti so ustvarjene;
6. `najdiPredmetovTutorja` vrne izbrane predmete;
7. prazna izbira predmetov ne ustvari uporabnika;
8. neveljaven ID predmeta (negativen, decimalen, nič, neštevilčen ali napačno zapisan) zavrne celoten zahtevek in ne ustvari uporabnika;
9. neobstoječ predmet ne ustvari uporabnika;
10. podvojena e-pošta ne ustvari drugega uporabnika;
11. e-pošta z velikimi črkami in presledki se normalizira;
12. napačna domena e-pošte ne ustvari uporabnika;
13. prazno ime ali priimek ne ustvari uporabnika;
14. dodatna lastnost `vloga` se ignorira;
15. `najdiTutorje()` vrne novega tutorja brez `geslo_hash`;
16. ob napaki pri povezavah se uporabnik rollbacka;
17. neobstoječ predmet sproži rollback in ne pusti delnih zapisov.

**Način preverjanja:**

```bash
cd backend
npm test -- --test-name-pattern="tutor"
npm test
```

Pričakovano: vsi novi testi in vsi obstoječi testi uspejo.

---

## T-13 – Testi pogledov

**Cilj:** preveriti izris novih predlog in varnostne podrobnosti obrazca.

**Datoteka:**

- `backend/test/views.test.js`

**Dodani testi:**

1. `dodaj-tutorja.ejs` in `tutor-dodan.ejs` sta v seznamu glavnih predlog;
2. obrazec vsebuje polja `ime`, `priimek`, `email` in `predmeti`;
3. obrazec ne vsebuje `name="geslo"` in `name="vloga"`;
4. obrazec ohrani vnesene podatke in izbrane predmete;
5. obrazec prikaže napako;
6. uspešni pogled prikaže geslo in opozorilo;
7. uspešni pogled nima gesla v `href` ali `action`;
8. `seznam-tutorjev.ejs` se izriše s predmeti, ki imajo samo `id`, `ime`, `priimek`.

**Način preverjanja:**

```bash
cd backend
npm test -- --test-name-pattern="tutor"
npm test
```

Pričakovano: vsi testi pogledov uspejo.

---

## T-14 – Posodobitev projektne dokumentacije

**Cilj:** uskladiti dokumentacijo z implementacijo.

**Datoteke:**

- `docs/07-pregled-projekta.md`
- `docs/specs/002-dodajanje-tutorja/spec.md`
- `docs/specs/002-dodajanje-tutorja/plan.md`
- `docs/specs/002-dodajanje-tutorja/tasks.md`

**Implementacija:**

- US-13 označiti kot izpolnjeno;
- po potrebi dodati vrstico o upravljanju tutorjev v pregledu funkcionalnosti;
- v specifikaciji in načrtu posodobiti status;
- v tem dokumentu označiti naloge kot opravljene in dodati rezultate preverjanja.

**Način preverjanja:**

- pregled dokumentov;
- preveritev, da se številke, imena datotek in statusi ujemajo z dejansko implementacijo.

---

## T-15 – Končno preverjanje kakovosti

**Cilj:** potrditi, da spremembe ne pokvarijo obstoječe funkcionalnosti.

**Datoteke:** vse spremenjene datoteke implementacije in dokumentacije.

**Način preverjanja:**

```bash
cd backend
npm run lint
npm test
npm run test:coverage
npm run build
```

Pričakovano:

- ESLint brez napak in opozoril;
- vsi obstoječi in novi testi uspešni, vključno s testi middleware dostopa;
- pokritost novih funkcij v `uporabnik.js`, `predmet.js` in middleware `zahtevajKoordinatorja` je smiselna;
- sintaktično preverjanje uspe.

**Ročni preizkus:**

1. prijava kot koordinator;
2. dodajanje tutorja z vsaj enim predmetom;
3. preveritev enkratnega prikaza gesla in glave `Cache-Control: no-store`;
4. prijava kot novi tutor z začasnim geslom;
5. prijava kot študent in preveritev takojšnje vidnosti tutorja;
6. preveritev napak za napačno domeno, podvojeno e-pošto, brez predmeta, neveljaven ID in neobstoječ predmet;
7. preveritev, da študent in tutor ne moreta dostopati do koordinatorjevih poti;
8. preveritev, da ponovna oddaja obrazca ne ustvari drugega tutorja.

---

## Sledenje sprejemnim kriterijem

| AC | Naloge | Dokaz |
|---|---|---|
| AC-1 | T-07, T-08, T-09, T-10 | Middleware `zahtevajKoordinatorja`, avtomatizirani testi dostopa in ročni preizkus. |
| AC-2 | T-05, T-09, T-11 | Obrazec in modelna validacija. |
| AC-3 | T-05, T-06, T-12 | Test, da je vloga `tutor` tudi ob dodatni lastnosti `vloga`. |
| AC-4 | T-02, T-05, T-06, T-12 | Testi povezav in neobstoječega predmeta. |
| AC-5 | T-04, T-06, T-12 | Test bcrypt hasha in enkratnega prikaza gesla; `Cache-Control: no-store`. |
| AC-6 | T-06, T-09, T-11, T-15 | Uspešen pogled in ročni preizkus seznama tutorjev. |
| AC-7 | T-05, T-09, T-11, T-12 | Testi neveljavnih vnosov in izris napake. |
| AC-8 | T-05, T-12 | Testi napačne domene in podvojene e-pošte. |
| AC-9 | T-02, T-05, T-06, T-12 | Testi neveljavnega ID-ja in neobstoječega predmeta z rollbackom. |
| AC-10 | T-06, T-12 | Test rollbacka ob napaki pri vstavljanju uporabnika ali povezav. |
| AC-11 | T-03, T-12 | Test, da `najdiTutorje()` ne vsebuje `geslo_hash`. |
| AC-12 | T-07, T-08 | Avtomatizirani testi middleware z mock `req`, `res`, `next`; brez `supertest`. |

## Opombe

- Dokument je bil pripravljen pred implementacijo in je zdaj usklajen z dejansko izvedbo.
- Naloge ne vključujejo commita ali pusha.
- Migracije se ne spreminjajo; nov seed uporabnik se ne dodaja.
- CSRF zaščita in ponastavitev gesla sta dokumentirani kot omejitvi, ne pa del te zgodbe.
- Za teste dostopa se ne dodajajo nove odvisnosti; uporablja se obstoječi `node:test`.

## Rezultati preverjanja

- `npm run lint` – brez napak.
- `npm test` – 68/68 testov uspešnih.
- Novi modelni testi v `backend/test/uporabnik.test.js` pokrivajo uspešno ustvarjanje, normalizacijo e-pošte, začasno geslo in bcrypt hash, vlogo `tutor`, povezave s predmeti, podvojeno e-pošto, napačno domeno, prazno izbiro, vse vrste neveljavnih ID-jev, neobstoječ predmet ter rollback brez delnih zapisov.
- Testi middleware v `backend/test/koordinator.test.js` pokrivajo neprijavljenega uporabnika, študenta, tutorja, koordinatorja in manjkajočo sejo.
- Testi pogledov v `backend/test/views.test.js` pokrivajo obrazec, ohranitev podatkov in izbranih predmetov, prikaz napake ter enkratni prikaz gesla brez gesla v povezavah ali obrazcih.
- Končno preverjanje T-15 (`npm run test:coverage`, `npm run build`, ročni preizkus) še ni izvedeno.
