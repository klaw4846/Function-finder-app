// Supabase Edge Function: reads an event flyer image with Claude and returns the event details.
// The Anthropic API key stays here on the server (set it as the ANTHROPIC_API_KEY secret in Supabase),
// so it never ships inside the app. Only signed-in people can call this.
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';

const client = new Anthropic(); // reads ANTHROPIC_API_KEY

// About 5 MB of image data once decoded; the app shrinks photos well below this.
const MAX_BASE64_LENGTH = 7_000_000;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;

const nullableString = { anyOf: [{ type: 'string' }, { type: 'null' }] };
const nullableNumber = { anyOf: [{ type: 'number' }, { type: 'null' }] };

const FLYER_SCHEMA = {
  type: 'object',
  properties: {
    isEventFlyer: { type: 'boolean', description: 'False if the image is not an event flyer, poster or event post.' },
    title: nullableString,
    description: { ...nullableString, description: 'One to three sentences from the flyer: lineup, theme, what to bring.' },
    venueName: nullableString,
    address: { ...nullableString, description: 'Street address with city, exactly as printed. Null if not printed.' },
    date: { ...nullableString, description: 'YYYY-MM-DD.' },
    startTime: { ...nullableString, description: '24-hour HH:MM, local time as printed.' },
    endTime: { ...nullableString, description: '24-hour HH:MM, local time as printed.' },
    isFree: { anyOf: [{ type: 'boolean' }, { type: 'null' }] },
    priceMin: nullableNumber,
    priceMax: nullableNumber,
    ageRestriction: { ...nullableString, description: 'Like "21+" or "18+".' },
    category: { type: 'string', enum: ['party', 'music', 'food', 'sports', 'arts', 'other'] },
  },
  required: [
    'isEventFlyer', 'title', 'description', 'venueName', 'address', 'date', 'startTime', 'endTime',
    'isFree', 'priceMin', 'priceMax', 'ageRestriction', 'category',
  ],
  additionalProperties: false,
};

const SYSTEM_PROMPT = `You read event flyers, posters and social media event posts, and pull out the event details so someone can post the event in a local events app.

Only report what the image actually shows. Use null for anything that isn't printed or clearly implied; don't guess addresses, prices or times. Flyers often leave out the year: pick the next upcoming date that matches, based on today's date in the request. Copy names as printed, but fix ALL CAPS into normal capitalization. Pick the category that fits best; house parties, raves and club nights are "party".`;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  // Check the caller is signed in to the app.
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  const { data: auth } = token ? await supabase.auth.getUser(token) : { data: { user: null } };
  if (!auth.user) return json({ error: 'Sign in to scan flyers.' }, 401);

  let body: { image?: string; mediaType?: string; today?: string };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Send JSON with image, mediaType and today.' }, 400);
  }
  const mediaType = IMAGE_TYPES.find((type) => type === body.mediaType);
  if (!body.image || !mediaType) return json({ error: 'Send a JPEG, PNG, WebP or GIF image.' }, 400);
  if (body.image.length > MAX_BASE64_LENGTH) return json({ error: 'That image is too large.' }, 413);
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today ?? '') ? body.today : new Date().toISOString().slice(0, 10);

  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      // Reading a flyer is a simple task; low effort keeps it quick and cheap.
      output_config: { effort: 'low', format: { type: 'json_schema', schema: FLYER_SCHEMA } },
      // If a safety check declines the request, let Anthropic retry it on its recommended model.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: body.image } },
            { type: 'text', text: `Today's date is ${today}. Read this flyer.` },
          ],
        },
      ],
    });

    if (response.stop_reason === 'refusal') return json({ error: "This image couldn't be read." }, 422);
    const text = response.content.find((block) => block.type === 'text');
    if (!text || text.type !== 'text') return json({ error: 'No details came back. Try another image.' }, 502);
    return json(JSON.parse(text.text));
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: 'Too many scans right now. Try again in a minute.' }, 429);
    if (error instanceof Anthropic.AuthenticationError) {
      console.error('Anthropic API key is missing or invalid');
      return json({ error: 'Flyer scanning isn\'t set up yet.' }, 500);
    }
    if (error instanceof Anthropic.APIError) {
      console.error('Anthropic API error', error.status, error.message);
      return json({ error: 'The flyer reader had a problem. Try again.' }, 502);
    }
    console.error('scan-flyer failed', error);
    return json({ error: 'Something went wrong reading the flyer.' }, 500);
  }
});
