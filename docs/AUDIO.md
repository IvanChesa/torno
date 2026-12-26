# Núcleo de audio (`LoopCore`)

Documento técnico del núcleo de audio (`src/app/audio/core/`, fase 1). Recoge cómo funciona y las cifras **medidas**. La especificación es `docs/PLAN.md` §4.3–§4.4; esto la concreta.

## 1. Un solo reloj
- **El transporte** es un contador entero de muestras. El pulso se calcula por tramos de tempo constante: `pulso(f) = pulsoInicial + (f − muestraInicial) × bpm / 60 / fs`. Cambiar de tempo, reposicionar o parar abren un tramo nuevo; nada se acumula.
- **Las voces** (una cabeza de lectura por capa, más las que se están apagando) avanzan muestra a muestra. Cada 128 muestras del transporte recalculan su posición exacta desde el pulso: deriva 0.
- **Los instantes programados** se guardan en muestras enteras y se recalculan si cambia el tempo: el siguiente límite de compás de la cola, el inicio de una toma y el próximo clic.
- **El proceso va por tramos** de ≤ 128 muestras, partidos justo en esos instantes. Por eso el resultado no depende del tamaño del bloque: en bloques de 1, de 77, de 128 o de una vez salen los mismos bytes, también grabando (test). La exportación suena igual que el directo.

## 2. Qué hace cada pieza
| Pieza | Cómo |
|---|---|
| Lectura | Hermite de 4 puntos y 3.er orden (forma «x»), con vuelta al inicio. *Varispeed*: la velocidad es `pulsos/muestra × muestras/pulso` de la capa. |
| Reverso | Se lee el espejo exacto de la posición: `N − 1 − p`. |
| Cambios de contenido | Sonido en cola, reverso, toma, deshacer, rehacer, agarrar y soltar el disco: siempre un fundido cruzado entre voces (hasta 8 por capa). Una voz que ya se está apagando sigue con su fundido, así que con un cambio en cada bloque de 128 muestras no suenan más de 6 a la vez. Si llegan más cambios en el mismo bloque, se reutiliza la voz más baja, que es una que aún no ha sonado: el corte no se oye. |
| Mezcla | Nivel, silencio y panorama de igual potencia, con suavizado de un polo de 10 ms; la llegada al objetivo se decide muestra a muestra. |
| Filtro | SVF con integradores trapezoidales (Simper), paso bajo de Butterworth: −3,01 dB en el corte. El brazo va de 18 kHz a 150 Hz en escala exponencial y el corte se recalcula cada 32 muestras. En el extremo exterior, *bypass* transparente al bit, con fundido de entrada y salida. |
| Limitador | Estéreo, con 1 ms de anticipación: mínimo deslizante de la ganancia necesaria, recuperación de 80 ms y media móvil. Garantiza el techo de −0,3 dBFS; por debajo del codo (−0,48 dBFS) es transparente al bit. Encima, saturación suave de seguridad. |
| Metrónomo | Clics sintetizados una vez en tablas, en la muestra exacta del pulso; solo en directo (nunca se graban ni se exportan). Se suman **después** del limitador, con su saturación de seguridad y la misma latencia que la música: un clic no hace «bombear» la mezcla. |
| Cola | En marcha, un cambio de sonido entra en la muestra exacta del siguiente límite de compás, con la fase común. En pausa, al momento. Pausar aplica la cola y deshacer la cancela. |
| Disco | Mantener congela la cabeza de la capa; arrastrar la mueve (1 vuelta = 1 compás, hasta ±10⁶ vueltas) con un suavizado de 10 ms; soltar vuelve a la línea de tiempo con un fundido de 15 ms. Con el transporte parado, el disco también suena. La voz del disco pasa por un filtro de continua de 10 Hz: un disco quieto no suena (la cabeza congelada daría una continua que haría trabajar al limitador). El reposo, cargar y la sesión nueva sueltan el disco y esperan a que su voz calle. |
| Deshacer | 3 estados por capa más el actual. El PCM confirmado no cambia nunca: moverse por el historial no copia nada. |

### Fundidos y criterio de clics
El salto máximo entre muestras de un fundido de coseno alzado de N muestras, para un cambio de amplitud Δ, es π/2 · Δ / N. A 48 kHz:

| Fundido | Duración | Muestras | Salto máximo con Δ = 1 |
|---|---|---|---|
| Cambio de contenido | 10 ms | 480 | 0,0033 |
| Reproducir, pausar y parar | 10 ms | 480 | 0,0033 |
| Soltar el disco | 15 ms | 720 | 0,0022 |
| Junta de una toma | 10 ms | 480 | 0,0033 (0,0065 con Δ = 2, polaridad opuesta a fondo de escala) |

Todos quedan por debajo del margen de 0,01 que da el criterio de §5 («salto ≤ el de la propia señal + 0,01»). Las tablas se muestrean en el centro de cada muestra: el cambio empieza en su muestra exacta y la última muestra del fundido ya es el valor final.

## 3. Grabación
- **Alineación.** La entrada que llega en la muestra `f` se oyó y se tocó en `f − latencia` de la línea de tiempo. Esa latencia es la de ida y vuelta (la que se le indique al núcleo) más la anticipación del limitador. La muestra `k` de la toma es la entrada que llega `latencia` muestras después de que el transporte pase por `inicio + k`.
- **Dónde se escribe.** Donde la cabeza de lectura de la capa hará sonar esa muestra, también en reverso: «lo que oíste más lo que tocaste».
  - Si la capa va a otro tempo que su tempo nativo (sobregrabar algo grabado a otra velocidad), la entrada se remuestrea en flujo con Hermite.
  - Si hay que comprimir, va antes por un antialias de 4 polos. El retraso del antialias se compensa al escribir.
- **Junta.** La toma entra con un fundido de 10 ms. Al cerrarse, se graban 10 ms más, que se funden hacia fuera:
  - si la toma da la vuelta completa al bucle, ese final se cruza con el principio, y la junta no hace clic aunque la señal no sea periódica;
  - si se cierra antes, el sonido se apaga sin cortarse.
- **Duración del bucle de la sesión:** la de la capa más larga con contenido (o en cola).
  - **Primera toma libre** (sesión vacía): se cierra al pulsar o a los 60 s y fija esa duración. Con la opción activa, el tempo se ajusta a un número entero de compases dentro de 40–240, y la toma empieza en el pulso 0. Una toma de menos de 0,25 s se descarta.
  - **Toma libre con otras capas:** sigue la duración del bucle. Empieza al momento, se escribe alineada con la línea de tiempo y se cierra sola al completar la vuelta (o antes, al pulsar).
  - **Toma fija** de 1, 2 o 4 compases: empieza en el siguiente límite de compás, o tras una cuenta previa de al menos 4 pulsos que acaba en un límite de compás. Si se cierra antes, el resto queda en silencio.
  - **Cuenta previa con el transporte parado:** si estaba en pausa a mitad de compás, el transporte se coloca antes en el compás siguiente. Los 4 clics siguen el ritmo de la toma, que empieza un pulso después del último, y las capas vuelven a sonar en ese compás.
