import { Machine, assign, interpret, State } from "xstate";
import { omit } from "lodash/fp";
import { httpClient } from "../utils/asyncUtils";
import { history } from "../utils/historyUtils";
import { User } from "../models";
import { backendPort } from "../utils/portUtils";

export interface AuthMachineSchema {
  states: {
    unauthorized: {};
    signup: {};
    loading: {};
    updating: {};
    logout: {};
    refreshing: {};
    google: {};
    authorized: {};
    auth0: {};
    cognito: {};
    okta: {};
  };
}

export type AuthMachineEvents =
  | { type: "LOGIN" }
  | { type: "LOGOUT" }
  | { type: "UPDATE" }
  | { type: "REFRESH" }
  | { type: "AUTH0" }
  | { type: "COGNITO" }
  | { type: "OKTA" }
  | { type: "GOOGLE" }
  | { type: "SIGNUP" }
  | { type: "IDLE_TIMEOUT" };

export interface AuthMachineContext {
  user?: User;
  message?: string;
  remember?: boolean;
  signedOutReason?: string;
}

// Sign people out after this long without activity, unless they chose "remember me".
// Plain browser timers, so tests can control them with cy.clock() and cy.tick().
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
export const IDLE_SIGNED_OUT_MESSAGE = "You were signed out after 30 minutes of inactivity.";
const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "scroll", "touchstart"];
// Shared by every open tab, so activity in any tab keeps the whole session signed in
export const LAST_ACTIVITY_KEY = "authLastActivity";

