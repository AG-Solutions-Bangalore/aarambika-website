import { EVENTS, type EventOption } from '../constant/site';
import { functionCover, type FunctionItem } from './api';

const FALLBACK_ART = [
  '/images/celebration-wedding.jpg',
  '/images/celebration-reception.jpg',
  '/images/hall-interior.jpg',
  '/images/rooftop-garden.jpg',
  '/images/celebration-corporate.jpg',
  '/images/pergola-detail.jpg',
];

function eventBlurb(name: string): string {
  if (/wedding|reception|engagement|haldi|mehendi|sangeet/i.test(name)) {
    return 'A ceremonial gathering framed by vaulted timber, warm lantern light and garden calm.';
  }
  if (/birthday|anniversary|shower|naming|thread|half-saree|60th|retirement|get-together/i.test(name)) {
    return 'A family milestone celebrated unhurriedly, with space for every generation.';
  }
  if (/corporate|conference|seminar|award|launch|product/i.test(name)) {
    return 'A composed setting for ideas, recognition and the people who make them happen.';
  }
  if (/cultural|religious|spiritual|private|photoshoot/i.test(name)) {
    return 'A quiet, flexible backdrop for traditions, rituals and memories worth keeping.';
  }
  return 'Your occasion, thoughtfully hosted in the heart of Bengaluru.';
}

/** Turn the backend's active functions into the editorial event cards used by the site. */
export function buildEventOptions(functions: FunctionItem[]): EventOption[] {
  if (!functions.length) return EVENTS;
  return functions.map((fn, index) => {
    const fallback = FALLBACK_ART[index % FALLBACK_ART.length];
    return {
      id: String(fn.id),
      label: fn.functions,
      dateMode: 'single',
      blurb: eventBlurb(fn.functions),
      image: functionCover(fn, fallback),
      imageAlt: fn.functions + ' at Aarambika, Bengaluru.',
    };
  });
}

/** Legacy static area ids used on the inner space pages map to live hall names. */
export function legacyHallMatcher(areaId: string): (hallName: string) => boolean {
  if (areaId === 'grand-hall') return name => /grand.*hall|convention/i.test(name);
  if (areaId === 'rooftop-garden') return name => /rooftop.*garden/i.test(name);
  if (areaId === 'rooftop-dining') return name => /rooftop.*dining/i.test(name);
  if (areaId === 'main-dining') return name => /main.*dining/i.test(name);
  if (areaId === 'pergola') return name => /pergola|gazebo/i.test(name);
  return () => false;
}
