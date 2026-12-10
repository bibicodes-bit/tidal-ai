import { describe, expect, it } from "vitest";
import { describeMove } from "@/lib/services/research";

describe("describeMove", () => {
  it("states direction in words with an unsigned magnitude", () => {
    expect(describeMove(7.74)).toBe("rose 7.7%");
    expect(describeMove(-2.06)).toBe("fell 2.1%");
    expect(describeMove(4.144, 2)).toBe("rose 4.14%");
  });
  it("treats changes that round to zero as unchanged", () => {
    expect(describeMove(0.04)).toBe("was unchanged");
    expect(describeMove(-0.04)).toBe("was unchanged");
  });
});
