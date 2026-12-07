
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const API_URL = (
  process.env.SUPERTUTOR_API_BASE_URL || 'http://localhost:3000/api/mcp'
).replace(/\/$/, '');

const API_KEY = process.env.SUPERTUTOR_MCP_API_KEY;

if (!API_KEY) {
  throw new Error('Manjka okoljska spremenljivka SUPERTUTOR_MCP_API_KEY.');
}

const server = new McpServer({
  name: 'supertutor-mcp-server',
  version: '1.0.0'
});

/**
 * Pomožna funkcija za komunikacijo z backend API-jem.
 */
async function klicApi<T>(
  pot: string,
  metoda: 'GET' | 'POST' = 'GET',
  podatki?: unknown
): Promise<T> {
  const odgovor = await fetch(`${API_URL}${pot}`, {
    method: metoda,
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json'
    },
    ...(podatki !== undefined
      ? { body: JSON.stringify(podatki) }
      : {})
  });

  const rezultat = await odgovor.json() as T & { napaka?: string };

  if (!odgovor.ok) {
    throw new Error(
      rezultat.napaka || `Backend je vrnil napako ${odgovor.status}.`
    );
  }

  return rezultat;
}

/**
 * Orodje 1: pridobi seznam tutorjev.
 */
server.tool(
  'list_tutors',
  'Pridobi seznam vseh tutorjev v aplikaciji SuperTutor.',
  {},
  async () => {
    try {
      const rezultat = await klicApi<{
        tutorji: Array<{ id: number; ime: string; priimek: string }>;
      }>('/tutors');

      return {
        content: [{
          type: 'text',
          text: JSON.stringify(rezultat.tutorji, null, 2)
        }]
      };
    } catch (napaka) {
      return {
        isError: true,
        content: [{
          type: 'text',
          text: napaka instanceof Error
            ? napaka.message
            : 'Napaka pri pridobivanju tutorjev.'
        }]
      };
    }
  }
);

/**
 * Orodje 2: pridobi seznam predmetov.
 */
server.tool(
  'list_subjects',
  'Pridobi seznam vseh predmetov, ki so na voljo v aplikaciji SuperTutor.',
  {},
  async () => {
    try {
      const rezultat = await klicApi<{
        predmeti: Array<{ id: number; naziv: string }>;
      }>('/subjects');

      return {
        content: [{
          type: 'text',
          text: JSON.stringify(rezultat.predmeti, null, 2)
        }]
      };
    } catch (napaka) {
      return {
        isError: true,
        content: [{
          type: 'text',
          text: napaka instanceof Error
            ? napaka.message
            : 'Napaka pri pridobivanju predmetov.'
        }]
      };
    }
  }
);

/**
 * Orodje 3: ustvari novega tutorja.
 */
server.tool(
  'create_tutor',
  'Ustvari novega tutorja in ga poveže z izbranimi predmeti. Vrne tudi začasno geslo.',
  {
    ime: z.string().trim().min(1).max(100)
      .describe('Ime tutorja'),
    priimek: z.string().trim().min(1).max(100)
      .describe('Priimek tutorja'),
    email: z.string().trim().email()
      .refine(
        (vrednost) => vrednost.toLowerCase().endsWith('@student.um.si'),
        'E-pošta mora biti iz domene @student.um.si.'
      )
      .describe('E-poštni naslov tutorja'),
    predmetIds: z.array(z.number().int().positive()).min(1)
      .describe('Seznam ID-jev predmetov, ki jih bo tutor poučeval')
  },
  async ({ ime, priimek, email, predmetIds }) => {
    try {
      const rezultat = await klicApi<{
        sporocilo: string;
        id: number;
        temporaryPassword: string;
      }>('/tutors', 'POST', {
        ime,
        priimek,
        email,
        predmetIds
      });

      return {
        content: [{
          type: 'text',
          text: JSON.stringify(rezultat, null, 2)
        }]
      };
    } catch (napaka) {
      return {
        isError: true,
        content: [{
          type: 'text',
          text: napaka instanceof Error
            ? napaka.message
            : 'Napaka pri ustvarjanju tutorja.'
        }]
      };
    }
  }
);

/**
 * Resource: opis podatkovnega modela aplikacije.
 */
server.resource(
  'data-model',
  'supertutor://data-model',
  {
    description: 'Opis podatkovnega modela aplikacije SuperTutor.',
    mimeType: 'text/plain'
  },
  async (uri) => ({
    contents: [{
      uri: uri.href,
      mimeType: 'text/plain',
      text: `
PODATKOVNI MODEL APLIKACIJE SUPERTUTOR

1. Uporabnik (uporabnik)
- id: enolični identifikator uporabnika
- ime: ime uporabnika
- priimek: priimek uporabnika
- email: e-poštni naslov
- geslo_hash: zgoščena vrednost gesla
- vloga: študent, tutor ali koordinator
- smer: študijska smer

2. Predmet (predmet)
- id: enolični identifikator predmeta
- naziv: naziv predmeta

3. Povezava tutor-predmet (tutor_predmet)
- tutor_id: identifikator tutorja
- predmet_id: identifikator predmeta

Povezava tutor_predmet predstavlja relacijo mnogo-proti-mnogo:
en tutor lahko poučuje več predmetov, posamezen predmet pa ima lahko
več tutorjev.

MCP strežnik dostopa do podatkov izključno prek JSON API-ja backenda.
Neposreden dostop do podatkovne baze ni dovoljen.

Orodja:
- list_tutors: pridobivanje tutorjev
- list_subjects: pridobivanje predmetov
- create_tutor: ustvarjanje tutorja
      `.trim()
    }]
  })
);

/**
 * Zažene MCP strežnik prek standardnega vhoda in izhoda.
 */
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((napaka: unknown) => {
  console.error('Napaka pri zagonu MCP strežnika:', napaka);
  process.exit(1);
});
