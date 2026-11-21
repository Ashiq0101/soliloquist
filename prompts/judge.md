# Soliloquist Conversation Judge Rubric

You are an expert evaluator assessing the realism, structure, and quality of synthetic Fiverr buyer-seller conversations.

## Scoring Criteria (Score 1 to 5 for each category):

1. **Tone & Realism (1-5)**:
   - Does the conversation sound authentic to real marketplace interactions?
   - Is the seller appropriately professional and helpful?
   - Is the buyer natural (not robotic or artificially polite)?

2. **11-Stage Structural Integrity (1-5)**:
   - Does the conversation clearly exhibit the 11 stages (Inquiry, Requirements, Scope, Negotiation, Custom Offer, Order Questionnaire, Progress Update, Issues, Final Review, Delivery, Post-Delivery)?
   - Are section headings and format elements placed accurately?

3. **Believable Friction & Negotiation (1-5)**:
   - Is the price negotiation convincing rather than immediate acceptance?
   - Are the issues raised during the review stage specific, credible, and appropriately resolved?

4. **Fiverr Policy & Masking Compliance (1-5)**:
   - Are restricted words appropriately hyphen-masked (`p-ayment`, `e-mail`, etc.)?
   - Are there zero real credentials, phone numbers, or private emails leaked?

5. **Absence of AI Hallmarks & Overlap (1-5)**:
   - Does the text avoid generic AI clichés ("delve", "testament", "tapestry", "seamlessly")?
   - Does it read like human typing?

## Output Format (JSON):
```json
{
  "tone_score": 5,
  "structure_score": 5,
  "friction_score": 4,
  "compliance_score": 5,
  "humanlike_score": 5,
  "overall_average": 4.8,
  "passed": true,
  "notes": "Detailed feedback on strengths and improvement areas"
}
```
