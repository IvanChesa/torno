// La guía «Tu primer bucle» (PLAN fase 13.a): cada paso se cumple con el gesto, se haga donde se
// haga; lo que ya estaba así no cuenta; y lo que dice va con el menú y con la capa elegida. Los
// gestos pasan por el modelo de verdad (`reduce`), sin inventar estados.
import { describe, expect, it } from 'vitest';
import type { ControlId } from './catalog';
import {
  FIRST_LOOP_STEPS,
  firstLoopCue,
  nextFirstLoop,
  startFirstLoop,
  watchFirstLoop,
  type FirstLoop,
} from './first-loop';
import {
  initialState,
  reduce,
  type InstrumentInput,
  type InstrumentLayerStatus,
  type InstrumentSongStatus,
  type InstrumentState,
  type InstrumentStatus,
} from './instrument';
import { INSTRUMENT_CONTENT } from './instrument.content';
import { MENU } from './menu';

/** Lo que se gira, al abrir el menú, para llegar a SONIDO: no tiene por qué ser lo primero. */
const TO_SOUND = MENU.items.findIndex((item) => item.label === INSTRUMENT_CONTENT.menu.sound);

const EMPTY: InstrumentLayerStatus = {
  hasContent: false,
  source: 'empty',
  soundId: '',
  pending: false,
  undo: 0,
  redo: 0,
  lengthBeats: 0,
  positionBeats: 0,
};
const sound = (soundId: string, undo = 1): InstrumentLayerStatus => ({
  ...EMPTY,
  hasContent: true,
  source: 'library',
  soundId,
  undo,
  lengthBeats: 8,
});
const CANDIL: InstrumentSongStatus = {
  source: 'library',
  id: 'candil',
  bpm: 90,
  position: 0,
  duration: 114,
  pending: false,
  ended: false,
};
const take = (undo = 1): InstrumentLayerStatus => ({ ...sound('', undo), source: 'recording' });

const press = (control: ControlId): InstrumentInput => ({ type: 'press', control });
const turn = (control: ControlId, steps: number): InstrumentInput => ({
  type: 'turn',
  control,
  steps,
});
const escape: InstrumentInput = { type: 'escape' };

/** Una visita: el instrumento, el audio y la guía, como los junta `FirstLoopGuide`. */
class Visit {
  state: InstrumentState = initialState();
  status: InstrumentStatus = {
    transport: 'stopped',
    recording: 'idle',
    recordLayer: -1,
    standby: false,
    layers: [EMPTY, EMPTY, EMPTY, EMPTY],
    song: null,
    songLoading: null,
  };
  loop: FirstLoop = startFirstLoop(this.state, this.status);

  do(...inputs: InstrumentInput[]): this {
    for (const input of inputs) {
      this.state = reduce(this.state, input, this.status).state;
      this.loop = watchFirstLoop(this.loop, this.state, this.status);
    }
    return this;
  }

  audio(change: Partial<InstrumentStatus>): this {
    this.status = { ...this.status, ...change };
    this.loop = watchFirstLoop(this.loop, this.state, this.status);
    return this;
  }

  layer(index: number, layer: InstrumentLayerStatus): this {
    return this.audio({ layers: this.status.layers.map((now, i) => (i === index ? layer : now)) });
  }

  next(): this {
    this.loop = nextFirstLoop(this.loop, this.state, this.status);
    return this;
  }

  /** Hasta el principio de un paso, saltando los de antes. */
  skipTo(step: (typeof FIRST_LOOP_STEPS)[number]): this {
    while (FIRST_LOOP_STEPS[this.loop.index] !== step) this.next();
    return this;
  }

  restart(): this {
    this.loop = startFirstLoop(this.state, this.status);
    return this;
  }

  get cue() {
    return firstLoopCue(this.loop, this.state, this.status);
  }

  /** Lo que dice y lo que señala, en corto: «open-menu main 2». */
  get says(): string {
    const { id, control, layer } = this.cue;
    return `${id} ${control} ${layer}`;
  }
}

/** Con la batería de la primera reproducción sonando en la capa 1 y la 2 elegida. */
function playing(): Visit {
  return new Visit()
    .do(press('play'))
    .audio({ transport: 'playing', layers: [sound('alfar'), EMPTY, EMPTY, EMPTY] });
}

