import { describe, expect, it, beforeEach } from "vitest";
import { createBankAccountForUser, createUser, findActiveBankAccount, seedDatabase } from "./database";
import { bankAccountError } from "./validators";

describe("bank account rules", () => {
  const valid = {
    bankName: "First Bank",
    accountNumber: "123456789",
    routingNumber: "987654321",
  };

  beforeEach(() => {
    seedDatabase();
  });

  it("accepts the form's length and digit rules", () => {
    expect(bankAccountError(valid)).toBeNull();
  });

  it("rejects an empty name, a short account number and a routing number with a space", () => {
    expect(bankAccountError({ ...valid, bankName: "" })).toMatch(/bank name/);
    expect(bankAccountError({ ...valid, accountNumber: "1" })).toMatch(/account number/);
    expect(bankAccountError({ ...valid, routingNumber: "12345 789" })).toMatch(/routing number/);
  });

  it("returns the account the user already linked instead of a second copy", () => {
    const user = createUser({
      firstName: "Lin",
      lastName: "Us",
      username: `lin-${Date.now()}`,
      password: "secret",
    });

    const first = createBankAccountForUser(user.id, valid);
    const again = createBankAccountForUser(user.id, valid);

    expect(again.id).toBe(first.id);
    expect(findActiveBankAccount(user.id, valid)?.id).toBe(first.id);
  });
});
