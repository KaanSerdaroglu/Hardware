/*
 * Hardware Explorer: stands in for bootrom/mufplib.S and bootrom/mufplib-double.S, the RP2040
 * boot ROM's floating-point routines, which are licensed only for use on an RP2040 device and so
 * are left out of the ROM the simulator runs (see docs/simulation-differences.md).
 *
 * Every float and double entry point of the ROM's tables leads here: a breakpoint with code
 * 0xf1, which the simulator reports as "this program uses the ROM's floating-point routines".
 * The library's start and end markers mark this stub, so the ROM's data table stays complete.
 *
 * SPDX-License-Identifier: MIT
 */

.syntax unified
.cpu cortex-m0plus
.thumb

.section .text.missing_float, "ax"
.global mufp_lib_start, mufp_lib_end, mufp_lib_double_start, mufp_lib_double_end
.balign 2
mufp_lib_start:
mufp_lib_double_start:
.thumb_func
.global missing_float
missing_float:
    bkpt #0xf1
    b missing_float
mufp_lib_end:
mufp_lib_double_end:

.global mufp_dadd
.thumb_set mufp_dadd, missing_float
.global mufp_datan2
.thumb_set mufp_datan2, missing_float
.global mufp_dcmp_combined
.thumb_set mufp_dcmp_combined, missing_float
.global mufp_dcmp_fast
.thumb_set mufp_dcmp_fast, missing_float
.global mufp_dcmp_fast_flags
.thumb_set mufp_dcmp_fast_flags, missing_float
.global mufp_dcos
.thumb_set mufp_dcos, missing_float
.global mufp_ddiv
.thumb_set mufp_ddiv, missing_float
.global mufp_dexp
.thumb_set mufp_dexp, missing_float
.global mufp_dln
.thumb_set mufp_dln, missing_float
.global mufp_dmul
.thumb_set mufp_dmul, missing_float
.global mufp_double2fix
.thumb_set mufp_double2fix, missing_float
.global mufp_double2fix64
.thumb_set mufp_double2fix64, missing_float
.global mufp_double2float
.thumb_set mufp_double2float, missing_float
.global mufp_double2int
.thumb_set mufp_double2int, missing_float
.global mufp_double2int64
.thumb_set mufp_double2int64, missing_float
.global mufp_double2ufix
.thumb_set mufp_double2ufix, missing_float
.global mufp_double2ufix64
.thumb_set mufp_double2ufix64, missing_float
.global mufp_double2uint
.thumb_set mufp_double2uint, missing_float
.global mufp_double2uint64
.thumb_set mufp_double2uint64, missing_float
.global mufp_dsin
.thumb_set mufp_dsin, missing_float
.global mufp_dsincos
.thumb_set mufp_dsincos, missing_float
.global mufp_dsqrt
.thumb_set mufp_dsqrt, missing_float
.global mufp_dsub
.thumb_set mufp_dsub, missing_float
.global mufp_dtan
.thumb_set mufp_dtan, missing_float
.global mufp_fadd
.thumb_set mufp_fadd, missing_float
.global mufp_fatan2
.thumb_set mufp_fatan2, missing_float
.global mufp_fcmp_combined
.thumb_set mufp_fcmp_combined, missing_float
.global mufp_fcmp_fast
.thumb_set mufp_fcmp_fast, missing_float
.global mufp_fcmp_fast_flags
.thumb_set mufp_fcmp_fast_flags, missing_float
.global mufp_fcos
.thumb_set mufp_fcos, missing_float
.global mufp_fdiv
.thumb_set mufp_fdiv, missing_float
.global mufp_fexp
.thumb_set mufp_fexp, missing_float
.global mufp_fix2double
.thumb_set mufp_fix2double, missing_float
.global mufp_fix2float
.thumb_set mufp_fix2float, missing_float
.global mufp_fix642double
.thumb_set mufp_fix642double, missing_float
.global mufp_fix642float
.thumb_set mufp_fix642float, missing_float
.global mufp_fln
.thumb_set mufp_fln, missing_float
.global mufp_float2double
.thumb_set mufp_float2double, missing_float
.global mufp_float2fix
.thumb_set mufp_float2fix, missing_float
.global mufp_float2fix64
.thumb_set mufp_float2fix64, missing_float
.global mufp_float2int
.thumb_set mufp_float2int, missing_float
.global mufp_float2int64
.thumb_set mufp_float2int64, missing_float
.global mufp_float2ufix
.thumb_set mufp_float2ufix, missing_float
.global mufp_float2ufix64
.thumb_set mufp_float2ufix64, missing_float
.global mufp_float2uint
.thumb_set mufp_float2uint, missing_float
.global mufp_float2uint64
.thumb_set mufp_float2uint64, missing_float
.global mufp_fmul
.thumb_set mufp_fmul, missing_float
.global mufp_fsin
.thumb_set mufp_fsin, missing_float
.global mufp_fsincos
.thumb_set mufp_fsincos, missing_float
.global mufp_fsqrt
.thumb_set mufp_fsqrt, missing_float
.global mufp_fsub
.thumb_set mufp_fsub, missing_float
.global mufp_ftan
.thumb_set mufp_ftan, missing_float
.global mufp_int2double
.thumb_set mufp_int2double, missing_float
.global mufp_int2float
.thumb_set mufp_int2float, missing_float
.global mufp_int642double
.thumb_set mufp_int642double, missing_float
.global mufp_int642float
.thumb_set mufp_int642float, missing_float
.global mufp_ufix2double
.thumb_set mufp_ufix2double, missing_float
.global mufp_ufix2float
.thumb_set mufp_ufix2float, missing_float
.global mufp_ufix642double
.thumb_set mufp_ufix642double, missing_float
.global mufp_ufix642float
.thumb_set mufp_ufix642float, missing_float
.global mufp_uint2double
.thumb_set mufp_uint2double, missing_float
.global mufp_uint2float
.thumb_set mufp_uint2float, missing_float
.global mufp_uint642double
.thumb_set mufp_uint642double, missing_float
.global mufp_uint642float
.thumb_set mufp_uint642float, missing_float
