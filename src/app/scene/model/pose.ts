/**
 * La pose en el modelo (PLAN §4.6): gira los diales, el brazo y la rueda, hunde las teclas y el
 * reposo, enciende los pilotos, pone el anillo de la capa elegida y el color de la etiqueta del
 * disco. Solo mueve lo que ya existe: no crea nada.
 */
import { Color } from 'three';
import {
  armDirection,
  DECK,
  DECK_HEIGHT,
  LAYER_CONTROLS,
  PLACEMENTS,
  type InstrumentPose,
  type PilotLight,
  type PlacedControl,
} from '../../instrument';
import type { InstrumentMaterials } from '../materials/materials';
import { PALETTE } from '../materials/palette';
import { MM, rad } from './geometry';
import type { InstrumentModel } from './instrument';

/** Lo que baja una tecla hundida y lo que entra el botón de reposo (en la trasera), en mm. */
export const KEY_TRAVEL = 2;
export const STANDBY_TRAVEL = 1;
/** Lo que gira la rueda de punta a punta del volumen. */
export const WHEEL_TURN = rad(300);

/**
 * El giro de un dial para un valor de 0 a 1: la raya va de −135° a 135° desde las 12 (el fondo), en
 * el sentido de las agujas del reloj visto desde arriba, como la aguja del instrumento HTML. En
 * reposo (giro 0), la raya mira hacia quien toca.
 */
export function dialAngle(value: number): number {
  return Math.PI + rad(135) - rad(270) * value;
}

const PILOT = new Color(PALETTE.pilot);
const WARNING = new Color(PALETTE.warning);
const RECORD = new Color(PALETTE.ledRecord);
/** Apagados, del color de lo que los rodea: la raya del dial y el icono de la tecla de grabar. */
const DIAL_MARK = new Color(PALETTE.recess);
const KEY_ICON = new Color(PALETTE.keyInk);
/** La etiqueta del disco y su marca: de papel y, con una canción puesta, cobalto. */
const LABEL = { paper: new Color(PALETTE.label), mark: new Color(PALETTE.labelMark) };
const SONG_LABEL = { paper: new Color(PALETTE.labelSong), mark: new Color(PALETTE.labelSongMark) };

interface Light {
  readonly color: Color;
  readonly intensity: number;
}

function light(pilot: PilotLight, muted: boolean): Light {
  switch (pilot) {
    case 'off':
      return { color: PILOT, intensity: 0 };
    case 'content':
      // En silencio, la capa sigue teniendo sonido: el piloto, a media luz.
      return { color: PILOT, intensity: muted ? 0.35 : 1.2 };
    case 'pending':
      return { color: WARNING, intensity: 1 };
    case 'recording':
      return { color: RECORD, intensity: 1.4 };
  }
}

/**
 * Un piloto: encendido, de su color y con su luz; apagado, del color de lo que lo rodea (`off`) y sin
 * luz, que solo se vea cuando dice algo (revisión de la sesión de estrategia, punto 4).
 */
function setLight(
  material: InstrumentMaterials['ledRecord'],
  { color, intensity }: Light,
  off: Color,
): void {
  material.emissive.copy(color);
  material.color.copy(intensity === 0 ? off : color);
  material.emissiveIntensity = intensity;
}

export function applyPose(
  model: InstrumentModel,
  materials: InstrumentMaterials,
  pose: InstrumentPose,
): void {
  LAYER_CONTROLS.forEach((id, layer) => {
    const state = pose.layers[layer];
    const dial = model.controls.get(id);
    if (state && dial) dial.rotation.y = dialAngle(state.level);
    const material = materials.pilots[layer];
    if (state && material) setLight(material, light(state.pilot, state.muted), DIAL_MARK);
  });
  const main = model.controls.get('main');
  if (main) main.rotation.y = dialAngle(pose.main);

  const direction = armDirection(pose.arm);
  const arm = model.controls.get('arm');
  if (arm) arm.rotation.y = Math.atan2(direction.x, direction.z);
  // La rueda, en el canto derecho: su canto sube con el volumen.
  model.wheel.rotation.z = pose.volume * WHEEL_TURN;

  const travel = (id: 'play' | 'record', pressed: boolean) => {
    const key = model.controls.get(id);
    if (key) key.position.y = (DECK_HEIGHT - (pressed ? KEY_TRAVEL : 0)) * MM;
  };
  travel('play', pose.pressed.play);
  travel('record', pose.pressed.record);
  // El reposo, en la trasera, entra hacia dentro.
  const standby = model.controls.get('standby');
  if (standby) {
    standby.position.z = (-DECK.depth / 2 + (pose.pressed.standby ? STANDBY_TRAVEL : 0)) * MM;
  }

  setLight(
    materials.ledRecord,
    {
      color: RECORD,
      intensity: pose.recordLight === 'on' ? 1.4 : pose.recordLight === 'count-in' ? 0.6 : 0,
    },
    KEY_ICON,
  );

  const label = pose.song ? SONG_LABEL : LABEL;
  materials.discLabel.color.copy(label.paper);
  materials.labelMark.color.copy(label.mark);

  const selected = LAYER_CONTROLS[pose.selected] as PlacedControl | undefined;
  if (selected) {
    const { x, z } = PLACEMENTS[selected];
    model.selection.position.x = x * MM;
    model.selection.position.z = z * MM;
  }
}
