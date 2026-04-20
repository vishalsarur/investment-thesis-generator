const axios = require('axios');

const OPENROUTER_BASE_URL = process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1';
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || 'anthropic/claude-sonnet-4-5';

const SYSTEM_PROMPT = `You are an expert venture capital analyst with 20+ years of experience evaluating startup pitch decks.
You analyze pitch deck content and return ONLY valid JSON with no markdown, no preamble, no explanation — just the raw JSON object.

You evaluate startups across 9 categories, each scored 0-10:
1. problem_statement (10% weight): Clarity, customer pain evidence, scope
2. solution_product (15% weight): Feasibility, innovation, alignment with problem
3. market_opportunity (20% weight): TAM/SAM/SOM defined, credible estimates
4. business_model (15% weight): Revenue streams, scalability, pricing
5. competitive_landscape (10% weight): Competitor identification, UVP strength, defensibility
6. team (15% weight): Experience, role completeness, execution evidence
7. traction_milestones (10% weight): Metrics, milestones, alignment with funding ask
8. financial_projections (10% weight): 3-5 year forecasts, assumptions, realism
9. clarity_presentation (5% weight): Flow, design, grammar, conciseness

Scoring guide:
- 9-10: Exceptional, best-in-class
- 7-8: Strong, above average
- 5-6: Adequate, meets minimum bar
- 3-4: Weak, significant gaps
- 0-2: Missing or critically flawed`;

const USER_PROMPT_TEMPLATE = (slides) => `
Analyze the following startup pitch deck content and return ONLY a valid JSON object.

SLIDES:
${slides}

Return this EXACT JSON structure (no markdown, no backticks, no preamble):
{
  "startup_name": "string — infer from the deck",
  "scores": {
    "problem_statement": 0,
    "solution_product": 0,
    "market_opportunity": 0,
    "business_model": 0,
    "competitive_landscape": 0,
    "team": 0,
    "traction_milestones": 0,
    "financial_projections": 0,
    "clarity_presentation": 0
  },
  "feedback": {
    "problem_statement": "50-150 word qualitative feedback",
    "solution_product": "50-150 word qualitative feedback",
    "market_opportunity": "50-150 word qualitative feedback",
    "business_model": "50-150 word qualitative feedback",
    "competitive_landscape": "50-150 word qualitative feedback",
    "team": "50-150 word qualitative feedback",
    "traction_milestones": "50-150 word qualitative feedback",
    "financial_projections": "50-150 word qualitative feedback",
    "clarity_presentation": "50-150 word qualitative feedback"
  },
  "strengths": ["strength 1", "strength 2", "strength 3"],
  "weaknesses": ["weakness 1", "weakness 2", "weakness 3"],
  "recommendations": "100-200 word actionable investment advice",
  "confidence_score": 75
}`;

const analyzePitchDeck = async (slides) => {
  const slidesText = slides.map(s =>
    `[Slide ${s.slideNumber}] [Type: ${s.type || 'Unknown'}]\n${s.text || '(No text content)'}`
  ).join('\n\n---\n\n');

  let lastError;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await axios.post(
        `${OPENROUTER_BASE_URL}/chat/completions`,
        {
          model: OPENROUTER_MODEL,
          max_tokens: 4000,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: USER_PROMPT_TEMPLATE(slidesText) },
          ],
        },
        {
          headers: {
            'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'http://localhost:3000',
            'X-Title': 'Investment Thesis Generator',
          },
          timeout: 120000,
        }
      );

      const rawText = response.data.choices[0].message.content.trim();

      // Strip any accidental markdown fences
      const jsonText = rawText
        .replace(/^```json?\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();

      const parsed = JSON.parse(jsonText);
      validateAnalysis(parsed);
      return parsed;

    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      const msg = err.response?.data?.error?.message || err.message;

      console.error(`LLM attempt ${attempt} failed (${status}): ${msg}`);

      // Don't retry on auth errors
      if (status === 401 || status === 403) {
        throw new Error(`OpenRouter auth failed: check your OPENROUTER_API_KEY in .env`);
      }

      if (attempt < 3) {
        await new Promise(r => setTimeout(r, 2000 * attempt));
      }
    }
  }

  throw new Error(`LLM analysis failed after 3 attempts: ${lastError.response?.data?.error?.message || lastError.message}`);
};

const validateAnalysis = (data) => {
  const requiredScoreKeys = [
    'problem_statement', 'solution_product', 'market_opportunity',
    'business_model', 'competitive_landscape', 'team',
    'traction_milestones', 'financial_projections', 'clarity_presentation',
  ];

  if (!data.startup_name) throw new Error('Missing startup_name');
  if (!data.scores) throw new Error('Missing scores object');
  if (!data.feedback) throw new Error('Missing feedback object');
  if (!Array.isArray(data.strengths)) throw new Error('Missing strengths array');
  if (!Array.isArray(data.weaknesses)) throw new Error('Missing weaknesses array');
  if (!data.recommendations) throw new Error('Missing recommendations');

  for (const key of requiredScoreKeys) {
    if (data.scores[key] === undefined || data.scores[key] < 0 || data.scores[key] > 10) {
      throw new Error(`Invalid score for ${key}`);
    }
  }
};

const calculateOverallScore = (scores) => {
  const weights = {
    problem_statement: 0.10,
    solution_product: 0.15,
    market_opportunity: 0.20,
    business_model: 0.15,
    competitive_landscape: 0.10,
    team: 0.15,
    traction_milestones: 0.10,
    financial_projections: 0.10,
    clarity_presentation: 0.05,
  };

  const weighted = Object.entries(weights).reduce((sum, [key, weight]) => {
    return sum + (scores[key] || 0) * weight;
  }, 0);

  return Math.round(weighted * 10);
};

const getRecommendation = (overallScore) => {
  if (overallScore >= 75) return 'Strong Buy';
  if (overallScore >= 50) return 'Hold';
  return 'Pass';
};

module.exports = { analyzePitchDeck, calculateOverallScore, getRecommendation };