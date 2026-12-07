# SuperTutor MCP Server

MCP (Model Context Protocol) strežnik omogoča kodirnim agentom dostop do aplikacije SuperTutor prek standardiziranega vmesnika MCP. Strežnik uporablja obstoječi REST API zalednega dela aplikacije in agentom omogoča pridobivanje podatkov ter ustvarjanje tutorjev.

## 1. Arhitektura

MCP strežnik je implementiran v TypeScriptu z uporabo uradnega Model Context Protocol SDK.

Komunikacija poteka po naslednji poti:

1. Kodirni agent (OpenCode) pošlje zahtevo MCP strežniku.
2. MCP strežnik obdela zahtevo in pokliče ustrezno orodje.
3. MCP strežnik pošlje HTTP zahtevo obstoječemu API-ju aplikacije SuperTutor.
4. Backend preveri API ključ in izvede ustrezno operacijo.
5. Rezultat se vrne prek MCP strežnika kodirnemu agentu.

MCP strežnik ne dostopa neposredno do podatkovne baze. Vsi podatki se pridobivajo in spreminjajo prek obstoječega API-ja backenda.

## 2. Uporabljene tehnologije

- TypeScript
- Node.js
- [Model Context Protocol SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- Zod za validacijo vhodnih argumentov
- HTTP REST API aplikacije SuperTutor

## 3. Namestitev

V mapi `mcp-server` namestimo odvisnosti:

```bash
npm install
```

Za prevajanje TypeScript kode v JavaScript uporabimo:

```bash
npm run build
```

## 4. Konfiguracija

MCP strežnik uporablja naslednji okoljski spremenljivki:

| Spremenljivka | Opis |
|---|---|
| `SUPERTUTOR_MCP_API_KEY` | Skrivni ključ za avtentikacijo zahtev do backenda |
| `SUPERTUTOR_API_BASE_URL` | Osnovni URL MCP API-ja |

Primer konfiguracije v korenski datoteki `.env`:

```env
SUPERTUTOR_MCP_API_KEY=vas_skrivni_kljuc
SUPERTUTOR_API_BASE_URL=http://localhost:3000/api/mcp
```

Datoteka `.env` vsebuje skrivne podatke in ne sme biti vključena v Git repozitorij.

Zagonska skripta `start.sh` samodejno naloži okoljske spremenljivke iz korenske datoteke `.env` in zažene MCP strežnik.

## 5. Zagon

Najprej zaženemo backend aplikacije SuperTutor.

Nato v mapi `mcp-server` prevedemo projekt:

```bash
npm run build
```

MCP strežnik je konfiguriran v korenski datoteki `opencode.jsonc`. OpenCode ga zažene prek skripte:

```bash
sh ./mcp-server/start.sh
```

Povezavo lahko preverimo z ukazom:

```bash
opencode mcp list
```

Pri uspešni povezavi je strežnik `supertutor` prikazan kot `connected`.

## 6. MCP orodja

Strežnik ponuja tri orodja.

### 6.1 `list_tutors`

Pridobi seznam vseh tutorjev v aplikaciji SuperTutor.

- Vhodni argumenti: brez argumentov.
- HTTP metoda: `GET`.
- API pot: `/tutors`.
- Rezultat: seznam tutorjev.

### 6.2 `list_subjects`

Pridobi seznam vseh predmetov, ki so na voljo v aplikaciji SuperTutor.

- Vhodni argumenti: brez argumentov.
- HTTP metoda: `GET`.
- API pot: `/subjects`.
- Rezultat: seznam predmetov.

### 6.3 `create_tutor`

Ustvari novega tutorja in ga poveže z izbranimi predmeti.

Vhodni argumenti:

| Argument | Tip | Validacija |
|---|---|---|
| `ime` | string | Obvezno, 1–100 znakov |
| `priimek` | string | Obvezno, 1–100 znakov |
| `email` | string | Veljaven e-poštni naslov z domeno `@student.um.si` |
| `predmetIds` | array number | Vsaj en pozitiven celoštevilski ID predmeta |

- HTTP metoda: `POST`.
- API pot: `/tutors`.
- Rezultat: sporočilo o uspehu, ID ustvarjenega tutorja in začasno geslo.

Vhodni argumenti se preverijo z uporabo knjižnice Zod. Backend dodatno preveri podatke in izvede poslovno logiko ustvarjanja tutorja.

## 7. MCP Resource

Strežnik ponuja tudi vir:

- Ime: `data-model`
- URI: `supertutor://data-model`
- MIME tip: `text/plain`

Vir vsebuje opis podatkovnega modela aplikacije SuperTutor, vključno z entitetami:

- Uporabnik (`uporabnik`)
- Predmet (`predmet`)
- Povezava tutor–predmet (`tutor_predmet`)

Opisuje tudi povezave med entitetami in način dostopa MCP strežnika do podatkov.

## 8. Varnost

Za avtentikacijo zahtev MCP strežnik uporablja skrivni API ključ, ki se posreduje prek okoljske spremenljivke `SUPERTUTOR_MCP_API_KEY`.

Backend ključ preverja pri vsakem zahtevku. Za primerjavo ključev uporablja funkcijo `crypto.timingSafeEqual`.

Skrivni ključ ni shranjen v izvorni kodi ali konfiguraciji, ki se objavi v repozitoriju.

## 9. Primer uporabe z OpenCode

Po uspešni konfiguraciji lahko kodirnemu agentu podamo navodilo:

> Uporabi MCP strežnik SuperTutor. Pridobi seznam vseh predmetov in tutorjev ter izpiši, kateri predmeti in tutorji so trenutno na voljo.

Agent lahko pri tem uporabi orodji `list_subjects` in `list_tutors`, rezultate pa predstavi uporabniku.

Za ustvarjanje tutorja lahko uporabi orodje `create_tutor`, pri čemer mora posredovati vse zahtevane argumente.