describe('el recorrido entero', () => {
  it('los cinco pasos, en orden, con los gestos de la primera visita', () => {
    const visit = new Visit();
    expect(visit.says).toBe('play-first play 1');

    visit.do(press('play'));
    // Hasta que no suena, no está hecho, y mientras el audio arranca dice lo mismo.
    expect(visit.loop.done).toBe(false);
    expect(visit.says).toBe('play-first play 1');
    visit.layer(0, sound('alfar')).audio({ transport: 'playing' });
    expect(visit.loop.done).toBe(true);

    // 2 · El menú, paso a paso, hasta poner un bajo en la capa 2 (la que queda elegida).
    visit.next();
    expect(visit.says).toBe('open-menu main 2');
    visit.do(press('main'), turn('main', TO_SOUND));
    expect(visit.says).toBe('root main 2');
    visit.do(press('main'));
    expect(visit.says).toBe('families main 2');
    visit.do(turn('main', 1));
    expect(visit.says).toBe('family main 2');
    visit.do(press('main'));
    expect(visit.says).toBe('sounds main 2');
    visit.do(press('main'));
    expect(visit.loop.done).toBe(false);
    visit.layer(1, { ...EMPTY, pending: true });
    expect(visit.says).toBe('queued layer-1 2');
    expect(visit.loop.done).toBe(false);
    visit.layer(1, sound('raiz'));
    expect(visit.loop).toMatchObject({ done: true, layer: 1 });

    // 3 · Su nivel. El menú sigue abierto: también dice cómo salir.
    visit.next();
    expect(visit.says).toBe('level-menu layer-1 2');
    visit.do(escape, escape, escape);
    expect(visit.says).toBe('level layer-1 2');
    visit.do(turn('layer-1', -9));
    expect(visit.loop.done).toBe(false);
    visit.do(turn('layer-1', -1));
    expect(visit.loop.done).toBe(true);

    // 4 · El brazo.
    visit.next();
    expect(visit.says).toBe('shape arm 2');
    visit.do(turn('arm', 4));
    expect(visit.loop.done).toBe(false);
    visit.do(turn('arm', 1));
    expect(visit.loop.done).toBe(true);

    // 5 · Grabar, en una capa vacía.
    visit.next();
    expect(visit.says).toBe('record-pick layer-2 3');
    visit.do(press('layer-2'));
    expect(visit.says).toBe('record record 3');
    visit.audio({ recording: 'count-in', recordLayer: 2 });
    expect(visit.says).toBe('count-in record 3');
    visit.audio({ recording: 'recording' });
    expect(visit.says).toBe('recording record 3');
    expect(visit.loop.done).toBe(false);
    visit.audio({
      recording: 'idle',
      recordLayer: -1,
      layers: [sound('alfar'), sound('raiz'), take(), EMPTY],
    });
    expect(visit.loop.done).toBe(true);

    // El final: no señala nada y ya no cambia.
    visit.next();
    expect(visit.cue).toMatchObject({ id: 'end', control: null });
    const end = visit.loop;
    visit.do(press('play'), turn('layer-0', -50)).audio({ transport: 'stopped' });
    expect(visit.loop).toBe(end);
    visit.next();
    expect(visit.loop.index).toBe(FIRST_LOOP_STEPS.length);
  });

  it('todo saltado llega al final sin que nadie toque nada', () => {
    const visit = new Visit();
    FIRST_LOOP_STEPS.forEach(() => visit.next());
    expect(visit.says).toBe('end-empty null 1');
  });

  it('sin cambios, es el mismo objeto (no repinta por repintar)', () => {
    const visit = playing().next();
    const { loop } = visit;
    visit.do(press('layer-3')).audio({});
    expect(visit.loop).toBe(loop);
  });
});

describe('empezar', () => {
  it('si ya suena algo, empieza por el sonido', () => {
    expect(playing().restart().loop.index).toBe(1);
  });

  it('con algo puesto, o si ya se ha tocado, no promete la batería', () => {
    const visit = new Visit();
    visit.layer(0, sound('horno')).restart();
    expect(visit.says).toBe('play play 1');
  });

  it('con una sesión recuperada a medio paso, tampoco', () => {
    const visit = new Visit();
    expect(visit.says).toBe('play-first play 1');
    visit.layer(2, take());
    expect(visit.says).toBe('play play 1');
  });
});

