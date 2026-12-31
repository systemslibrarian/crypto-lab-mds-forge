import {
  readingEntries,
  withReadingNotes,
  type ReadingData,
  type ReadingPaper,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments';
import readingList from './reading.json';

/** One record of src/reading.json, the page's Further reading list. That list is written into
 * index.html and README.md by scripts/reading-sync.mjs (npm run reading:write). */
export interface ReadingRecord {
  readonly label: string;
  readonly citation: string;
  readonly doi: string | null;
  readonly catalogId: string | null;
  readonly checkedUtc: string;
  readonly officialSource?: string;
  readonly linkLabel?: string;
  readonly noDoiReason?: string;
  readonly note: string;
}

export const READING_LIST: readonly ReadingRecord[] = readingList;

/** The Scope & sources panel and the Challenge card also point at papers from inside their own
 * panels. They name each paper by its DOI (or official source) in the Further reading list, with
 * the short name the card's links show. */

const SHANNON = '10.1002/j.1538-7305.1949.tb00928.x';
const FIPS197 = '10.6028/NIST.FIPS.197-upd1';
const WIDETRAIL = '10.1007/3-540-45325-3_20';
const AESWT = '10.1007/3-540-46035-7_7';
const JUNOD = '10.1007/978-3-540-30564-4_6';
const BEIERLE = '10.1007/978-3-662-53018-4_23';
const LIWANG = '10.1007/978-3-662-52993-5_7';
const SHORT_NAMES: Readonly<Record<string, string>> = {
  [SHANNON]: 'Shannon (Bell System Technical Journal 1949)',
  [FIPS197]: 'FIPS 197-upd1 (NIST 2023)',
  [WIDETRAIL]: 'Daemen and Rijmen (Cryptography and Coding 2001)',
  [AESWT]: 'Daemen and Rijmen (EUROCRYPT 2002)',
  [JUNOD]: 'Junod and Vaudenay (SAC 2004)',
  [BEIERLE]: 'Beierle, Kranz and Leander (CRYPTO 2016)',
  [LIWANG]: 'Li and Wang (FSE 2016)',
};

const keyOf = (record: ReadingRecord): string => record.doi ?? record.officialSource ?? '';

function paperFromList(key: string): ReadingPaper {
  const record = READING_LIST.find((entry) => keyOf(entry) === key);
  const short = SHORT_NAMES[key];
  if (!record || !short) throw new Error(`An exhibit cites ${key}, which is not in src/reading.json.`);
  return {
    ...(record.doi ? { doi: record.doi } : { url: record.officialSource }),
    cite: record.citation.replace(/\.$/, ''),
    short,
    library: record.catalogId ?? key,
    checkedUtc: record.checkedUtc,
  };
}

/** Exhibit id (an element id on the page) to the Further reading entries its panel cites, with the
 * panel's own sentence. The same sentences, each after its exhibit label, make up those entries'
 * notes in src/reading.json. */
export const EXHIBIT_NOTES = {
  'panel-diffusion': [
    { paper: SHANNON, why: 'Names the method of diffusion: the redundancy of a message is dissipated into long-range statistics, so an enemy must study long combinations of letters at once. Section 23 sets it beside confusion.' },
    { paper: FIPS197, why: 'GF(2^8) arithmetic (sections 4.1 to 4.4), MixColumns as multiplication by circ(02, 03, 01, 01) (section 5.1.3), and the Appendix B trace whose round-1 columns this exhibit recomputes.' },
  ],
  'panel-branch': [
    { paper: WIDETRAIL, why: 'Defines the differential and linear branch numbers (Definitions 3 and 4, section 4.1): the minimum, over nonzero inputs, of the active bundles before and after the map.' },
  ],
  'panel-minors': [
    { paper: JUNOD, why: 'Theorem 1, after MacWilliams and Sloane: a matrix is MDS exactly when every square submatrix is nonsingular. The paper then builds efficient 4×4 and 8×8 MDS matrices and checks the AES one.' },
  ],
  'panel-build': [
    { paper: JUNOD, why: 'The same criterion is the test this exhibit runs as you type, and the reason a failing submatrix hands over a low-weight input.' },
    { paper: LIWANG, why: 'Circulant involutory MDS matrices cannot exist over a finite field such as GF(2^8); built from non-commuting binary matrices instead, they can, and one circuit then serves encryption and decryption.' },
  ],
  'panel-trail': [
    { paper: WIDETRAIL, why: 'Theorem 1 (section 4.3): at least B active S-boxes in any two-round trail. Theorem 2 (section 5.3) with Lemma 2 (section 5.4): at least B² in four rounds when the byte transposition is diffusion-optimal.' },
    { paper: AESWT, why: 'States the AES consequence: combining MDS-based diffusion with byte transpositions gives a provable minimum of 25 active S-boxes in every four-round trail.' },
    { paper: SHANNON, why: 'Confusion, the other half of the pair: a complex relation between key and ciphertext. An identity S-box removes it, which is what the negative claim shows.' },
    { paper: FIPS197, why: 'The AES S-box (section 5.1.1, Table 4), ShiftRows (section 5.1.2) and the round structure the toy cipher keeps.' },
  ],
  'panel-cost': [
    { paper: LIWANG, why: 'Table 1 counts XORs as ones in the binary matrix minus its size and lists MixColumns at 14 + 3 × 8 = 38 per row, beside lighter circulant and Hadamard constructions.' },
    { paper: BEIERLE, why: 'Studies the cost of multiplying by one fixed element, shows how the choice of basis changes it, and argues for counting actual XOR operations rather than ones in the matrix.' },
  ],
  challenge: [
    { paper: JUNOD, why: 'Why the planted matrices can be beaten and the Cauchy one cannot: one singular submatrix is enough, and a matrix with none is MDS.' },
    { paper: WIDETRAIL, why: 'The branch number the game asks you to beat: fewer than five active bytes in and out of one column mixing.' },
  ],
} as const;

/** The exhibit names that head each note in the Further reading list. */
export const EXHIBIT_LABELS: Readonly<Record<keyof typeof EXHIBIT_NOTES, string>> = {
  'panel-diffusion': 'What diffusion means',
  'panel-branch': 'Branch number, exactly',
  'panel-minors': 'Every square submatrix',
  'panel-build': 'Build your own',
  'panel-trail': 'Active S-boxes',
  'panel-cost': 'What it costs',
  challenge: 'Challenge',
};

const EXHIBIT_READING: ReadingData = {
  papers: Object.fromEntries(Object.keys(SHORT_NAMES).map((key) => [key, paperFromList(key)])),
  exhibits: EXHIBIT_NOTES,
  labels: EXHIBIT_LABELS,
};

export function withReading(id: keyof typeof EXHIBIT_NOTES, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(EXHIBIT_READING, id, card);
}

/** The papers the exhibits cite, each with its exhibit notes. */
export function readingSources() {
  return readingEntries(EXHIBIT_READING);
}
