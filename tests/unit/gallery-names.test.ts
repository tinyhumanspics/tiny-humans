import { describe, expect, test } from "vitest";
import { clientFolderName, numberedName, safeFolderName, welcomeName } from "@/lib/gallery/names";

describe("client folder names (owner, Dec 3: always Baby <name> or the parent's full name)", () => {
  test("Baby + the baby's name", () => {
    expect(clientFolderName({ babyNames: ["Mateo"], parentName: "Maria Lopez" })).toBe("Baby Mateo");
    expect(clientFolderName({ babyNames: ["  david  alejandro "], parentName: "Ana Ruiz" })).toBe("Baby David Alejandro");
  });

  test("twins and triplets: Baby Mia & Leo", () => {
    expect(clientFolderName({ babyNames: ["Mia", "Leo"], parentName: "Ana Ruiz" })).toBe("Baby Mia & Leo");
    expect(clientFolderName({ babyNames: ["Mia", "Leo", "Sol"], parentName: "Ana Ruiz" })).toBe("Baby Mia, Leo & Sol");
    expect(clientFolderName({ babyNames: ["Mia", null, ""], parentName: "Ana Ruiz" })).toBe("Baby Mia");
  });

  test("no baby name yet: the parent's full name", () => {
    expect(clientFolderName({ babyNames: [null], parentName: "Maria Lopez" })).toBe("Maria Lopez");
    expect(clientFolderName({ babyNames: [], parentName: "  maria  de la cruz " })).toBe("Maria De La Cruz");
  });

  test("names OneDrive refuses are cleaned", () => {
    expect(safeFolderName('Baby "Jo"*: <x>?/\\|')).toBe("Baby Jo x");
    expect(safeFolderName("Baby Mateo...  ")).toBe("Baby Mateo");
    expect(safeFolderName("  ")).toBe("New family");
    expect(safeFolderName("x".repeat(150))).toHaveLength(100);
  });

  test("a taken name gets a number", () => {
    expect(numberedName("Baby Mateo", 1)).toBe("Baby Mateo");
    expect(numberedName("Baby Mateo", 2)).toBe("Baby Mateo 2");
  });
});

describe("who the gallery welcomes (owner, Dec 13: Tiny Life at Home is a family video, so never the baby's name)", () => {
  const b = { babyName: null, familyName: null, parentName: "ana Lopez", familyVideo: true };
  const name = (over: Partial<Parameters<typeof welcomeName>[0]>) => welcomeName({ ...b, ...over });

  test("the other bundles: the baby, or the parent's family when there's no baby name", () => {
    expect(name({ babyName: " Mateo ", familyVideo: false })).toEqual({ name: "Mateo", family: false });
    expect(name({ familyVideo: false })).toEqual({ name: "Ana", family: true });
  });

  test("Tiny Life at Home: the family name they typed, even with a baby name", () => {
    expect(name({ babyName: "Luna", familyName: "the Morales family" })).toEqual({ name: "The Morales Family", family: false });
    expect(name({ familyName: "Familia Morales" })).toEqual({ name: "Familia Morales", family: false });
    expect(name({ familyName: "Los Morales" })).toEqual({ name: "Los Morales", family: false });
    expect(name({ familyName: "Morales" })).toEqual({ name: "Morales", family: true });
  });

  test("nothing typed, or a title for the movie: the parent's first name", () => {
    expect(name({ babyName: "Luna" })).toEqual({ name: "Ana", family: true });
    expect(name({ familyName: "Our first week at home" })).toEqual({ name: "Ana", family: true });
  });
});
