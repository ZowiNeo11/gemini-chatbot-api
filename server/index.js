import { GoogleGenAI } from "@google/genai";
import "dotenv/config";
import express from "express";
import multer from "multer";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
const upload = multer();
const PORT = 4000;
const model = "gemini-2.5-flash-lite";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const conversations = new Map();

// The client gets the API key from the environment variable `GEMINI_API_KEY`.
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.send("Hello Dandi!");
});

app.post("/generate-text", async (req, res) => {
  try {
    const { prompt } = req.body;
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
    });

    res.status(200).json({ result: response.text });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post(
  "/generate-from-document",
  upload.single("document"),
  async (req, res) => {
    try {
      const { prompt } = req.body;
      const base64document = req.file.buffer.toString("base64");

      const response = await ai.models.generateContent({
        model,
        contents: [
          { text: prompt, type: "text" },
          { inlineData: { data: base64document, mimeType: req.file.mimetype } },
        ],
      });

      res.status(200).json({ result: response.text });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  },
);

app.post("/generate-from-audio", upload.single("audio"), async (req, res) => {
  try {
    const { prompt } = req.body;
    const base64audio = req.file.buffer.toString("base64");

    const response = await ai.models.generateContent({
      model,
      contents: [
        { text: prompt, type: "text" },
        { inlineData: { data: base64audio, mimeType: req.file.mimetype } },
      ],
    });

    res.status(200).json({ result: response.text });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post("/api/chat", async (req, res) => {
  try {
    const { conversationId, message, conversation } = req.body;

    let activeConversationId = conversationId;
    let contents;

    if (typeof message === "string" && message.trim()) {
      activeConversationId ??= crypto.randomUUID();

      const history = conversations.get(activeConversationId) ?? [];
      history.push({
        role: "user",
        parts: [{ text: message.trim() }],
      });
      conversations.set(activeConversationId, history);
      contents = history;
    } else {
      if (!Array.isArray(conversation))
        throw new Error("Messages must be an array!");

      if (conversation.length < 1)
        throw new Error("Messages must have at least 1 message!");

      contents = conversation.map(({ role, text }) => ({
        role,
        parts: [{ text }],
      }));
    }

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        temperature: 0.9,
        systemInstruction: "Jawab nya menggunakan bahasa indonesia",
      },
    });

    if (activeConversationId) {
      const history = conversations.get(activeConversationId) ?? [...contents];
      history.push({
        role: "model",
        parts: [{ text: response.text }],
      });
      conversations.set(activeConversationId, history);
    }

    res.status(200).json({
      result: response.text,
      conversationId: activeConversationId,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server ready on http://localhost:${PORT}`);
});