export const authMachine = Machine<AuthMachineContext, AuthMachineSchema, AuthMachineEvents>(
  {
    id: "authentication",
    initial: "unauthorized",
    context: {
      user: undefined,
      message: undefined,
      remember: undefined,
      signedOutReason: undefined,
    },
    states: {
      unauthorized: {
        entry: "resetUser",
        on: {
          LOGIN: "loading",
          SIGNUP: "signup",
          GOOGLE: "google",
          AUTH0: "auth0",
          OKTA: "okta",
          COGNITO: "cognito",
        },
      },
      signup: {
        invoke: {
          src: "performSignup",
          onDone: { target: "unauthorized", actions: "onSuccess" },
          onError: { target: "unauthorized", actions: "onError" },
        },
      },
      loading: {
        entry: "clearSignedOutReason",
        invoke: {
          src: "performLogin",
          onDone: { target: "authorized", actions: "onSuccess" },
          onError: { target: "unauthorized", actions: "onError" },
        },
      },
      updating: {
        invoke: {
          src: "updateProfile",
          onDone: { target: "refreshing" },
          onError: { target: "unauthorized", actions: "onError" },
        },
      },
      refreshing: {
        invoke: {
          src: "getUserProfile",
          onDone: { target: "authorized", actions: "setUserProfile" },
          onError: { target: "unauthorized", actions: "onError" },
        },
        on: {
          LOGOUT: "logout",
        },
      },
      google: {
        invoke: {
          src: "getGoogleUserProfile",
          onDone: { target: "authorized", actions: "setUserProfile" },
          onError: { target: "unauthorized", actions: "onError" },
        },
        on: {
          LOGOUT: "logout",
        },
      },
      logout: {
        invoke: {
          src: "performLogout",
          onDone: { target: "unauthorized" },
          onError: { target: "unauthorized", actions: "onError" },
        },
      },
      authorized: {
        entry: "redirectHomeAfterLogin",
        invoke: { src: "idleTimer" },
        on: {
          UPDATE: "updating",
          REFRESH: "refreshing",
          LOGOUT: "logout",
          IDLE_TIMEOUT: { target: "logout", actions: "setIdleSignedOutReason" },
        },
      },
      auth0: {
        invoke: {
          src: "getAuth0UserProfile",
          onDone: { target: "authorized", actions: "setUserProfile" },
          onError: { target: "unauthorized", actions: "onError" },
        },
        on: {
          LOGOUT: "logout",
        },
      },
      okta: {
        invoke: {
          src: "getOktaUserProfile",
          onDone: { target: "authorized", actions: "setUserProfile" },
          onError: { target: "unauthorized", actions: "onError" },
        },
        on: {
          LOGOUT: "logout",
        },
      },
      cognito: {
        invoke: {
          src: "getCognitoUserProfile",
          onDone: { target: "authorized", actions: "setUserProfile" },
          onError: { target: "unauthorized", actions: "onError" },
        },
        on: {
          LOGOUT: "logout",
        },
      },
    },
  },
  {
    services: {
      idleTimer: (ctx) => (send) => {
        // "Remember me" keeps people signed in for 30 days, so it skips the idle timer
        if (ctx.remember) {
          return;
        }

        let timer: ReturnType<typeof setTimeout>;
        let lastWritten = -Infinity;

        // Sign out only when no tab has been active for the whole timeout
        const schedule = () => {
          clearTimeout(timer);
          const stored = localStorage.getItem(LAST_ACTIVITY_KEY);
          const lastActivity = stored === null ? Date.now() : Number(stored);
          const remaining = IDLE_TIMEOUT_MS - (Date.now() - lastActivity);
          if (remaining <= 0) {
            send("IDLE_TIMEOUT");
          } else {
            timer = setTimeout(schedule, remaining);
          }
        };

        const onActivity = () => {
          const now = Date.now();
          // at most one write a second, however often the mouse moves
          if (now - lastWritten >= 1000) {
            lastWritten = now;
            localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
            schedule();
          }
        };

        // Another tab recorded activity
        const onStorage = (event: StorageEvent) => {
          if (event.key === LAST_ACTIVITY_KEY) schedule();
        };

        ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, onActivity, true));
        window.addEventListener("storage", onStorage);
        onActivity();

        return () => {
          clearTimeout(timer);
          ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, onActivity, true));
          window.removeEventListener("storage", onStorage);
        };
      },
      performSignup: async (ctx, event) => {
        const payload = omit("type", event);
        const resp = await httpClient.post(`http://localhost:${backendPort}/users`, payload);
        history.push("/signin");
        return resp.data;
      },
      performLogin: async (ctx, event) => {
        return await httpClient
          .post(`http://localhost:${backendPort}/login`, event)
          .then(({ data }) => {
            history.push("/");
            // @ts-ignore
            return { ...data, remember: Boolean(event.remember) };
          })
          .catch((error) => {
            throw new Error("Username or password is invalid");
          });
      },
      getOktaUserProfile: /* istanbul ignore next */ (ctx, event: any) => {
        // Map Okta User fields to our User Model
        const user = {
          id: event.user.sub,
          email: event.user.email,
          firstName: event.user.given_name,
          lastName: event.user.family_name,
          username: event.user.preferred_username,
        };

        // Set Access Token in Local Storage for API calls
        localStorage.setItem(process.env.VITE_AUTH_TOKEN_NAME!, event.token);

        return Promise.resolve({ user });
      },
      getUserProfile: async (ctx, event) => {
        const resp = await httpClient.get(`http://localhost:${backendPort}/checkAuth`);
        return resp.data;
      },
      getGoogleUserProfile: /* istanbul ignore next */ (ctx, event: any) => {
        // Map Google User fields to our User Model
        const user = {
          id: event.user.googleId,
          email: event.user.email,
          firstName: event.user.givenName,
          lastName: event.user.familyName,
          avatar: event.user.imageUrl,
        };

        // Set Google Access Token in Local Storage for API calls
        localStorage.setItem(process.env.VITE_AUTH_TOKEN_NAME!, event.token);

        return Promise.resolve({ user });
      },
      getAuth0UserProfile: /* istanbul ignore next */ (ctx, event: any) => {
        // Map Auth0 User fields to our User Model
        const user = {
          id: event.user.sub,
          email: event.user.email,
          firstName: event.user.nickname,
          avatar: event.user.picture,
        };

        // Set Auth0 Access Token in Local Storage for API calls
        localStorage.setItem(process.env.VITE_AUTH_TOKEN_NAME!, event.token);

        return Promise.resolve({ user });
      },
      updateProfile: async (ctx, event: any) => {
        const payload = omit("type", event);
        const resp = await httpClient.patch(
          `http://localhost:${backendPort}/users/${payload.id}`,
          payload
        );
        return resp.data;
      },
      performLogout: async (ctx, event) => {
        localStorage.removeItem("authState");
        return await httpClient.post(`http://localhost:${backendPort}/logout`);
      },
      getCognitoUserProfile: /* istanbul ignore next */ (ctx, event: any) => {
        // Map Cognito User fields to our User Model
        const ourUser = {
          id: event.userSub,
          email: event.email,
        };

        // Set Access Token in Local Storage for API calls
        localStorage.setItem(process.env.VITE_AUTH_TOKEN_NAME!, event.accessTokenJwtString);

        return Promise.resolve(ourUser);
      },
    },
    actions: {
      redirectHomeAfterLogin: async (ctx, event) => {
        if (history.location.pathname === "/signin") {
          /* istanbul ignore next */
          window.location.pathname = "/";
        }
      },
      resetUser: assign((ctx: any, event: any) => ({
        user: undefined,
        remember: undefined,
      })),
      setUserProfile: assign((ctx: any, event: any) => ({
        user: event.data.user,
        signedOutReason: undefined,
      })),
      onSuccess: assign((ctx: any, event: any) => ({
        user: event.data.user,
        remember: event.data.remember,
        message: undefined,
        signedOutReason: undefined,
      })),
      setIdleSignedOutReason: assign((ctx: any, event: any) => ({
        signedOutReason: IDLE_SIGNED_OUT_MESSAGE,
      })),
      clearSignedOutReason: assign((ctx: any, event: any) => ({
        signedOutReason: undefined,
      })),
      onError: assign((ctx: any, event: any) => ({
        message: event.data.message,
      })),
    },
  }
);

// @ts-ignore
const stateDefinition = JSON.parse(localStorage.getItem("authState"));

let resolvedState;
if (stateDefinition) {
  const previousState = State.create(stateDefinition);

  // @ts-ignore
  resolvedState = authMachine.resolveState(previousState);
}

export const authService = interpret(authMachine)
  .onTransition((state) => {
    if (state.changed) {
      localStorage.setItem("authState", JSON.stringify(state));
    }
  })
  .start(resolvedState);
