///<reference path="types.ts" />

import fs from "fs";
import path from "path";
import express from "express";
import { isEqual, pick } from "lodash/fp";

import {
  getAllUsers,
  createUser,
  updateUserById,
  getUserById,
  getUserByUsername,
  searchUsers,
  removeUserFromResults,
  uploadsDirectory,
} from "./database";
import { User } from "../src/models/user";
import { ensureAuthenticated, validateMiddleware } from "./helpers";
import {
  shortIdValidation,
  searchValidation,
  userFieldsValidator,
  isUserValidator,
  isSignupValidator,
} from "./validators";
import { backendPort } from "../src/utils/portUtils";
const router = express.Router();

// Profile photos: the browser checks these too, but the server has the final say
export const AVATAR_MAX_BYTES = 1024 * 1024; // 1 MB
const AVATAR_TYPES: Record<string, { extension: string; matches: (file: Buffer) => boolean }> = {
  "image/png": {
    extension: "png",
    matches: (file) => file.subarray(0, 4).toString("hex") === "89504e47",
  },
  "image/jpeg": {
    extension: "jpg",
    matches: (file) => file.subarray(0, 3).toString("hex") === "ffd8ff",
  },
  "image/webp": {
    extension: "webp",
    matches: (file) => file.subarray(8, 12).toString("ascii") === "WEBP",
  },
};

// Routes
router.get("/", ensureAuthenticated, (req, res) => {
  /* istanbul ignore next */
  const users = removeUserFromResults(req.user?.id!, getAllUsers());
  res.status(200).json({ results: users });
});

router.get("/search", ensureAuthenticated, validateMiddleware([searchValidation]), (req, res) => {
  const { q } = req.query;

  /* istanbul ignore next */
  const users = removeUserFromResults(req.user?.id!, searchUsers(q as string));

  res.status(200).json({ results: users });
});

router.post(
  "/",
  userFieldsValidator,
  validateMiddleware([...isSignupValidator, ...isUserValidator]),
  (req, res) => {
  const userDetails: User = req.body;

  if (getUserByUsername(userDetails.username)) {
    return res.status(422).json({ errors: [{ msg: "username is already taken" }] });
  }

  const user = createUser(userDetails);

  res.status(201);
  res.json({ user: user });
});

router.get(
  "/:userId",
  ensureAuthenticated,
  validateMiddleware([shortIdValidation("userId")]),
  (req, res) => {
    const { userId } = req.params;

    // Permission: account owner
    /* istanbul ignore next */
    if (!isEqual(userId, req.user?.id)) {
      return res.status(401).send({
        error: "Unauthorized",
      });
    }

    const user = getUserById(userId);

    res.status(200);
    res.json({ user });
  }
);

router.get("/profile/:username", (req, res) => {
  const { username } = req.params;

  const user = pick(["firstName", "lastName", "avatar"], getUserByUsername(username));

  res.status(200);
  res.json({ user });
});

router.patch(
  "/:userId",
  ensureAuthenticated,
  userFieldsValidator,
  validateMiddleware([shortIdValidation("userId"), ...isUserValidator]),
  (req, res) => {
    const { userId } = req.params;

    // The id in the URL is the account. A body `id` must not replace it.
    const { id: _ignored, ...edits } = req.body as User;

    updateUserById(userId, edits);

    res.sendStatus(204);
  }
);

//POST /users/:userId/avatar - body is the image file itself
router.post(
  "/:userId/avatar",
  ensureAuthenticated,
  validateMiddleware([shortIdValidation("userId")]),
  (req, res, next) => {
    // Permission: account owner
    if (!isEqual(req.params.userId, req.user?.id)) {
      return res.status(401).send({ error: "Unauthorized" });
    }
    next();
  },
  (req, res, next) => {
    express.raw({ type: "*/*", limit: AVATAR_MAX_BYTES })(req, res, (err?: any) => {
      if (err?.type === "entity.too.large") {
        return res.status(413).send({ error: "Choose an image smaller than 1 MB." });
      }
      next(err);
    });
  },
  (req, res) => {
    const { userId } = req.params;
    const avatarType = AVATAR_TYPES[req.headers["content-type"] as string];
    const file = req.body;

    if (!avatarType || !Buffer.isBuffer(file) || !avatarType.matches(file)) {
      return res.status(415).send({ error: "Choose a PNG, JPEG or WebP image." });
    }

    // Uploads live in a git-ignored folder; seeding the database empties it
    fs.mkdirSync(uploadsDirectory, { recursive: true });
    fs.readdirSync(uploadsDirectory)
      .filter((name) => name.startsWith(`${userId}-`))
      .forEach((name) => fs.unlinkSync(path.join(uploadsDirectory, name)));

    const fileName = `${userId}-${Date.now()}.${avatarType.extension}`;
    fs.writeFileSync(path.join(uploadsDirectory, fileName), file);

    const avatar = `http://localhost:${backendPort}/uploads/${fileName}`;
    updateUserById(userId, { avatar });

    res.status(200).json({ user: getUserById(userId) });
  }
);

export default router;
