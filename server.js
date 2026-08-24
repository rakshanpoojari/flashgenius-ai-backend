const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { GoogleGenAI } = require("@google/genai");

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

// Health check
app.get("/", (req, res) => {
  res.json({
    message: "FlashGenius backend is running 🚀",
  });
});

app.get("/api/test", (req, res) => {
  res.json({
    message: "API routes are working ✅",
  });
});

// Generate study material
app.post("/api/generate-study-material", async (req, res) => {
  try {
    const { notes } = req.body;

    // -----------------------------
    // Validate input
    // -----------------------------

    if (!notes || typeof notes !== "string" || !notes.trim()) {
      return res.status(400).json({
        error: "Please provide study notes.",
      });
    }

    const wordCount = notes.trim().split(/\s+/).length;

    if (wordCount > 3000) {
      return res.status(400).json({
        error: "Study notes cannot exceed 3000 words.",
      });
    }

    // -----------------------------
    // AI Prompt
    // -----------------------------

    const prompt = `
You are an expert study assistant.

Read the student's study notes and generate study material.

STRICT RULES:

1. Only use facts present in the notes.
2. Do not add outside information.
3. Do not use general knowledge that is not present in the notes.
4. Generate exactly 10 flashcards.
5. Generate exactly 5 multiple-choice quiz questions.
6. Generate exactly 2 easy questions.
7. Generate exactly 2 medium questions.
8. Generate exactly 1 hard question.
9. Every quiz question must have exactly 4 options.
10. Every quiz question must have exactly one correct answer.
11. Keep answers concise.
12. Every question must be directly supported by the notes.
13. Return ONLY valid JSON.
14. Do not return Markdown.
15. Do not return code fences.
16. Do not include any text outside the JSON object.

Before generating each question, verify that the answer is explicitly supported by the provided notes.

The required JSON format is:

{
  "flashcards": [
    {
      "id": 1,
      "question": "string",
      "answer": "string"
    }
  ],
  "quiz": [
    {
      "id": 1,
      "difficulty": "easy",
      "question": "string",
      "options": ["A", "B", "C", "D"],
      "correctAnswerIndex": 0
    }
  ]
}

STUDY NOTES:

"""
${notes}
"""
`;

    // -----------------------------
    // Gemini API request
    // -----------------------------

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    });

    const text = response.text;

    // -----------------------------
    // Parse JSON
    // -----------------------------

    let data;

    try {
      data = JSON.parse(text);
    } catch (error) {
      console.error("Gemini returned invalid JSON:", text);

      return res.status(502).json({
        error: "Gemini returned an invalid response. Please try again.",
      });
    }

    // -----------------------------
    // Validate flashcards
    // -----------------------------

    if (
      !Array.isArray(data.flashcards) ||
      data.flashcards.length !== 10
    ) {
      return res.status(502).json({
        error: "AI returned an invalid number of flashcards.",
      });
    }

    for (const card of data.flashcards) {
      if (
        !card.id ||
        typeof card.question !== "string" ||
        typeof card.answer !== "string"
      ) {
        return res.status(502).json({
          error: "AI returned an invalid flashcard format.",
        });
      }
    }

    // -----------------------------
    // Validate quiz
    // -----------------------------

    if (!Array.isArray(data.quiz) || data.quiz.length !== 5) {
      return res.status(502).json({
        error: "AI returned an invalid number of quiz questions.",
      });
    }

    for (const question of data.quiz) {
      if (
        !question.id ||
        typeof question.question !== "string" ||
        !Array.isArray(question.options) ||
        question.options.length !== 4 ||
        !["easy", "medium", "hard"].includes(question.difficulty) ||
        !Number.isInteger(question.correctAnswerIndex) ||
        question.correctAnswerIndex < 0 ||
        question.correctAnswerIndex > 3
      ) {
        return res.status(502).json({
          error: "AI returned an invalid quiz format.",
        });
      }
    }

    // -----------------------------
    // Validate difficulty
    // -----------------------------

    const difficultyCounts = {
      easy: 0,
      medium: 0,
      hard: 0,
    };

    for (const question of data.quiz) {
      difficultyCounts[question.difficulty]++;
    }

    if (
      difficultyCounts.easy !== 2 ||
      difficultyCounts.medium !== 2 ||
      difficultyCounts.hard !== 1
    ) {
      return res.status(502).json({
        error: "AI returned an invalid difficulty distribution.",
      });
    }

    // -----------------------------
    // Success
    // -----------------------------

    res.json(data);

  } catch (error) {
    console.error("FlashGenius API error:", error);

    res.status(500).json({
      error: "AI generation failed. Please try again.",
    });
  }
});

// -----------------------------
// Start server
// -----------------------------

const PORT = process.env.PORT || 5000;

console.log("Registered routes:");
console.log("GET  /");
console.log("GET  /api/test");
console.log("POST /api/generate-study-material");

app.listen(PORT, () => {
  console.log(
    `FlashGenius backend running on http://localhost:${PORT}`
  );
});