import { User } from "../../../src/models";
import { isMobile } from "../../support/utils";

const openSideNav = () => {
  if (isMobile()) {
    cy.getBySel("sidenav-toggle").click();
  }
};

describe("User Settings - profile photo", function () {
  beforeEach(function () {
    cy.task("db:seed");
    cy.intercept("POST", "/users/*/avatar").as("uploadAvatar");

    cy.database("find", "users").then((user: User) => {
      cy.wrap(user).as("user");
      cy.loginByXstate(user.username);
    });

    openSideNav();
    cy.getBySel("sidenav-user-settings").click();
  });

  // The native file input is hidden behind the "Choose photo" button, the usual way to
  // style one, so selecting a file on it directly needs { force: true }.
  it("uploads a photo from the file input, previews it and shows it in the side menu", function () {
    cy.getBySel("user-settings-avatar-save").should("be.disabled");

    cy.getBySel("user-settings-avatar-input").selectFile("cypress/fixtures/avatar.png", {
      force: true,
    });
    cy.getBySel("user-settings-avatar-preview")
      .find("img")
      .should("have.attr", "src")
      .and("match", /^blob:/);
    cy.getBySel("user-settings-avatar-preview")
      .find("img")
      .should("have.attr", "alt", "Preview of your new profile photo");

    cy.getBySel("user-settings-avatar-save").click();
    cy.wait("@uploadAvatar").its("response.statusCode").should("equal", 200);
    cy.getBySel("user-settings-avatar-saved").should("contain", "Your profile photo was saved.");

    cy.database("find", "users", { id: this.user.id })
      .its("avatar")
      .should("include", "/uploads/")
      .then((avatar) => {
        cy.getBySel("user-settings-avatar-preview").find("img").should("have.attr", "src", avatar);

        openSideNav();
        cy.getBySel("sidenav-user-avatar")
          .find("img")
          .should("have.attr", "src", avatar)
          .and(($img) => {
            // the uploaded photo is actually served, not just referenced
            expect(($img[0] as HTMLImageElement).naturalWidth).to.be.greaterThan(0);
          });
      });
  });

  it("uploads a photo dropped onto the drop zone", function () {
    cy.getBySel("user-settings-avatar-dropzone").selectFile("cypress/fixtures/avatar.png", {
      action: "drag-drop",
    });
    cy.getBySel("user-settings-avatar-preview")
      .find("img")
      .should("have.attr", "src")
      .and("match", /^blob:/);

    cy.getBySel("user-settings-avatar-save").click();
    cy.wait("@uploadAvatar").its("response.statusCode").should("equal", 200);

    openSideNav();
    cy.getBySel("sidenav-user-avatar")
      .find("img")
      .should("have.attr", "src")
      .and("include", "/uploads/");
  });

  it("explains when the file is not an image type we accept", function () {
    cy.getBySel("user-settings-avatar-input").selectFile(
      {
        contents: Cypress.Buffer.from("not a photo"),
        fileName: "notes.txt",
        mimeType: "text/plain",
      },
      { force: true }
    );

    cy.getBySel("user-settings-avatar-error")
      .should("have.attr", "role", "alert")
      .and("contain", "Choose a PNG, JPEG or WebP image.");
    cy.getBySel("user-settings-avatar-save").should("be.disabled");
  });

  it("explains when the file is larger than 1 MB", function () {
    cy.getBySel("user-settings-avatar-dropzone").selectFile(
      {
        contents: Cypress.Buffer.alloc(1024 * 1024 + 1),
        fileName: "huge.png",
        mimeType: "image/png",
      },
      { action: "drag-drop" }
    );

    cy.getBySel("user-settings-avatar-error")
      .should("have.attr", "role", "alert")
      .and("contain", "Choose an image smaller than 1 MB.");
    cy.getBySel("user-settings-avatar-save").should("be.disabled");
  });

  it("can be reached with a keyboard and is labelled for screen readers", function () {
    // "Choose photo" is a real button that opens the hidden native input
    cy.getBySel("user-settings-avatar-choose")
      .should("match", "button")
      .and("have.attr", "aria-describedby", "user-settings-avatar-hint")
      .and("contain", "Choose photo");
    cy.getBySel("user-settings-avatar-choose").focus();
    cy.getBySel("user-settings-avatar-choose").should("have.focus");
    cy.getBySel("user-settings-avatar-input").should("have.attr", "hidden");
    cy.get("#user-settings-avatar-hint").should("contain", "PNG, JPEG or WebP, up to 1 MB");
    cy.getBySel("user-settings-avatar-preview")
      .find("img")
      .should("have.attr", "alt", "Your current profile photo");
  });

  it("brings back the original avatar when the database is reset", function () {
    const originalAvatar = this.user.avatar;

    cy.getBySel("user-settings-avatar-input").selectFile("cypress/fixtures/avatar.png", {
      force: true,
    });
    cy.getBySel("user-settings-avatar-save").click();
    cy.wait("@uploadAvatar")
      .its("response.body.user.avatar")
      .then((uploadedAvatar) => {
        cy.task("db:seed");
        cy.database("find", "users", { id: this.user.id })
          .its("avatar")
          .should("equal", originalAvatar);

        // the uploaded file itself is removed too
        cy.request({ url: uploadedAvatar, failOnStatusCode: false })
          .its("status")
          .should("equal", 404);
      });
  });
});
