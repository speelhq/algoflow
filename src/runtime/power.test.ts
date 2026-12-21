import { describe, expect, it } from "vitest";
import { floatPower } from "./power";

describe("floatPower (language.md, Semantics, Operators)", () => {
  it("gives the float nearest the exact power, where JavaScript's ** misses it", () => {
    // `float(Fraction(x) ** y)` in CPython gives each expected value.
    expect(floatPower(0.9, 4)).toBe(0.6561);
    expect(floatPower(1.1, 4)).toBe(1.4641000000000004);
    expect(floatPower(46.61, 1.5)).toBe(318.21353959409083);
    expect(floatPower(0.9999999999999999, -1)).toBe(1.0000000000000002);
  });

  it("takes the float with the even last bit when the exact power is a tie", () => {
    // 1.5 ** 34 lies halfway between 970739.7373664756 and the next float, ...757.
    expect(floatPower(1.5, 34)).toBe(970739.7373664756);
    expect(floatPower(3, 34)).toBe(16677181699666568);
  });

  it("raises a fractional exponent exactly when the power is a fraction, so a tie goes to even", () => {
    // 44100420001 is 210001 ** 2, so its power 1.5 is 210001 ** 3, halfway between two floats.
    expect(floatPower(44100420001, 1.5)).toBe(9261132300630000);
    expect(floatPower(43291876489, 1.5)).toBe(9007610865436764);
    expect(floatPower(2893401, 2.5)).toBe(14240379658908500);
    // 2 ** -1075 lies halfway between 0 and the least subnormal.
    expect(floatPower(2 ** -430, 2.5)).toBe(0);
    expect(floatPower(9, 0.5)).toBe(3);
    expect(floatPower(0.25, -1.5)).toBe(8);
  });

  it("keeps the nearest float for an exponent as large as a finite power allows", () => {
    // `Decimal` at 160 digits in CPython gives each expected value.
    expect(floatPower(1.0000000000000002, 3e18)).toBe(1.98719262165461e289);
    expect(floatPower(0.9999999999999999, -6e18)).toBe(1.987192621654831e289);
  });

  it("rounds a fractional exponent's power through exp and ln", () => {
    expect(floatPower(2, 0.5)).toBe(Math.SQRT2);
    expect(floatPower(1.0000000000000002, 4503599627370496)).toBe(Math.E);
    expect(floatPower(10, -5)).toBe(1e-5);
  });

  it("gives a subnormal below the normal range, zero below it, and Infinity above the largest float", () => {
    expect(floatPower(2, -1074)).toBe(5e-324);
    expect(floatPower(0.5, 1074)).toBe(5e-324);
    expect(floatPower(0.5, 1075)).toBe(0);
    expect(floatPower(2, 1023)).toBe(8.98846567431158e307);
    expect(floatPower(10, -320.3)).toBe(5.01e-321);
    expect(floatPower(10, 307.5)).toBe(3.1622776601683796e307);
    // CPython raises an OverflowError for these two (#28).
    expect(floatPower(10, 400)).toBe(Infinity);
    expect(floatPower(10, 400.5)).toBe(Infinity);
    expect(floatPower(10, -400.5)).toBe(0);
  });

  it("gives a negative base's integral power the sign of the exponent's parity", () => {
    expect(floatPower(-2.5, 3)).toBe(-15.625);
    expect(floatPower(-2.5, 4)).toBe(39.0625);
    expect(floatPower(-1.5, -3)).toBe(-0.2962962962962963);
  });

  it("keeps JavaScript's ** for a zero, a one, a zero exponent, and a value that isn't finite", () => {
    expect(floatPower(1, 1e300)).toBe(1);
    expect(floatPower(7.5, 0)).toBe(1);
    expect(floatPower(0, 2.5)).toBe(0);
    expect(Object.is(floatPower(-0, 3), -0)).toBe(true);
    expect(floatPower(Infinity, -1)).toBe(0);
    // CPython gives a complex number here (#28).
    expect(floatPower(-8, 1 / 3)).toBeNaN();
  });
});