- **Sobregrabar** suma la toma a una copia de la capa. Si la toma es más larga, la capa crece hasta la duración de la toma con **lo que sonó durante la toma**: la capa leída desde su cabeza en el pulso en que empieza (también en reverso). Así la vuelta siguiente repite lo que se oyó, aunque la duración de la capa no divida la de la toma. Una capa de la biblioteca pasa a «grabación propia», y su sonido sigue en el deshacer.
- **Sonido en cola y toma en la misma capa.** Si la cola entra (en su compás) antes de que empiece la toma, sigue en cola y la toma se graba sobre ese sonido. Si la toma empieza antes (una toma libre empieza al momento), el sonido entra al empezar la toma.
- **Una toma en una capa vacía** suena tal como se ha tocado: la capa pierde el reverso.

## 4. Memoria
El núcleo cuenta los bytes de los búferes de PCM vivos sin contar dos veces el mismo: estados de deshacer y rehacer, cambios en cola y la toma en curso, más una parte fija (≈ 50 kB a 48 kHz). Si una edición no cabe en el presupuesto de §5 (220 MB), se olvida el deshacer más antiguo de la capa con más estados. Si ni así cabe, la toma se rechaza.

**Peor caso:** 4 capas de 60 s, cada una con el estado actual y 3 de deshacer, más una toma de 60 s en curso.

| Frecuencia | Una capa de 60 s | Historial (4 × 4) | Toma | **Total** | ¿Cabe en 220 MB? |
|---|---|---|---|---|---|
| 44,1 kHz | 10,58 MB | 169,34 MB | 10,58 MB | **179,93 MB** | Sí |
| 48 kHz | 11,52 MB | 184,32 MB | 11,52 MB | **195,84 MB** | Sí |
| 96 kHz | 23,04 MB | 368,64 MB | 23,04 MB | 391,68 MB | No: el presupuesto deja unos 4 estados de deshacer en total |

**Sesión típica** (4 capas de 2 compases a 90 BPM y 48 kHz): 1,02 MB por estado. Con el historial lleno, 16,4 MB, dentro de los 64 MB de §5.

**Nota.** La primera toma libre reserva sus 60 s al empezar (en el manejador del comando, no en el hilo de audio) y conserva esa capacidad mientras siga en el historial. El peor caso ya la cuenta.

**Cargar una sesión** (o empezar de cero). El deshacer y el rehacer de todas las capas se sueltan al recibir el comando. Si la salida estaba sonando, la sesión que llega espera al fundido y se cuenta en la memoria. El pico es el estado actual más la sesión nueva: con 8 capas de 60 s, 92,16 MB a 48 kHz, por debajo del peor caso (una carga no puede coincidir con una toma: está bloqueada). La copia que hace el hilo principal para leer el archivo es memoria suya, no del núcleo.

**Con una canción puesta** (§9), sus páginas cuentan desde que se pone hasta que deja de sonar: 25 MB el Preludio, que es la más larga de las incluidas, y 69 un archivo de 6 minutos. Mientras se graba no se ponen canciones, así que al ponerla no hay búfer de toma. Medido a 48 kHz, con 4 capas de 60 s y 3 pasos de deshacer cada una (184,4 MB, 12 pasos):

| Se pone | Pasos que se olvidan | Núcleo | Y si después se graba otra toma de 60 s |
|---|---|---|---|
| El Preludio | Ninguno | 209,7 MB | Uno |
| Un archivo de 6 minutos | 3 | 218,9 MB | Otro más |
| El mismo, en OGG, que pide más sitio para abrirse (§9.6) | 4 | 207,4 MB | Ninguno más |

Con una sesión típica no se pierde ninguno. El hilo principal sabe cuánto de esa memoria es solo deshacer (`historyBytes` en el estado) y puede pedir que se suelte lo más antiguo (`trim-history`) para que quepa un archivo.

**Copias de la sesión** (guardar, autoguardar y exportar). El worklet reserva la copia al pedirla, en el manejador del mensaje; la llena por tramos en `process()` y la transfiere al hilo principal al terminar (§7). Es memoria transitoria y no cuenta en el presupuesto del núcleo: si contara, guardar con 4 capas de 60 s y el historial lleno a 48 kHz olvidaría un deshacer. Ocupa lo que el estado actual de la sesión (46,08 MB en el peor caso a 48 kHz) durante menos de un segundo. Durante una toma no se puede guardar ni exportar y el autoguardado espera, pero una copia empezada justo antes de grabar coincide con la reserva de la toma: el pico transitorio sería 195,84 + 46,08 = 241,92 MB, por encima de los 220 MB de §5 durante menos de un segundo. Queda como propuesta en el informe de la fase 2.

## 5. El hilo de audio no reserva memoria
- **Por convención y con lint.** En `audio/core/` y `audio/worklet/`, ningún método puede usar lo siguiente (todos pueden acabar llamados desde `process()`); solo se libran los constructores, los métodos del manejador que preparan memoria (`handle`, `snapshot`, `planTake`, `load`, `setSound`, `emptySession`), el calentamiento de la copia de la sesión al crear el worklet (`warmUp`) y, entre las funciones sueltas, las que no son `process*` ni `render*`:
  - `new`, literales de objeto o de array, cierres, plantillas ni `...`;
  - métodos que copian (`slice`, `subarray`…);
  - `throw`, `await` ni `console`.
  
  Lo que reserva (los búferes de una toma, los contenidos de una sesión cargada) se hace en `handle()`. Los avisos van en objetos ya reservados.
- **En ejecución.** El perfil de muestreo del heap de V8 registra 0 bytes reservados bajo `LoopCore.process` y `SessionCopy.pump` en un minuto simulado con todo en marcha: 4 capas con filtro y *varispeed*, metrónomo, una sobregrabación que se confirma, un cambio en cola que entra en un compás, el disco moviéndose a saltos y una copia de la sesión por tramos. Es la cifra del **régimen permanente**. En los caminos raros (primera toma con ajuste de tempo, cola aplicada al pausar, carga sonando, parar, cierre a los 60 s, toma demasiado corta, reposo) el perfil da unos KiB por pasada, por números empaquetados en `#commitTake` o tras alguna desoptimización: irrelevante para el audio.
  - En V8, un número con decimales que cruza una llamada no integrada se empaqueta en el heap. Por eso los valores por tramo (pulso, objetivo del disco, ganancias) se pasan en campos y no en argumentos.

