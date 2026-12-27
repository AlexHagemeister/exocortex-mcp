import { test } from "node:test";
import assert from "node:assert/strict";
import { slugify } from "../src/slug.js";

test("a short title is unchanged", () => {
  assert.equal(slugify("The form is late!"), "the-form-is-late");
  assert.equal(slugify("!!!"), "capture");
});

test("a long title ends on a whole word, with no trailing dash", () => {
  assert.equal(
    slugify("Request for the meeting room on the second floor, moved to next Tuesday"),
    "request-for-the-meeting-room-on-the-second-floor-moved-to"
  );
});

test("a word that ends exactly at the limit is kept", () => {
  const title = "a".repeat(29) + " " + "b".repeat(30);
  assert.equal(slugify(title + " more"), title.replace(" ", "-"));
  assert.equal(slugify(title + "more words"), "a".repeat(29));
});

test("a title with no usable break is cut at the limit", () => {
  assert.equal(slugify("x".repeat(80)), "x".repeat(60));
  assert.equal(slugify("the " + "x".repeat(80)).length, 60);
});
