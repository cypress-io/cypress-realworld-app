import * as React from "react";
import { addDays, format as formatDate, startOfDay } from "date-fns";
import TransactionDateRangeFilter from "./TransactionDateRangeFilter";
import { endOfDayUTC, localDateToUTCISOString } from "../utils/transactionUtils";

describe("Transaction Date Range Filter", () => {
  it("should default to ALL", () => {
    const filterDateRangeSpy = cy.spy();
    const resetDateRangeSpy = cy.spy();

    cy.mount(
      <TransactionDateRangeFilter
        filterDateRange={filterDateRangeSpy}
        dateRangeFilters={{}}
        resetDateRange={resetDateRangeSpy}
      />
    );
    cy.get("[data-test='transaction-list-filter-date-range-button']").should("contain", "ALL");
  });

  it("should render a defined date range filter", () => {
    const filterDateRangeSpy = cy.spy();
    const resetDateRangeSpy = cy.spy();
    // Build the filter the way the app stores it, so the label is checked in every timezone
    const rangeStart = startOfDay(new Date(2018, 0, 1));
    const rangeEnd = startOfDay(new Date(2030, 11, 5));
    const dateRangeFilters = {
      dateRangeStart: localDateToUTCISOString(rangeStart),
      dateRangeEnd: localDateToUTCISOString(rangeEnd),
    };

    cy.mount(
      <TransactionDateRangeFilter
        filterDateRange={filterDateRangeSpy}
        dateRangeFilters={dateRangeFilters}
        resetDateRange={resetDateRangeSpy}
      />
    );
    cy.get("[data-test='transaction-list-filter-date-range-button']")
      .should("contain", formatDate(rangeStart, "MMM, d yyyy"))
      .and("contain", formatDate(rangeEnd, "MMM, d yyyy"));
  });

  it("should set a date range filter", () => {
    const filterDateRangeSpy = cy.spy();
    const resetDateRangeSpy = cy.spy();
    const dateRangeStart = startOfDay(new Date(2014, 1, 1));
    const dateRangeEnd = endOfDayUTC(addDays(dateRangeStart, 1));

    cy.mount(
      <TransactionDateRangeFilter
        filterDateRange={filterDateRangeSpy}
        dateRangeFilters={{}}
        resetDateRange={resetDateRangeSpy}
      />
    );

    // @ts-ignore
    cy.pickDateRange(dateRangeStart, dateRangeEnd);
  });
});