## 6. Cifras medidas (fase 1)
| Medida | Valor | Cómo |
|---|---|---|
| Rendimiento | 230–243× tiempo real (3 ejecuciones) | 4 capas con *varispeed*, filtro, panorama y limitador; 60 s a 48 kHz en bloques de 128; Node 24 en el PC de Iván (`npm run test:bench`) |
| Memoria reservada por `process()` | 0 KiB en 60 s simulados (régimen permanente); unos KiB en los cambios raros | Perfil de muestreo del heap de V8 (`loop-core.memory.spec.ts`) |
| Deriva | 0 (±1 muestra tras 10 min a 97 BPM y 44,1 kHz) | `loop-core.playback.spec.ts` |
| Cola exacta | En la muestra `ceil(compás × 60 × fs / bpm)` | 48 kHz/90 BPM y 44,1 kHz/97 BPM |
| *Varispeed* | Al doble de tempo, el bucle dura la mitad ±1 muestra | 3 combinaciones de frecuencia y tempo |
| Filtro | −3 dB exactamente en el corte (error < 0,01 % entre 150 Hz y 15 kHz; el criterio es ±10 %) | Bisección de la respuesta en régimen permanente, a 44,1 y 48 kHz |
| Limitador | Pico de −0,34 dBFS con 4 capas a tope en fase (techo −0,3) | `limiter.spec.ts` y `loop-core.playback.spec.ts` |
| Tamaño | `LoopCore` minificado: 32,7 kB (presupuesto del worklet: 40 kB) | esbuild con `--minify`, como el worklet |

## 7. En el navegador (fase 2)

El núcleo corre en el AudioWorklet; alrededor, el motor del hilo principal (`audio/engine/`), que es el único que toca el `AudioContext`, el micrófono y los archivos.

### Arranque
- **Desbloqueo** (`unlock.ts`, en el bundle inicial: 1,8 kB). Una escucha nativa en fase de captura sobre el documento, registrada en `main.ts` antes de arrancar Angular. Con cada `click`, `pointerup`, `touchend` o `keydown` sobre `[data-audio-unlock]` (el instrumento y «Tocar») mientras el contexto no suena, y antes de cualquier `await`: `navigator.audioSession.type`, crear o reanudar el contexto y un búfer silencioso de una muestra. Repetirlo en cada evento del toque cubre los navegadores que no toman alguno como gesto (iOS con `pointerup`, por ejemplo): el audio cuenta como desbloqueado cuando el contexto suena de verdad, no al pedirlo. Sigue escuchando para reanudar tras una interrupción, salvo en reposo.
- **Motor** (`engine.ts`, 20,1 kB, con `import()`). Nunca crea el contexto: adopta el del desbloqueo. Carga el módulo con 5 s de espera («Reintentar» si no llega) y conecta el nodo: entrada mono (el micrófono, solo mientras graba o calibra) y salida estéreo. Los comandos de antes de que exista el nodo esperan en una cola.
- **Estados:** `idle`, `loading`, `ready`, `needs-gesture` («Toca el instrumento para activar el sonido»), `interrupted` («Toca para reanudar»), `standby` y `error` (con su código; los textos los pone la interfaz).
- **Un toque antes de la hidratación.** Si el JS principal ya estaba, el desbloqueo actúa en el gesto real. Si el toque llegó antes que el JS, Angular lo repite tras hidratar, ya fuera del gesto: el motor no crea un contexto sin gesto y la interfaz pide otro toque.

### Worklet
`processor.ts` (37,7 kB con el núcleo; presupuesto, 40 kB) valida cada mensaje, pasa la entrada y la salida a `LoopCore` y envía el estado como mucho 30 veces por segundo (el mismo objeto). La grabación de la calibración sale con su PCM transferido.

**Copia de la sesión por tramos** (`audio/core/session-copy.ts`). Guardar, autoguardar y exportar piden una copia de lo que suena. Hecha de golpe en el manejador del mensaje, paraba el hilo de audio entre 7 y 10 ms con 4 capas de 60 s a 48 kHz (en Node; más de tres bloques de 128 muestras, que duran 2,67 ms). Ahora el manejador toma la instantánea del núcleo (`LoopCore.snapshot()`: el contenido de cada capa, que no cambia nunca, y la mezcla de ese momento) y reserva los búferes; después, cada `process()` copia un tramo de hasta 32.768 muestras (256 por muestra del bloque) y, al terminar, la sesión sale con su PCM transferido. Las copias pedidas se hacen de una en una y en orden.
- Los tramos empiezan en 1024 muestras y crecen de 1024 en 1024, y el bucle de copia se calienta al crear el worklet: sin eso, en V8 los primeros tramos completos tardaban 1–2 ms, antes de que el JIT optimizara el bucle.
- El resultado es idéntico byte a byte a la copia de golpe en el momento de pedirla, aunque la sesión cambie mientras tanto (`session-copy.spec.ts`).
- La copia vive en el worklet y no en el núcleo: así no pesa en el worker de exportación, que también lleva `LoopCore`.

### Micrófono y latencia
- **Micrófono:** `getUserMedia` mono y sin procesar (sin cancelación de eco, supresión de ruido ni control de ganancia automáticos; si el navegador no acepta las restricciones, se pide sin ellas), solo al grabar o calibrar, con `play-and-record` en la sesión de audio. Se suelta al terminar o cancelar la toma, en reposo y con la pestaña oculta (que además cancela la toma y pausa). Si se cancela con la petición pendiente, la pista se para en cuanto llega.
- **Latencia automática:** `baseLatency + outputLatency` del contexto y la latencia de entrada de la pista.
- **Calibración:** con el transporte parado, el núcleo hace sonar 8 clics cada 0,5 s (después del volumen: suenan aunque la rueda esté a cero) y graba la entrada sin tocar. El hilo principal fecha cada ataque donde llega al 30 % del pico de su ventana, igual que el clic de referencia, y da la mediana si al menos 6 de los 8 coinciden (±1 ms). En los tests en Node la mide sin error con 0, 1, 480, 7000 y 23.000 muestras, con ruido (±1 muestra) y con dos clics perdidos. La latencia máxima medible es el intervalo entre clics (0,5 s).
- **Ajuste manual** de 0 a 500 ms. El modo y el valor se guardan en `localStorage`.
- **Medido en Chromium:** con un micrófono de retorno determinista (la salida retrasada 20 ms con un `DelayNode`), la toma queda alineada con los pulsos a 2 muestras (0,04 ms). **Riesgo:** con un retorno por `MediaStream` (como un micrófono de verdad), la latencia cambia en cada apertura de la pista: 20,7, 20,7, 21,3 y 12,0 ms en cuatro calibraciones seguidas. Como el micrófono se suelta tras cada toma, una toma puede quedar desplazada unos 9 ms respecto a la calibración. Se medirá en móviles reales (fase 4; §5 pide ±5 ms) y hay dos salidas propuestas en el informe de la fase 2.

