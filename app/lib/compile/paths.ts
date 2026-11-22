/**
 * Where things live in the compiler's virtual file system. The toolchain keeps the layout of the
 * avr-gcc it was configured as (prefix /opt/avr), so cc1plus and ld find their headers, libraries
 * and linker scripts in their usual places.
 */
export const PREFIX = '/opt/avr';
export const GCC_LIB = `${PREFIX}/lib/gcc/avr/7.3.0`;
export const AVR_LIB = `${PREFIX}/avr/lib`;
export const ARDUINO = '/arduino';
export const CORE_INCLUDE = `${ARDUINO}/cores/arduino`;
export const VARIANT_INCLUDE = `${ARDUINO}/variants/standard`;
/** Arduino's core, precompiled with the same flags as the demos. */
export const CORE_ARCHIVE = `${ARDUINO}/build/core/core.a`;
export const SKETCH_DIR = '/sketch';
