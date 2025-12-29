/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

export default {
  async fetch(request, env) {
    // Handle CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }

    // Only allow POST
    if (request.method !== "POST") {
      return new Response(JSON.stringify({ error: "POST only" }), {
        status: 405,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    // Parse request body
    let body;
    try {
      body = await request.json();
    } catch (e) {
      return new Response(JSON.stringify({ error: "Invalid JSON" }), {
        status: 400,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    const { description, data } = body;
    if (!description && !data) {
      return new Response(
        JSON.stringify({ error: "Berikan 'description' atau 'data'" }),
        {
          status: 400,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    // Build AI prompt
    let prompt = "";
    if (description) {
      prompt = `Kamu adalah ahli Google Sheets. Buatkan satu formula yang valid. Jangan beri penjelasan, hanya formula-nya saja. Formula harus kompatibel dengan Google Sheets.

Permintaan: "${description}"

Formula:`;
    } else if (data) {
      const preview = Array.isArray(data)
        ? JSON.stringify(data.slice(0, 20))
        : String(data);
      prompt = `Kamu adalah ahli Google Sheets. Berdasarkan data berikut: ${preview}
Buatkan SATU formula Google Sheets yang paling berguna. Jangan beri penjelasan, hanya formula-nya saja.

Formula:`;
    }

    // Get Groq API key
    const GROQ_API_KEY = env.GROQ_API_KEY;
    if (!GROQ_API_KEY) {
      return new Response(
        JSON.stringify({ error: "Missing GROQ_API_KEY" }),
        {
          status: 500,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    // Call Groq API (FIXED URL)
    const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 100,
        temperature: 0.1,
      }),
    });

    // Handle Groq error
    if (!groqRes.ok) {
      const errText = await groqRes.text();
      return new Response(
        JSON.stringify({
          error: "Groq API error",
          status: groqRes.status,
          details: errText,
        }),
        {
          status: groqRes.status,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    // Extract formula
    const groqData = await groqRes.json();
    let formula = groqData.choices?.[0]?.message?.content?.trim() || "";
    formula = formula.replace(/^```.*\n?|```$/g, "").trim();

    return new Response(JSON.stringify({ formula }), {
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  },
};