### Archivos
- **`.torno`** (`audio/files/torno-format.ts`): firma `\x89TORNO\r\n`, versión (1), cabecera JSON en ASCII y PCM float32 LE. Se valida entero antes de devolver nada, también cada muestra (finitas y en ±16). Ida y vuelta idéntica byte a byte; 1000 archivos malformados rechazados con su código.
- **Remuestreo** al cargar una sesión de otra frecuencia: `decodeAudioData` de un `OfflineAudioContext` sobre un WAV en coma flotante con tres vueltas seguidas, quedándose con la del medio (sin junta). Es el remuestreador de calidad del navegador. Un `AudioBufferSourceNode` de otra frecuencia interpola linealmente en Chromium: un tono de 15 kHz bajaba 3,44 dB y dejaba imágenes a −15 dB.
- **WAV** de 24 bits (mezcla estéreo y pistas mono), escrito por tramos directamente en el archivo. La mezcla sale del mismo núcleo (`OfflineRenderer`), con 1–8 vueltas y fundido final opcional de 2 s, y desde la fase 12 se entrega en trozos (§9.7); las pistas, cada capa sola, sin panorama y sin silenciar, en un ZIP sin compresión.
- **Worker de exportación** (38,6 kB): se crea al arrancar el motor y se reutiliza, así exportar no hace ninguna petición de red.
- **Autoguardado** (IndexedDB): un `.torno` 1,5 s después de la última edición, nunca durante una toma; una sesión vacía lo borra. Al volver: «Recuperar la sesión anterior» o «Empezar de cero». La cuota llena se avisa.

### Cifras (fase 2)
| Medida | Valor | Cómo |
|---|---|---|
| Desbloqueo en el bundle inicial | 1,8 kB (límite 2 kB) | `scripts/check-bundles.mjs` |
| Worklet · motor · worker de exportación · worker de síntesis | 37,7 · 20,1 · 38,6 · 2,5 kB (límite 40 kB) | ídem |
| Copia de la sesión, 4 capas de 60 s a 48 kHz | De golpe, 7,4–9,7 ms en el manejador. Por tramos, 368 bloques (0,98 s): mediana 0,04–0,05 ms y peor bloque 0,09–0,32 ms, con el render de las 4 capas incluido | `npm run test:bench`, 3 ejecuciones en el PC de Iván (Node 24) |
| Alineación de una toma con latencia calibrada | 2 muestras (0,04 ms) en los cuatro pulsos | e2e `microphone.spec.ts`, retorno de 20 ms |
| Latencia del retorno por `MediaStream` en cuatro aperturas | 20,7 · 20,7 · 21,3 · 12,0 ms | calibración repetida en Chromium (fase 2) |
| Peticiones de red al grabar, guardar y exportar | 0 | e2e `files.spec.ts` |
| La mezcla exportada frente al render del núcleo | ≤ 1 LSB de 24 bits | e2e `files.spec.ts` |
| Remuestreo de 44,1 a 48 kHz, tono de 15 kHz a −6 dBFS | 0,00 dB; imágenes a 18,9 y 11,1 kHz: −87,8 y −105,4 dB (con la interpolación lineal de antes: −3,44 dB; −15,0 y −27,3 dB) | e2e `files.spec.ts` en Chromium (DFT de la vuelta, que es periódica) |

## 8. La colección y el *varispeed* rápido (fase 3)

### Síntesis (`audio/synth/`)
- **Piezas:** azar con semilla (mulberry32), osciladores PolyBLEP (sierra, pulso y triángulo integrado; seno por tabla de 8192 puntos con error < 10⁻⁷), ADSR y envolvente percusiva que acaban en 0 exacto, SVF con el corte modulable cada 16 muestras, FM de dos operadores, batería sintética (bombo con barrido, caja, charles de 6 cuadradas inarmónicas, palmas, aro, tom afinado y maraca), eco con realimentación amortiguada y saturación suave (Padé de tanh).
- **Sin junta:** todo se suma en un búfer circular del tamaño del bucle (las colas que pasan del final entran por el principio). Los efectos con memoria (eco, filtros continuos de las texturas) dan dos vueltas y se quedan con la segunda; los ciclos lentos dan un número entero de vueltas por bucle.
- **Nivel por papel** (RMS del bucle entero; manda el pico si pasaría de −1,05 dBFS): batería −16, bajo −17, acordes −19 y textura −23 dBFS. Las cuatro capas a tope suman unos −11 dBFS de RMS. Sin continua: se resta la media del bucle (en una señal periódica la deja en 0).
- **Determinismo:** la misma receta y la misma frecuencia dan los mismos bytes en el mismo motor de JavaScript (los hashes del test son los de V8). Otro motor (Safari) puede redondear `Math.sin` o `Math.exp` distinto en el último bit; no afecta a nada, porque el `.torno` guarda el PCM.
- **Tonalidad:** Re menor, 90 BPM, 2 compases. Progresión propia, un acorde cada dos pulsos: Rem9 · Si♭maj9 · Solm9 · La7sus4 → La7.

| Papel | Bucles | Cómo están hechos |
|---|---|---|
| BATERÍA | ALFAR · HORNO · ADOBE | *boom bap* con *swing* · medio tiempo pesado con palmas y redoble de toms afinados · percusión de manos con congas de madera (FM) |
| BAJO | RAÍZ · CINCA · SURCO | sub-bajo de seno con un poco de 2.º armónico · sierra pulsada con filtro resonante y saltos de octava · pulso estrecho con portamento, funk de semicorcheas |
| ACORDES | OLIVO · VEGA · ALMENDRO | piano eléctrico FM con acompañamiento sincopado · pad de sierras que se abre en cada acorde, con eco · arpegio de campanas FM 1:3,5 con eco |
| TEXTURA | CIERZO · ACEQUIA · BRASA | viento: ruido por dos pasos banda que barren y un silbido · gotas en la pentatónica con eco sobre un hilo de agua · zumbido grave en Re, chasquidos y siseo |

Cifras (48 kHz, PC de Iván, `npm run demo:sounds` y `node scripts/bench-synth.mjs`): picos de −1,1 a −14,1 dBFS; render de cada bucle en caliente entre 6 y 33 ms (en frío, hasta 43 ms), empaquetado con esbuild como el worker.

