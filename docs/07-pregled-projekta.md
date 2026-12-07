# Pregled projekta

## 1. Uspešno implementirane funkcionalnosti za MVP

| # | Funkcionalnost | Status | Komentar |
|---|----------------|--------|----------|
| 1 | Označevanje dostopnosti tutorja | **Opravljeno** | Tutor lahko doda in izbriše dostopnost, preverjanje prekrivanja deluje. |
| 2 | Zahteva za termin | **Opravljeno** | Študent izbere termin, predmet, teme in način izvedbe (v živo/online). |
| 3 | Potrditev ali zavrnitev zahteve | **Delno** | Tutor lahko potrdi/zavrne zahtevo. Manjka obvestilo študentu v aplikaciji. |
| 4 | Odpoved potrjenega termina z rokom | **Opravljeno** | Študent lahko odpove termin, sistem zabeleži pravočasno/pozno odpoved. |
| 5 | Priprava na srečanje | **Opravljeno** | Tutor vidi predmet, teme in prejšnje zapiske študenta. |
| 6 | Zapisek po srečanju | **Opravljeno** | Zapisek se lahko doda po koncu termina in ga je mogoče urejati. |
| 7 | Registracija in prijava | **Opravljeno** | Preverjanje fakultetnega e-poštnega naslova, gesla in preusmeritev po vlogi. |
| 12 | Preklic nepotrjene zahteve | **Opravljeno** | Študent vidi svoje zahteve v stanju čakanja, jih lahko prekliče, termin se sprosti, tutor prejme obvestilo. Preklic je transakcijski. |
| 13 | Dodajanje tutorja | **Opravljeno** | Koordinator prek zaščitenega obrazca doda tutorja, izbere vsaj en predmet, sistem dodeli vlogo `tutor`, ustvari začasno geslo in ga prikaže enkrat. Uporabnik in povezave s predmeti se ustvarijo transakcijsko. |

Večina MVP funkcionalnosti je implementirana. Edina večja pomanjkljivost je manjkajoče obvestilo študentu ob potrditvi ali zavrnitvi zahteve.

---

## 2. Ustreznost glede na uporabniške zgodbe

Pregledala sem uporabniške zgodbe, povezane z MVP (US-01 do US-05), ter dodani zgodbi US-13 in US-16.

| US | Opis | Status |
|----|------|--------|
| US-01 | Registracija študenta | **Izpolnjeno** |
| US-02 | Prijava | **Izpolnjeno** |
| US-03 | Označevanje dostopnosti tutorja | **Izpolnjeno** |
| US-04 | Zahteva za termin | **Izpolnjeno** |
| US-05 | Potrditev ali zavrnitev zahteve | **Delno** (manjka obvestilo študentu) |
| US-13 | Dodajanje tutorja | **Izpolnjeno** |
| US-16 | Preklic nepotrjene zahteve | **Izpolnjeno** |

Implementirane funkcionalnosti v večini primerov zadoščajo uporabniškim zgodbam. Edina odstopanja je pri US-05, kjer študent ne prejme obvestila o odločitvi tutorja.