describe('el sonido de otra capa', () => {
  it('si la elegida ya suena, pide la primera vacía', () => {
    const visit = playing().do(press('layer-0')).next();
    expect(visit.says).toBe('pick-empty layer-1 2');
    // Con otra vacía elegida, vale esa.
    visit.do(press('layer-3'));
    expect(visit.says).toBe('open-menu main 4');
  });

  it('con las cuatro llenas, cambia el de la elegida', () => {
    const visit = playing().audio({
      layers: [sound('alfar'), sound('raiz'), sound('olivo'), sound('brasa')],
    });
    visit.next();
    expect(visit.says).toBe('open-menu-change main 2');
    visit.layer(1, sound('cinca', 2));
    expect(visit.loop).toMatchObject({ done: true, layer: 1 });
  });

  it('en otra parte del menú, cómo volver a SONIDO', () => {
    const visit = playing()
      .next()
      .do(press('main'), turn('main', TO_SOUND + 2));
    expect(visit.says).toBe('root-turn main 2');
    visit.do(press('main'));
    expect(visit.says).toBe('other-menu main 2');
    visit.do(escape, turn('main', -2));
    expect(visit.says).toBe('root main 2');
  });

  it('si la pantalla pregunta (sustituir una grabación), cómo se responde', () => {
    const visit = playing()
      .audio({ layers: [take(), take(), take(), take()] })
      .next()
      .do(press('main'), turn('main', TO_SOUND), press('main'), press('main'), press('main'));
    expect(visit.state.menu.confirm).not.toBeNull();
    expect(visit.says).toBe('question main 2');
  });

  it('quitar un sonido no lo cumple; una toma en una capa vacía, sí', () => {
    const visit = playing().next().layer(0, EMPTY);
    expect(visit.loop.done).toBe(false);
    visit.layer(2, take());
    expect(visit.loop).toMatchObject({ done: true, layer: 2 });
  });
});

describe('el nivel, el brazo y el disco', () => {
  it('vale el nivel de cualquier capa, hacia arriba o hacia abajo', () => {
    const visit = playing().do(turn('layer-0', -50)).skipTo('level');
    expect(visit.loop.done).toBe(false);
    visit.do(turn('layer-0', 10));
    expect(visit.loop.done).toBe(true);
  });

  it('con el sonido saltado, habla de una capa que suene', () => {
    expect(playing().skipTo('level').says).toBe('level layer-0 1');
    expect(new Visit().skipTo('level').says).toBe('level layer-0 1');
  });

  it('el brazo filtra la elegida: si está vacía, pide una que suene', () => {
    const visit = playing().skipTo('shape');
    expect(visit.says).toBe('pick-sounding layer-0 1');
    visit.do(press('layer-0'));
    expect(visit.says).toBe('shape arm 1');
    // Sin nada que suene, el brazo igual.
    expect(new Visit().skipTo('shape').says).toBe('shape arm 1');
  });

  it('el disco cuenta al soltarlo, si se ha movido', () => {
    const visit = playing().do(press('layer-0')).skipTo('shape');
    visit.do({ type: 'grab' }, { type: 'drop' });
    expect(visit.loop.done).toBe(false);
    visit.do({ type: 'grab' }, turn('disc', 1));
    expect(visit.loop).toMatchObject({ done: false, scrubbing: true });
    visit.do(turn('disc', -1), { type: 'drop' });
    expect(visit.loop.done).toBe(true);
  });
});

describe('con una canción puesta (fase 12)', () => {
  const candil: InstrumentInput = { type: 'choose-song', song: 'candil' };

  it('no promete la batería: reproducir la sigue a ella, y ponerla ya cumple el primer paso', () => {
    const visit = new Visit().do(candil).audio({ song: CANDIL });
    expect(visit.says).toBe('play play 1');
    visit.audio({ transport: 'playing' });
    expect(visit.loop.done).toBe(true);
    visit.next();
    expect(visit.says).toBe('open-menu main 1');
  });

  it('el brazo filtra la canción, y también cuenta; con una capa elegida, la capa', () => {
    const visit = playing().do(candil).audio({ song: CANDIL }).skipTo('shape');
    expect(visit.says).toBe('shape-song arm 2');
    visit.do(turn('arm', 4));
    expect(visit.loop.done).toBe(false);
    visit.do(turn('arm', 1));
    expect(visit.loop.done).toBe(true);

    visit.restart().skipTo('shape').do(press('layer-0'));
    expect(visit.says).toBe('shape arm 1');
  });

  it('quitarla con el brazo movido no lo cumple', () => {
    const visit = playing().do(candil).audio({ song: CANDIL }).do(turn('arm', 20)).skipTo('shape');
    visit.do({ type: 'remove-song' }).audio({ song: null });
    expect(visit.loop.done).toBe(false);
    expect(visit.says).toBe('pick-sounding layer-0 1');
  });
});

describe('grabar', () => {
  it('cancelar la toma no lo cumple', () => {
    const visit = playing().do(press('layer-3')).skipTo('record');
    expect(visit.says).toBe('record record 4');
    visit
      .audio({ recording: 'recording', recordLayer: 3 })
      .audio({ recording: 'idle', recordLayer: -1 });
    expect(visit.loop.done).toBe(false);
    expect(visit.says).toBe('record record 4');
  });

  it('con las cuatro llenas, graba encima; una toma más en la misma capa cuenta', () => {
    const full = [sound('alfar'), take(1), sound('olivo'), sound('brasa')];
    const visit = playing().audio({ layers: full }).skipTo('record');
    expect(visit.says).toBe('record record 2');
    visit.layer(1, take(2));
    expect(visit.loop.done).toBe(true);
  });
});