### Sin *aliasing* al acelerar (`audio/core/antialias.ts`)
- Leer un bucle `s` veces más deprisa lleva cada frecuencia `f` del PCM a `f·s`. Si `f·s` está entre `sr − 20 kHz` y `sr + 20 kHz`, su imagen cae en la banda audible. Eso solo puede pasar por encima de `s = (sr − 20 kHz)/(sr/2)`: 1,167 a 48 kHz (105 BPM para un bucle de 90) y 1,1 a 44,1 kHz.
- Por encima de ese umbral (+2 % de histéresis), la voz pasa el PCM, **en el sentido de lectura y antes de interpolar**, por un Chebyshev II de orden 10 con 68 dB de banda eliminada que empieza en `(sr − 20 kHz)/s`. Banda pasante plana hasta −1 dB en esa frecuencia / 1,45 (19,3 kHz a la salida).
- **Secciones TPT:** cada sección de 2.º orden es un SVF de topología preservada con salida de muesca. Con secciones en forma directa, girar el tempo cerca del umbral dejaba saltos de hasta 2× el de la propia señal (se rediseñan los coeficientes en cada cambio de tempo); con TPT, 1,02×.
- **Alineación:** el filtro retrasa los graves su retardo de grupo en continua (de 0,1 muestras del PCM al encenderse a 10,4 a 6×); la voz lee lo filtrado adelantado en ese retardo. A 240 BPM, un tono de 800 Hz sigue en fase con la línea de tiempo (error < 0,002).
- **Saltos de tempo:** el diseño sigue a la velocidad como mucho un 2 % por bloque de 128 muestras, con el retardo interpolado dentro del bloque. Rediseñado de golpe, un salto de 240 a 110 BPM dejaba un transitorio (0,191 frente a 0,144 de límite); a pasos, ninguno de los saltos probados pasa del criterio de §5.
- Encender o apagar el filtro es un fundido de 10 ms entre las dos lecturas. El disco no se filtra. Sin reservas en `process()`: 0,0 KiB en 60 s simulados con 10 s a 200–240 BPM.

| Medida | Resultado |
|---|---|
| Tono de 12 kHz a 240 BPM (sin filtro plegaría a 16 kHz / 12,1 kHz) | lo más alto, −68,7 dB (48 kHz) y −72,9 dB (44,1 kHz) |
| Control sin filtro (Hermite directa) | la imagen, por encima de −20 dB |
| Grabación de 60 BPM leída a 240 (4×), tono de 9 kHz | < −60 dB; uno de 1 kHz, ±0,5 dB |
| CPU del núcleo a 240 BPM, 4 capas | 65× tiempo real con bucles de 90 BPM; 36× en el peor caso (bucles de 40 BPM, 6×) |
| CPU a 97 BPM (criterio de §5, sin filtro) | 237× |

## 9. Las canciones (fase 12)

Una canción suena entera junto a las cuatro capas: una de las seis incluidas o un archivo del equipo. No es una quinta capa: va en estéreo, dura minutos y no se repite en bucle. El disco la congela y la arrastra, el brazo la filtra y el dial del tempo la mueve con los bucles.

### 9.1 La síntesis (`audio/synth/songs/`)

Seis canciones de uno a dos minutos (el Preludio, 2:12), por síntesis propia y deterministas. La lista, con el tempo y el tono de cada una, en `catalog.ts`; las fuentes de los clásicos, en `docs/FUENTES.md`.

**De la partitura al sonido:**
1. **Partitura** (`score.ts`): notas en pulsos, escritas en una notación corta. El lector comprueba que cada compás cuadra.
2. **Interpretación** (`performance.ts`): *swing*, peso de cada parte del compás, acordes que se abren, pedal, *rubato* que vuelve a la rejilla al acabar cada frase y final que se estira. Con azar de semilla fija y sin apartarse de la rejilla más de unas centésimas (28 ms de *rubato* como mucho, en los clásicos), para que se pueda tocar encima. La excepción es el final: todas menos RONDA estiran los últimos compases, y ahí un bucle se descuadraría.
3. **Instrumentos:** síntesis modal (`modal.ts`: piano de fieltro, arpa, guitarra de nailon, contrabajo, pizzicato, láminas, platillos), cuerda, coro y colchón con varias voces por nota (`ensemble.ts`), viento (`winds.ts`), piano eléctrico y sintetizadores (`electric.ts`), batería y escobillas (`percussion.ts`) y ambientes (`ambience.ts`).
4. **Mesa** (`render.ts` y `desk.ts`): cada pista pasa por su canal (ecualizador, compresor, saturación, coro, trémolo, volumen con curva, eco) y va a la mezcla y a una sala común, una reverberación de 16 líneas (`space.ts`).
5. **Acabado** (`mastering.ts`): ecualización, compresión, sonoridad fijada en LUFS (ITU-R BS.1770-4, en `core/loudness.ts`, comprobada con los casos de la EBU Tech 3341), saturación suave en las originales y limitador con anticipación que vigila el pico real, con el techo en −1,2 dBTP. El compresor de RONDA no escucha por debajo de 180 Hz: así, el bombo no agacha todo lo demás.

**El tempo y el tono van por parejas.** Los bucles de la colección están en Re menor a 90 BPM y, como en un disco, al cambiar el tempo cambia su tono: a 120 BPM suenan en Sol menor; a 101, en Mi menor; a 75,7, en Si menor, y a 67,5, en La menor. Cada canción está en ese tono o en su relativo mayor, con 2 cents de diferencia como mucho, así que ningún bucle suena desafinado encima. Los acordes son otra cosa: en las originales, entre el 87 y el 93 % de lo que suena está en el acorde del bucle; en los clásicos, que tienen su propia armonía, del 63 al 71 %, y en uno de cada tres pulsos hay un choque de semitono. Encima de ellos van mejor la batería y las texturas. Además, «Para Elisa» va en 3/8 y la Gymnopédie en 3/4: un bucle de 4/4 solo vuelve a coincidir con su primer tiempo cada 24 pulsos.

**Determinismo.** La misma canción a la misma frecuencia da los mismos bytes en la misma máquina. Entre sistemas puede cambiar el último bit: `Math.pow` sale de la biblioteca de C de cada uno. Por eso los tests no comparan bytes, sino una huella del nivel cada medio segundo, en milésimas de dB. Es la misma en Node con Windows, Node con Linux, Chromium y WebKit.

- **Por bloques.** La síntesis modal calcula todos los modos de una nota en bloques de 1024 muestras. Con la nota entera de una vez, la pista de piano del Preludio tardaba 19,5 s en WebKit; por bloques, 2,2 s, con los mismos bytes.
- **El ruido, a cualquier frecuencia.** El de las canciones (`hiss.ts`) pesa lo mismo a 24 que a 96 kHz. El de los bucles de la fase 3 (`drums.ts`) no se compensa: a 88,2 o 96 kHz, los platos y el aire quedan unos 3 dB más flojos que a 44,1 o 48.
- **Los renders enteros se prueban aparte** (`npm run test:songs`, archivos `*.render.spec.ts`), sin cobertura: con ella van unas seis veces más lentos.

### 9.2 El render, por orden de tiempo (`streamSong`)

