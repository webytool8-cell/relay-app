import { describe, expect, it } from "vitest";
import { findPersonalInfo, textError } from "../src/lib/privacy";
import { parseChanges, parseRow } from "../src/lib/validate";
import { client, task } from "./helpers";

describe("privacy screening", () => {
  it.each([
    "Call 212-555-0199",
    "Call (212) 555-0199",
    "SSN 123-45-6789",
    "email someone@example.com",
    "DOB on file",
    "born 4/12/1980",
    "Case 123456789",
    "Visit 120 West 45th Street",
  ])("blocks %s", (text) => expect(findPersonalInfo(text)).not.toBeNull());
  it.each([
    "Submit CityFHEPS packet",
    "Collect 3 documents for court",
    "Workforce1 registration by 12/23",
    "Upload 2 pay stubs in MS Word",
    "Complete SNAP recertification 2027",
  ])("allows %s", (text) => expect(textError(text)).toBeNull());
});

describe("row validation", () => {
  it("drops fields that aren't in the model", () => {
    expect(parseRow("clients", { ...client(), dob: "x" })).toEqual(client());
  });
  it("accepts names, and data saved before names existed", () => {
    expect(parseRow("clients", client({ name: "Test Person" }))?.name).toBe("Test Person");
    expect(parseRow("clients", { ...client(), name: undefined })?.name).toBe("");
    expect(parseRow("clients", client({ name: "Test 212-555-0199" }))).toBeNull();
  });
  it("refuses malformed values", () => {
    expect(parseRow("tasks", { ...task(), dueDate: "2026-02-31" })).toBeNull();
    expect(parseRow("tasks", { ...task(), priority: "toString" })).toBeNull();
    expect(parseRow("tasks", { ...task(), updatedAt: "9999" })).toBeNull();
    expect(parseRow("tasks", { ...task(), description: "Call 212-555-0199" })).toBeNull();
  });
  it("reports refused rows and survives junk", () => {
    expect(parseChanges({ tasks: [task(), { id: "bad" }, null] }).rejected).toEqual(["bad", "?"]);
    expect(parseChanges(null).changes.tasks).toEqual([]);
  });
});
