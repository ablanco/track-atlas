import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  InputGroup,
  InputGroupInput,
  InputGroupTextarea,
} from "@/components/ui/input-group";

function extractClassTokens(html: string, tag: string) {
  const match = html.match(new RegExp(`<${tag}[^>]*\\bclass="([^"]*)"`));
  assert.ok(match, `Expected <${tag}> with a class attribute in: ${html}`);
  return new Set(match[1].split(/\s+/).filter(Boolean));
}

test("InputGroup renders white light surface and dark surface while InputGroupInput and InputGroupTextarea remain transparent", () => {
  const inputGroupHtml = renderToStaticMarkup(
    <InputGroup>
      <InputGroupInput aria-label="Email" />
    </InputGroup>,
  );

  const groupClasses = extractClassTokens(inputGroupHtml, "div");
  assert.equal(groupClasses.has("bg-card"), true);
  assert.equal(groupClasses.has("dark:bg-input/30"), true);

  const inputClasses = extractClassTokens(inputGroupHtml, "input");
  assert.equal(inputClasses.has("bg-transparent"), true);
  assert.equal(inputClasses.has("dark:bg-transparent"), true);
  assert.equal(inputClasses.has("bg-card"), false);
  assert.equal(inputClasses.has("dark:bg-input/30"), false);

  const textareaGroupHtml = renderToStaticMarkup(
    <InputGroup>
      <InputGroupTextarea aria-label="Notes" />
    </InputGroup>,
  );

  const textareaGroupClasses = extractClassTokens(textareaGroupHtml, "div");
  assert.equal(textareaGroupClasses.has("bg-card"), true);
  assert.equal(textareaGroupClasses.has("dark:bg-input/30"), true);

  const textareaClasses = extractClassTokens(textareaGroupHtml, "textarea");
  assert.equal(textareaClasses.has("bg-transparent"), true);
  assert.equal(textareaClasses.has("dark:bg-transparent"), true);
  assert.equal(textareaClasses.has("bg-card"), false);
  assert.equal(textareaClasses.has("dark:bg-input/30"), false);
});