Renderizar una canción entera antes de empezar suponía esperar de 3,7 a 8,5 s en un ordenador y de 19 a 46 con la CPU frenada ×4, como en un móvil modesto. Ahora todas las pistas avanzan a la vez, por trozos de unas 4096 muestras, y la canción sale por orden, en páginas de 1,37 s. Las notas no entran en orden exacto (los acordes se abren, la mano se adelanta), así que los instrumentos van medio segundo por delante de la mesa.

- **La sonoridad, sabida de antes.** El volumen final depende de la canción entera, que al empezar no existe. Cada partitura lleva apuntada la de su mezcla (`mixLufs`), y `test:songs` comprueba que sigue siendo verdad.
- **Los mismos bytes** que de una vez: los WAV que escuchó Iván y los que salen por páginas tienen el mismo SHA-256.
- **Cuándo empieza a sonar** (`leadProgress`, en `engine/song-deck.ts`): con 2 s hechos si el render va más deprisa que la música; si va más despacio, con la ventaja que haga falta para que no se quede corta, contando con el 70 % del ritmo que lleva.
- **Si aun así se queda corta,** la voz se apaga con un fundido 25 ms antes de llegar a lo que falta y vuelve en su sitio cuando hay un segundo por delante. No hay clic ni desfase.

### 9.3 La pista (`core/song.ts`, `song-voice.ts` y `song-track.ts`)

| Pieza | Cómo |
|---|---|
| Audio | Estéreo de 16 bits en páginas de 65 536 muestras (256 KiB), que llegan transferidas y en orden. Seis minutos a 48 kHz ocupan 69 MB, la mitad que en coma flotante |
| Posición | Sin reloj propio: guarda en qué pulso empieza y su posición sale siempre de `(pulso − inicio) × 60 × fs / bpm`. Por eso no se separa de los bucles: en diez minutos girando el tempo, ni una muestra |
| Lectura | A su velocidad cae en muestras enteras y sale tal cual, bit a bit. A otra, Hermite, y por encima de su velocidad, el mismo filtro contra el *aliasing* que las capas (§8) |
| Cambios | Ponerla, cambiarla, quitarla y soltar el disco son siempre una voz nueva que entra mientras la de antes se apaga (10 ms; 15 al soltar el disco) |
| Disco | Una vuelta son cuatro pulsos de la canción, a la velocidad que llevaba al agarrarlo: girar el tempo no la mueve. Al soltarlo sin bucles sonando, la línea de tiempo va a donde está la canción: sigue justo desde ahí. Con bucles sonando, se mueve de dos en dos compases (de uno en uno, si los bucles son de uno) hasta el sitio más cercano: sus acordes siguen cayendo con los de ellos |
| Brazo y volumen | Un filtro por canal y el mismo suavizado de 10 ms que las capas. Se suma a la mezcla antes del limitador |
| Final | Se para el transporte o, si hay bucles, siguen ellos, y la pantalla dice que ha terminado. Con REPETIR vuelve a entrar por el principio: en el compás siguiente o, si hay bucles, cuando den la vuelta (dos compases como mucho); si no tiene tempo, en cuanto acaba. Se recalcula cada vez que cambian los bucles. Parada en el final, «Reproducir» empieza por el principio |
| Durante una toma | No se pone, ni se cambia, ni se quita: rompería la toma, como el tempo |

**Al ponerla.** Con las capas vacías, el transporte toma su tempo y su primer compás es el pulso 0. Con bucles sonando, se adapta al tempo que hay y espera a que den la vuelta (dos compases como mucho): sus acordes empiezan con los de ellos.

### 9.4 El tempo de un archivo

Las incluidas traen su tempo y su compás. Un archivo no los tiene, y Torno no los adivina: va a su velocidad y el dial no lo toca.
- **MARCAR TEMPO** le da el de las pulsaciones sin cambiar cómo suena: desde ahí, el dial mueve la canción y los bucles a la vez.
- **MARCAR EL 1** hace que el pulso que se oía al pulsar sea principio de compás. Tampoco mueve la canción: mueve la línea de tiempo.
- **Un segundo «1», cuatro compases o más después, afina el tempo.** Las pulsaciones se quedan a un 1 o 2 % del de verdad, y en un minuto los bucles se irían más de medio segundo. Entre las dos marcas tiene que haber un número entero de compases: de ahí sale el tempo exacto.
- **La primera toma** sobre una canción con tempo se cierra en compases enteros, y manda la canción. Sobre una sin tempo es al revés: la canción toma el de la toma.

### 9.5 La platina (`engine/song-deck.ts`)

Prepara una canción a la vez. Las incluidas salen de una copia del worker de síntesis solo para ellas: para cancelar, se termina, y con él se va su memoria. El núcleo recibe las páginas que haya con `set-song` y el resto con `append-song`, mientras suena. Lo que se toca entretanto (volumen, brazo, repetir, reproducir o parar) vale también para la que viene, y durante una toma la que está lista espera a que acabe. Sin noticias del worker en 20 s, avisa.

### 9.6 Un archivo del equipo (`files/media/`, `files/song-parts.ts` y `engine/song-file.ts`)

Todo pasa en la página, con lo que ya está cargado: ni una petición de red (e2e).

1. **Cuánto dura, antes de decodificar.** Se leen solo las cabeceras (MP3, WAV, M4A y OGG), por ventanas de 64 KiB. Si pasa de 6 minutos o no es de un formato conocido, se dice sin haber gastado memoria.
2. **¿Cabe?** Lo que ocupará la canción, lo que pide el decodificador y lo que ya hay en el núcleo no pueden pasar de los 250 MB de pico de §5. Seis minutos cuentan 88 MB por partes (106 en OGG). Si no caben, se hace sitio: se va la canción que suena y, si no basta, el deshacer más antiguo. Pero solo si el navegador dice que conoce el formato (`canPlayType`): por un archivo que quizá no se pueda leer no se quita nada.
3. **Por partes de 15 s.** De una vez, seis minutos ocupan medio giga un momento en Chromium, que hace varias copias en coma flotante. Los cuatro formatos se parten en trozos que son, cada uno, un archivo que se decodifica solo. Cada parte empieza un segundo antes de donde toca, para que el decodificador llegue ya lanzado, y acaba 60 ms después. Se descuenta el relleno del codificador (`LAME` o `iTunSMPB` en MP3; `elst` o `iTunSMPB` en M4A).
   - **Entra lo mismo que daría el navegador con el archivo entero.** En un MP3 con otro pegado detrás, la etiqueta del primero no vale para los dos: si no casa con el tamaño del archivo (con 1/16 de margen), se cuentan los cuadros. En un M4A recortado sin recodificar, entra solo el trozo que dice su lista de montaje (`elst`). Con una diferencia, en los MP3 de Logic Pro e iTunes: Chrome quita lo que mete el codificador, pero no las 529 muestras que tarda el decodificador. Torno quita las dos. En uno de Logic Pro, la primera nota empieza así en el segundo 1,999, y no en el 2,011.
   - **Un OGG solo se puede cortar entre dos páginas,** que no caen donde se pide. Una parte son sus cabeceras y unas páginas seguidas, con el número, la cuenta de muestras y la suma de control puestos de nuevo. En Vorbis va delante el último paquete de la página anterior, porque uno solo no suena. Esa parte se decodifica a la frecuencia del archivo, se recorta en las muestras justas (la cuenta de cada página dice cuáles son) y, si el contexto va a otra, lo recortado se remuestrea como un WAV.
