import { createBankAccountForUser, removeBankAccountById } from "../../database";
import { bankAccountError } from "../../validators";

const Mutation = {
  createBankAccount: (obj: any, args: any, ctx: any) => {
    const error = bankAccountError(args);
    if (error) throw new Error(error);
    return createBankAccountForUser(ctx.user.id, args);
  },
  deleteBankAccount: (obj: any, args: any, ctx: any) => {
    removeBankAccountById(args.id);
    return true;
  },
};

export default Mutation;
