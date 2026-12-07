
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ejs = require('ejs');

const viewsPath = path.join(__dirname, '..', 'views');

function izrisiPredlogo(ime, podatki) {
    const datoteka = path.join(viewsPath, ime);

    return ejs.render(
        fs.readFileSync(datoteka, 'utf8'),
        podatki
    );
}

test('obstajajo vse glavne EJS-predloge', () => {
    const predloge = [
        'prijava.ejs',
        'registracija.ejs',
        'prosti-termini.ejs',
        'tutor-dostopnost.ejs',
        'moje-zahteve.ejs',
        'dodaj-tutorja.ejs',
        'tutor-dodan.ejs'
    ];

    for (const predloga of predloge) {
        assert.ok(fs.existsSync(path.join(viewsPath, predloga)));
    }
});

test('pravilno izriše obrazec za prijavo', () => {
    const html = izrisiPredlogo('prijava.ejs', {
        napaka: null
    });

    assert.match(html, /<h1>Prijava<\/h1>/);
    assert.match(html, /action="\/prijava"/);
    assert.match(html, /name="email"/);
    assert.match(html, /name="geslo"/);
    assert.match(html, /type="password"/);
});

test('pravilno prikaže napako pri prijavi', () => {
    const html = izrisiPredlogo('prijava.ejs', {
        napaka: 'Napačni podatki za prijavo'
    });

    assert.match(html, /Napačni podatki za prijavo/);
});

test('pravilno izriše obrazec za registracijo', () => {
    const html = izrisiPredlogo('registracija.ejs', {
        napaka: null,
        podatki: {
            ime: 'Ana',
            priimek: 'Novak',
            email: 'ana@example.com',
            smer: 'Telekomunikacije'
        }
    });

    assert.match(html, /<h1>Registracija<\/h1>/);
    assert.match(html, /name="ime"/);
    assert.match(html, /name="priimek"/);
    assert.match(html, /name="email"/);
    assert.match(html, /name="geslo2"/);
    assert.match(html, /Ana/);
    assert.match(html, /ana@example\.com/);
    assert.match(html, /selected/);
});

test('pravilno prikaže proste termine tutorja', () => {
    const html = izrisiPredlogo('prosti-termini.ejs', {
        tutor: {
            ime: 'Ana',
            priimek: 'Novak'
        },
        termini: [
            {
                id: 1,
                datum: '2026-12-01',
                zacetek: '10:00',
                konec: '11:00'
            }
        ]
    });

    assert.match(html, /Ana Novak/);
    assert.match(html, /2026-12-01/);
    assert.match(html, /10:00/);
    assert.match(html, /11:00/);
    assert.match(html, /\/student\/zahteva\/1/);
});

test('pravilno prikaže čakajoče zahteve študenta s povezavo za preklic', () => {
    const html = izrisiPredlogo('moje-zahteve.ejs', {
        napaka: null,
        zahteve: [
            {
                id: 5,
                datum: '2026-12-01',
                zacetek: '10:00',
                konec: '11:00',
                tutor_ime: 'Ana',
                tutor_priimek: 'Novak',
                predmet_naziv: 'Programiranje',
                teme: 'Zanke in funkcije',
                nacin_izvedbe: 'online',
                lokacija_kontakt: 'Discord'
            }
        ]
    });

    assert.match(html, /<h1>Moje zahteve<\/h1>/);
    assert.match(html, /Ana Novak/);
    assert.match(html, /Programiranje/);
    assert.match(html, /Zanke in funkcije/);
    assert.match(html, /\/student\/zahteve\/5\/preklici/);
    assert.match(html, /Prekliči zahtevo/);
});

test('prikaže prazno stanje in napako pri preklicu zahteve', () => {
    const html = izrisiPredlogo('moje-zahteve.ejs', {
        napaka: 'Zahteve ni mogoče preklicati.',
        zahteve: []
    });

    assert.match(html, /Trenutno nimaš zahtev/);
    assert.match(html, /Zahteve ni mogoče preklicati\./);
});

test('povezava do mojih zahtev je vidna na sorodnih straneh', () => {
    const mojiTermini = izrisiPredlogo('moji-termini.ejs', { termini: [] });
    const seznamTutorjev = izrisiPredlogo('seznam-tutorjev.ejs', { tutorji: [] });

    assert.match(mojiTermini, /href="\/student\/zahteve"/);
    assert.match(seznamTutorjev, /href="\/student\/zahteve"/);
});