4. **La junta se comprueba siempre, y solo en los graves.** En 1024 muestras, las dos partes tienen que decir lo mismo por debajo de 1,5 kHz (dos medias móviles seguidas; la diferencia, ≤ 10⁻³ de toda la energía). Si casan, se funden. Si no, se descarta lo hecho y se decodifica el archivo entero.
   - **Por qué no los agudos:** muchos AAC no los guardan. Dicen cuánto ruido hay, y el decodificador se lo inventa cada vez, así que dos partes nunca dicen lo mismo. Lo hacen el codificador de ffmpeg y, con menos de 64 kbit/s por canal, el de Fraunhofer. En 19 M4A de los dos, con más de 550 juntas de prueba en cada uno, la diferencia llega a 0,3 si se compara todo, y a 4 × 10⁻⁶ en los graves. A 48 kHz, un desfase de dos muestras no pasa en 99 de cada 100 juntas; uno de cuatro, en ninguna.
   - **Un cuadro estropeado no lo impide.** El navegador se lo salta, y lo que va detrás llega antes. Por lo que dura la parte se sabe cuántos le faltan, y la junta con la siguiente se busca hasta tantos cuadros más allá: va donde mejor casa. La canción queda como si se hubiera decodificado entera: sin ese cuadro, que son 26 ms en un MP3 de 44,1 kHz. En un OGG no se busca: lo que falta ahí son páginas enteras, y se decodifica entero.
   - **Cuándo está dañado:** si una parte llega cortada, o si a una le faltan cuadros y ni así casa con la siguiente. Chrome, con un M4A, se para en lo que no entiende y no dice nada. Se decodifica entonces entero, si cabe sin quitar nada de lo que hay (suena hasta donde llegue el navegador), y si no cabe se dice que está dañado. Pero si falla la primera parte, no se sabe si es el archivo o que no se puede partir. Se abre entero, haciendo sitio si hace falta, y entra lo que el navegador entienda: de un M4A roto a los 0,5 s, medio segundo, en lugar de la canción que había.
5. **Entero, solo si cabe:** los que no se pueden partir (ALAC, HE-AAC, WAV comprimidos, el sonido de un vídeo en OGG) y los que por partes darían otra música: varios OGG seguidos, como los que graba una radio por internet, un OGG que empieza a mitad de una emisión o un M4A montado con varios tramos. Se cuentan tres copias en coma flotante y el propio archivo: en estéreo a 48 kHz caben unos tres minutos y medio. Si no cabe, se dice.
6. **Al volumen de las incluidas:** se mide su sonoridad y se lleva a −16 LUFS con una ganancia fija, sin subir más de 6 dB ni pasar de fondo de escala. Los picos que un MP3 saca por encima no se recortan: se guarda la canción entera algo más baja. Con 2 ms de fundido en los extremos.
7. **A ratos de 8 ms:** la página sigue atendiendo a los gestos.

Cada parte se remuestrea por su cuenta, así que empiezan en puntos en los que las muestras de todas caen en los mismos instantes. A la frecuencia del contexto, el resultado es el mismo que con el archivo entero (≤ 1,2 × 10⁻⁷ en MP3 y AAC, en Chrome y en Edge 159; muestra a muestra en OGG, con dos Vorbis de verdad, tres Opus codificados por Chromium 156 y otros siete con esos paquetes repartidos de otra forma en las páginas). A otra frecuencia, el OGG se queda a −144 dB. En los M4A de iTunes a otra frecuencia cambia solo la fase del remuestreo (de 2 × 10⁻³ a 1,4 × 10⁻²).

**Memoria de la página al abrir un archivo de 6 minutos** (Chromium sin ventana, build de producción, a 48 kHz; lo que sube sobre unos 70 MB):

| Archivo | Entero | Por partes |
|---|---|---|
| WAV, 48 kHz | +533 MB | +147 MB |
| WAV, 44,1 kHz | — | +155 MB |
| MP3, 44,1 kHz | +452 MB | +126 MB |
| MP3, 48 kHz | +479 MB | +132 MB |
| OGG (Opus), 48 kHz | no cabe: se dice | +143 a +146 MB |

Se abre en 1,0–1,5 s, y el OGG, en 2,0–2,4 s. Con el PC ocupado, el navegador recoge la memoria más tarde, y se ha visto subir hasta +188 MB. Después, la página se queda en unos 86 MB más, de los que 69 son la canción en el núcleo. Si se pone otro archivo justo después, el peor momento es de unos 213 MB más que con la página vacía. Con la pantalla de un móvil emulado, lo mismo (+126 MB). Abrirlo no para la página: en 15 aperturas de archivos de seis minutos (MP3, M4A, OGG y dos WAV, en Chrome 159), ni una tarea de más de 50 ms. Con un móvil emulado y la CPU frenada ×4, en 11 de las 15 tampoco; en las otras cuatro, alguna suelta de 53 a 97 ms, y una de 143.

**El caso extremo:** cuatro capas de 60 s con 3 pasos de deshacer cada una, un archivo de 6 minutos y otro encima. La página ya parte de 201 MB más que vacía. El núcleo no pasa en ningún momento de los 219 MB, pero lo que va soltando el navegador tarda en recogerlo:

| Sobre la página vacía | Hasta que suena | Al autoguardarse, justo después (medio segundo) |
|---|---|---|
| El primer archivo: MP3 · WAV · OGG | +314 · +341 · +314 MB | +420 · +439 · +373 MB |
| Otro encima: MP3 · WAV · OGG | +339 · +362 · +332 MB | +405 · +403 · +404 MB |

Tarda unos 2 s en sonar (el OGG, 3). El pico del autoguardado no es de la canción: con esas mismas capas y sin ninguna, llega a +434 MB, y en la 1.2.1 ya llegaba a +436.

**Sin comprobar en este equipo:** Safari y Firefox. El WebKit de Playwright no tiene Web Audio en Windows. Ahí mandan la comprobación de las juntas, que en una música casi sin graves no ve un desfase, y el plan B del archivo entero.

