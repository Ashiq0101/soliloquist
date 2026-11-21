/**
 * CONSISTENCY CHECKER — Verifies that prices and timelines in the generated
 * conversation match the facts block passed in the prompt.
 *
 * Extracts all dollar amounts and delivery-day references from the text,
 * then checks that the final price and days figures match the agreed values.
 */

interface FactsToCheck {
  finalPrice: number;
  deliveryDays: number;
}

interface ConsistencyResult {
  passed: boolean;
  issues: string[];
  pricesFound: number[];
  daysFound: number[];
}

/** Extract all dollar amounts from text (e.g. $110, $97, 110 USD). */
function extractPrices(text: string): number[] {
  const matches = [
    ...text.matchAll(/\$\s*(\d{2,5})(?:\s*USD)?/gi),
    ...text.matchAll(/(\d{2,5})\s*USD/gi),
  ];
  return [...new Set(matches.map((m) => parseInt(m[1], 10)))].filter(
    (n) => n >= 10 && n <= 100000
  );
}

/** Extract all delivery-day references from text (e.g. "7 days", "5-day delivery"). */
function extractDays(text: string): number[] {
  const matches = [
    ...text.matchAll(/(\d{1,2})\s*(?:-\s*)?day[s]?/gi),
    ...text.matchAll(/deliver(?:y|ed)?\s+(?:in|within)\s+(\d{1,2})/gi),
  ];
  return [...new Set(matches.map((m) => parseInt(m[1], 10)))].filter(
    (n) => n >= 1 && n <= 60
  );
}

/**
 * Checks that the generated text is internally consistent with the facts block.
 * The final price and delivery days agreed in negotiation must appear in the Custom Offer
 * and Delivery sections.
 */
export function checkConsistency(
  text: string,
  facts: FactsToCheck
): ConsistencyResult {
  const pricesFound = extractPrices(text);
  const daysFound = extractDays(text);
  const issues: string[] = [];

  if (!pricesFound.includes(facts.finalPrice)) {
    issues.push(
      `Final price $${facts.finalPrice} not found in output. Found: $${pricesFound.join(", $")}`
    );
  }

  if (!daysFound.includes(facts.deliveryDays)) {
    issues.push(
      `Delivery days ${facts.deliveryDays} not found in output. Found: ${daysFound.join(", ")}`
    );
  }

  return {
    passed: issues.length === 0,
    issues,
    pricesFound,
    daysFound,
  };
}
