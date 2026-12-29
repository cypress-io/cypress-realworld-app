import { RequestHandler } from "express";
import { body, check, oneOf, query, sanitizeQuery } from "express-validator";
import { isValid } from "shortid";
import {
  TransactionStatus,
  TransactionRequestStatus,
  DefaultPrivacyLevel,
  NotificationsType,
} from "../src/models";
import { includes } from "lodash/fp";

const TransactionStatusValues = Object.values(TransactionStatus);
const RequestStatusValues = Object.values(TransactionRequestStatus);
const DefaultPrivacyLevelValues = Object.values(DefaultPrivacyLevel);
const NotificationsTypeValues = Object.values(NotificationsType);

// Validators

const isShortId = (value: string) => isValid(value);

export const shortIdValidation = (key: string) => check(key).custom(isShortId);

export const searchValidation = query("q").exists();

// A profile save may change these and nothing else. `id` is assigned by the server;
// writing it from the body would detach the account from its data.
const USER_FIELDS = [
  "firstName",
  "lastName",
  "username",
  "password",
  "email",
  "phoneNumber",
  "balance",
  "avatar",
  "defaultPrivacyLevel",
];

export const userFieldsValidator: RequestHandler = (req, res, next) => {
  for (const key of Object.keys(req.body ?? {})) {
    if (!USER_FIELDS.includes(key)) {
      return res.status(422).json({ errors: [{ msg: "Invalid field" }] });
    }
  }
  next();
};

// The same shape the create-bank-account form states: a name of at least 5 characters,
// a 9-digit routing number and a 9-12 digit account number.
export function bankAccountError(account: {
  bankName?: unknown;
  accountNumber?: unknown;
  routingNumber?: unknown;
}): string | null {
  const bankName = typeof account.bankName === "string" ? account.bankName.trim() : "";
  const accountNumber = typeof account.accountNumber === "string" ? account.accountNumber.trim() : "";
  const routingNumber = typeof account.routingNumber === "string" ? account.routingNumber.trim() : "";
  if (bankName.length < 5) return "bank name must be at least 5 characters";
  if (!/^[0-9]{9,12}$/.test(accountNumber)) return "account number must be 9 to 12 digits";
  if (!/^[0-9]{9}$/.test(routingNumber)) return "routing number must be 9 digits";
  return null;
}

export const isBankAccountValidator = [
  body("bankName")
    .isString()
    .trim()
    .isLength({ min: 5 })
    .withMessage("bank name must be at least 5 characters"),
  body("accountNumber")
    .isString()
    .trim()
    .matches(/^[0-9]+$/)
    .withMessage("account number must be digits")
    .isLength({ min: 9, max: 12 })
    .withMessage("account number must be between 9 and 12 digits"),
  body("routingNumber")
    .isString()
    .trim()
    .matches(/^[0-9]+$/)
    .withMessage("routing number must be digits")
    .isLength({ min: 9, max: 9 })
    .withMessage("routing number must be 9 digits"),
];

// Registration requires a name, a username and a password of at least 4 characters.
// A profile save sends only what changed, so those stay optional there.
export const isUserValidator = [
  check("firstName").optional({ nullable: true }).isString().trim().notEmpty(),
  check("lastName").optional({ nullable: true }).isString().trim().notEmpty(),
  check("username").optional({ nullable: true }).isString().trim().notEmpty(),
  check("password").optional({ nullable: true }).isString().trim().isLength({ min: 4 }),
  check("email").optional({ nullable: true }).isString().trim().isEmail(),
  check("phoneNumber")
    .optional({ nullable: true })
    .isString()
    .trim()
    .matches(/^[0-9+\-() ]+$/)
    .withMessage("phone number is not valid"),
  check("balance").optional({ nullable: true }).isNumeric().trim(),
  check("avatar").optional({ nullable: true }).isURL().trim(),
  check("defaultPrivacyLevel")
    .optional({ nullable: true })
    .isIn(["public", "private", "contacts"]),
];

export const isSignupValidator = [
  check("firstName").isString().trim().notEmpty().withMessage("first name is required"),
  check("lastName").isString().trim().notEmpty().withMessage("last name is required"),
  check("username").isString().trim().notEmpty().withMessage("username is required"),
  check("password")
    .isString()
    .trim()
    .isLength({ min: 4 })
    .withMessage("password must be at least 4 characters"),
];

export const sanitizeTransactionStatus = sanitizeQuery("status").customSanitizer((value) => {
  /* istanbul ignore if*/
  if (includes(value, TransactionStatusValues)) {
    return value;
  }
  return;
});

// default request status to undefined if not provided
export const sanitizeRequestStatus = sanitizeQuery("requestStatus").customSanitizer((value) => {
  /* istanbul ignore if*/
  if (includes(value, RequestStatusValues)) {
    return value;
  }
  return;
});

export const isTransactionQSValidator = [
  query("status").isIn(TransactionStatusValues).optional().trim(),
  query("requestStatus").optional({ checkFalsy: true }).isIn(RequestStatusValues).trim(),
  query("receiverId").optional({ checkFalsy: true }).isString().trim(),
  query("senderId").optional({ checkFalsy: true }).isString().trim(),
  query("rangeStartTs").optional({ checkFalsy: true }).isString().trim(),
  query("rangeEndTs").optional({ checkFalsy: true }).isString().trim(),
  query("amountMax").optional({ checkFalsy: true }).isNumeric().trim(),
  query("amountMin").optional({ checkFalsy: true }).isNumeric().trim(),
];

export const isTransactionPayloadValidator = [
  body("transactionType").isIn(["payment", "request"]).trim(),
  body("privacyLevel").optional().isIn(DefaultPrivacyLevelValues).trim(),
  body("source").optional().isString().trim(),
  body("receiverId").isString().trim(),
  body("description").isString().trim(),
  body("amount").isNumeric().trim().toInt(),
];

export const isTransactionPatchValidator = [body("requestStatus").isIn(RequestStatusValues)];

export const isTransactionPublicQSValidator = [
  query("order").optional({ checkFalsy: true }).isIn(["default"]),
];

export const isCommentValidator = body("content").isString().trim();

export const isNotificationsBodyValidator = [
  body("items.*.type").isIn(NotificationsTypeValues).trim(),
  body("items.*.transactionId").custom(isShortId),
];

export const isNotificationPatchValidator = [body("isRead").isBoolean()];

export const isValidEntityValidator = [
  check("entity")
    .isIn([
      "users",
      "contacts",
      "bankaccounts",
      "notifications",
      "transactions",
      "likes",
      "comments",
      "banktransfers",
    ])
    .trim(),
];
