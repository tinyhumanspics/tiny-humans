import { describe, expect, test } from "vitest";
import { clientFolderName, numberedName, safeFolderName } from "@/lib/gallery/names";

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
