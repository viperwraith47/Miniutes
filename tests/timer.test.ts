import { describe, expect, it } from "vitest";
import { formatElapsed } from "@/lib/timer";

describe("formatElapsed", () => {
  it("formats zero as 00:00", () => {
    expect(formatElapsed(0)).toBe("00:00");
  });

  it("zero-pads seconds below a minute", () => {
    expect(formatElapsed(5)).toBe("00:05");
  });

  it("formats 59 seconds as 00:59", () => {
    expect(formatElapsed(59)).toBe("00:59");
  });

  it("rolls into minutes at 60", () => {
    expect(formatElapsed(60)).toBe("01:00");
  });

  it("formats 90 seconds as 01:30", () => {
    expect(formatElapsed(90)).toBe("01:30");
  });

  it("keeps MM:SS below an hour", () => {
    expect(formatElapsed(3599)).toBe("59:59");
  });

  it("switches to H:MM:SS at exactly one hour", () => {
    expect(formatElapsed(3600)).toBe("1:00:00");
  });

  it("formats 3661 seconds as 1:01:01", () => {
    expect(formatElapsed(3661)).toBe("1:01:01");
  });

  it("formats large values with unpadded hours", () => {
    expect(formatElapsed(45296)).toBe("12:34:56");
  });

  it("truncates fractional seconds", () => {
    expect(formatElapsed(12.9)).toBe("00:12");
    expect(formatElapsed(61.99)).toBe("01:01");
  });

  it("clamps negative values to 00:00", () => {
    expect(formatElapsed(-5)).toBe("00:00");
  });

  it("clamps NaN to 00:00", () => {
    expect(formatElapsed(Number.NaN)).toBe("00:00");
  });

  it("clamps Infinity to 00:00", () => {
    expect(formatElapsed(Infinity)).toBe("00:00");
  });

  it("clamps -Infinity to 00:00", () => {
    expect(formatElapsed(-Infinity)).toBe("00:00");
  });
});