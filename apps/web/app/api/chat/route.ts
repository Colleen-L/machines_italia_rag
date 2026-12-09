import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const { question, language, sessionId, history } = await request.json();
    if (!question?.trim()) {
      return NextResponse.json(
        { error: "Question is required" },
        { status: 400 }
      );
    }

    const normalizedLanguage = language === "it" ? "it" : "en";
    const sanitizedHistory = Array.isArray(history)
      ? history
          .filter(
            (turn) =>
              turn &&
              typeof turn === "object" &&
              (turn.role === "user" || turn.role === "assistant") &&
              typeof turn.content === "string"
          )
          .slice(-10)
      : [];

    const n8nResponse = await fetch(
      process.env.N8N_RETRIEVAL_WEBHOOK_URL!,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: question.trim(),
          language: normalizedLanguage,
          sessionId: typeof sessionId === "string" ? sessionId : undefined,
          history: sanitizedHistory,
        }),
      }
    );

    if (!n8nResponse.ok) {
      const error = await n8nResponse.text();
      console.error("n8n error:", error);
      return NextResponse.json(
        { error: "n8n request failed" },
        { status: 500 }
      );
    }

    const data = await n8nResponse.json();

    return NextResponse.json(data);
  } catch (error) {
    console.error("API error:", error);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}