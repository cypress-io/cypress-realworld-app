const apiUrl = Cypress.expose("apiUrl");
const thirtyMinutes = 30 * 60 * 1000;
const oneMinute = 60 * 1000;

describe("Sign out after 30 minutes without activity", function () {
  beforeEach(function () {
    cy.task("db:seed");
    cy.intercept("POST", "/logout").as("logout");

    // Take control of the browser's timers before the app starts its idle timer
    cy.clock();

    cy.database("find", "users").as("user");
  });

  it("signs the user out, says why, and ends the session on the server", function () {
    cy.login(this.user.username, "s3cret");
    cy.location("pathname").should("equal", "/");

    cy.tick(thirtyMinutes - 1);
    cy.location("pathname").should("equal", "/");

    cy.tick(1);
    cy.wait("@logout");
    cy.location("pathname").should("equal", "/signin");
    cy.getBySel("signin-idle-message")
      .should("be.visible")
      .and("contain", "You were signed out after 30 minutes of inactivity.");

    // The server session is gone too
    cy.request({ url: `${apiUrl}/checkAuth`, failOnStatusCode: false })
      .its("status")
      .should("equal", 401);

    // The message goes away once the user signs in again
    cy.login(this.user.username, "s3cret");
    cy.location("pathname").should("equal", "/");
    cy.getBySel("signin-idle-message").should("not.exist");
  });

  it("restarts the 30 minutes whenever the user is active", function () {
    cy.login(this.user.username, "s3cret");
    cy.location("pathname").should("equal", "/");

    cy.tick(thirtyMinutes - oneMinute);
    cy.get("body").trigger("mousemove");

    cy.tick(thirtyMinutes - oneMinute);
    cy.get("body").type("{shift}");

    cy.tick(thirtyMinutes - oneMinute);
    cy.location("pathname").should("equal", "/");
    cy.get("@logout.all").should("have.length", 0);

    cy.tick(oneMinute);
    cy.wait("@logout");
    cy.location("pathname").should("equal", "/signin");
    cy.getBySel("signin-idle-message").should("be.visible");
  });

  it("keeps a user who chose 'remember me' signed in", function () {
    cy.login(this.user.username, "s3cret", { rememberUser: true });
    cy.location("pathname").should("equal", "/");

    cy.tick(thirtyMinutes * 4);
    cy.location("pathname").should("equal", "/");
    cy.get("@logout.all").should("have.length", 0);
    cy.request(`${apiUrl}/checkAuth`).its("body.user.id").should("equal", this.user.id);
  });
});
