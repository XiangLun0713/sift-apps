import type { Family } from './families';
import alegreyaA from './fonts/alegreya-0.woff2';
import alegreyaB from './fonts/alegreya-1.woff2';
import alegreyasansA from './fonts/alegreyasans-0.woff2';
import alegreyasansB from './fonts/alegreyasans-1.woff2';
import alegreyasansC from './fonts/alegreyasans-2.woff2';
import anybodyA from './fonts/anybody-0.woff2';
import archivoA from './fonts/archivo-0.woff2';
import castoroA from './fonts/castoro-0.woff2';
import castoroB from './fonts/castoro-1.woff2';
import castorotitleA from './fonts/castorotitle-0.woff2';
import chivomonoA from './fonts/chivomono-0.woff2';
import commissionerA from './fonts/commissioner-0.woff2';
import federoA from './fonts/federo-0.woff2';
import fragmentA from './fonts/fragment-0.woff2';
import geistmonoA from './fonts/geistmono-0.woff2';
import gotischA from './fonts/gotisch-0.woff2';
import goudyA from './fonts/goudy-0.woff2';
import goudyB from './fonts/goudy-1.woff2';
import grenzeA from './fonts/grenze-0.woff2';
import grenzeB from './fonts/grenze-1.woff2';
import gupterA from './fonts/gupter-0.woff2';
import gupterB from './fonts/gupter-1.woff2';
import hankenA from './fonts/hanken-0.woff2';
import instrumentA from './fonts/instrument-0.woff2';
import interA from './fonts/inter-0.woff2';
import jetbrainsA from './fonts/jetbrains-0.woff2';
import kaiseiA from './fonts/kaisei-0.woff2';
import kaiseiB from './fonts/kaisei-1.woff2';
import kleeA from './fonts/klee-0.woff2';
import kleeB from './fonts/klee-1.woff2';
import literataA from './fonts/literata-0.woff2';
import literataB from './fonts/literata-1.woff2';
import londrinaA from './fonts/londrina-0.woff2';
import londrinaB from './fonts/londrina-1.woff2';
import martianA from './fonts/martian-0.woff2';
import mplusA from './fonts/mplus-0.woff2';
import murechoA from './fonts/murecho-0.woff2';
import newsreaderA from './fonts/newsreader-0.woff2';
import newsreaderB from './fonts/newsreader-1.woff2';
import redhatmonoA from './fonts/redhatmono-0.woff2';
import rozhaA from './fonts/rozha-0.woff2';
import schibstedA from './fonts/schibsted-0.woff2';
import sofiaA from './fonts/sofia-0.woff2';
import sofiasemiA from './fonts/sofiasemi-0.woff2';
import sofiaxA from './fonts/sofiax-0.woff2';
import sometypeA from './fonts/sometype-0.woff2';
import spectralA from './fonts/spectral-0.woff2';
import spectralB from './fonts/spectral-1.woff2';
import splinemonoA from './fonts/splinemono-0.woff2';
import splinesansA from './fonts/splinesans-0.woff2';
import texturinaA from './fonts/texturina-0.woff2';
import tulpenA from './fonts/tulpen-0.woff2';
import victorA from './fonts/victor-0.woff2';
import wixA from './fonts/wix-0.woff2';
import ysabeauA from './fonts/ysabeau-0.woff2';

export type Face = { url: string; weight: string; style?: string; stretch?: string };
/** The files of each font. A file is read only when a theme that is on asks for it. */
export const FACES: Record<Family, Face[]> = {
  alegreya: [
    { url: alegreyaA, weight: '400 700', style: 'italic' },
    { url: alegreyaB, weight: '400 700' },
  ],
  alegreyasans: [
    { url: alegreyasansA, weight: '400' },
    { url: alegreyasansB, weight: '500' },
    { url: alegreyasansC, weight: '700' },
  ],
  anybody: [{ url: anybodyA, weight: '400 900', stretch: '50% 150%' }],
  archivo: [{ url: archivoA, weight: '400 900', stretch: '62% 125%' }],
  castoro: [
    { url: castoroA, weight: '400', style: 'italic' },
    { url: castoroB, weight: '400' },
  ],
  castorotitle: [{ url: castorotitleA, weight: '400' }],
  chivomono: [{ url: chivomonoA, weight: '400 600' }],
  commissioner: [{ url: commissionerA, weight: '200 700' }],
  federo: [{ url: federoA, weight: '400' }],
  fragment: [{ url: fragmentA, weight: '400' }],
  geistmono: [{ url: geistmonoA, weight: '400 600' }],
  gotisch: [{ url: gotischA, weight: '400 800' }],
  goudy: [
    { url: goudyA, weight: '400', style: 'italic' },
    { url: goudyB, weight: '400' },
  ],
  grenze: [
    { url: grenzeA, weight: '400', style: 'italic' },
    { url: grenzeB, weight: '400' },
    { url: grenzeB, weight: '600' },
  ],
  gupter: [
    { url: gupterA, weight: '400' },
    { url: gupterB, weight: '700' },
  ],
  hanken: [{ url: hankenA, weight: '400 700' }],
  instrument: [{ url: instrumentA, weight: '400 700' }],
  inter: [{ url: interA, weight: '400 700' }],
  jetbrains: [{ url: jetbrainsA, weight: '400 800' }],
  kaisei: [
    { url: kaiseiA, weight: '400' },
    { url: kaiseiB, weight: '700' },
  ],
  klee: [
    { url: kleeA, weight: '400' },
    { url: kleeB, weight: '600' },
  ],
  literata: [
    { url: literataA, weight: '400', style: 'italic' },
    { url: literataB, weight: '400 600' },
  ],
  londrina: [
    { url: londrinaA, weight: '400' },
    { url: londrinaB, weight: '900' },
  ],
  martian: [{ url: martianA, weight: '400 600', stretch: '75% 112.5%' }],
  mplus: [{ url: mplusA, weight: '400 600' }],
  murecho: [{ url: murechoA, weight: '400 700' }],
  newsreader: [
    { url: newsreaderA, weight: '400', style: 'italic' },
    { url: newsreaderB, weight: '400 600' },
  ],
  redhatmono: [{ url: redhatmonoA, weight: '400 600' }],
  rozha: [{ url: rozhaA, weight: '400' }],
  schibsted: [{ url: schibstedA, weight: '400 700' }],
  sofia: [{ url: sofiaA, weight: '400 800' }],
  sofiasemi: [{ url: sofiasemiA, weight: '400 700' }],
  sofiax: [{ url: sofiaxA, weight: '600 900' }],
  sometype: [{ url: sometypeA, weight: '400 600' }],
  spectral: [
    { url: spectralA, weight: '400', style: 'italic' },
    { url: spectralB, weight: '400' },
  ],
  splinemono: [{ url: splinemonoA, weight: '400 600' }],
  splinesans: [{ url: splinesansA, weight: '400 700' }],
  texturina: [{ url: texturinaA, weight: '400 800' }],
  tulpen: [{ url: tulpenA, weight: '400' }],
  victor: [{ url: victorA, weight: '400 600' }],
  wix: [{ url: wixA, weight: '400 800' }],
  ysabeau: [{ url: ysabeauA, weight: '200 700' }],
};
