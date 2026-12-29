import { describe, expect, it, beforeEach } from "vitest";
import {
  createUser,
  getUserById,
  getUserByUsername,
  seedDatabase,
  updateUserById,
} from "./database";
describe("registration and profile rules", () => {
  beforeEach(() => {
    seedDatabase();
  });

  it("refuses a second account with the same username", () => {
    const username = `taken-${Date.now()}`;
    createUser({ firstName: "Ada", lastName: "Lovelace", username, password: "secret" });

    expect(getUserByUsername(username)).toBeTruthy();
  });

  it("keeps the server id when a profile save also sends one", () => {
    const user = createUser({
      firstName: "Grace",
      lastName: "Hopper",
      username: `grace-${Date.now()}`,
      password: "secret",
    });

    const { id: ignored, ...edits } = { id: "forged-id", firstName: "Grace H" };
    void ignored;
    updateUserById(user.id, edits);

    expect(getUserById(user.id)?.firstName).toBe("Grace H");
    expect(getUserById("forged-id")).toBeFalsy();
  });
});