**Un archivo roto, o hecho a mala idea, no puede parar la página:** lo que dicen sus cabeceras se compara con lo que mide antes de reservar nada. Un M4A de 1,5 kB que dice llevar 200 millones de paquetes se mira en 1 ms, sin reservar nada, y se le deja entero al navegador, que decide si lo entiende. Un OGG con más de 150 000 páginas se da por dañado: en seis minutos es una cada 2,4 ms, y lo corriente son de tres a cincuenta por segundo. Y uno lleno de marcas de página sueltas no se relee en cada una: con 3 MB así, tarda poco más de un segundo.

### 9.7 Las sesiones y la exportación

- **`.torno`:** una clave más en la cabecera, `song`, opcional. De una incluida, su id; de un archivo, el nombre (entero: hasta 255 letras, las que deja un disco) y la duración; de las dos, el volumen, el brazo, si se repite, el tempo y su sitio. El audio de un archivo no va dentro: es de otros y las sesiones se comparten. La versión sigue siendo la 1: sin canción sale el mismo archivo de siempre, byte a byte, y los de la 1.1 y la 1.2 se abren igual (`torno-format.spec.ts` los reconstruye con el SHA-256 de los originales).
- **Al abrir una sesión sin su archivo,** se pide. Si el que se elige dura lo mismo (±0,5 s), vuelve a su sitio con sus ajustes; si no, se avisa y entra como una canción nueva.
- **Autoguardado:** el archivo original va también en IndexedDB, en la misma transacción que la sesión, y solo se escribe cuando cambia. Ocupa como mucho la mitad del sitio libre; si no cabe, la sesión se guarda sin él y se avisa una vez. Chrome no dice cuánto sitio queda (da una cifra fija: lo usado más 10 GB, por privacidad), así que ahí quien decide es la escritura, que falla si no cabe; con ese archivo no se vuelve a intentar. Si hay sitio para un archivo y no para dos, primero se borra el de antes. Durante una toma no se puede recuperar la sesión de antes: se avisa, y se queda guardada hasta que se conteste. «Borrar autoguardado» lo borra con lo demás.
- **Exportar la mezcla con la canción:** ella entera, de principio a fin, con los bucles encima, y 20 ms de fundido al cortar si no se pide el largo. Como mucho 8 minutos: solo se pasa una canción muy larga con el tempo muy por debajo del suyo. En las pistas sueltas no va.
- **La mezcla sale por trozos** de 6 MB (22 s a 48 kHz), y cada uno pasa a un `Blob` según llega: el navegador los guarda fuera de la página. Antes se escribía entera en el worker y se copiaba entera al terminar, y un archivo de seis minutos subía la página 241 MB; ahora, 86 (§9.8).

### 9.8 Cifras

Con el build de producción, a 48 kHz, en un AMD Ryzen 7 5700G con poco más en marcha.

**Del toque al sonido.** En la web, CANDIL arranca 0,22 s después del toque y se oye a los 0,32; está entera a los 5,1 s, mientras ya suena. La primera vez solo se piden archivos propios (`/worker-*.js`); después, nada. El render de cada una, en un worker de Chromium 156 y de WebKit 27.2, y con la CPU de Chromium frenada ×4 (en el hilo de la página, porque el freno no llega a los workers):

| Canción | Puede sonar: Chromium · WebKit | Entera: Chromium · WebKit | ×4: puede sonar | ×4: entera |
|---|---|---|---|---|
| CANDIL (1:54) | 0,15 · 0,33 s | 5,1 · 7,5 s | 0,68 s | 24,9 s |
| RONDA (1:40) | 0,18 · 0,25 s | 6,9 · 8,3 s | 0,77 s | 33,8 s |
| RIBERA (1:52) | 0,16 · 0,17 s | 6,3 · 5,6 s | 0,54 s | 23,1 s |
| Preludio (2:12) | 0,14 · 0,16 s | 8,7 · 8,4 s | 0,58 s | 51,5 s |
| Para Elisa (1:44) | 0,08 · 0,11 s | 6,4 · 4,7 s | 0,40 s | 22,9 s |
| Gymnopédie (1:39) | 0,08 · 0,13 s | 3,4 · 3,1 s | 0,32 s | 19,0 s |

Incluso frenada ×4, todas van más del doble de deprisa que la música.

**CPU del núcleo** (Node 24, `npm run test:bench`, tres ejecuciones):

| Qué suena | Veces el tiempo real |
|---|---|
| 4 capas a 97 BPM, con filtro y panorama | 204–233× |
| Lo mismo y una canción, también con filtro | 168–182× (criterio: ≥ 100×) |
| 4 capas a 240 BPM y una canción a 8 veces su velocidad (el peor caso) | 31–33× |

**Memoria:**

| Qué | Cuánto |
|---|---|
| Una canción en el núcleo (16 bits, estéreo) | De 19,0 MB (la Gymnopédie) a 25,3 (el Preludio); 69,1 un archivo de 6 minutos |
| Lo que tiene vivo el render, por orden de tiempo | De 37 a 101 MB según la canción (de una vez, el pico era de 162 a 243) |
| Abrir un archivo de 6 minutos | §9.6 |

Exportar la mezcla, en Chromium sin ventana: lo que sube la página y lo que sube el navegador entero, que además guarda el WAV hasta que se descarga.

| Qué se exporta | WAV | Tarda | La página | Todo el navegador |
|---|---|---|---|---|
| Cuatro bucles, 1 vuelta | 2 MB | 0,2 s | +16 MB | +20 MB |
| Cuatro bucles, 8 vueltas | 12 MB | 0,3 s | +28 MB | +43 MB |
| El Preludio con cuatro bucles | 28 MB | 1,9 s | +33 MB (antes, +61) | +59 MB (antes, +91) |
| Un archivo de 6 minutos con cuatro bucles | 104 MB | 4,5 s | +86 MB (antes, +241) | +181 MB (antes, +246) |
| El mismo, estirado a 8 minutos, el tope | 138 MB | 5,2 s | +125 MB (antes, +320) | +255 MB (antes, +446) |
| Cuatro capas de 60 s, 8 vueltas, sin canción | 138 MB | 2,5 s | +64 MB (antes, +232) | +166 MB (antes, +234) |

Con la pantalla de un móvil emulada, lo mismo: +38 MB el Preludio y +82 el archivo.

**Código, minificado:** 89,1 kB las canciones, en su propio trozo del worker de síntesis, que se descarga al poner la primera o, después de tocar, con la copia para usar Torno sin conexión (límite, 100). El worklet, 59,4 kB; el worker de exportación, 59,9; el motor, 55,8, y el worker de síntesis, 19,0 (límite de cada uno, 60). En el JS inicial no hay nada de la canción salvo el botón: 329,1 kB en la portada. **El núcleo llena casi todo su límite:** lo siguiente que se le añada tendrá que quitarle algo, o subir el límite con su motivo.