test('obrazec za dodajanje tutorja vsebuje vsa potrebna polja', () => {
    const html = izrisiPredlogo('dodaj-tutorja.ejs', {
        napaka: null,
        podatki: {},
        predmeti: [
            { id: 1, naziv: 'Programiranje' },
            { id: 2, naziv: 'Algoritmi' }
        ]
    });

    assert.match(html, /<h1>Dodaj tutorja<\/h1>/);
    assert.match(html, /action="\/koordinator\/tutorji"/);
    assert.match(html, /name="ime"/);
    assert.match(html, /name="priimek"/);
    assert.match(html, /name="email"/);
    assert.match(html, /name="predmeti"/);
    assert.match(html, /value="1"/);
    assert.match(html, /Programiranje/);
    assert.match(html, /Algoritmi/);
});

test('obrazec za dodajanje tutorja ne vsebuje polj za geslo in vlogo', () => {
    const html = izrisiPredlogo('dodaj-tutorja.ejs', {
        napaka: null,
        podatki: {},
        predmeti: [{ id: 1, naziv: 'Programiranje' }]
    });

    assert.doesNotMatch(html, /name="geslo"/);
    assert.doesNotMatch(html, /name="vloga"/);
});

test('obrazec za dodajanje tutorja ohrani podatke in izbrane predmete', () => {
    const html = izrisiPredlogo('dodaj-tutorja.ejs', {
        napaka: null,
        podatki: {
            ime: 'Ana',
            priimek: 'Novak',
            email: 'ana@student.um.si',
            predmeti: ['1']
        },
        predmeti: [
            { id: 1, naziv: 'Programiranje' },
            { id: 2, naziv: 'Algoritmi' }
        ]
    });

    assert.match(html, /name="ime" value="Ana"/);
    assert.match(html, /name="priimek" value="Novak"/);
    assert.match(html, /name="email" value="ana@student\.um\.si"/);
    assert.match(html, /value="1" checked/);
    assert.doesNotMatch(html, /value="2" checked/);
});

test('obrazec za dodajanje tutorja prikaže napako', () => {
    const html = izrisiPredlogo('dodaj-tutorja.ejs', {
        napaka: 'Izbran predmet ni veljaven.',
        podatki: { ime: 'Ana', priimek: 'Novak', email: 'ana@student.um.si', predmeti: [] },
        predmeti: [{ id: 1, naziv: 'Programiranje' }]
    });

    assert.match(html, /Izbran predmet ni veljaven\./);
    assert.match(html, /name="ime" value="Ana"/);
});

test('obrazec za dodajanje tutorja onemogoči gumb, če ni predmetov', () => {
    const html = izrisiPredlogo('dodaj-tutorja.ejs', {
        napaka: null,
        podatki: {},
        predmeti: []
    });

    assert.match(html, /V sistemu ni predmetov\./);
    assert.match(html, /<button type="submit" disabled>/);
});

test('uspešni pogled prikaže podatke tutorja in začasno geslo', () => {
    const html = izrisiPredlogo('tutor-dodan.ejs', {
        ime: 'Ana',
        priimek: 'Novak',
        email: 'ana@student.um.si',
        geslo: 'zacasnoGeslo123'
    });

    assert.match(html, /<h1>Tutor je bil dodan<\/h1>/);
    assert.match(html, /Ana Novak/);
    assert.match(html, /ana@student\.um\.si/);
    assert.match(html, /<code>zacasnoGeslo123<\/code>/);
    assert.match(html, /prikazano samo enkrat/);
    assert.match(html, /href="\/koordinator\/pregled"/);
    assert.match(html, /href="\/koordinator\/tutorji\/nov"/);
});

test('uspešni pogled ne vsebuje gesla v povezavah ali obrazcih', () => {
    const geslo = 'zacasnoGeslo123';
    const html = izrisiPredlogo('tutor-dodan.ejs', {
        ime: 'Ana',
        priimek: 'Novak',
        email: 'ana@student.um.si',
        geslo
    });

    const atributi = html.match(/(?:href|action)="[^"]*"/g) || [];
    for (const atribut of atributi) {
        assert.ok(!atribut.includes(geslo));
    }
    assert.doesNotMatch(html, /<input/);
    assert.doesNotMatch(html, /<form/);
});

test('seznam tutorjev se izriše s skromnimi podatki tutorjev', () => {
    const html = izrisiPredlogo('seznam-tutorjev.ejs', {
        tutorji: [
            { id: 3, ime: 'Ana', priimek: 'Novak' }
        ]
    });

    assert.match(html, /<h1>Izberi tutorja<\/h1>/);
    assert.match(html, /href="\/student\/tutor\/3"/);
    assert.match(html, /Ana Novak/);
});
